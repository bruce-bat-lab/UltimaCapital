import { balance } from "../config/balance";
import { rankedPostures } from "./combat";
import {
  act,
  choosePosture,
  chooseTransbordo,
  confirmDrop,
  confirmLoadout,
  continueAfterFight,
  createMatch,
  player,
} from "./match";
import { activeMembers, avgActiveVit, buildContext, combatE, inimigosNaZona, isSafe, passoSeguro, slotsLivres } from "./queries";
import type { ContractKind, KitId, MatchState, Order, RouteId, UtilityId, ZoneId } from "./types";
import { distancia, vizinhosDe, ZONAS } from "./world";

const KITS: KitId[] = ["ligeira", "equilibrada", "pesada"];
const UTILS: UtilityId[] = ["sonda", "reserva", "cobertura"];

export interface SimReport {
  seed: number;
  placement: number;
  points: number;
  minute: number;
  winner: string;
  kit: KitId;
  fights: number;
  contracts: number;
  transbordos: number;
  finalZone: string;
  squads: number;
}

export function playToEnd(seed: number): MatchState {
  const state = createMatch(seed);
  let guard = 0;
  let last = "";
  let stuck = 0;
  while (state.phase !== "fim" && guard < 700) {
    guard += 1;
    const stamp = `${state.phase}:${state.minute.toFixed(2)}:${state.turn}:${state.transbordoQueue.join(",")}`;
    if (stamp === last) {
      stuck += 1;
      if (stuck > 6) {
        const tail = state.log.slice(-10).map((entry) => entry.text).join("\n");
        throw new Error(`Partida presa na semente ${seed} (${stamp}).\n${tail}`);
      }
    } else {
      stuck = 0;
    }
    last = stamp;
    stepAuto(state);
  }
  if (state.phase !== "fim" || !state.summary) {
    const tail = state.log.slice(-10).map((entry) => entry.text).join("\n");
    throw new Error(`Partida incompleta, semente ${seed}, fase ${state.phase}, minuto ${state.minute}.\n${tail}`);
  }
  return state;
}

export function simulateMatch(seed: number): SimReport {
  const state = playToEnd(seed);
  const summary = state.summary;
  if (!summary) throw new Error(`Sem resumo na semente ${seed}`);
  const me = player(state);
  return {
    seed,
    placement: summary.placement,
    points: summary.points,
    minute: summary.minute,
    winner: summary.winnerName,
    kit: me.kit,
    fights: summary.fights,
    contracts: summary.contracts,
    transbordos: summary.transbordos,
    finalZone: summary.finalZoneId,
    squads: state.squads.length,
  };
}

function stepAuto(state: MatchState): void {
  const me = player(state);
  if (state.phase === "carga") {
    confirmLoadout(state, KITS[state.seed % 3], UTILS[state.seed % 3]);
    return;
  }
  if (state.phase === "queda") {
    const pool = ZONAS.filter((place) =>
      me.kit === "pesada" ? place.tipo === "quente" : me.kit === "ligeira" ? place.tipo === "calmo" : true,
    );
    confirmDrop(state, pool[state.seed % pool.length].id);
    return;
  }
  if (state.phase === "confronto" && state.pendingFight) {
    const enemy = state.squads.find((squad) => squad.id === state.pendingFight?.enemyId);
    if (!enemy) return;
    const ctx = buildContext(state, me, enemy, {
      zoneId: state.pendingFight.zoneId,
      caughtRotating: state.pendingFight.caughtRotating,
      caughtLooting: state.pendingFight.caughtLooting,
    });
    choosePosture(state, rankedPostures("jogador", ctx)[0].posture);
    return;
  }
  if (state.phase === "resultado") {
    continueAfterFight(state);
    return;
  }
  if (state.phase === "transbordo" && state.transbordo) {
    const open = state.transbordo.lines.filter((line) => !line.closed);
    const affordable = open.filter((line) => line.cost <= me.money);
    const pool = (affordable.length ? affordable : open.filter((line) => line.cost === 0)).slice();
    pool.sort((a, b) => a.delay - b.delay);
    const line = pool[0] ?? open[0];
    if (!line) return;
    const priority = me.money >= line.cost + balance.transbordo.prioridadeCusto && line.delay > 1.4;
    if (!chooseTransbordo(state, line.id, priority)) {
      const free = open.find((item) => item.cost === 0) ?? line;
      chooseTransbordo(state, free.id, false);
    }
    return;
  }
  if (state.phase === "acao") {
    if (!act(state, decide(state))) act(state, { type: "aguardar" });
  }
}

