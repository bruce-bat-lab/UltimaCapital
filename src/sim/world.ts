import type { LootTier, RouteId, Terrain, ZoneId, ZonePhase } from "./types";

/**
 * Paris esquemático do protótipo.
 * Geometria original, desenhada à mão para o tabuleiro — não vem do OpenStreetMap.
 * Os nomes dos sítios são reais; os pictogramas não são plantas de edifícios.
 */

export interface ZoneDef {
  id: ZoneId;
  nome: string;
  tipo: "quente" | "calmo";
  saque: LootTier;
  risco: string;
  nota: string;
  monumento: boolean;
  terreno: Terrain;
  /** Base de posição (S) num confronto neste sítio. */
  cobertura: number;
  icon: string | null;
  /** Centro do rótulo, no viewBox do mapa. */
  anchor: { x: number; y: number };
  path: string;
}

export const MAPA = { w: 1000, h: 640 };

export const ZONAS: ZoneDef[] = [
  {
    id: "arco",
    nome: "Arco do Triunfo",
    tipo: "quente",
    saque: "alto",
    risco: "Alto",
    nota: "Cruzamento largo. Nó de rotação para norte e para o centro.",
    monumento: true,
    terreno: "cruzamento",
    cobertura: 5,
    icon: "icon-arco-do-triunfo.svg",
    anchor: { x: 250, y: 112 },
    path: "M100 110 C 100 51 198 40 258 40 C 333 40 400 72 400 114 C 400 159 288 180 228 180 C 145 180 100 142 100 110 Z",
  },
  {
    id: "montmartre",
    nome: "Montmartre",
    tipo: "calmo",
    saque: "medio",
    risco: "Baixo-médio",
    nota: "Ruas à volta do morro. Saque mais fraco e saída curta para o alto.",
    monumento: false,
    terreno: "denso",
    cobertura: 6.2,
    icon: null,
    anchor: { x: 560, y: 102 },
    path: "M465 100 C 465 51 527 42 565 42 C 612 42 655 68 655 103 C 655 141 584 158 546 158 C 494 158 465 126 465 100 Z",
  },
  {
    id: "sacre-coeur",
    nome: "Sacré-Cœur",
    tipo: "quente",
    saque: "alto",
    risco: "Médio-alto",
    nota: "Ponto alto. Quem aqui chega tarde lê a rotação dos outros.",
    monumento: true,
    terreno: "altura",
    cobertura: 8,
    icon: "icon-sacre-coeur.svg",
    anchor: { x: 820, y: 118 },
    path: "M700 118 C 700 60 778 50 826 50 C 886 50 940 81 940 121 C 940 166 850 186 802 186 C 736 186 700 149 700 118 Z",
  },
  {
    id: "torre-eiffel",
    nome: "Torre Eiffel",
    tipo: "quente",
    saque: "muito-alto",
    risco: "Muito alto",
    nota: "Esplanada aberta, difícil de defender. Candidata a círculo final.",
    monumento: true,
    terreno: "aberto",
    cobertura: 3.1,
    icon: "icon-torre-eiffel.svg",
    anchor: { x: 145, y: 278 },
    path: "M30 280 C 30 214 102 202 146 202 C 201 202 250 237 250 284 C 250 335 168 358 124 358 C 63 358 30 315 30 280 Z",
  },
  {
    id: "louvre",
    nome: "Louvre",
    tipo: "quente",
    saque: "muito-alto",
    risco: "Alto",
    nota: "Alas densas. Bom sítio para flanquear.",
    monumento: true,
    terreno: "denso",
    cobertura: 7,
    icon: "icon-louvre.svg",
    anchor: { x: 390, y: 274 },
    path: "M270 275 C 270 209 348 197 396 197 C 456 197 510 232 510 279 C 510 330 420 353 372 353 C 306 353 270 310 270 275 Z",
  },
  {
    id: "notre-dame",
    nome: "Notre-Dame",
    tipo: "quente",
    saque: "alto",
    risco: "Alto",
    nota: "Ilha no rio. Liga a água, as margens e o metro.",
    monumento: true,
    terreno: "ilha",
    cobertura: 6.2,
    icon: "icon-notre-dame.svg",
    anchor: { x: 680, y: 288 },
    path: "M550 290 C 550 222 635 210 687 210 C 752 210 810 246 810 294 C 810 346 713 370 661 370 C 589 370 550 326 550 290 Z",
  },
  {
    id: "margens",
    nome: "Margens do Sena",
    tipo: "calmo",
    saque: "medio",
    risco: "Baixo",
    nota: "Rota de rio: mais lenta, mais segura, com cobertura baixa.",
    monumento: false,
    terreno: "rio",
    cobertura: 5.2,
    icon: null,
    anchor: { x: 230, y: 518 },
    path: "M60 520 C 60 459 171 448 239 448 C 324 448 400 480 400 524 C 400 570 273 592 205 592 C 111 592 60 552 60 520 Z",
  },
  {
    id: "latin",
    nome: "Quartier Latin",
    tipo: "calmo",
    saque: "medio",
    risco: "Baixo",
    nota: "Bairro denso. Dá para esperar e sair para Notre-Dame.",
    monumento: false,
    terreno: "denso",
    cobertura: 6.8,
    icon: null,
    anchor: { x: 690, y: 522 },
    path: "M510 525 C 510 466 627 455 699 455 C 789 455 870 487 870 529 C 870 574 735 595 663 595 C 564 595 510 557 510 525 Z",
  },
];

