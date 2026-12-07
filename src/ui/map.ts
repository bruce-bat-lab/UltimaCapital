import type { MatchState, ZoneId } from "../sim/types";
import { isSafe, podeVer } from "../sim/queries";
import { MAPA, METRO, RIO, RIO_RAMO, RUAS, ZONAS, vizinhosDe, zona } from "../sim/world";

const SVG = "http://www.w3.org/2000/svg";
const base = import.meta.env.BASE_URL;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export interface MapUi {
  zoneId: ZoneId | null;
  routeFor: ZoneId | null;
  interactive: boolean;
}

export function drawMap(state: MatchState, ui: MapUi): SVGSVGElement {
  const svg = el("svg", {
    viewBox: `0 0 ${MAPA.w} ${MAPA.h}`,
    class: "board",
    role: "img",
    "aria-label": "Mapa tático de Paris",
  });
  const defs = el("defs", {});
  const pattern = el("pattern", { id: "hatch", width: "8", height: "8", patternUnits: "userSpaceOnUse" });
  pattern.append(el("path", { d: "M0 8 L8 0", stroke: "#B85C38", "stroke-width": "1.1" }));
  defs.append(pattern);
  svg.append(defs);

  const me = state.squads.find((squad) => squad.isPlayer);
  const here = me?.zoneId ?? null;
  const neighbors = new Set(
    here ? ZONAS.map((z) => z.id).filter((id) => id !== here && state.phase === "acao" && isNeighbor(here, id)) : [],
  );

  for (const place of ZONAS) {
    const unsafe = state.phase !== "carga" && state.phase !== "queda" && !isSafe(state, place.id);
    const path = el("path", {
      d: place.path,
      class: [
        "zone",
        place.tipo === "quente" ? "is-hot" : "is-calm",
        unsafe ? "is-unsafe" : "",
        ui.zoneId === place.id || here === place.id ? "is-here" : "",
        ui.routeFor === place.id ? "is-route" : "",
        neighbors.has(place.id) ? "is-neighbor" : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    if (ui.interactive) {
      path.setAttribute("data-act", "zona");
      path.setAttribute("data-id", place.id);
      path.setAttribute("tabindex", "0");
      path.setAttribute("role", "button");
    }
    if (ui.interactive) path.setAttribute("aria-label", place.nome);
    const title = el("title", {});
    title.textContent = `${place.nome}. ${place.tipo === "quente" ? "Zona quente" : "Bairro calmo"}.${unsafe ? " Fora da zona." : ""}`;
    path.append(title);
    svg.append(path);
    if (unsafe) {
      const hatch = el("path", { d: place.path, class: "zone-hatch" });
      hatch.setAttribute("pointer-events", "none");
      svg.append(hatch);
    }
  }

  const river = el("path", { d: RIO, class: "river" });
  river.setAttribute("pointer-events", "none");
  svg.append(river);
  const branch = el("path", { d: RIO_RAMO, class: "river river-branch" });
  branch.setAttribute("pointer-events", "none");
  svg.append(branch);

  for (const street of RUAS) {
    const line = el("path", { d: street, class: "street" });
    line.setAttribute("pointer-events", "none");
    svg.append(line);
  }
  for (const metro of METRO) {
    const line = el("path", { d: metro, class: "metro" });
    line.setAttribute("pointer-events", "none");
    svg.append(line);
  }

  if (state.finalRevealed || state.zonePhase > 0) {
    const ring = ringGeometry(state);
    const outer = el("circle", {
      cx: String(ring.cx),
      cy: String(ring.cy),
      r: String(ring.r),
      class: "zone-ring",
    });
    outer.setAttribute("pointer-events", "none");
    svg.append(outer);
    const inner = el("circle", {
      cx: String(ring.cx),
      cy: String(ring.cy),
      r: String(Math.max(18, ring.r - 18)),
      class: "zone-ring-inner",
    });
    inner.setAttribute("pointer-events", "none");
    svg.append(inner);
  }

  if (here && ui.routeFor && state.phase === "acao") {
    const from = zona(here).anchor;
    const to = zona(ui.routeFor).anchor;
    const preview = el("line", {
      x1: String(from.x),
      y1: String(from.y),
      x2: String(to.x),
      y2: String(to.y),
      class: "route-preview",
    });
    preview.setAttribute("pointer-events", "none");
    svg.append(preview);
    const end = el("circle", { cx: String(to.x), cy: String(to.y), r: "6", class: "route-preview-end" });
    end.setAttribute("pointer-events", "none");
    svg.append(end);
  }

  for (const place of ZONAS) {
    const group = el("g", { class: "poi", transform: `translate(${place.anchor.x} ${place.anchor.y})` });
    group.setAttribute("pointer-events", "none");
    if (place.icon) {
      group.append(el("circle", { cx: "0", cy: "-18", r: "18", class: "poi-plate" }));
      const image = el("image", {
        href: `${base}icons/${place.icon}`,
        x: "-16",
        y: "-34",
        width: "32",
        height: "32",
      });
      image.setAttribute("href", `${base}icons/${place.icon}`);
      group.append(image);
    }
    const label = el("text", {
      x: "0",
      y: place.icon ? "16" : "4",
      class: "map-label",
      "text-anchor": "middle",
    });
    label.textContent = place.nome;
    group.append(label);
    svg.append(group);
  }

  if (state.phase !== "carga" && state.phase !== "queda") {
    const visible = state.squads.filter((squad) => !squad.isPlayer && podeVer(state, squad) && squad.zoneId);
    const byZone = new Map<ZoneId, typeof visible>();
    for (const squad of visible) {
      const list = byZone.get(squad.zoneId!) ?? [];
      list.push(squad);
      byZone.set(squad.zoneId!, list);
    }
    for (const [zoneId, squads] of byZone) {
      const place = zona(zoneId);
      squads.forEach((squad, index) => {
        const spread = (index - (squads.length - 1) / 2) * 16;
        const marker = el("image", {
          href: `${base}icons/marker-enemy.svg`,
          x: String(place.anchor.x + spread - 11),
          y: String(place.anchor.y - 58),
          width: "22",
          height: "22",
          class: "marker",
        });
        marker.setAttribute("href", `${base}icons/marker-enemy.svg`);
        const title = el("title", {});
        title.textContent = squad.name;
        marker.append(title);
        svg.append(marker);
      });
    }
    if (here) {
      const place = zona(here);
      const marker = el("image", {
        href: `${base}icons/marker-squad.svg`,
        x: String(place.anchor.x - 14),
        y: String(place.anchor.y + 22),
        width: "28",
        height: "28",
        class: "marker marker-you",
      });
      marker.setAttribute("href", `${base}icons/marker-squad.svg`);
      const title = el("title", {});
      title.textContent = "A tua equipa";
      marker.append(title);
      svg.append(marker);
    }
  }

  const compass = el("g", { transform: "translate(948 575)", class: "compass" });
  compass.setAttribute("pointer-events", "none");
  compass.append(el("path", { d: "M0 -16 L4 4 L0 1 L-4 4 Z", class: "compass-n" }));
  compass.append(el("path", { d: "M0 16 L4 -4 L0 -1 L-4 -4 Z", class: "compass-s" }));
  const north = el("text", { x: "0", y: "-20", class: "compass-label", "text-anchor": "middle" });
  north.textContent = "N";
  compass.append(north);
  svg.append(compass);
  return svg;
}

function isNeighbor(from: ZoneId, to: ZoneId): boolean {
  return vizinhosDe(from).some((link) => link.id === to);
}

function ringGeometry(state: MatchState): { cx: number; cy: number; r: number } {
  const safe = ZONAS.filter((place) => isSafe(state, place.id));
  const pool = safe.length ? safe : [zona(state.finalZoneId)];
  const cx = pool.reduce((sum, place) => sum + place.anchor.x, 0) / pool.length;
  const cy = pool.reduce((sum, place) => sum + place.anchor.y, 0) / pool.length;
  let r = 36;
  for (const place of pool) {
    r = Math.max(r, Math.hypot(place.anchor.x - cx, place.anchor.y - cy));
  }
  return { cx, cy, r: r + (state.zonePhase >= 3 ? 42 : 70) };
}
