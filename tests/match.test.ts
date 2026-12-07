import { describe, expect, it } from "vitest";
import { playToEnd, simulateMatch } from "../src/sim/autoplay";
import { balance } from "../src/config/balance";
import {
  act,
  chooseTransbordo,
  confirmDrop,
  confirmLoadout,
  createMatch,
  debugAdvance,
  debugDown,
  debugFreezeBots,
  debugTeleport,
  player,
} from "../src/sim/match";
import { activeMembers, isInMatch } from "../src/sim/queries";
import { MONUMENTOS } from "../src/sim/world";

describe("partidas completas", () => {
  it("termina 24 sementes com um vencedor e colocações únicas", () => {
    for (let seed = 1; seed <= 24; seed += 1) {
      const report = simulateMatch(seed);
      expect(report.squads).toBe(1 + balance.equipasBot.length);
      expect(report.placement).toBeGreaterThanOrEqual(1);
      expect(report.placement).toBeLessThanOrEqual(report.squads);
      expect(report.minute).toBeGreaterThan(0);
      expect(report.minute).toBeLessThan(20);
      expect(Number.isFinite(report.points)).toBe(true);
      expect(MONUMENTOS).toContain(report.finalZone);
    }
  });

  it("decide quase todas as partidas no círculo final, dentro do tempo do documento", () => {
    const reports = Array.from({ length: 40 }, (_, index) => simulateMatch(index + 1));
    const byElimination = reports.filter((report) => report.endedBy === "eliminacao").length;
    const avgMinute = reports.reduce((sum, report) => sum + report.minute, 0) / reports.length;
    expect(byElimination).toBeGreaterThanOrEqual(34);
    expect(avgMinute).toBeGreaterThan(10);
    expect(avgMinute).toBeLessThan(15);
  });

  it("não deixa valores inválidos nem colocações repetidas", () => {
    const state = playToEnd(11);
    const places = state.squads.map((squad) => squad.placement);
    expect(new Set(places).size).toBe(state.squads.length);
    expect(places.slice().sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
      state.squads.map((_, index) => index + 1),
    );
    expect(state.squads.filter((squad) => squad.placement === 1)).toHaveLength(1);
    for (const squad of state.squads) {
      expect(Number.isFinite(squad.money)).toBe(true);
      expect(squad.money).toBeGreaterThanOrEqual(0);
      for (const member of squad.members) {
        expect(Number.isFinite(member.vitality)).toBe(true);
        expect(member.vitality).toBeGreaterThanOrEqual(0);
        expect(member.vitality).toBeLessThanOrEqual(10);
      }
    }
  });
});

describe("regras de mesa", () => {
  it("a carga pesada só aceita um contrato", () => {
    const state = createMatch(4);
    confirmLoadout(state, "pesada", "cobertura");
    confirmDrop(state, "louvre");
    debugFreezeBots(state);
    for (const squad of state.squads) {
      if (!squad.isPlayer) debugTeleport(state, squad.id, "margens");
    }
    state.offers = [
      { id: "o-caca", kind: "caca", targetSquadId: "bot-1", expiresAt: 9 },
      { id: "o-recolha", kind: "recolha", expiresAt: 9 },
    ];
    expect(act(state, { type: "aceitar", offerId: "o-caca" })).toBe(true);
    expect(act(state, { type: "aceitar", offerId: "o-recolha" })).toBe(false);
    expect(player(state).contracts.filter((contract) => contract.status === "ativo")).toHaveLength(1);
    expect(state.log.some((entry) => entry.text.includes("slots"))).toBe(true);
  });

  it("só há um Transbordo por membro", () => {
    const state = createMatch(6);
    confirmLoadout(state, "equilibrada", "reserva");
    confirmDrop(state, "louvre");
    debugFreezeBots(state);
    for (const squad of state.squads) {
      if (!squad.isPlayer) debugTeleport(state, squad.id, "arco");
    }
    debugDown(state, "jogador", 2);
    expect(state.phase).toBe("transbordo");
    const line = state.transbordo?.lines.find((item) => !item.closed && item.cost === 0);
    expect(line).toBeTruthy();
    expect(chooseTransbordo(state, line!.id, false)).toBe(true);
    const member = player(state).members[1];
    expect(member.transbordoUsed).toBe(true);
    expect(member.status).toBe("transbordo");
    member.returnAt = state.minute;
    debugAdvance(state, 0.3);
    expect(member.status).toBe("ativo");
    debugDown(state, "jogador", 2);
    expect(player(state).members[1].status).toBe("fora");
    expect(state.transbordoQueue).not.toContain(2);
  });

  it("o atraso do Transbordo não cresce ao longo da partida", () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const entry of playToEnd(seed).log) {
        const match = entry.text.match(/reentra daqui a ([\d,]+) min/);
        if (!match) continue;
        seen += 1;
        expect(Number(match[1].replace(",", "."))).toBeLessThan(4);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("no círculo final já não há Transbordo", () => {
    const state = createMatch(9);
    confirmLoadout(state, "equilibrada", "reserva");
    confirmDrop(state, "louvre");
    debugFreezeBots(state);
    for (const squad of state.squads) {
      if (!squad.isPlayer) debugTeleport(state, squad.id, "arco");
    }
    state.zonePhase = 3;
    debugDown(state, "jogador", 1);
    expect(state.phase).toBe("acao");
    expect(player(state).members[0].status).toBe("fora");
    expect(state.log.at(-1)?.text).toContain("círculo final");
  });

  it("a tempestade gasta vitalidade fora da zona", () => {
    const state = createMatch(8);
    confirmLoadout(state, "ligeira", "sonda");
    confirmDrop(state, "torre-eiffel");
    debugFreezeBots(state);
    for (const squad of state.squads) {
      if (!squad.isPlayer) debugTeleport(state, squad.id, "louvre");
    }
    state.finalZoneId = "sacre-coeur";
    state.minute = 3.85;
    const before = activeMembers(player(state)).reduce((sum, member) => sum + member.vitality, 0);
    debugAdvance(state, 1.2);
    const after = player(state).members.reduce((sum, member) => sum + member.vitality, 0);
    expect(state.zonePhase).toBeGreaterThanOrEqual(1);
    expect(after).toBeLessThan(before);
    expect(isInMatch(player(state))).toBe(true);
  });
});