function offerRank(kit: KitId, kind: ContractKind): number {
  if (kit === "ligeira") return kind === "recolha" ? 0 : kind === "caca" ? 1 : 2;
  if (kit === "pesada") return kind === "caca" ? 0 : kind === "ocupacao" ? 1 : 2;
  return kind === "ocupacao" ? 0 : kind === "recolha" ? 1 : 2;
}

function decide(state: MatchState): Order {
  const me = player(state);
  if (!activeMembers(me).length || !me.zoneId) return { type: "aguardar" };
  const zone = me.zoneId;
  const prefer: RouteId[] = me.kit === "pesada" ? ["rio", "metro", "telhados"] : ["telhados", "rio", "metro"];
  const hurt = avgActiveVit(me) < 6.4 || activeMembers(me).length < 3;
  const foes = inimigosNaZona(state, me);
  const mustHold = state.zonePhase >= 3 && zone === state.finalZoneId;

  const toward = (goal: ZoneId) => passoSeguro(zone, goal, prefer);
  const slip = (): Order | null => {
    const step = toward(state.finalZoneId);
    if (step) return { type: "rodar", to: step.to, route: step.route };
    const exit = vizinhosDe(zone).find((link) => isSafe(state, link.id)) ?? vizinhosDe(zone)[0];
    if (!exit) return null;
    const route = prefer.find((item) => exit.routes.includes(item)) ?? exit.routes[0];
    return { type: "rodar", to: exit.id, route };
  };

  if (!isSafe(state, zone)) {
    const step = slip();
    if (step) return step;
  }

  if (foes.length && !mustHold) {
    const advantage = combatE(me) - combatE(foes[0]);
    const pickFight = !hurt && foes.length === 1 && advantage >= 1.6 && state.minute >= me.cooldownUntil;
    if (!pickFight) {
      const step = slip();
      if (step) return step;
    }
  }

  if (foes.length > 1 && !hurt) return { type: "aguardar" };
  if (foes.length && (mustHold || (!hurt && combatE(me) >= combatE(foes[0]) + 1.6))) return { type: "confrontar" };

  const activeContracts = me.contracts.filter((contract) => contract.status === "ativo").length;
  if (slotsLivres(me) > 0 && activeContracts === 0 && !foes.length && state.zonePhase < 2 && state.offers.length) {
    const offer = state.offers.slice().sort((a, b) => offerRank(me.kit, a.kind) - offerRank(me.kit, b.kind))[0];
    const skipHeavyChore = me.kit === "pesada" && offer.kind === "recolha" && state.offers.some((item) => item.kind !== "recolha");
    if (!skipHeavyChore) return { type: "aceitar", offerId: offer.id };
  }

  const hold = me.contracts.find((contract) => contract.status === "ativo" && contract.kind === "ocupacao");
  if (hold?.targetZoneId && hold.targetZoneId !== zone && isSafe(state, hold.targetZoneId) && !foes.length) {
    const step = toward(hold.targetZoneId);
    if (step) return { type: "rodar", to: step.to, route: step.route };
  }

  const gathering = me.contracts.some((contract) => contract.status === "ativo" && contract.kind === "recolha");
  if (!foes.length && state.zones[zone].piles > 0 && (me.reserves < 4.5 || gathering || me.reinforcement < 2)) {
    return { type: "saquear" };
  }
  if (me.consumables.includes("penso") && activeMembers(me).some((member) => member.vitality < 7)) {
    return { type: "usar", item: "penso" };
  }
  if (state.zonePhase < 2 && me.reinforcement < 3.2 && !foes.length) {
    const hot = ZONAS.filter(
      (place) => place.tipo === "quente" && place.id !== zone && isSafe(state, place.id) && state.zones[place.id].piles > 0,
    ).sort((a, b) => distancia(zone, a.id) - distancia(zone, b.id));
    if (hot[0]) {
      const step = toward(hot[0].id);
      if (step) return { type: "rodar", to: step.to, route: step.route };
    }
  }
  if (state.finalRevealed && zone !== state.finalZoneId) {
    const step = toward(state.finalZoneId);
    if (step) return { type: "rodar", to: step.to, route: step.route };
  }
  if (!foes.length && state.zones[zone].piles > 0) return { type: "saquear" };
  if (me.consumables.includes("cobertura") && state.zonePhase >= 2) return { type: "usar", item: "cobertura" };
  return { type: "aguardar" };
}
