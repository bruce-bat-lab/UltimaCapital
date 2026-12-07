import type { EndSummary } from "../sim/types";

const KEY = "ultima-capital:recorde";
const seen = new WeakMap<EndSummary, { best: number | null; isNew: boolean }>();

function read(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Grava a pontuação uma só vez por partida e devolve o recorde anterior. */
export function recorde(summary: EndSummary): { best: number | null; isNew: boolean } {
  const cached = seen.get(summary);
  if (cached) return cached;
  const best = read();
  const isNew = best == null || summary.points > best;
  if (isNew) {
    try {
      localStorage.setItem(KEY, String(summary.points));
    } catch {
      // Sem armazenamento local, o recorde só não fica guardado.
    }
  }
  const result = { best, isNew };
  seen.set(summary, result);
  return result;
}
