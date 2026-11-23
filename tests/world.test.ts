import { describe, expect, it } from "vitest";
import { MONUMENTOS, SEGURAS, ZONAS, distancia } from "../src/sim/world";

describe("mapa de Paris", () => {
  it("liga todas as zonas", () => {
    for (const origem of ZONAS) {
      for (const destino of ZONAS) {
        expect(distancia(origem.id, destino.id)).toBeLessThan(8);
      }
    }
  });

  it("encolhe o círculo sem saltar zonas seguras", () => {
    expect(MONUMENTOS).toHaveLength(5);
    for (const id of MONUMENTOS) {
      const fase1 = SEGURAS[id][1];
      const fase2 = SEGURAS[id][2];
      const fase3 = SEGURAS[id][3];
      expect(fase3).toEqual([id]);
      expect(fase1.length).toBeLessThan(ZONAS.length);
      expect(fase2.length).toBeLessThan(fase1.length);
      for (const zona of fase2) expect(fase1).toContain(zona);
      for (const zona of fase3) expect(fase2).toContain(zona);
    }
  });
});