export const MONUMENTOS: ZoneId[] = ZONAS.filter((z) => z.monumento).map((z) => z.id);

/** Ligações e rotas. O peso da carga torna as três mais lentas. */
export const ARESTAS: { a: ZoneId; b: ZoneId; routes: RouteId[] }[] = [
  { a: "torre-eiffel", b: "margens", routes: ["rio", "telhados"] },
  { a: "torre-eiffel", b: "arco", routes: ["telhados", "metro"] },
  { a: "margens", b: "louvre", routes: ["rio", "telhados", "metro"] },
  { a: "margens", b: "notre-dame", routes: ["rio", "metro"] },
  { a: "arco", b: "louvre", routes: ["telhados", "metro"] },
  { a: "arco", b: "montmartre", routes: ["telhados", "metro"] },
  { a: "arco", b: "sacre-coeur", routes: ["metro", "telhados"] },
  { a: "louvre", b: "notre-dame", routes: ["rio", "telhados", "metro"] },
  { a: "notre-dame", b: "latin", routes: ["rio", "telhados", "metro"] },
  { a: "louvre", b: "latin", routes: ["telhados", "metro"] },
  { a: "montmartre", b: "sacre-coeur", routes: ["telhados", "metro"] },
];

/**
 * Zonas ainda seguras em cada fase, por monumento final.
 * A fase 0 deixa o mapa inteiro aberto e não está nesta tabela.
 * Cada fase cabe na anterior: o círculo só encolhe.
 */
export const SEGURAS: Record<ZoneId, Record<Exclude<ZonePhase, 0>, ZoneId[]>> = {
  "torre-eiffel": {
    1: ["torre-eiffel", "arco", "louvre", "margens", "notre-dame", "montmartre"],
    2: ["torre-eiffel", "arco", "margens"],
    3: ["torre-eiffel"],
  },
  louvre: {
    1: ["louvre", "arco", "torre-eiffel", "margens", "notre-dame", "latin"],
    2: ["louvre", "arco", "notre-dame", "margens"],
    3: ["louvre"],
  },
  arco: {
    1: ["arco", "torre-eiffel", "louvre", "montmartre", "sacre-coeur", "margens"],
    2: ["arco", "torre-eiffel", "louvre", "montmartre"],
    3: ["arco"],
  },
  "notre-dame": {
    1: ["notre-dame", "louvre", "latin", "margens", "arco", "torre-eiffel"],
    2: ["notre-dame", "louvre", "latin", "margens"],
    3: ["notre-dame"],
  },
  "sacre-coeur": {
    1: ["sacre-coeur", "montmartre", "arco", "louvre", "notre-dame"],
    2: ["sacre-coeur", "montmartre", "arco"],
    3: ["sacre-coeur"],
  },
  montmartre: { 1: [], 2: [], 3: [] },
  margens: { 1: [], 2: [], 3: [] },
  latin: { 1: [], 2: [], 3: [] },
};

