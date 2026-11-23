/** Gerador determinístico (mulberry32). A semente reproduz a partida. */
export interface Rng {
  state: number;
  next(): number;
  int(n: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  range(min: number, max: number): number;
}

export function makeRng(seed: number): Rng {
  let state = seed >>> 0;
  const rng: Rng = {
    get state() {
      return state;
    },
    set state(value: number) {
      state = value >>> 0;
    },
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n: number) {
      return Math.floor(rng.next() * n);
    },
    pick(items) {
      return items[rng.int(items.length)];
    },
    chance(p: number) {
      return rng.next() < p;
    },
    range(min: number, max: number) {
      return min + rng.next() * (max - min);
    },
  };
  return rng;
}

export function syncRng(rng: Rng, state: number): void {
  rng.state = state;
}
