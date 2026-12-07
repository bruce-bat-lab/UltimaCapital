import { simulateMatch } from "../src/sim/autoplay";
import type { KitId } from "../src/sim/types";

declare const process: { argv: string[] };
const seeds = Number(process.argv[2]) || 150;
const reports = [];
for (let seed = 1; seed <= seeds; seed += 1) reports.push(simulateMatch(seed));

const avg = (nums: number[]) => nums.reduce((a, b) => a + b, 0) / nums.length;
const kits: KitId[] = ["ligeira", "equilibrada", "pesada"];
const lines = [
  `${seeds} partidas terminaram.`,
  `Duração média: ${avg(reports.map((r) => r.minute)).toFixed(1)} min`,
  `Acabaram por eliminação: ${reports.filter((r) => r.endedBy === "eliminacao").length}/${seeds}`,
  `Colocação média: ${avg(reports.map((r) => r.placement)).toFixed(2)}`,
  `Vitórias: ${reports.filter((r) => r.placement === 1).length}/${seeds}`,
  `Confrontos médios: ${avg(reports.map((r) => r.fights)).toFixed(1)}`,
  `Contratos médios: ${avg(reports.map((r) => r.contracts)).toFixed(1)}`,
  `Transbordos médios: ${avg(reports.map((r) => r.transbordos)).toFixed(2)}`,
];
for (const kit of kits) {
  const group = reports.filter((r) => r.kit === kit);
  const wins = group.filter((r) => r.placement === 1).length;
  lines.push(
    `${kit}: ${group.length} partidas, ${wins} vitórias, colocação média ${avg(group.map((r) => r.placement)).toFixed(2)}`,
  );
}
console.log(lines.join("\n"));
