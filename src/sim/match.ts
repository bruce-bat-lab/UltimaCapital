import { balance } from "../config/balance";
import { bandOf, scoreSide } from "./combat";
import { decideBot, posturaBot, querLutar } from "./bots";
import { makeRng } from "./rng";
import {
  activeMembers,
  avgActiveVit,
  buildContext,
  chanceApanhado,
  chanceEmboscada,
  fasePorMinuto,
  haRota,
  inimigosNaZona,
  isInMatch,
  isSafe,
  kitOf,
  nomeFase,
  player,
  podeVer,
  rotaPreferida,
  segurasEm,
  slotsLivres,
  squadById,
  tempoRota,
  vitSum,
} from "./queries";
import type {
  ConsumableId,
  Contract,
  EndSummary,
  FightResult,
  KitId,
  LogEntry,
  MatchState,
  Member,
  Offer,
  Order,
  Phase,
  PostureId,
  RouteId,
  Squad,
  TransbordoLine,
  UtilityId,
  ZoneId,
  ZonePhase,
} from "./types";
import { clamp, listaPt } from "./util";
import { MONUMENTOS, ZONAS, distancia, vizinhosDe, zona } from "./world";

export { player };

function setPhase(state: MatchState, phase: Phase): void {
  state.phase = phase;
}

function busy(state: MatchState): boolean {
  return state.phase === "fim" || state.phase === "confronto" || state.phase === "transbordo" || state.phase === "resultado";
}

function phaseIs(state: MatchState, phase: Phase): boolean {
  return state.phase === phase;
}

function roll(state: MatchState): number {
  const rng = makeRng(state.rngState);
  const n = rng.next();
  state.rngState = rng.state;
  return n;
}

function chance(state: MatchState, p: number): boolean {
  return roll(state) < p;
}

function range(state: MatchState, min: number, max: number): number {
  return min + roll(state) * (max - min);
}

function pick<T>(state: MatchState, items: readonly T[]): T {
  return items[Math.floor(roll(state) * items.length)];
}

function log(state: MatchState, text: string, tone: LogEntry["tone"] = "info"): void {
  if (state.settling) return;
  state.log.push({ t: state.minute, text, tone });
  if (state.log.length > 100) state.log.shift();
}

function members(): Member[] {
  return [1, 2, 3].map((id) => ({
    id,
    vitality: balance.vitalidadeMax,
    status: "ativo" as const,
    transbordoUsed: false,
    returnAt: null,
    via: null,
    destination: null,
  }));
}

function freshSquad(partial: Pick<Squad, "id" | "name" | "isPlayer" | "temperament" | "kit" | "utility">): Squad {
  return {
    ...partial,
    zoneId: null,
    members: members(),
    moral: balance.moralInicial,
    money: balance.creditosIniciais,
    information: 0,
    reserves: balance.linhas[partial.kit].reservas,
    reinforcement: 0,
    consumables: [],
    contracts: [],
    lastRoute: null,
    coverCharge: 0,
    nextDecisionAt: 0,
    cooldownUntil: 0,
    travel: null,
    submerged: false,
    placement: null,
    reserveWarned: false,
    fights: 0,
    wins: 0,
    transbordos: 0,
    contractsDone: 0,
    loots: 0,
  };
}

function applyUtility(squad: Squad): void {
  squad.reserves = balance.linhas[squad.kit].reservas;
  squad.information = squad.utility === "sonda" ? (balance.utilitarios.sonda.info ?? 0) : 0;
  squad.consumables = squad.utility === "reserva" ? ["penso"] : [];
  squad.reinforcement = 0;
  squad.moral = balance.moralInicial;
}

function weighted(state: MatchState, items: { id: ZoneId; w: number }[]): ZoneId {
  const total = items.reduce((acc, item) => acc + item.w, 0);
  let n = roll(state) * total;
  for (const item of items) {
    n -= item.w;
    if (n <= 0) return item.id;
  }
  return items[items.length - 1].id;
}

export function createMatch(seed: number): MatchState {
  const state: MatchState = {
    seed: seed >>> 0,
    rngState: seed >>> 0,
    minute: 0,
    turn: 0,
    phase: "carga",
    squads: [],
    zones: {} as MatchState["zones"],
    finalZoneId: "louvre",
    finalRevealed: false,
    zonePhase: 0,
    log: [],
    offers: [],
    nextOfferAt: balance.ofertasCadaMin,
    pendingFight: null,
    fightResult: null,
    transbordoQueue: [],
    transbordo: null,
    summary: null,
    visibilityUntil: 0,
    seq: 1,
    settling: false,
    timedOut: false,
  };

  state.finalZoneId = pick(state, MONUMENTOS);
  const you = freshSquad({
    id: "jogador",
    name: "A tua equipa",
    isPlayer: true,
    temperament: "jogador",
    kit: "equilibrada",
    utility: "sonda",
  });
  const utils: UtilityId[] = ["sonda", "reserva", "cobertura"];
  const bots = balance.equipasBot.map((bot, index) => {
    const kitRoll = roll(state);
    let kit: KitId = "equilibrada";
    if (bot.temperamento === "agressivo") kit = kitRoll < 0.55 ? "pesada" : "equilibrada";
    else if (bot.temperamento === "cauteloso") kit = kitRoll < 0.62 ? "ligeira" : "equilibrada";
    else kit = kitRoll < 0.45 ? "pesada" : kitRoll < 0.75 ? "equilibrada" : "ligeira";
    const squad = freshSquad({
      id: `bot-${index + 1}`,
      name: bot.nome,
      isPlayer: false,
      temperament: bot.temperamento,
      kit,
      utility: pick(state, utils),
    });
    applyUtility(squad);
    squad.money = Math.round(range(state, 40, 140));
    squad.moral = range(state, 7, 9);
    return squad;
  });
  state.squads = [you, ...bots];
  for (const place of ZONAS) {
    state.zones[place.id] = { piles: balance.saque[place.saque].pilhas, lastFightMinute: -99 };
  }
  return state;
}

export function confirmLoadout(state: MatchState, kit: KitId, utility: UtilityId): void {
  if (state.phase !== "carga") return;
  const me = player(state);
  me.kit = kit;
  me.utility = utility;
  me.money = balance.creditosIniciais;
  applyUtility(me);
  state.phase = "queda";
  state.turn += 1;
}

