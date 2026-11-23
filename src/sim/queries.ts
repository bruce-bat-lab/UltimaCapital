import { balance } from "../config/balance";
import type { FightContext, KitId, MatchState, RouteId, Squad, ZoneId, ZonePhase } from "./types";
import { clamp } from "./util";
import { SEGURAS, ZONAS, distancia, passoPara, rotasEntre, zona } from "./world";

export function player(state: MatchState): Squad {
  const found = state.squads.find((s) => s.isPlayer);
  if (!found) throw new Error("Sem equipa do jogador");
  return found;
}

export function squadById(state: MatchState, id: string): Squad {
  const found = state.squads.find((s) => s.id === id);
  if (!found) throw new Error(`Sem equipa ${id}`);
  return found;
}

export function activeMembers(squad: Squad) {
  return squad.members.filter((m) => m.status === "ativo");
}

export function isInMatch(squad: Squad): boolean {
  return squad.members.some(
    (m) => m.status === "ativo" || m.status === "pendente" || m.status === "transbordo",
  );
}

export function vitSum(squad: Squad): number {
  return squad.members.reduce((acc, m) => acc + (m.status === "fora" ? 0 : m.vitality), 0);
}

export function avgActiveVit(squad: Squad): number {
  const ms = activeMembers(squad);
  if (!ms.length) return 0;
  return ms.reduce((acc, m) => acc + m.vitality, 0) / ms.length;
}

export function kitOf(squad: Squad) {
  return balance.linhas[squad.kit];
}

export function combatE(squad: Squad): number {
  const base = kitOf(squad).eInicial + squad.reinforcement;
  const pen = squad.reserves <= 0 ? balance.penalizacaoReservas : 0;
  return clamp(base - pen, 0, balance.tetos.e);
}

export function teamM(squad: Squad): number {
  const ms = activeMembers(squad);
  const countScore = (ms.length / 3) * 10;
  const vitScore = ms.length ? ms.reduce((a, m) => a + m.vitality, 0) / ms.length : 0;
  const w = balance.estadoEquipa;
  return clamp(countScore * w.membros + vitScore * w.vitalidade + squad.moral * w.moral, 0, 10);
}

export function fasePorMinuto(minute: number): ZonePhase {
  let fase: ZonePhase = 0;
  for (const f of balance.fases) {
    if (minute + 1e-6 >= f.desde) fase = f.id;
  }
  return fase;
}

export function nomeFase(fase: ZonePhase): string {
  return balance.fases.find((f) => f.id === fase)?.nome ?? "";
}

export function segurasEm(finalZoneId: ZoneId, fase: ZonePhase): ZoneId[] {
  if (fase === 0) return ZONAS.map((z) => z.id);
  return SEGURAS[finalZoneId][fase];
}

export function isSafe(state: MatchState, zoneId: ZoneId | null): boolean {
  if (!zoneId) return true;
  return segurasEm(state.finalZoneId, state.zonePhase).includes(zoneId);
}

export function safeNext(state: MatchState, zoneId: ZoneId): boolean {
  const upcoming = Math.min(3, state.zonePhase + 1) as ZonePhase;
  return segurasEm(state.finalZoneId, upcoming).includes(zoneId);
}

export function positionS(state: MatchState, squad: Squad, zoneId?: ZoneId): number {
  const zid = zoneId ?? squad.zoneId;
  if (!zid) return 3;
  const place = zona(zid);
  let s = place.cobertura;
  if (squad.utility === "cobertura") s += balance.utilitarios.cobertura.s ?? 0;
  if (squad.coverCharge) s += squad.coverCharge;
  if (squad.lastRoute) s += balance.rotas[squad.lastRoute].s;
  if (!isSafe(state, zid)) s -= 2.2;
  if (state.zonePhase === 3 && zid === state.finalZoneId) s += 1.1;
  return clamp(s, 0, 10);
}

export function tempoRota(kit: KitId, route: RouteId): number {
  return balance.rotas[route].baseMin * balance.linhas[kit].rotacao;
}

export function inimigosNaZona(state: MatchState, squad: Squad): Squad[] {
  if (!squad.zoneId || squad.travel) return [];
  return state.squads.filter(
    (o) =>
      o.id !== squad.id &&
      isInMatch(o) &&
      !o.submerged &&
      !o.travel &&
      o.zoneId === squad.zoneId &&
      activeMembers(o).length > 0,
  );
}

export function outrosNaZona(state: MatchState, zoneId: ZoneId, exceptId?: string): Squad[] {
  return state.squads.filter(
    (o) =>
      o.id !== exceptId &&
      isInMatch(o) &&
      !o.submerged &&
      !o.travel &&
      o.zoneId === zoneId &&
      activeMembers(o).length > 0,
  );
}

export function slotsUsados(squad: Squad): number {
  return squad.contracts.filter((c) => c.status === "ativo").length;
}

export function slotsLivres(squad: Squad): number {
  return kitOf(squad).slots - slotsUsados(squad);
}

