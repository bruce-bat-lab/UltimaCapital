import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/source-code-pro/latin-500.css";
import "./style.css";
import { boot, type BootUi } from "./sim/debug";
import {
  act,
  choosePosture,
  chooseTransbordo,
  confirmDrop,
  confirmLoadout,
  continueAfterFight,
  createMatch,
  player,
} from "./sim/match";
import type { ConsumableId, KitId, MatchState, PostureId, RouteId, UtilityId, ZoneId } from "./sim/types";
import { vizinhosDe } from "./sim/world";
import { render } from "./ui/view";

let state: MatchState = createMatch(1);
let ui: BootUi = { kit: null, utility: null, zoneId: null, routeFor: null, priority: false };

let helpOpen = false;

function draw(): void {
  const app = document.querySelector("#app");
  if (!app) return;
  const help = app.querySelector<HTMLDetailsElement>("details.help");
  if (help) helpOpen = help.open;
  const focused = document.activeElement?.closest("[data-act]");
  const focusKey = focused ? `${focused.getAttribute("data-act")}|${focused.getAttribute("data-id") ?? ""}` : null;
  app.replaceChildren(render(state, ui));
  const nextHelp = app.querySelector<HTMLDetailsElement>("details.help");
  if (nextHelp) nextHelp.open = helpOpen;
  if (focusKey) {
    const match = [...app.querySelectorAll<HTMLElement | SVGElement>("[data-act]")].find(
      (node) => `${node.getAttribute("data-act")}|${node.getAttribute("data-id") ?? ""}` === focusKey,
    );
    if (match && !(match instanceof HTMLButtonElement && match.disabled)) match.focus();
  }
}

function fresh(seed: number): void {
  state = createMatch(seed);
  ui = { kit: null, utility: null, zoneId: null, routeFor: null, priority: false };
  const url = new URL(location.href);
  url.searchParams.set("semente", String(seed));
  url.searchParams.delete("cena");
  history.replaceState(null, "", url);
  draw();
}

function onClick(event: Event): void {
  const target = (event.target as Element | null)?.closest("[data-act]");
  if (!(target instanceof HTMLElement || target instanceof SVGElement)) return;
  const action = target.getAttribute("data-act");
  const id = target.getAttribute("data-id");
  if (target instanceof HTMLButtonElement && target.disabled) return;
  if (action === "kit" && id) ui.kit = id as KitId;
  else if (action === "util" && id) ui.utility = id as UtilityId;
  else if (action === "confirm-carga" && ui.kit && ui.utility) confirmLoadout(state, ui.kit, ui.utility);
  else if (action === "zona" && id) onZone(id as ZoneId);
  else if (action === "confirm-queda" && ui.zoneId) {
    confirmDrop(state, ui.zoneId);
    ui.routeFor = null;
  } else if (action === "saquear") act(state, { type: "saquear" });
  else if (action === "aguardar") act(state, { type: "aguardar" });
  else if (action === "confrontar") act(state, { type: "confrontar" });
  else if (action === "usar" && id) act(state, { type: "usar", item: id as ConsumableId });
  else if (action === "aceitar" && id) act(state, { type: "aceitar", offerId: id });
  else if (action === "abandonar" && id) act(state, { type: "abandonar", contractId: id });
  else if (action === "viajar") {
    const to = target.getAttribute("data-to");
    const route = target.getAttribute("data-route");
    if (to && route) {
      act(state, { type: "rodar", to: to as ZoneId, route: route as RouteId });
      ui.routeFor = null;
    }
  } else if (action === "postura" && id) choosePosture(state, id as PostureId);
  else if (action === "continuar") continueAfterFight(state);
  else if (action === "prioridade") ui.priority = !ui.priority;
  else if (action === "linha" && id) {
    chooseTransbordo(state, id, ui.priority);
    ui.priority = false;
  } else if (action === "nova") fresh(Math.floor(Math.random() * 900000) + 1);
  else if (action === "repetir") fresh(state.seed);
  else return;
  draw();
}

function onZone(id: ZoneId): void {
  if (state.phase === "queda") {
    ui.zoneId = id;
    return;
  }
  if (state.phase !== "acao") return;
  const here = player(state).zoneId;
  if (!here || id === here) {
    ui.routeFor = null;
    return;
  }
  if (vizinhosDe(here).some((link) => link.id === id)) ui.routeFor = ui.routeFor === id ? null : id;
}

function onKey(event: KeyboardEvent): void {
  const target = event.target;
  if ((event.key === "Enter" || event.key === " ") && target instanceof SVGElement && target.hasAttribute("data-act")) {
    event.preventDefault();
    onClick(event);
    return;
  }
  if (event.key === "Escape" && ui.routeFor) {
    ui.routeFor = null;
    draw();
    return;
  }
  if (state.phase !== "confronto" || event.altKey || event.ctrlKey || event.metaKey) return;
  const map: Record<string, PostureId> = { "1": "empurrar", "2": "flanquear", "3": "esperar", "4": "recuar" };
  const posture = map[event.key];
  if (!posture) return;
  choosePosture(state, posture);
  draw();
}

const booted = boot(location.search);
state = booted.state;
ui = booted.ui;
document.querySelector("#app")?.addEventListener("click", onClick);
document.addEventListener("keydown", onKey);
draw();
