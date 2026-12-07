import { balance } from "../config/balance";
import {
  confirmDrop,
  confirmLoadout,
  createMatch,
  debugDown,
  debugFreezeBots,
  debugTeleport,
  player,
} from "./match";
import type { EndSummary, MatchState, ZoneId } from "./types";

export interface BootUi {
  kit: "ligeira" | "equilibrada" | "pesada" | null;
  utility: "sonda" | "reserva" | "cobertura" | null;
  zoneId: ZoneId | null;
  routeFor: ZoneId | null;
  priority: boolean;
}

export function blankUi(): BootUi {
  return { kit: null, utility: null, zoneId: null, routeFor: null, priority: false };
}

function midMatch(): MatchState {
  const state = createMatch(21);
  confirmLoadout(state, "equilibrada", "cobertura");
  confirmDrop(state, "louvre");
  debugFreezeBots(state);
  const bots = state.squads.filter((squad) => !squad.isPlayer);
  debugTeleport(state, bots[0].id, "louvre");
  debugTeleport(state, bots[1].id, "notre-dame");
  debugTeleport(state, bots[2].id, "arco");
  debugTeleport(state, bots[3].id, "margens");
  for (const squad of bots.slice(4)) debugTeleport(state, squad.id, "latin");
  const me = player(state);
  me.information = 6;
  me.money = 320;
  me.reserves = 5.4;
  me.reinforcement = 1.4;
  me.moral = 7.2;
  me.members[1].vitality = 7.5;
  me.members[2].vitality = 4.2;
  me.consumables = ["penso", "sonda"];
  me.contracts = [
    {
      id: "c-recolha",
      kind: "recolha",
      progress: 1,
      goal: 2,
      zonesLooted: ["louvre"],
      touched: false,
      status: "ativo",
    },
  ];
  state.minute = 6.4;
  state.zonePhase = 1;
  state.finalZoneId = "notre-dame";
  state.finalRevealed = false;
  state.turn = 4;
  state.phase = "acao";
  state.offers = [
    { id: "o-caca", kind: "caca", targetSquadId: bots[1].id, expiresAt: 9 },
    { id: "o-ocupa", kind: "ocupacao", targetZoneId: "notre-dame", expiresAt: 9 },
  ];
  state.log = [
    { t: 0, text: "Aterraste no Louvre com a carga equilibrada.", tone: "info" },
    { t: 1.2, text: "Saque no Louvre: +64 créditos e um reforço.", tone: "good" },
    { t: 4, text: "A zona fecha. Montmartre e o Sacré-Cœur ficam de fora.", tone: "alert" },
    { t: 5.1, text: "Contrato aceite: Recolha · 2 zonas.", tone: "good" },
    { t: 6.4, text: `${bots[0].name} também está no Louvre.`, tone: "alert" },
  ];
  return state;
}

function sceneFight(): { state: MatchState; ui: BootUi } {
  const state = midMatch();
  const foe = state.squads.find((squad) => !squad.isPlayer && squad.zoneId === "louvre");
  if (!foe) return { state, ui: { ...blankUi(), kit: "equilibrada", utility: "cobertura", zoneId: "louvre" } };
  foe.kit = "pesada";
  foe.members[2].vitality = 5;
  state.pendingFight = {
    enemyId: foe.id,
    enemyPosture: "empurrar",
    caughtRotating: false,
    caughtLooting: false,
    zoneId: "louvre",
  };
  state.phase = "confronto";
  state.log.push({ t: 6.4, text: `Contacto com ${foe.name} no Louvre.`, tone: "alert" });
  return { state, ui: { ...blankUi(), kit: "equilibrada", utility: "cobertura", zoneId: "louvre" } };
}

function sceneTransbordo(): { state: MatchState; ui: BootUi } {
  const state = midMatch();
  debugDown(state, "jogador", 3);
  return { state, ui: { ...blankUi(), kit: "equilibrada", utility: "cobertura", zoneId: "louvre" } };
}

function sceneEnd(placement: number): { state: MatchState; ui: BootUi } {
  const state = midMatch();
  state.minute = 12.6;
  state.zonePhase = 3;
  state.finalRevealed = true;
  state.finalZoneId = "louvre";
  const you = state.squads.find((squad) => squad.isPlayer);
  const others = state.squads.filter((squad) => !squad.isPlayer);
  const ranked = [...others.slice(0, Math.max(0, placement - 1)), ...(you ? [you] : []), ...others.slice(Math.max(0, placement - 1))];
  ranked.forEach((squad, index) => {
    squad.placement = index + 1;
  });
  const winner = ranked[0]?.name ?? "Orla Norte";
  const pointsPlace = placement === 1 ? 100 : placement <= 3 ? 70 : placement <= 6 ? 40 : 15;
  const money = placement === 1 ? 860 : 220;
  const pointsMoney = placement <= 6 ? Math.round(money / balance.pontuacao.creditosPorPonto) : 0;
  const summary: EndSummary = {
    placement,
    points: pointsPlace + pointsMoney,
    pointsPlace,
    pointsMoney,
    money,
    contracts: placement === 1 ? 2 : 1,
    fights: 6,
    wins: placement === 1 ? 4 : 2,
    transbordos: placement === 1 ? 1 : 2,
    finalZoneId: "louvre",
    minute: 12.6,
    winnerName: winner,
    endedBy: "eliminacao",
    seed: state.seed,
    standings: state.squads
      .slice()
      .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99))
      .map((squad) => ({ place: squad.placement ?? 99, name: squad.name, you: squad.isPlayer })),
  };
  state.summary = summary;
  state.phase = "fim";
  player(state).money = money;
  return { state, ui: { ...blankUi(), kit: "equilibrada", utility: "cobertura", zoneId: "louvre" } };
}

export function boot(search: string): { state: MatchState; ui: BootUi } {
  const params = new URLSearchParams(search);
  const cena = params.get("cena");
  if (cena === "mapa") return { state: midMatch(), ui: { ...blankUi(), kit: "equilibrada", utility: "cobertura", zoneId: "louvre" } };
  if (cena === "combate") return sceneFight();
  if (cena === "transbordo") return sceneTransbordo();
  if (cena === "vitoria") return sceneEnd(1);
  if (cena === "derrota") return sceneEnd(5);
  const parsed = Number(params.get("semente"));
  const seed = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : Math.floor(Math.random() * 900000) + 1;
  const state = createMatch(seed);
  const ui = blankUi();
  if (cena === "queda") {
    confirmLoadout(state, "pesada", "cobertura");
    ui.kit = "pesada";
    ui.utility = "cobertura";
  }
  return { state, ui };
}