export function zonaPrestesAFechar(state: MatchState, zoneId: ZoneId): boolean {
  if (!isSafe(state, zoneId)) return true;
  const next = balance.fases.find((f) => f.desde > state.minute + 1e-6);
  if (!next) return state.zonePhase === 3 && zoneId !== state.finalZoneId;
  if (next.desde - state.minute > 2) return false;
  return !segurasEm(state.finalZoneId, next.id).includes(zoneId);
}

export function buildContext(
  state: MatchState,
  self: Squad,
  enemy: Squad,
  flags: { caughtRotating?: boolean; caughtLooting?: boolean; zoneId?: ZoneId },
): FightContext {
  const zoneId = flags.zoneId ?? self.zoneId ?? enemy.zoneId;
  if (!zoneId) {
    throw new Error("Confronto sem zona");
  }
  const place = zona(zoneId);
  const myE = combatE(self);
  const thE = combatE(enemy);
  const myN = activeMembers(self).length;
  const thN = activeMembers(enemy).length;
  const recent = state.minute - state.zones[zoneId].lastFightMinute < 2;
  const third = outrosNaZona(state, zoneId, self.id).filter((s) => s.id !== enemy.id).length > 0;
  return {
    eAdvantage: myE - thE,
    moreMembers: myN > thN,
    fewerMembers: myN < thN,
    wounded: avgActiveVit(self) < 5.5 || myN < 3,
    enemyCover: positionS(state, enemy, zoneId),
    info: self.information + (self.utility === "sonda" ? 0.4 : 0),
    arrivedFlank: self.lastRoute === "telhados" || self.lastRoute === "metro",
    dense: place.terreno === "denso",
    open: place.terreno === "aberto",
    semiOpen: place.terreno === "cruzamento",
    recentFight: recent,
    thirdSquad: third,
    zoneUnsafe: !isSafe(state, zoneId),
    zoneAboutToClose: zonaPrestesAFechar(state, zoneId),
    moral: self.moral,
    utilitySonda: self.utility === "sonda",
    caughtRotating: Boolean(flags.caughtRotating),
    caughtLooting: Boolean(flags.caughtLooting),
  };
}

export function podeVer(state: MatchState, other: Squad): boolean {
  if (other.isPlayer) return true;
  if (!isInMatch(other) || other.submerged || other.travel || !other.zoneId) return false;
  const me = player(state);
  if (!me.zoneId) return false;
  if (other.zoneId === me.zoneId) return true;
  const caca = me.contracts.some(
    (c) => c.status === "ativo" && c.kind === "caca" && c.targetSquadId === other.id,
  );
  if (caca) return true;
  if (state.minute < state.visibilityUntil) return true;
  if (me.information >= 8) return true;
  if (me.information >= balance.infoVeVizinhos && distancia(me.zoneId, other.zoneId) === 1) return true;
  return false;
}

export function conheceCarga(squad: Squad): boolean {
  return squad.information >= balance.infoRevelaCarga;
}

export function chanceApanhado(state: MatchState, route: RouteId): number {
  const me = player(state);
  const enemies = inimigosNaZona(state, me);
  if (!enemies.length) return 0;
  let c = 0;
  for (const e of enemies) {
    if (state.minute < e.cooldownUntil) c += 0.08;
    else if (e.temperament === "agressivo") c += balance.bots.apanhadoAgressivo;
    else if (e.temperament === "oportunista") c += balance.bots.apanhadoOportunista;
    else c += balance.bots.apanhadoCauteloso;
  }
  c *= balance.rotas[route].apanhado;
  c *= kitOf(me).apanhado;
  return clamp(c, 0, 0.9);
}

export function chanceEmboscada(state: MatchState): number {
  const me = player(state);
  const hostis = inimigosNaZona(state, me).filter(
    (e) => e.temperament === "agressivo" && state.minute >= e.cooldownUntil,
  );
  if (!hostis.length) return 0;
  return clamp(balance.bots.emboscadaSaque * (0.65 + 0.35 * hostis.length), 0, 0.85);
}

export function rotaPreferida(squad: Squad): RouteId[] {
  if (squad.temperament === "cauteloso") return ["rio", "metro", "telhados"];
  if (squad.temperament === "oportunista") return ["metro", "telhados", "rio"];
  if (squad.temperament === "jogador") {
    return squad.kit === "pesada" ? ["metro", "telhados", "rio"] : ["telhados", "metro", "rio"];
  }
  return ["telhados", "metro", "rio"];
}

export function passoSeguro(from: ZoneId, goal: ZoneId, prefer: RouteId[]) {
  return passoPara(from, goal, prefer);
}

export function haRota(a: ZoneId, b: ZoneId, route: RouteId): boolean {
  return rotasEntre(a, b).includes(route);
}

export function minutosAteFecho(state: MatchState): number | null {
  const next = balance.fases.find((f) => f.desde > state.minute + 1e-6);
  if (!next) return null;
  return next.desde - state.minute;
}
