import { balance } from "../config/balance";
import type { Band, FightContext, PostureId, SideScore, Squad } from "./types";
import { clamp } from "./util";
import { combatE, positionS, teamM } from "./queries";
import type { MatchState, ZoneId } from "./types";

export function postureScore(posture: PostureId, ctx: FightContext): number {
  let a = 0;
  if (posture === "empurrar") {
    a = 4.2;
    if (ctx.eAdvantage >= 1.2) a += 2.6;
    if (ctx.eAdvantage <= -1.2) a -= 2.4;
    if (ctx.moreMembers) a += 1.4;
    if (ctx.fewerMembers) a -= 2;
    if (ctx.wounded) a -= 2;
    if (ctx.enemyCover >= 7) a -= 2;
    if (ctx.caughtRotating || ctx.caughtLooting) a -= 1.5;
    if (ctx.open) a += 0.3;
  } else if (posture === "flanquear") {
    a = 3.1;
    if (ctx.info >= 2) a += 1.8;
    if (ctx.arrivedFlank) a += 2.4;
    if (ctx.info >= 2 && ctx.arrivedFlank) a += 1.3;
    if (ctx.dense) a += 1.6;
    if (ctx.utilitySonda) a += 0.6;
    if (ctx.open) a -= 4;
    if (ctx.semiOpen) a -= 1.4;
    if (ctx.info < 2) a -= 1.3;
    if (ctx.caughtRotating) a -= 0.6;
  } else if (posture === "esperar") {
    a = 3.4;
    if (ctx.recentFight) a += 4;
    if (ctx.thirdSquad) a += 1.6;
    if (ctx.zoneUnsafe || ctx.zoneAboutToClose) a -= 3.6;
    if (!ctx.recentFight && !ctx.thirdSquad) a -= 1.6;
    if (ctx.caughtRotating) a -= 1.2;
  } else {
    a = 4;
    if (ctx.eAdvantage < -1) a += 2.1;
    if (ctx.wounded) a += 1.8;
    if (ctx.thirdSquad) a += 2;
    if (ctx.zoneUnsafe || ctx.zoneAboutToClose) a += 1.1;
    if (ctx.moral < balance.confronto.limiarMoral) a -= 1.6;
    if (ctx.caughtRotating) a += 0.8;
    if (ctx.eAdvantage > 1.5 && !ctx.wounded && !ctx.thirdSquad) a -= 1.4;
  }
  return clamp(a, 0, 10);
}

export interface PostureRead {
  notes: string[];
  leitura: "boa" | "fraca" | "incerta";
}

export function readPosture(posture: PostureId, ctx: FightContext, enemyKnown: boolean): PostureRead {
  const notes: string[] = [];
  const shown: FightContext = { ...ctx };
  let uncertain = false;

  if (posture === "empurrar") {
    if (ctx.wounded) notes.push("A equipa está ferida.");
    if (ctx.moreMembers) notes.push("Tens mais gente de pé.");
    if (ctx.fewerMembers) notes.push("Estás em menor número.");
    if (ctx.enemyCover >= 7) notes.push("O sítio dá-lhes cobertura.");
    if (ctx.open) notes.push("Terreno aberto: empurrar não te esconde.");
    if (!enemyKnown) {
      shown.eAdvantage = 0;
      uncertain = true;
      notes.push("Não lês a carga deles.");
    } else if (ctx.eAdvantage >= 1.2) notes.push("A tua carga leva a melhor.");
    else if (ctx.eAdvantage <= -1.2) notes.push("A carga deles é mais forte.");
  } else if (posture === "flanquear") {
    if (ctx.open) notes.push("Terreno aberto: flanquear rende pouco.");
    else if (ctx.dense) notes.push("Zona densa, boa para flanquear.");
    if (ctx.arrivedFlank && ctx.info >= 2) notes.push("Chegaste de flanco, com leitura.");
    else if (ctx.arrivedFlank) notes.push("Chegaste por telhados ou metro.");
    if (ctx.info < 2 && !ctx.utilitySonda) notes.push("Pouca informação sobre o sítio.");
    if (ctx.utilitySonda) notes.push("A sonda ajuda a leitura.");
  } else if (posture === "esperar") {
    if (ctx.recentFight) notes.push("Houve confronto aqui. Entras a seguir.");
    if (ctx.thirdSquad) notes.push("Há uma terceira equipa no sítio.");
    if (ctx.zoneUnsafe || ctx.zoneAboutToClose) notes.push("A zona fecha sobre ti.");
    if (!ctx.recentFight && !ctx.thirdSquad) notes.push("Ninguém se está a bater por perto.");
  } else {
    if (ctx.wounded) notes.push("Feridos: recuar poupa a equipa.");
    if (ctx.thirdSquad) notes.push("Uma terceira equipa complica o sítio.");
    if (ctx.zoneUnsafe || ctx.zoneAboutToClose) notes.push("Ficar é ficar fora da zona.");
    if (!enemyKnown) {
      shown.eAdvantage = 0;
      uncertain = true;
      notes.push("Não lês se eles aguentam o choque.");
    } else if (ctx.eAdvantage < -1) notes.push("Vais a perder em carga.");
    else if (ctx.eAdvantage > 1.5) notes.push("A carga dava para ficar.");
    if (ctx.moral < balance.confronto.limiarMoral) notes.push("A moral baixa estraga o recuo.");
  }

  if (ctx.caughtRotating) notes.push("Apanharam-te a rodar.");
  if (ctx.caughtLooting) notes.push("O contacto apanhou-te a saquear.");

  const score = postureScore(posture, shown);
  let leitura: PostureRead["leitura"] = score >= 6.4 ? "boa" : score < 4.2 ? "fraca" : "incerta";
  if (uncertain && leitura === "boa") leitura = "incerta";
  return { notes: notes.slice(0, 3), leitura };
}

export function powerOf(e: number, s: number, a: number, m: number, r: number): number {
  const f = balance.formula;
  return f.e * e + f.s * s + f.a * a + f.m * m + f.r * r;
}

export function bandOf(delta: number): Band {
  if (delta >= balance.limiares.clara) return "clara";
  if (delta >= balance.limiares.cara) return "cara";
  if (delta > -balance.limiares.cara) return "confusa";
  if (delta > -balance.limiares.clara) return "recuo";
  return "queda";
}

export function scoreSide(
  state: MatchState,
  squad: Squad,
  posture: PostureId,
  ctx: FightContext,
  zoneId: ZoneId,
  r: number,
): SideScore {
  const e = combatE(squad);
  const s = positionS(state, squad, zoneId);
  const a = postureScore(posture, ctx);
  const m = teamM(squad);
  return { posture, e, s, a, m, r, p: powerOf(e, s, a, m, r) };
}

export function biasFor(temperament: Squad["temperament"], posture: PostureId): number {
  if (temperament === "agressivo" && posture === "empurrar") return 1.4;
  if (temperament === "cauteloso" && (posture === "esperar" || posture === "recuar")) return 1.3;
  if (temperament === "oportunista" && posture === "flanquear") return 1.4;
  return 0;
}

const POSTURAS: PostureId[] = ["empurrar", "flanquear", "esperar", "recuar"];

export function rankedPostures(
  temperament: Squad["temperament"],
  ctx: FightContext,
): { posture: PostureId; score: number }[] {
  return POSTURAS.map((p) => ({
    posture: p,
    score: postureScore(p, ctx) + biasFor(temperament, p),
  })).sort((a, b) => b.score - a.score);
}