export function confirmDrop(state: MatchState, zoneId: ZoneId): void {
  if (state.phase !== "queda") return;
  const me = player(state);
  me.zoneId = zoneId;
  const crowd: Partial<Record<ZoneId, number>> = { [zoneId]: 1 };
  for (const bot of state.squads) {
    if (bot.isPlayer) continue;
    const pool = ZONAS.map((place) => {
      let w = 1;
      if (bot.temperament === "agressivo") w = place.tipo === "quente" ? 5 : 0.35;
      else if (bot.temperament === "cauteloso") w = place.tipo === "calmo" ? 4.5 : 0.5;
      else w = place.tipo === "quente" ? 2.1 : 1.4;
      const n = crowd[place.id] ?? 0;
      if (n >= 2) w *= 0.28;
      else if (n === 1) w *= 0.62;
      return { id: place.id, w };
    });
    const landed = weighted(state, pool);
    bot.zoneId = landed;
    crowd[landed] = (crowd[landed] ?? 0) + 1;
    bot.nextDecisionAt = 0.4 + roll(state) * 1.15;
  }
  state.minute = 0;
  state.zonePhase = 0;
  state.phase = "acao";
  state.turn += 1;
  refreshOffers(state);
  const place = zona(zoneId);
  log(state, `Aterraste em ${place.nome} com a carga ${balance.linhas[me.kit].nome.toLowerCase()}.`);
  const here = inimigosNaZona(state, me);
  if (here.length === 1) log(state, `${here[0].name} também está neste sítio.`, "alert");
  else if (here.length > 1) log(state, `${here.length} equipas disputam ${place.nome}.`, "alert");
  else log(state, "O mapa está aberto. Saqueia, aceita um contrato ou roda antes do fecho.");
}

function refreshPhase(state: MatchState): void {
  const next = fasePorMinuto(state.minute);
  if (next === state.zonePhase) return;
  const before = new Set(segurasEm(state.finalZoneId, state.zonePhase));
  state.zonePhase = next;
  for (const place of ZONAS) {
    if (!isSafe(state, place.id)) continue;
    const cap = balance.saque[place.saque].pilhas;
    const zone = state.zones[place.id];
    zone.piles = Math.min(cap, zone.piles + balance.reabastecimentoPorFase);
  }
  if (next >= 3) {
    for (const squad of state.squads) {
      for (const member of squad.members) {
        if (member.status === "transbordo") member.returnAt = state.minute;
      }
    }
  }
  if (next >= 2 && !state.finalRevealed) {
    state.finalRevealed = true;
    log(state, `O círculo final cai em ${zona(state.finalZoneId).nome}.`, "alert");
  }
  const closed = [...before].filter((id) => !isSafe(state, id));
  if (closed.length) {
    const names = closed.map((id) => zona(id).nome);
    const verb = names.length > 1 ? "ficam" : "fica";
    log(state, `A zona fecha. ${listaPt(names)} ${verb} de fora.`, "alert");
  } else {
    log(state, nomeFase(next) + ".");
  }
}

function refreshOffers(state: MatchState): void {
  const me = player(state);
  const taken = new Set(
    me.contracts.filter((c) => c.status === "ativo" && c.kind === "caca").map((c) => c.targetSquadId),
  );
  const alive = state.squads.filter(
    (s) => !s.isPlayer && isInMatch(s) && activeMembers(s).length > 0 && !taken.has(s.id),
  );
  const offers: Offer[] = [];
  const expires = state.minute + balance.ofertasCadaMin;
  if (alive.length) {
    const aggressive = alive.filter((s) => s.temperament === "agressivo");
    const target = (aggressive.length ? aggressive : alive)[Math.floor(roll(state) * (aggressive.length ? aggressive.length : alive.length))];
    offers.push({ id: `o${state.seq++}`, kind: "caca", targetSquadId: target.id, expiresAt: expires });
  }
  const monuments = MONUMENTOS.filter((id) => isSafe(state, id));
  if (monuments.length) {
    offers.push({
      id: `o${state.seq++}`,
      kind: "ocupacao",
      targetZoneId: pick(state, monuments),
      expiresAt: expires,
    });
  }
  offers.push({ id: `o${state.seq++}`, kind: "recolha", expiresAt: expires });
  state.offers = offers;
  state.nextOfferAt = expires;
}

function addConsumable(state: MatchState, squad: Squad, item: ConsumableId): void {
  if (squad.consumables.length >= balance.tetos.consumiveis) {
    squad.money += 20;
    if (squad.isPlayer) log(state, "A bolsa está cheia. O consumível rende 20 créditos.");
    return;
  }
  squad.consumables.push(item);
}

function completeContract(state: MatchState, squad: Squad, contract: Contract): void {
  if (contract.status !== "ativo") return;
  contract.status = "cumprido";
  squad.contractsDone += 1;
  const spec = balance.contratos[contract.kind];
  squad.money += spec.creditos;
  squad.reinforcement = clamp(squad.reinforcement + spec.reforco * kitOf(squad).reforco, 0, balance.tetos.reforco);
  squad.information = clamp(squad.information + spec.info, 0, balance.tetos.info);
  if (contract.kind === "recolha") addConsumable(state, squad, "penso");
  if (contract.kind === "ocupacao") {
    state.visibilityUntil = Math.max(state.visibilityUntil, state.minute + (balance.contratos.ocupacao.visibilidadeMin ?? 0));
  }
  if (squad.isPlayer) log(state, `Contrato cumprido: ${spec.nome}.`, "good");
}

function failContract(state: MatchState, squad: Squad, contract: Contract, why: string): void {
  if (contract.status !== "ativo") return;
  contract.status = "falhado";
  if (squad.isPlayer) log(state, `${balance.contratos[contract.kind].nome} falhou. ${why}`, "alert");
}

function progressRecolha(state: MatchState, squad: Squad): void {
  if (!squad.zoneId) return;
  for (const contract of squad.contracts) {
    if (contract.status !== "ativo" || contract.kind !== "recolha") continue;
    if (contract.zonesLooted.includes(squad.zoneId)) continue;
    contract.zonesLooted.push(squad.zoneId);
    contract.progress = contract.zonesLooted.length;
    if (contract.progress >= contract.goal) completeContract(state, squad, contract);
  }
}

function tickOccupation(state: MatchState, step: number): void {
  const me = player(state);
  if (!me.zoneId || me.travel || !activeMembers(me).length) return;
  for (const contract of me.contracts) {
    if (contract.status !== "ativo" || contract.kind !== "ocupacao" || !contract.targetZoneId) continue;
    if (contract.targetZoneId === me.zoneId) {
      contract.progress += step;
      if (contract.progress >= contract.goal) completeContract(state, me, contract);
    } else if (state.zonePhase === 3 && !isSafe(state, contract.targetZoneId)) {
      failContract(state, me, contract, "O monumento ficou de fora do círculo.");
    }
  }
}

function reviewCaca(state: MatchState, attacker: Squad, defender: Squad, causedDown: boolean): void {
  const me = player(state);
  for (const contract of me.contracts) {
    if (contract.status !== "ativo" || contract.kind !== "caca" || !contract.targetSquadId) continue;
    const target = state.squads.find((s) => s.id === contract.targetSquadId);
    if (!target) continue;
    if (attacker.isPlayer && defender.id === target.id) {
      contract.touched = true;
      if (causedDown) completeContract(state, me, contract);
    }
    if (contract.status === "ativo" && !isInMatch(target)) {
      if (contract.touched) completeContract(state, me, contract);
      else failContract(state, me, contract, "Outra equipa chegou primeiro.");
    }
  }
  state.offers = state.offers.filter((offer) => {
    if (offer.kind !== "caca" || !offer.targetSquadId) return true;
    const target = state.squads.find((s) => s.id === offer.targetSquadId);
    return Boolean(target && isInMatch(target));
  });
}