export const RIO =
  "M-20 400 C 120 378, 240 424, 380 396 C 500 372, 600 430, 740 400 C 860 376, 940 418, 1040 392";

export const RIO_RAMO = "M700 408 C 760 470, 820 500, 880 560";

export const METRO = [
  "M145 278 C 250 250, 330 250, 390 274 C 500 300, 590 270, 680 288 C 760 250, 800 180, 820 130",
  "M250 112 C 400 150, 500 90, 650 110 C 740 122, 790 120, 820 118",
  "M145 330 C 230 470, 300 500, 400 500 C 520 500, 600 530, 760 522",
];

export const RUAS = [
  "M250 180 C 250 200, 200 210, 145 210",
  "M400 140 C 450 150, 500 130, 560 120",
  "M655 110 C 680 100, 690 110, 700 118",
  "M250 300 C 300 330, 340 340, 390 340",
  "M510 290 C 530 300, 540 290, 550 290",
  "M230 400 C 300 430, 360 450, 400 470",
  "M680 370 C 680 420, 690 450, 690 470",
];

const zonaPorId = new Map(ZONAS.map((z) => [z.id, z]));

export function zona(id: ZoneId): ZoneDef {
  const found = zonaPorId.get(id);
  if (!found) throw new Error(`Zona desconhecida: ${id}`);
  return found;
}

export interface Vizinho {
  id: ZoneId;
  routes: RouteId[];
}

const vizinhos = new Map<ZoneId, Vizinho[]>();
for (const z of ZONAS) vizinhos.set(z.id, []);
for (const e of ARESTAS) {
  vizinhos.get(e.a)!.push({ id: e.b, routes: e.routes });
  vizinhos.get(e.b)!.push({ id: e.a, routes: e.routes });
}

export function vizinhosDe(id: ZoneId): Vizinho[] {
  return vizinhos.get(id) ?? [];
}

export function rotasEntre(a: ZoneId, b: ZoneId): RouteId[] {
  return vizinhosDe(a).find((v) => v.id === b)?.routes ?? [];
}

function bfs(origem: ZoneId): Record<ZoneId, number> {
  const dist = {} as Record<ZoneId, number>;
  for (const z of ZONAS) dist[z.id] = Infinity;
  dist[origem] = 0;
  const fila: ZoneId[] = [origem];
  while (fila.length) {
    const atual = fila.shift()!;
    for (const v of vizinhosDe(atual)) {
      if (dist[v.id] > dist[atual] + 1) {
        dist[v.id] = dist[atual] + 1;
        fila.push(v.id);
      }
    }
  }
  return dist;
}

export const DISTANCIA: Record<ZoneId, Record<ZoneId, number>> = Object.fromEntries(
  ZONAS.map((z) => [z.id, bfs(z.id)]),
) as Record<ZoneId, Record<ZoneId, number>>;

export function distancia(a: ZoneId, b: ZoneId): number {
  return DISTANCIA[a][b];
}

export function passoPara(
  from: ZoneId,
  goal: ZoneId,
  prefer: RouteId[],
): { to: ZoneId; route: RouteId } | null {
  if (from === goal) return null;
  const base = distancia(from, goal);
  const opcoes = vizinhosDe(from).filter((v) => distancia(v.id, goal) < base);
  if (!opcoes.length) return null;
  opcoes.sort((a, b) => distancia(a.id, goal) - distancia(b.id, goal));
  const melhorDist = distancia(opcoes[0].id, goal);
  const melhores = opcoes.filter((o) => distancia(o.id, goal) === melhorDist);
  const escolhido =
    melhores.find((o) => prefer.some((r) => o.routes.includes(r))) ?? melhores[0];
  const route = prefer.find((r) => escolhido.routes.includes(r)) ?? escolhido.routes[0];
  return { to: escolhido.id, route };
}
