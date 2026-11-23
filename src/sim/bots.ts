import { rankedPostures } from "./combat";
import {
  activeMembers,
  avgActiveVit,
  combatE,
  inimigosNaZona,
  isSafe,
  passoSeguro,
  rotaPreferida,
} from "./queries";
import type { FightContext, MatchState, PostureId, RouteId, Squad, ZoneId } from "./types";
import { MONUMENTOS, distancia, zona } from "./world";

export type BotOrder =
  | { type: "fight"; targetId: string }
  | { type: "loot" }
  | { type: "move"; to: ZoneId; route: RouteId }
  | { type: "wait" };

export function querLutar(self: Squad, other: Squad, state: MatchState): boolean {
  if (state.minute < self.cooldownUntil) return false;
  if (self.travel || other.travel || other.submerged) return false;
  if (!activeMembers(self).length || !activeMembers(other).length) return false;
  const my = combatE(self);
  const th = combatE(other);
  const cornered = Boolean(self.zoneId && (!isSafe(state, self.zoneId) || state.zonePhase >= 3));
  if (cornered) return true;
  if (self.temperament === "agressivo") return my + 0.6 >= th || state.zonePhase >= 3;
  if (self.temperament === "cauteloso") {
    return my >= th + 1.4 && activeMembers(self).length >= activeMembers(other).length;
  }
  const recent = self.zoneId ? state.minute - state.zones[self.zoneId].lastFightMinute < 1.5 : false;
  return avgActiveVit(other) < 6 || my >= th + 0.6 || recent;
}

export function decideBot(state: MatchState, squad: Squad): BotOrder {
  if (!squad.zoneId) return { type: "wait" };
  const here = inimigosNaZona(state, squad);
  const botsAqui = here.filter((squadHere) => !squadHere.isPlayer && querLutar(squad, squadHere, state));
  const jogadorAqui = here.find((squadHere) => squadHere.isPlayer && querLutar(squad, squadHere, state));
  const alvo = botsAqui[0] ?? (here.filter((squadHere) => !squadHere.isPlayer).length === 0 ? jogadorAqui : undefined);
  if (alvo) return { type: "fight", targetId: alvo.id };

  const prefer = rotaPreferida(squad);
  const unsafe = !isSafe(state, squad.zoneId);
  const late =
    state.finalRevealed && state.zonePhase >= 2 && distancia(squad.zoneId, state.finalZoneId) > 0;
  if (unsafe || late) {
    const step = passoSeguro(squad.zoneId, state.finalZoneId, prefer);
    if (step) return { type: "move", to: step.to, route: step.route };
  }

  const piles = state.zones[squad.zoneId].piles;
  const hungry = squad.reserves < 4 || combatE(squad) < 7.2;
  if (piles > 0 && (hungry || squad.temperament === "cauteloso" || state.zonePhase === 0)) {
    return { type: "loot" };
  }

  if (state.finalRevealed && squad.zoneId !== state.finalZoneId && state.zonePhase >= 1) {
    const step = passoSeguro(squad.zoneId, state.finalZoneId, prefer);
    if (step) return { type: "move", to: step.to, route: step.route };
  }

  const rich = MONUMENTOS.filter((id) => isSafe(state, id) && state.zones[id].piles > 0 && id !== squad.zoneId).sort(
    (a, b) => {
      const rank = (id: ZoneId) => (zona(id).saque === "muito-alto" ? 0 : zona(id).saque === "alto" ? 1 : 2);
      return rank(a) - rank(b) || distancia(squad.zoneId!, a) - distancia(squad.zoneId!, b);
    },
  );
  if (rich.length && squad.temperament !== "cauteloso") {
    const step = passoSeguro(squad.zoneId, rich[0], prefer);
    if (step) return { type: "move", to: step.to, route: step.route };
  }

  if (piles > 0) return { type: "loot" };
  return { type: "wait" };
}

export function posturaBot(squad: Squad, ctx: FightContext, roll: number): PostureId {
  const ranked = rankedPostures(squad.temperament, ctx);
  if (roll < 0.18 && ranked[1]) return ranked[1].posture;
  return ranked[0].posture;
}