function doLoot(state: MatchState, squad: Squad): boolean {
  if (!squad.zoneId) return false;
  const pile = state.zones[squad.zoneId];
  if (pile.piles <= 0) return false;
  pile.piles -= 1;
  const table = balance.saque[zona(squad.zoneId).saque];
  const creditos = Math.round(range(state, table.creditos[0], table.creditos[1]));
  squad.money += creditos;
  squad.reserves = clamp(squad.reserves + range(state, table.reservas[0], table.reservas[1]), 0, balance.tetos.reservas);
  const reforco = chance(state, table.reforco);
  if (reforco) {
    squad.reinforcement = clamp(squad.reinforcement + table.reforcoValor * kitOf(squad).reforco, 0, balance.tetos.reforco);
  }
  let item: ConsumableId | null = null;
  if (chance(state, table.consumivel)) {
    item = pick(state, ["penso", "penso", "cobertura", "sonda"] as const);
    addConsumable(state, squad, item);
  }
  squad.loots += 1;
  progressRecolha(state, squad);
  if (squad.isPlayer) {
    const bits = [`+${creditos} créditos`];
    if (reforco) bits.push("um reforço");
    if (item) bits.push(balance.consumiveis[item].nome.toLowerCase());
    log(state, `Saque em ${zona(squad.zoneId).nome}: ${listaPt(bits)}.`, "good");
  }
  return true;
}

function damageMembers(squad: Squad, amount: number): Member[] {
  const down: Member[] = [];
  for (const member of activeMembers(squad)) {
    if (member.vitality <= 0) {
      down.push(member);
      continue;
    }
    member.vitality = Math.max(0, member.vitality - amount);
    if (member.vitality <= 0.05) {
      member.vitality = 0;
      down.push(member);
    }
  }
  return down;
}

function downWeakest(squad: Squad): Member | null {
  const list = activeMembers(squad).slice().sort((a, b) => a.vitality - b.vitality);
  if (!list.length) return null;
  list[0].vitality = 0;
  return list[0];
}

function assignPlacement(state: MatchState, squad: Squad): void {
  if (squad.placement != null) return;
  const still = state.squads.filter((s) => s !== squad && isInMatch(s)).length;
  squad.placement = still + 1;
}

function refreshSubmerged(squad: Squad): void {
  const underground = squad.members.some((m) => m.status === "transbordo" || m.status === "pendente");
  squad.submerged = activeMembers(squad).length === 0 && underground;
}

function checkout(state: MatchState, squad: Squad): void {
  refreshSubmerged(squad);
  if (!isInMatch(squad)) assignPlacement(state, squad);
}

function upcomingPhase(state: MatchState): ZonePhase {
  if (state.zonePhase >= 3) return 3;
  return (state.zonePhase + 1) as ZonePhase;
}

function pauseAfterFight(state: MatchState): number {
  return state.zonePhase >= 3 ? balance.circuloFinal.pausaMin : balance.confronto.pausaMin;
}

function trafficTo(state: MatchState, dest: ZoneId): number {
  let count = 0;
  for (const squad of state.squads) {
    for (const member of squad.members) {
      if (member.status === "transbordo" && member.destination === dest) count += 1;
    }
  }
  return count;
}

function buildLines(state: MatchState, squad: Squad): TransbordoLine[] {
  const upcoming = upcomingPhase(state);
  const open = ZONAS.map((z) => z.id).filter((id) => segurasEm(state.finalZoneId, upcoming).includes(id));
  const closed = ZONAS.map((z) => z.id).filter((id) => !open.includes(id));
  const origin = squad.zoneId ?? state.finalZoneId;
  const byDist = open.slice().sort((a, b) => distancia(origin, a) - distancia(origin, b));
  const nearest = byDist[0] ?? state.finalZoneId;
  const toward =
    open.slice().sort((a, b) => distancia(a, state.finalZoneId) - distancia(b, state.finalZoneId) || distancia(origin, a) - distancia(origin, b))[0] ??
    nearest;
  const closedNear = closed.slice().sort((a, b) => distancia(origin, a) - distancia(origin, b))[0];

  const make = (spec: {
    id: string;
    nome: string;
    dest: ZoneId;
    cost: number;
    base: number;
    closed?: boolean;
    rally?: boolean;
    service?: boolean;
  }): TransbordoLine => {
    const traffic = trafficTo(state, spec.dest);
    const finalStart = balance.fases.find((fase) => fase.id === 3)?.desde ?? Infinity;
    const untilFinal = Math.max(0.35, finalStart - state.minute);
    const raw =
      spec.base +
      (spec.closed ? 0 : distancia(origin, spec.dest) * balance.transbordo.atrasoPorSalto) +
      Math.min(traffic, balance.transbordo.contestacaoMax) * balance.transbordo.atrasoPorContestacao;
    return {
      id: spec.id,
      nome: spec.nome,
      destinationId: spec.dest,
      cost: spec.cost,
      delay: Math.min(raw, untilFinal),
      contested: traffic > 0,
      closed: Boolean(spec.closed),
      rally: Boolean(spec.rally),
      service: Boolean(spec.service),
    };
  };

  const lines: TransbordoLine[] = [
    make({ id: "servico", nome: "Linha de serviço", dest: nearest, cost: 0, base: 2.15, service: true }),
  ];
  const second = toward !== nearest ? toward : byDist[1];
  if (second) lines.push(make({ id: "central", nome: "Linha Central", dest: second, cost: 45, base: 1.25 }));
  if (activeMembers(squad).length > 0 && squad.zoneId && segurasEm(state.finalZoneId, upcoming).includes(squad.zoneId)) {
    lines.push(make({ id: "encontro", nome: "Ponto de encontro", dest: squad.zoneId, cost: 65, base: 0.75, rally: true }));
  } else if (closedNear) {
    lines.push(make({ id: "colina", nome: "Linha da Colina", dest: closedNear, cost: 40, base: 1.4, closed: true }));
  }
  return lines.slice(0, 3);
}

