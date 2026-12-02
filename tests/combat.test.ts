import { describe, expect, it } from "vitest";
import { balance } from "../src/config/balance";
import { bandOf, powerOf } from "../src/sim/combat";
import { tempoRota } from "../src/sim/queries";

describe("fórmula de confronto", () => {
  it("usa os pesos do documento de design", () => {
    const pesos = balance.formula;
    expect(pesos.e + pesos.s + pesos.a + pesos.m + pesos.r).toBeCloseTo(1);
    expect(powerOf(8, 5, 6, 7, 5)).toBeCloseTo(0.3 * 8 + 0.25 * 5 + 0.25 * 6 + 0.1 * 7 + 0.1 * 5);
  });

  it("parte o Δ nos limiares do documento", () => {
    expect(bandOf(3)).toBe("clara");
    expect(bandOf(4.2)).toBe("clara");
    expect(bandOf(2.99)).toBe("cara");
    expect(bandOf(1)).toBe("cara");
    expect(bandOf(0.99)).toBe("confusa");
    expect(bandOf(0)).toBe("confusa");
    expect(bandOf(-0.99)).toBe("confusa");
    expect(bandOf(-1)).toBe("recuo");
    expect(bandOf(-2.5)).toBe("recuo");
    expect(bandOf(-3)).toBe("queda");
    expect(bandOf(-5)).toBe("queda");
  });
});

describe("cargas", () => {
  it("segue a tabela do protótipo: peso, E e slots", () => {
    expect(balance.linhas.ligeira).toMatchObject({ peso: 3, eInicial: 4, slots: 3 });
    expect(balance.linhas.equilibrada).toMatchObject({ peso: 6, eInicial: 6, slots: 2 });
    expect(balance.linhas.pesada).toMatchObject({ peso: 9, eInicial: 8, slots: 1 });
  });

  it("atrasa a rotação quando a carga é mais pesada", () => {
    expect(tempoRota("pesada", "rio")).toBeGreaterThan(tempoRota("equilibrada", "rio"));
    expect(tempoRota("equilibrada", "telhados")).toBeGreaterThan(tempoRota("ligeira", "telhados"));
    expect(tempoRota("ligeira", "metro")).toBeLessThan(tempoRota("pesada", "metro"));
  });
});