function applyLine(state: MatchState, squad: Squad, member: Member, line: TransbordoLine, priority: boolean): boolean {
  if (line.closed) return false;
  let cost = line.cost;
  let delay = line.delay;
  if (priority) {
    cost += balance.transbordo.prioridadeCusto;
    delay *= balance.transbordo.prioridadeAtraso;
  }
  if (squad.money < cost) return false;
  squad.money -= cost;
  delay = Math.max(0.35, delay);
  member.status = "transbordo";
  member.transbordoUsed = true;
  member.vitality = 0;
  member.returnAt = state.minute + delay;
  member.via = `${line.nome} · ${zona(line.destinationId).nome}`;
  member.destination = line.destinationId;
  squad.transbordos += 1;
  if (activeMembers(squad).length === 0) {
    squad.zoneId = line.destinationId;
    squad.submerged = true;
  } else {
    refreshSubmerged(squad);
  }
  if (squad.isPlayer) {
    const quando = delay.toLocaleString("pt-PT", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    log(state, `O membro ${member.id} segue pela ${line.nome} e reentra daqui a ${quando} min, via ${zona(line.destinationId).nome}.`);
  }
  return true;
}

function resolveBotTransbordo(state: MatchState, squad: Squad, member: Member): void {
  const lines = buildLines(state, squad).filter((line) => !line.closed);
  const affordable = lines.filter((line) => line.cost <= squad.money);
  const pool = (affordable.length ? affordable : lines.filter((line) => line.cost === 0)).slice();
  if (!pool.length) {
    member.status = "fora";
    return;
  }
  pool.sort(
    (a, b) =>
      a.delay + a.cost / 120 + distancia(a.destinationId, state.finalZoneId) -
      (b.delay + b.cost / 120 + distancia(b.destinationId, state.finalZoneId)),
  );
  const line = pool[0];
  const priority =
    squad.temperament === "agressivo" &&
    line.delay > 1.45 &&
    squad.money >= line.cost + balance.transbordo.prioridadeCusto;
  if (!applyLine(state, squad, member, line, priority)) member.status = "fora";
}

function markDowns(state: MatchState, squad: Squad, group: Member[]): void {
  const seen = new Set<number>();
  const unique = group.filter((member) => {
    if (seen.has(member.id)) return false;
    seen.add(member.id);
    return member.status === "ativo";
  });
  if (!unique.length) {
    checkout(state, squad);
    return;
  }
  squad.moral = clamp(squad.moral - balance.confronto.moralBaixa, 0, balance.tetos.moral);
  for (const member of unique) {
    member.vitality = 0;
    const finalCircle = state.zonePhase >= 3 || state.minute >= balance.minutoLimite;
    if (member.transbordoUsed || finalCircle) {
      member.status = "fora";
      if (squad.isPlayer) {
        const why = member.transbordoUsed ? "Já usou o Transbordo." : "No círculo final, o metro já não reentra.";
        log(state, `O membro ${member.id} fica fora. ${why}`, "alert");
      }
      continue;
    }
    if (squad.isPlayer && !state.settling) {
      member.status = "pendente";
      if (!state.transbordoQueue.includes(member.id)) state.transbordoQueue.push(member.id);
      log(state, `O membro ${member.id} cai. Escolhe uma linha de Transbordo.`, "alert");
      continue;
    }
    resolveBotTransbordo(state, squad, member);
  }
  checkout(state, squad);
}

function retreatToward(state: MatchState, squad: Squad): void {
  if (!squad.zoneId) return;
  const options = vizinhosDe(squad.zoneId);
  if (!options.length) return;
  const prefer = rotaPreferida(squad);
  const ranked = options
    .map((option) => {
      let score = isSafe(state, option.id) ? 5 : 0;
      score -= distancia(option.id, state.finalZoneId);
      if (option.routes.includes(prefer[0])) score += 0.25;
      return { option, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0].option;
  squad.zoneId = best.id;
  squad.lastRoute = prefer.find((route) => best.routes.includes(route)) ?? best.routes[0];
  squad.travel = null;
}

function displaceAway(state: MatchState, squad: Squad, awayFrom: ZoneId): void {
  if (!squad.zoneId) return;
  const options = vizinhosDe(squad.zoneId);
  if (!options.length) return;
  const ranked = options
    .map((option) => {
      let score = distancia(option.id, awayFrom) * 2;
      if (isSafe(state, option.id)) score += 2;
      score -= distancia(option.id, state.finalZoneId) * 0.35;
      return { option, score };
    })
    .sort((a, b) => b.score - a.score);
  squad.zoneId = ranked[0].option.id;
  squad.lastRoute = ranked[0].option.routes[0];
  squad.travel = null;
}

function applyOutcome(
  state: MatchState,
  me: Squad,
  enemy: Squad,
  youPosture: PostureId,
  themPosture: PostureId,
  delta: number,
  band: FightResult["band"],
  zoneId: ZoneId,
): { title: string; text: string; band: FightResult["band"]; disengage: boolean; causedDown: boolean } {
  const cfg = balance.confronto;
  const place = zona(zoneId).nome;
  let causedDown = false;

  const pressure = state.zonePhase >= 3 ? balance.circuloFinal.danoMult : 1;
  const strike = (squad: Squad, amount: number): Member[] => damageMembers(squad, Math.max(0, amount * pressure));

  if (youPosture === "recuar" && themPosture !== "recuar" && delta > -1) {
    const extra = me.moral < cfg.limiarMoral ? cfg.extraMoralBaixa * 0.45 : 0;
    const downs = strike(me, (delta >= 3 ? 0.35 : 1.15) + extra);
    markDowns(state, me, downs);
    const standing = activeMembers(me).length > 0;
    if (standing) retreatToward(state, me);
    const where = me.zoneId ? zona(me.zoneId).nome : place;
    return {
      title: "Recuo em ordem",
      text: standing
        ? `Sais de ${place} sem partir a equipa. Ficas em ${where}.`
        : `Tentas sair de ${place}, mas ninguém fica de pé.`,
      band,
      disengage: true,
      causedDown: false,
    };
  }

  if (themPosture === "recuar" && youPosture !== "recuar" && delta < 1) {
    markDowns(state, me, strike(me, delta < -1 ? 1.05 : 0.4));
    const downs = strike(enemy, 1.35);
    markDowns(state, enemy, downs);
    causedDown = downs.length > 0;
    if (activeMembers(enemy).length) retreatToward(state, enemy);
    return {
      title: "Eles desengatam",
      text: `${enemy.name} recua e deixa ${place}.`,
      band,
      disengage: true,
      causedDown,
    };
  }

  if (youPosture === "recuar" && themPosture === "recuar") {
    markDowns(state, me, strike(me, 0.75));
    markDowns(state, enemy, strike(enemy, 0.75));
    if (activeMembers(me).length) retreatToward(state, me);
    if (enemy.zoneId && activeMembers(enemy).length) displaceAway(state, enemy, enemy.zoneId);
    return {
      title: "Os dois cedem",
      text: `Ninguém fica com ${place}.`,
      band: "confusa",
      disengage: true,
      causedDown: false,
    };
  }

  if (band === "clara" || band === "cara") {
    const selfMul = youPosture === "esperar" ? cfg.esperarDano : 1;
    const enemyMul = youPosture === "empurrar" ? 1.12 : 1;
    const downs: Member[] = [];
    if (band === "clara") {
      const fallen = downWeakest(enemy);
      if (fallen) downs.push(fallen);
    }
    downs.push(...strike(enemy, (band === "clara" ? 1.45 : cfg.caraRival) * enemyMul));
    markDowns(state, enemy, downs);
    markDowns(state, me, strike(me, (band === "clara" ? cfg.arranhao : cfg.caraPropria) * selfMul));
    causedDown = downs.length > 0;
    const cred = Math.round(range(state, ...(band === "clara" ? cfg.creditosClara : cfg.creditosCara)));
    me.money += cred;
    me.wins += 1;
    me.moral = clamp(me.moral + (band === "clara" ? cfg.moralVitoria : -0.1), 0, 10);
    enemy.moral = clamp(enemy.moral - cfg.moralDerrota, 0, 10);
    me.information = clamp(me.information + cfg.infoVitoria, 0, 10);
    if (activeMembers(enemy).length) displaceAway(state, enemy, zoneId);
    const where = enemy.zoneId && enemy.zoneId !== zoneId ? ` Recuam para ${zona(enemy.zoneId).nome}.` : "";
    return {
      title: band === "clara" ? "Vitória clara" : "Vitória cara",
      text:
        band === "clara"
          ? `${enemy.name} cai ou foge.${where} Ficas com o sítio e ${cred} créditos.`
          : `${enemy.name} recua ferida. A tua equipa também sai magoada. +${cred} créditos.${where}`,
      band,
      disengage: false,
      causedDown,
    };
  }

  if (band === "confusa") {
    const extraYou = me.moral < cfg.limiarMoral ? cfg.extraMoralBaixa : 0;
    const extraThem = enemy.moral < cfg.limiarMoral ? cfg.extraMoralBaixa : 0;
    const downsYou = strike(me, cfg.confusa + extraYou);
    const downsThem = strike(enemy, cfg.confusa + extraThem);
    markDowns(state, me, downsYou);
    markDowns(state, enemy, downsThem);
    me.moral = clamp(me.moral - cfg.moralConfusa, 0, 10);
    enemy.moral = clamp(enemy.moral - cfg.moralConfusa, 0, 10);
    return {
      title: "Troca confusa",
      text: "Os dois lados saem danificados. O sítio fica aberto a quem chegar a seguir.",
      band,
      disengage: false,
      causedDown: downsThem.length > 0,
    };
  }

  if (band === "recuo") {
    const extra = (me.moral < cfg.limiarMoral ? cfg.extraMoralBaixa : 0) + (youPosture === "empurrar" ? cfg.empurrarExtraDerrota : 0);
    markDowns(state, me, strike(me, cfg.recuoProprio + extra));
    me.moral = clamp(me.moral - cfg.moralDerrota, 0, 10);
    enemy.wins += 1;
    const standing = activeMembers(me).length > 0;
    if (standing) retreatToward(state, me);
    const where = me.zoneId ? zona(me.zoneId).nome : place;
    return {
      title: "Recuo forçado",
      text: standing
        ? `Cedes ${place} e ficas em ${where}. A equipa ainda está de pé.`
        : `Cedes ${place} e já ninguém fica de pé.`,
      band,
      disengage: true,
      causedDown: false,
    };
  }

  const beforeAvg = avgActiveVit(me);
  const beforeCount = activeMembers(me).length;
  const debilitated = beforeAvg < 4.2 || beforeCount <= 1;
  const downs: Member[] = [];
  const first = downWeakest(me);
  if (first) downs.push(first);
  if (debilitated) {
    const second = downWeakest(me);
    if (second) downs.push(second);
  }
  const extra = (me.moral < cfg.limiarMoral ? cfg.extraMoralBaixa : 0) + (youPosture === "empurrar" ? cfg.empurrarExtraDerrota : 0);
  downs.push(...strike(me, cfg.quedaRestantes + extra));
  markDowns(state, me, downs);
  me.moral = clamp(me.moral - cfg.moralDerrota - 0.35, 0, 10);
  enemy.wins += 1;
  if (activeMembers(me).length) retreatToward(state, me);
  return {
    title: "Queda",
    text: debilitated
      ? `A equipa ia debilitada. Mais do que um membro cai em ${place}.`
      : `Um membro cai em ${place}. Os outros saem feridos.`,
    band,
    disengage: false,
    causedDown: false,
  };
}

function beginFight(state: MatchState, a: Squad, b: Squad, flags: { caughtRotating?: boolean; caughtLooting?: boolean }): void {
  if (!activeMembers(a).length || !activeMembers(b).length) return;
  const zoneId = (a.zoneId ?? b.zoneId);
  if (!zoneId) return;
  const human = a.isPlayer ? a : b.isPlayer ? b : null;
  if (!human || state.settling) {
    resolveNpcFight(state, a, b, zoneId);
    return;
  }
  const enemy = human.id === a.id ? b : a;
  human.zoneId = zoneId;
  enemy.zoneId = zoneId;
  human.travel = null;
  enemy.travel = null;
  const enemyCtx = buildContext(state, enemy, human, { zoneId });
  state.pendingFight = {
    enemyId: enemy.id,
    enemyPosture: posturaBot(enemy, enemyCtx, roll(state)),
    caughtRotating: Boolean(flags.caughtRotating),
    caughtLooting: Boolean(flags.caughtLooting),
    zoneId,
  };
  state.phase = "confronto";
  log(state, `Contacto com ${enemy.name} em ${zona(zoneId).nome}.`, "alert");
}

function resolveNpcFight(state: MatchState, a: Squad, b: Squad, zoneId: ZoneId): void {
  if (!activeMembers(a).length || !activeMembers(b).length) return;
  a.zoneId = zoneId;
  b.zoneId = zoneId;
  const ctxA = buildContext(state, a, b, { zoneId });
  const ctxB = buildContext(state, b, a, { zoneId });
  const postureA = posturaBot(a, ctxA, roll(state));
  const postureB = posturaBot(b, ctxB, roll(state));
  const scoreA = scoreSide(state, a, postureA, ctxA, zoneId, roll(state) * 10);
  const scoreB = scoreSide(state, b, postureB, ctxB, zoneId, roll(state) * 10);
  a.fights += 1;
  b.fights += 1;
  a.cooldownUntil = state.minute + pauseAfterFight(state);
  b.cooldownUntil = state.minute + pauseAfterFight(state);
  a.coverCharge = 0;
  b.coverCharge = 0;
  a.reserves = Math.max(0, a.reserves - balance.confronto.reservasGastas);
  b.reserves = Math.max(0, b.reserves - balance.confronto.reservasGastas);
  state.zones[zoneId].lastFightMinute = state.minute;
  const delta = scoreA.p - scoreB.p;
  const band = bandOf(delta);
  const visible = !state.settling && (player(state).zoneId === zoneId || podeVer(state, a) || podeVer(state, b));
  if (visible) log(state, `${a.name} e ${b.name} chocam em ${zona(zoneId).nome}.`);
  const outcome = applyOutcome(state, a, b, postureA, postureB, delta, band, zoneId);
  reviewCaca(state, a, b, outcome.causedDown);
}

function beginTravel(state: MatchState, squad: Squad, to: ZoneId, trip: { route: RouteId }): void {
  const mins = tempoRota(squad.kit, trip.route);
  if (!squad.zoneId) return;
  squad.travel = { to, route: trip.route, arriveAt: state.minute + mins, from: squad.zoneId };
  squad.nextDecisionAt = squad.travel.arriveAt + 0.2;
  if (squad.isPlayer) {
    const tempo = mins.toLocaleString("pt-PT", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    log(state, `A caminho de ${zona(to).nome}, por ${balance.rotas[trip.route].nome.toLowerCase()} (${tempo} min).`);
  }
}

function encontroNaChegada(state: MatchState, squad: Squad, route: RouteId): Squad | null {
  const here = inimigosNaZona(state, squad);
  const aggressive = here.some((s) => s.temperament === "agressivo");
  const p = Math.max(balance.rotas[route].encontro, aggressive ? 0.55 : here.length ? 0.12 : 0);
  if (here.length && chance(state, p)) {
    return here.find((s) => s.temperament === "agressivo") ?? here[0];
  }
  if (squad.zoneId && chance(state, balance.rotas[route].encontro)) {
    const near = state.squads.filter(
      (other) =>
        other.id !== squad.id &&
        isInMatch(other) &&
        !other.submerged &&
        !other.travel &&
        other.zoneId &&
        distancia(other.zoneId, squad.zoneId!) === 1 &&
        activeMembers(other).length > 0,
    );
    if (near.length) return pick(state, near);
  }
  return null;
}

function arrive(state: MatchState, squad: Squad): void {
  if (!squad.travel) return;
  const { to, route } = squad.travel;
  squad.zoneId = to;
  squad.lastRoute = route;
  squad.travel = null;
  refreshSubmerged(squad);
  if (squad.isPlayer) {
    log(state, `Chegaste a ${zona(to).nome} por ${balance.rotas[route].nome.toLowerCase()}.`);
    if (!isSafe(state, to)) log(state, `Fora da zona em ${zona(to).nome}. Cada minuto aqui custa vitalidade.`, "alert");
    const meet = encontroNaChegada(state, squad, route);
    if (meet) {
      meet.zoneId = to;
      meet.travel = null;
      beginFight(state, squad, meet, {});
    }
    return;
  }
  const other = inimigosNaZona(state, squad).find((e) => !e.isPlayer && querLutar(squad, e, state));
  if (other && squad.zoneId) {
    resolveNpcFight(state, squad, other, squad.zoneId);
    return;
  }
  const me = player(state);
  const others = inimigosNaZona(state, squad).filter((e) => !e.isPlayer).length;
  if (
    others === 0 &&
    !state.settling &&
    me.zoneId === to &&
    !me.travel &&
    !me.submerged &&
    activeMembers(me).length > 0 &&
    querLutar(squad, me, state)
  ) {
    beginFight(state, squad, me, {});
  }
}

function resolveTravels(state: MatchState): void {
  const due = state.squads.filter((s) => s.travel && s.travel.arriveAt <= state.minute + 1e-6);
  due.sort((a, b) => Number(b.isPlayer) - Number(a.isPlayer));
  for (const squad of due) {
    arrive(state, squad);
    if (state.phase === "confronto" || state.phase === "fim" || state.phase === "transbordo") return;
  }
}

function resolveReturns(state: MatchState): void {
  for (const squad of state.squads) {
    for (const member of squad.members) {
      if (member.status === "transbordo" && member.returnAt != null && member.returnAt <= state.minute) {
        member.status = "ativo";
        member.vitality = balance.transbordo.vitalidadeRegresso;
        member.returnAt = null;
        member.destination = null;
        if (squad.isPlayer) log(state, `O membro ${member.id} reentra (${member.via ?? "metro"}).`, "good");
      }
    }
    refreshSubmerged(squad);
  }
}

function drain(state: MatchState, step: number): void {
  for (const squad of state.squads) {
    if (!isInMatch(squad)) continue;
    const before = squad.reserves;
    squad.reserves = Math.max(0, squad.reserves - kitOf(squad).drenagem * step);
    if (squad.isPlayer && before > 0 && squad.reserves <= 0) {
      log(state, "As reservas acabaram. A carga perde eficácia até reabasteceres.", "alert");
    }
  }
}

function storm(state: MatchState, step: number): void {
  const amount = balance.tempestadePorMin[state.zonePhase] * step;
  if (amount <= 0) return;
  const order = state.squads.slice().sort((a, b) => vitSum(a) - vitSum(b));
  for (const squad of order) {
    if (!isInMatch(squad) || squad.travel || squad.submerged || !squad.zoneId) continue;
    if (isSafe(state, squad.zoneId) || !activeMembers(squad).length) continue;
    markDowns(state, squad, damageMembers(squad, amount));
  }
}

function tickBots(state: MatchState): void {
  for (const squad of state.squads) {
    if (squad.isPlayer || !isInMatch(squad) || squad.submerged || squad.travel) continue;
    if (state.minute + 1e-6 < squad.nextDecisionAt) continue;
    if (!activeMembers(squad).length || !squad.zoneId) {
      squad.nextDecisionAt = state.minute + 0.45;
      continue;
    }
    const order = decideBot(state, squad);
    if (order.type === "fight") {
      const target = squadById(state, order.targetId);
      if (!activeMembers(target).length) {
        squad.nextDecisionAt = state.minute + 0.4;
      } else if (target.isPlayer && (state.settling || player(state).travel)) {
        squad.nextDecisionAt = state.minute + 0.35;
      } else if (target.isPlayer) {
        beginFight(state, squad, target, {});
        return;
      } else {
        resolveNpcFight(state, squad, target, squad.zoneId);
        squad.nextDecisionAt = state.minute + (state.zonePhase >= 3 ? balance.circuloFinal.decisaoBotMin : 0.95);
      }
    } else if (order.type === "loot") {
      if (!doLoot(state, squad)) squad.nextDecisionAt = state.minute + 0.45;
      else squad.nextDecisionAt = state.minute + balance.tempos.saque;
    } else if (order.type === "move") {
      beginTravel(state, squad, order.to, { route: order.route });
    } else {
      squad.nextDecisionAt = state.minute + 0.7;
    }
    if (state.phase === "confronto" || state.phase === "fim") return;
  }
}

function countLiving(state: MatchState): number {
  return state.squads.filter(isInMatch).length;
}

function ensurePlacements(state: MatchState): void {
  const living = state.squads.filter((s) => isInMatch(s) && s.placement == null);
  if (living.length === 1) living[0].placement = 1;
  const used = new Set(state.squads.map((s) => s.placement).filter((p): p is number => p != null));
  const missing = state.squads.filter((s) => s.placement == null);
  missing.sort((a, b) => Number(isInMatch(b)) - Number(isInMatch(a)) || vitSum(b) - vitSum(a));
  let next = 1;
  for (const squad of missing) {
    while (used.has(next)) next += 1;
    squad.placement = next;
    used.add(next);
    next += 1;
  }
}

function buildSummary(state: MatchState): EndSummary {
  ensurePlacements(state);
  const me = player(state);
  const place = me.placement ?? state.squads.length;
  const pointsPlace =
    place <= 1
      ? balance.pontuacao.primeiro
      : place <= balance.pontuacao.lugarPodium
        ? balance.pontuacao.podium
        : place <= balance.pontuacao.lugarMeio
          ? balance.pontuacao.meio
          : balance.pontuacao.resto;
  const pointsMoney =
    place <= balance.pontuacao.lugarMeio ? Math.round(me.money / balance.pontuacao.creditosPorPonto) : 0;
  const standings = state.squads
    .slice()
    .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99))
    .map((s) => ({ place: s.placement ?? 99, name: s.name, you: s.isPlayer }));
  const winner = standings[0];
  return {
    placement: place,
    points: pointsPlace + pointsMoney,
    pointsPlace,
    pointsMoney,
    money: Math.round(me.money),
    contracts: me.contractsDone,
    fights: me.fights,
    wins: me.wins,
    transbordos: me.transbordos,
    finalZoneId: state.finalZoneId,
    minute: state.minute,
    winnerName: winner?.name ?? "—",
    endedBy: state.timedOut ? "tempo" : "eliminacao",
    seed: state.seed,
    standings,
  };
}

function crown(state: MatchState): void {
  ensurePlacements(state);
  state.phase = "fim";
  state.summary = buildSummary(state);
}

function maybeEnd(state: MatchState): boolean {
  if (countLiving(state) > 1) return false;
  crown(state);
  return true;
}

function suddenDeath(state: MatchState): void {
  state.zonePhase = 3;
  state.finalRevealed = true;
  state.timedOut = true;
  log(state, "O tempo esgotou.", "alert");
  const order = state.squads.slice().sort((a, b) => vitSum(a) - vitSum(b));
  for (const squad of order) {
    if (!isInMatch(squad)) continue;
    const inside = squad.zoneId === state.finalZoneId && !squad.travel && !squad.submerged && activeMembers(squad).length > 0;
    if (inside) continue;
    for (const member of squad.members) {
      if (member.status !== "fora") {
        member.status = "fora";
        member.vitality = 0;
      }
    }
    checkout(state, squad);
  }
  let guard = 0;
  while (countLiving(state) > 1 && guard < 12) {
    guard += 1;
    const living = state.squads.filter((s) => isInMatch(s) && activeMembers(s).length > 0);
    const human = living.find((s) => s.isPlayer);
    if (human && !state.settling) {
      const foe = living.find((s) => s !== human);
      if (foe) {
        beginFight(state, human, foe, {});
        return;
      }
    }
    const bots = living.filter((s) => !s.isPlayer);
    if (bots.length < 2) break;
    resolveNpcFight(state, bots[0], bots[1], bots[0].zoneId ?? state.finalZoneId);
  }
  if (state.phase === "confronto") return;
  crown(state);
}

function advanceTime(state: MatchState, minutes: number): void {
  const end = state.minute + minutes;
  let guard = 0;
  while (state.minute < end - 1e-4 && guard < 80) {
    guard += 1;
    if (busy(state)) return;
    const step = Math.min(0.25, end - state.minute);
    state.minute += step;
    refreshPhase(state);
    resolveReturns(state);
    drain(state, step);
    storm(state, step);
    if (!state.settling && player(state).members.some((m) => m.status === "pendente")) {
      openTransbordo(state);
      return;
    }
    resolveTravels(state);
    if (busy(state)) return;
    tickBots(state);
    if (busy(state)) return;
    tickOccupation(state, step);
    if (!state.settling && state.minute + 1e-6 >= state.nextOfferAt) refreshOffers(state);
    if (maybeEnd(state)) return;
    if (state.minute >= balance.minutoLimite) {
      suddenDeath(state);
      return;
    }
  }
}

function openTransbordo(state: MatchState): void {
  const me = player(state);
  const memberId = state.transbordoQueue[0];
  if (memberId == null) {
    state.transbordo = null;
    return;
  }
  state.transbordo = { memberId, lines: buildLines(state, me) };
  state.phase = "transbordo";
}

function settle(state: MatchState): void {
  state.settling = true;
  state.pendingFight = null;
  setPhase(state, "acao");
  let guard = 0;
  while (countLiving(state) > 1 && guard < 260 && state.minute < balance.minutoLimite + 3) {
    guard += 1;
    const before = state.minute;
    advanceTime(state, 0.5);
    if (phaseIs(state, "fim")) break;
    if (phaseIs(state, "confronto")) setPhase(state, "acao");
    if (state.minute === before) state.minute += 0.5;
  }
  if (!phaseIs(state, "fim")) {
    if (countLiving(state) > 1) suddenDeath(state);
    if (!phaseIs(state, "fim")) crown(state);
  }
  state.settling = false;
}

function finishStep(state: MatchState): void {
  if (state.phase === "confronto" || state.phase === "fim" || state.phase === "transbordo") return;
  if (player(state).members.some((m) => m.status === "pendente")) {
    openTransbordo(state);
    return;
  }
  if (!isInMatch(player(state))) {
    settle(state);
    return;
  }
  if (maybeEnd(state)) return;
  setPhase(state, "acao");
}

export function act(state: MatchState, order: Order): boolean {
  if (state.phase !== "acao") return false;
  const me = player(state);
  if (!activeMembers(me).length) {
    const returns = me.members.map((m) => m.returnAt).filter((t): t is number => t != null);
    if (!returns.length || order.type !== "aguardar") return false;
    state.turn += 1;
    advanceTime(state, Math.max(0.25, Math.min(...returns) - state.minute));
    finishStep(state);
    return true;
  }
  if (!me.zoneId) return false;

  if (order.type === "confrontar") {
    const foes = inimigosNaZona(state, me);
    if (!foes.length) {
      log(state, "Não há contacto nesta zona.");
      return false;
    }
    const foe = foes.slice().sort((a, b) => Number(b.temperament === "agressivo") - Number(a.temperament === "agressivo"))[0];
    beginFight(state, me, foe, {});
    state.turn += 1;
    return true;
  }

  if (order.type === "saquear") {
    if (state.zones[me.zoneId].piles <= 0) {
      log(state, "Não resta nada para saquear aqui.");
      return false;
    }
    const ambush = chanceEmboscada(state);
    if (ambush > 0 && chance(state, ambush)) {
      const foes = inimigosNaZona(state, me);
      const foe = foes.find((e) => e.temperament === "agressivo") ?? foes[0];
      if (foe) {
        log(state, "Apanham-te a saquear.", "alert");
        beginFight(state, me, foe, { caughtLooting: true });
        state.turn += 1;
        return true;
      }
    }
    doLoot(state, me);
    state.turn += 1;
    advanceTime(state, balance.tempos.saque);
    finishStep(state);
    return true;
  }

  if (order.type === "aguardar") {
    const wounded = activeMembers(me).slice().sort((a, b) => a.vitality - b.vitality)[0];
    if (wounded && me.reserves > 2) wounded.vitality = clamp(wounded.vitality + balance.aguardarVitalidade, 0, 10);
    me.moral = clamp(me.moral + balance.aguardarMoral, 0, 10);
    state.turn += 1;
    advanceTime(state, balance.tempos.aguardar);
    finishStep(state);
    return true;
  }

  if (order.type === "usar") {
    const index = me.consumables.indexOf(order.item);
    if (index < 0) return false;
    me.consumables.splice(index, 1);
    if (order.item === "penso") {
      const worst = activeMembers(me).slice().sort((a, b) => a.vitality - b.vitality)[0];
      if (worst) worst.vitality = clamp(worst.vitality + balance.pensoVitalidade, 0, 10);
      log(state, "Usas um penso no membro mais ferido.", "good");
    } else if (order.item === "cobertura") {
      me.coverCharge += balance.coberturaExtraS;
      log(state, "Preparas cobertura para o próximo contacto.", "good");
    } else {
      me.information = clamp(me.information + balance.sondaInfo, 0, balance.tetos.info);
      log(state, "A sonda lê o que tens à volta.", "good");
    }
    state.turn += 1;
    advanceTime(state, balance.tempos.consumivel);
    finishStep(state);
    return true;
  }

  if (order.type === "aceitar") {
    if (slotsLivres(me) <= 0) {
      log(state, "Não tens slots de contrato livres. A carga limita quantos podes levar.");
      return false;
    }
    const offer = state.offers.find((item) => item.id === order.offerId);
    if (!offer) return false;
    const contract: Contract = {
      id: `c${state.seq++}`,
      kind: offer.kind,
      targetSquadId: offer.targetSquadId,
      targetZoneId: offer.targetZoneId,
      progress: 0,
      goal: balance.contratos[offer.kind].objetivo,
      zonesLooted: [],
      touched: false,
      status: "ativo",
    };
    me.contracts.push(contract);
    state.offers = state.offers.filter((item) => item.id !== offer.id);
    log(state, `Contrato aceite: ${describeContract(state, contract)}.`, "good");
    state.turn += 1;
    advanceTime(state, balance.tempos.contrato);
    finishStep(state);
    return true;
  }

  if (order.type === "abandonar") {
    const contract = me.contracts.find((item) => item.id === order.contractId && item.status === "ativo");
    if (!contract) return false;
    contract.status = "falhado";
    log(state, `Abandonas ${balance.contratos[contract.kind].nome}.`);
    state.turn += 1;
    return true;
  }

  if (order.type === "rodar") {
    if (!haRota(me.zoneId, order.to, order.route)) {
      log(state, "Essa rota não liga as duas zonas.");
      return false;
    }
    const risk = chanceApanhado(state, order.route);
    if (risk > 0 && chance(state, risk)) {
      const foe = inimigosNaZona(state, me)[0];
      if (foe) {
        log(state, "Apanham-te a sair.", "alert");
        beginFight(state, me, foe, { caughtRotating: true });
        state.turn += 1;
        return true;
      }
    }
    beginTravel(state, me, order.to, order);
    state.turn += 1;
    advanceTime(state, tempoRota(me.kit, order.route));
    finishStep(state);
    return true;
  }

  return false;
}

function describeContract(state: MatchState, contract: Contract): string {
  const name = balance.contratos[contract.kind].nome;
  if (contract.kind === "caca" && contract.targetSquadId) {
    const target = state.squads.find((s) => s.id === contract.targetSquadId);
    return target ? `${name} · ${target.name}` : name;
  }
  if (contract.kind === "ocupacao" && contract.targetZoneId) return `${name} · ${zona(contract.targetZoneId).nome}`;
  return `${name} · ${contract.goal} zonas`;
}

export function choosePosture(state: MatchState, posture: PostureId): void {
  if (state.phase !== "confronto" || !state.pendingFight) return;
  const pending = state.pendingFight;
  const me = player(state);
  const enemy = squadById(state, pending.enemyId);
  const zoneId = pending.zoneId;
  me.zoneId = zoneId;
  enemy.zoneId = zoneId;
  me.travel = null;
  enemy.travel = null;
  const youCtx = buildContext(state, me, enemy, {
    zoneId,
    caughtRotating: pending.caughtRotating,
    caughtLooting: pending.caughtLooting,
  });
  const themCtx = buildContext(state, enemy, me, { zoneId });
  const you = scoreSide(state, me, posture, youCtx, zoneId, roll(state) * 10);
  const them = scoreSide(state, enemy, pending.enemyPosture, themCtx, zoneId, roll(state) * 10);
  me.coverCharge = 0;
  enemy.coverCharge = 0;
  me.fights += 1;
  enemy.fights += 1;
  me.cooldownUntil = state.minute + pauseAfterFight(state);
  enemy.cooldownUntil = state.minute + pauseAfterFight(state);
  me.reserves = Math.max(0, me.reserves - balance.confronto.reservasGastas);
  enemy.reserves = Math.max(0, enemy.reserves - balance.confronto.reservasGastas);
  state.zones[zoneId].lastFightMinute = state.minute;
  me.information = clamp(me.information + balance.confronto.infoLuta, 0, balance.tetos.info);
  const delta = you.p - them.p;
  const band = bandOf(delta);
  const outcome = applyOutcome(state, me, enemy, posture, pending.enemyPosture, delta, band, zoneId);
  reviewCaca(state, me, enemy, outcome.causedDown);
  const result: FightResult = {
    delta,
    band: outcome.band,
    you,
    them,
    title: outcome.title,
    text: outcome.text,
    enemyName: enemy.name,
    zoneId,
    disengage: outcome.disengage,
  };
  state.fightResult = result;
  state.pendingFight = null;
  state.phase = "resultado";
  state.turn += 1;
  log(state, `${outcome.title}. ${outcome.text}`, outcome.band === "clara" || outcome.band === "cara" ? "good" : "alert");
}

export function continueAfterFight(state: MatchState): void {
  if (state.phase !== "resultado") return;
  setPhase(state, "acao");
  advanceTime(state, balance.tempos.luta);
  finishStep(state);
}

export function chooseTransbordo(state: MatchState, lineId: string, priority: boolean): boolean {
  if (state.phase !== "transbordo" || !state.transbordo) return false;
  const me = player(state);
  const member = me.members.find((item) => item.id === state.transbordo!.memberId);
  const line = state.transbordo.lines.find((item) => item.id === lineId);
  if (!member || !line) return false;
  if (!applyLine(state, me, member, line, priority)) return false;
  state.transbordoQueue = state.transbordoQueue.filter((id) => id !== member.id);
  state.turn += 1;
  if (state.transbordoQueue.length) {
    openTransbordo(state);
    return true;
  }
  state.transbordo = null;
  state.phase = "acao";
  finishStep(state);
  return true;
}

export function debugTeleport(state: MatchState, squadId: string, zoneId: ZoneId): void {
  const squad = squadById(state, squadId);
  squad.zoneId = zoneId;
  squad.travel = null;
  squad.submerged = false;
}

export function debugFreezeBots(state: MatchState): void {
  for (const squad of state.squads) {
    if (squad.isPlayer) continue;
    squad.nextDecisionAt = 999;
    squad.cooldownUntil = 999;
  }
}

export function debugAdvance(state: MatchState, minutes: number): void {
  if (state.phase === "carga" || state.phase === "queda") state.phase = "acao";
  advanceTime(state, minutes);
  if (state.phase === "acao") finishStep(state);
}

export function debugDown(state: MatchState, squadId: string, memberId: number): void {
  const squad = squadById(state, squadId);
  const member = squad.members.find((item) => item.id === memberId);
  if (!member || member.status !== "ativo") return;
  member.vitality = 0;
  markDowns(state, squad, [member]);
  if (squad.isPlayer && state.phase === "acao" && squad.members.some((item) => item.status === "pendente")) {
    openTransbordo(state);
  }
}
