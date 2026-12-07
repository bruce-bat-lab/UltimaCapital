import { balance } from "../config/balance";
import { readPosture } from "../sim/combat";
import type { BootUi } from "../sim/debug";
import {
  activeMembers,
  buildContext,
  chanceApanhado,
  chanceEmboscada,
  combatE,
  conheceCarga,
  inimigosNaZona,
  isSafe,
  kitOf,
  minutosAteFecho,
  nomeFase,
  player,
  slotsLivres,
  tempoRota,
} from "../sim/queries";
import type { Contract, KitId, MatchState, PostureId, SideScore, Squad, TransbordoLine, UtilityId } from "../sim/types";
import { rotasEntre, ZONAS, zona } from "../sim/world";
import { h, html } from "./dom";
import { comSinal, creditos, dec, minutos, ordinal, relogio } from "./format";
import { glyph } from "./glyphs";
import { drawMap } from "./map";
import { recorde } from "./record";

const POSTURAS: PostureId[] = ["empurrar", "flanquear", "esperar", "recuar"];

export function render(state: MatchState, ui: BootUi): HTMLElement {
  document.title = titulo(state);
  if (state.phase === "carga") return briefing(state, ui);
  if (state.phase === "queda") return queda(state, ui);
  if (state.phase === "fim" && state.summary) return fim(state);
  return mesa(state, ui);
}

function titulo(state: MatchState): string {
  if (state.phase === "carga") return "Última Capital — Carga";
  if (state.phase === "queda") return "Última Capital — Queda";
  if (state.phase === "fim") return "Última Capital — Fim";
  if (state.phase === "confronto") return "Última Capital — Contacto";
  if (state.phase === "transbordo") return "Última Capital — Transbordo";
  return "Última Capital";
}

function topbar(state: MatchState, center: string): HTMLElement {
  return h(
    "header",
    { class: "topbar" },
    h("div", { class: "brand" }, h("p", { class: "brand-name" }, "Última Capital"), h("p", { class: "brand-sub" }, "Paris")),
    h("p", { class: "top-center" }, center),
    h(
      "div",
      { class: "top-meta" },
      h("span", { class: "num clock" }, state.phase === "carga" || state.phase === "queda" ? "00:00" : relogio(state.minute)),
      h("span", { class: "turn" }, state.turn > 0 ? `Turno ${state.turn}` : "Briefing"),
    ),
  );
}

function rotuloRotacao(kit: KitId): string {
  const value = balance.linhas[kit].rotacao;
  if (value < 0.9) return "rápida";
  if (value > 1.2) return "lenta";
  return "normal";
}

function briefing(state: MatchState, ui: BootUi): HTMLElement {
  const chosen = ui.kit ? balance.linhas[ui.kit] : null;
  return h(
    "div",
    { class: "shell briefing-shell" },
    topbar(state, "Carga"),
    h(
      "main",
      { class: "briefing" },
      h("p", { class: "kicker" }, "Antes da queda"),
      h("h1", {}, "Escolhe a carga"),
      h(
        "p",
        { class: "lede" },
        "Três pessoas, uma só ordem. Mais peso luta melhor no início, roda mais devagar e leva menos contratos. No mapa não há armas: só créditos, reservas, consumíveis e reforços.",
      ),
      h(
        "div",
        { class: "kit-grid" },
        ...(["ligeira", "equilibrada", "pesada"] as KitId[]).map((id) => kitCard(id, ui.kit === id)),
      ),
      h("h2", {}, "Utilitário"),
      h(
        "div",
        { class: "util-grid" },
        ...(["sonda", "reserva", "cobertura"] as UtilityId[]).map((id) => utilButton(id, ui.utility === id)),
      ),
      h(
        "p",
        { class: "kit-summary num" },
        chosen
          ? `Peso ${chosen.peso} · E ${chosen.eInicial} · ${chosen.slots} ${chosen.slots === 1 ? "slot" : "slots"} · rotação ${rotuloRotacao(chosen.id)}`
          : "Escolhe uma carga e um utilitário.",
      ),
      h(
        "button",
        {
          class: "btn-primary",
          "data-act": "confirm-carga",
          ...(ui.kit && ui.utility ? {} : { disabled: "true" }),
        },
        "Confirmar carga",
      ),
      comoJogar(true),
      h("p", { class: "seed" }, `Semente ${state.seed}`),
    ),
  );
}

function kitCard(id: KitId, on: boolean): HTMLButtonElement {
  const kit = balance.linhas[id];
  return h(
    "button",
    { class: `pick ${on ? "is-on" : ""}`, "data-act": "kit", "data-id": id, "aria-pressed": on ? "true" : "false" },
    h("span", { class: "kicker" }, "Carga"),
    h("span", { class: "pick-name" }, kit.nome),
    h("span", { class: "pick-stat num" }, `Peso ${kit.peso} · E ${kit.eInicial} · ${kit.slots} slots`),
    h("span", { class: "muted" }, `Rotação ${rotuloRotacao(id)}. ${kit.melhor}.`),
  );
}

function utilButton(id: UtilityId, on: boolean): HTMLButtonElement {
  const item = balance.utilitarios[id];
  return h(
    "button",
    { class: `pick util ${on ? "is-on" : ""}`, "data-act": "util", "data-id": id, "aria-pressed": on ? "true" : "false" },
    h("span", { class: "pick-name" }, item.nome),
    h("span", { class: "muted" }, item.descricao),
  );
}

function queda(state: MatchState, ui: BootUi): HTMLElement {
  const me = player(state);
  const place = ui.zoneId ? zona(ui.zoneId) : null;
  return h(
    "div",
    { class: "shell" },
    topbar(state, "Queda"),
    h(
      "div",
      { class: "drop-layout" },
      h(
        "div",
        { class: "stage" },
        drawMap(state, { zoneId: ui.zoneId, routeFor: null, interactive: true }),
        legend(),
      ),
      h(
        "aside",
        { class: "sheet" },
        h("p", { class: "kicker" }, "Ponto de queda"),
        h("h1", {}, place ? place.nome : "Escolhe onde aterrar"),
        h(
          "p",
          { class: "muted" },
          `Carga ${balance.linhas[me.kit].nome.toLowerCase()} · E ${balance.linhas[me.kit].eInicial} · rotação ${rotuloRotacao(me.kit)}.`,
        ),
        place
          ? h(
              "div",
              { class: "zone-facts" },
              fact("Tipo", place.tipo === "quente" ? "Zona quente" : "Bairro calmo"),
              fact("Saque", saqueLabel(place.saque)),
              fact("Risco", place.risco),
              h("p", {}, place.nota),
              h("p", { class: "hint" }, quedaHint(me.kit, place.tipo)),
            )
          : h("p", {}, "Os monumentos pagam melhor e custam mais sangue. Os bairros deixam-te escolher a rota."),
        h(
          "div",
          { class: "zone-list" },
          ...ZONAS.map((item) =>
            h(
              "button",
              {
                class: `zone-chip ${ui.zoneId === item.id ? "is-on" : ""} ${item.tipo}`,
                "data-act": "zona",
                "data-id": item.id,
              },
              item.nome,
            ),
          ),
        ),
        h(
          "button",
          { class: "btn-primary", "data-act": "confirm-queda", ...(ui.zoneId ? {} : { disabled: "true" }) },
          place ? `Aterrar em ${place.nome}` : "Escolhe uma zona",
        ),
      ),
    ),
  );
}

function quedaHint(kit: KitId, tipo: "quente" | "calmo"): string {
  if (kit === "pesada" && tipo === "quente") return "A queda direta num monumento joga a teu favor.";
  if (kit === "pesada" && tipo === "calmo") return "A carga pesada rende pouco num bairro calmo.";
  if (kit === "ligeira" && tipo === "calmo") return "Bom sítio para rodar, saquear e aceitar contratos.";
  if (kit === "ligeira" && tipo === "quente") return "A carga ligeira chega fraca a um monumento.";
  return "Dá para adaptar, desde que não fiques parado quando a zona fechar.";
}

function saqueLabel(id: string): string {
  if (id === "muito-alto") return "Muito alto";
  if (id === "alto") return "Alto";
  return "Médio";
}

function fact(label: string, value: string): HTMLElement {
  return h("p", { class: "fact" }, h("span", { class: "muted" }, label), " ", h("strong", {}, value));
}

function mesa(state: MatchState, ui: BootUi): HTMLElement {
  const me = player(state);
  const place = me.zoneId ? zona(me.zoneId) : null;
  const center =
    state.phase === "confronto"
      ? "Contacto"
      : state.phase === "transbordo"
        ? "Transbordo"
        : state.phase === "resultado"
          ? "Resolução"
          : (place?.nome ?? "Paris");
  return h(
    "div",
    { class: "shell" },
    topbar(state, center),
    h(
      "div",
      { class: "cols" },
      leftRail(state),
      h(
        "div",
        { class: "stage-col" },
        h(
          "div",
          { class: "stage" },
          drawMap(state, { zoneId: me.zoneId, routeFor: ui.routeFor, interactive: state.phase === "acao" }),
          legend(),
          h("p", { class: "map-caption" }, "Mapa tático · Paris"),
        ),
        dock(state, ui),
      ),
      rightRail(state),
    ),
  );
}

function leftRail(state: MatchState): HTMLElement {
  const me = player(state);
  const kit = kitOf(me);
  const e = combatE(me);
  return h(
    "aside",
    { class: "side" },
    h("p", { class: "kicker" }, "Carga"),
    h(
      "section",
      { class: "card" },
      h("p", { class: "card-title" }, kit.nome),
      h("p", { class: "muted" }, balance.utilitarios[me.utility].nome),
      h("p", { class: "num stat-line" }, `E ${dec(e)}`),
      h("p", { class: "muted" }, `Peso ${kit.peso} · slots ${slotsLivres(me)}/${kit.slots}`),
      h("p", { class: "muted" }, `Reservas ${dec(me.reserves)} · leitura ${dec(me.information, 0)} · moral ${dec(me.moral, 0)}`),
    ),
    h("p", { class: "kicker" }, "Equipa"),
    h(
      "section",
      { class: "card" },
      ...me.members.map((member) => {
        const ratio = member.status === "ativo" ? member.vitality / 10 : member.status === "transbordo" ? 0.35 : 0;
        const tone = member.vitality <= 3 ? "low" : member.vitality <= 6 ? "mid" : "ok";
        const label =
          member.status === "ativo"
            ? dec(member.vitality, 0)
            : member.status === "transbordo"
              ? "metro"
              : member.status === "pendente"
                ? "espera"
                : "fora";
        return h(
          "div",
          { class: "member" },
          h("span", { class: "who" }, String(member.id)),
          h("span", { class: "bar" }, h("span", { class: `fill ${tone}`, style: `width:${Math.round(ratio * 100)}%` })),
          h("span", { class: "num who-num" }, label),
        );
      }),
    ),
    h("p", { class: "kicker" }, "Contratos"),
    ...contractBlocks(state, me),
    comoJogar(false),
  );
}

function comoJogar(full: boolean): HTMLElement {
  return h(
    "details",
    { class: "help" },
    h("summary", {}, "Como se joga"),
    full
      ? h(
          "ol",
          {},
          h("li", {}, "Escolhe a carga e o utilitário. Não há armas no mapa."),
          h("li", {}, "Aterra num monumento ou num bairro e saqueia créditos, reservas e reforços."),
          h("li", {}, "Clica uma zona vizinha para rodar por rio, telhados ou metro antes de a zona fechar."),
          h("li", {}, "No contacto, escolhe uma postura. O confronto resolve-se sozinho a partir da tua decisão."),
          h("li", {}, "Um membro que cai pode voltar uma vez pelo Transbordo. No círculo final, o metro fecha."),
        )
      : null,
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, h("th", {}, "Postura"), h("th", {}, "Rende quando"), h("th", {}, "Corre mal quando"))),
      h(
        "tbody",
        {},
        ...POSTURAS.map((posture, index) => {
          const spec = balance.posturas[posture];
          return h("tr", {}, h("td", {}, `${index + 1} · ${spec.nome}`), h("td", {}, spec.rende), h("td", {}, spec.prejudica));
        }),
      ),
    ),
  );
}

function contractBlocks(state: MatchState, me: Squad): HTMLElement[] {
  const blocks: HTMLElement[] = [];
  const active = me.contracts.filter((contract) => contract.status === "ativo");
  if (!active.length) {
    blocks.push(h("p", { class: "muted tight" }, "Nenhum contrato ativo. Recusar todos continua a ser válido."));
  }
  for (const contract of active) blocks.push(contractCard(state, contract, true));
  if (state.phase === "acao" && state.offers.length) {
    blocks.push(h("p", { class: "kicker sub" }, "Disponíveis"));
    for (const offer of state.offers) {
      const fake: Contract = {
        id: offer.id,
        kind: offer.kind,
        targetSquadId: offer.targetSquadId,
        targetZoneId: offer.targetZoneId,
        progress: 0,
        goal: balance.contratos[offer.kind].objetivo,
        zonesLooted: [],
        touched: false,
        status: "ativo",
      };
      const card = contractCard(state, fake, false);
      const free = slotsLivres(me) > 0;
      card.append(
        h(
          "button",
          { class: "btn tiny", "data-act": "aceitar", "data-id": offer.id, ...(free ? {} : { disabled: "true" }) },
          free ? "Aceitar" : "Sem slot",
        ),
      );
      blocks.push(card);
    }
  }
  return blocks;
}

function contractCard(state: MatchState, contract: Contract, owned: boolean): HTMLElement {
  const spec = balance.contratos[contract.kind];
  let detail = spec.pedido;
  if (contract.kind === "caca" && contract.targetSquadId) {
    detail = state.squads.find((squad) => squad.id === contract.targetSquadId)?.name ?? detail;
  }
  if (contract.kind === "ocupacao" && contract.targetZoneId) detail = zona(contract.targetZoneId).nome;
  const goal = contract.kind === "ocupacao" ? `${dec(contract.progress)} / ${dec(contract.goal)} min` : `${Math.floor(contract.progress)} / ${contract.goal}`;
  return h(
    "article",
    { class: "card ticket" },
    h(
      "div",
      { class: "ticket-head" },
      html(glyph(contract.kind === "caca" ? "caca" : contract.kind === "ocupacao" ? "ocupacao" : "recolha", 22)),
      h("strong", {}, spec.nome),
      h("span", { class: "risk" }, spec.risco),
    ),
    h("p", {}, detail),
    h("p", { class: "muted" }, owned ? goal : spec.recompensa),
    owned
      ? h("button", { class: "btn tiny", "data-act": "abandonar", "data-id": contract.id }, "Largar")
      : null,
  );
}

function rightRail(state: MatchState): HTMLElement {
  const me = player(state);
  const left = minutosAteFecho(state);
  const foes = me.zoneId ? inimigosNaZona(state, me) : [];
  return h(
    "aside",
    { class: "side right" },
    h("p", { class: "kicker" }, "Zona de fecho"),
    h(
      "section",
      { class: "card center-card" },
      h("div", { class: `rings phase-${state.zonePhase}`, "aria-hidden": "true" }, h("span", {}), h("span", {}), h("span", {}), h("i", {})),
      h("p", { class: "muted" }, nomeFase(state.zonePhase)),
      left == null
        ? h("p", { class: "close-num" }, "Círculo final")
        : h("p", { class: "close-copy" }, "Fecha em ", h("span", { class: "close-num" }, minutos(left))),
      state.finalRevealed
        ? h("p", {}, "Monumento final: ", h("strong", {}, zona(state.finalZoneId).nome))
        : h("p", { class: "muted" }, "O monumento final anuncia-se no aperto."),
      me.zoneId && !isSafe(state, me.zoneId)
        ? h("p", { class: "alert" }, "Estás fora da zona.")
        : null,
    ),
    h("p", { class: "kicker" }, "Créditos"),
    h("p", { class: "credits num" }, creditos(me.money)),
    foes.length
      ? h(
          "section",
          { class: "card" },
          h("p", { class: "kicker" }, "Nesta zona"),
          ...foes.map((foe) => h("p", {}, foe.name, h("span", { class: "muted" }, ` · ${activeMembers(foe).length} de pé`))),
        )
      : null,
    h("p", { class: "kicker" }, "Registo"),
    h(
      "ol",
      { class: "log", "aria-live": "polite" },
      ...state.log.slice(-7).map((entry) => h("li", { class: `log-${entry.tone}` }, entry.text)),
    ),
  );
}

function dock(state: MatchState, ui: BootUi): HTMLElement {
  if (state.phase === "confronto" && state.pendingFight) return fightDock(state);
  if (state.phase === "resultado" && state.fightResult) return resultDock(state);
  if (state.phase === "transbordo" && state.transbordo) return transbordoDock(state, ui);
  return actionDock(state, ui);
}

function actionDock(state: MatchState, ui: BootUi): HTMLElement {
  const me = player(state);
  if (!activeMembers(me).length) {
    return h(
      "div",
      { class: "dock" },
      h("p", {}, "A equipa está no metro. O tempo corre até alguém reentrar."),
      h("button", { class: "btn-primary", "data-act": "aguardar" }, "Aguardar o regresso"),
    );
  }
  const piles = me.zoneId ? state.zones[me.zoneId].piles : 0;
  const ambush = chanceEmboscada(state);
  const routeZone = ui.routeFor;
  const routes = me.zoneId && routeZone ? rotasEntre(me.zoneId, routeZone) : [];
  return h(
    "div",
    { class: "dock" },
    h(
      "div",
      { class: "actions" },
      h(
        "button",
        { class: "btn", "data-act": "saquear", ...(piles > 0 ? {} : { disabled: "true" }) },
        piles > 0 ? `Saquear · ${piles}` : "Zona vazia",
        ambush > 0 ? h("small", {}, "risco de contacto") : null,
      ),
      h("button", { class: "btn", "data-act": "aguardar" }, "Aguardar", h("small", {}, minutos(balance.tempos.aguardar))),
      h(
        "button",
        {
          class: "btn",
          "data-act": "confrontar",
          ...(inimigosNaZona(state, me).length ? {} : { disabled: "true" }),
        },
        "Confrontar",
      ),
      ...me.consumables.map((item) =>
        h("button", { class: "btn", "data-act": "usar", "data-id": item }, balance.consumiveis[item].nome),
      ),
    ),
    routeZone && routes.length
      ? h(
          "div",
          { class: "routes" },
          h("p", { class: "kicker" }, `Rotação para ${zona(routeZone).nome}`),
          ...routes.map((route) => {
            const def = balance.rotas[route];
            const risk = chanceApanhado(state, route);
            const riskLabel = risk > 0.45 ? "risco alto de ser apanhado" : risk > 0 ? "risco de contacto" : "sem contacto à saída";
            return h(
              "button",
              { class: "btn route", "data-act": "viajar", "data-to": routeZone, "data-route": route },
              def.nome,
              h("small", {}, `${minutos(tempoRota(me.kit, route))} · ${def.nota} · ${riskLabel}`),
            );
          }),
        )
      : h("p", { class: "muted dock-note" }, "Clica uma zona vizinha para escolher rio, telhados ou metro."),
  );
}

function fightDock(state: MatchState): HTMLElement {
  const pending = state.pendingFight;
  if (!pending) return h("div", { class: "dock" });
  const me = player(state);
  const enemy = state.squads.find((squad) => squad.id === pending.enemyId);
  if (!enemy) return h("div", { class: "dock" });
  const ctx = buildContext(state, me, enemy, {
    zoneId: pending.zoneId,
    caughtRotating: pending.caughtRotating,
    caughtLooting: pending.caughtLooting,
  });
  const known = conheceCarga(me);
  return h(
    "div",
    { class: "dock fight" },
    h(
      "div",
      { class: "fight-head" },
      h("p", { class: "kicker" }, `Contacto · ${zona(pending.zoneId).nome}`),
      h("h2", {}, enemy.name),
      h(
        "p",
        { class: "muted" },
        `${activeMembers(enemy).length} de pé · carga ${known ? balance.linhas[enemy.kit].nome.toLowerCase() : "por ler"}`,
      ),
    ),
    h(
      "div",
      { class: "postures" },
      ...POSTURAS.map((posture, index) => {
        const read = readPosture(posture, ctx, known);
        const spec = balance.posturas[posture];
        return h(
          "button",
          {
            class: "posture",
            "data-act": "postura",
            "data-id": posture,
            "data-leitura": read.leitura,
            "aria-keyshortcuts": String(index + 1),
          },
          h("span", { class: "key", "aria-hidden": "true" }, String(index + 1)),
          html(glyph(posture, 28)),
          h("span", { class: "pname" }, spec.nome),
          h("span", { class: "pread" }, read.leitura === "boa" ? "Boa leitura" : read.leitura === "fraca" ? "Leitura fraca" : "Leitura incerta"),
          h("span", { class: "pnote" }, read.notes[0] ?? spec.rende),
        );
      }),
    ),
  );
}

function resultDock(state: MatchState): HTMLElement {
  const result = state.fightResult;
  if (!result) return h("div", { class: "dock" });
  return h(
    "div",
    { class: "dock result" },
    h(
      "div",
      {},
      h("p", { class: "kicker" }, zona(result.zoneId).nome),
      h("h2", {}, result.title),
      h("p", {}, result.text),
      h(
        "p",
        { class: "muted enemy-read" },
        `Escolheste ${balance.posturas[result.you.posture].nome.toLowerCase()}. ${result.enemyName} escolheu ${balance.posturas[result.them.posture].nome.toLowerCase()}.`,
      ),
    ),
    h(
      "div",
      { class: "score-grid" },
      scoreColumn("Tu", result.you),
      h("p", { class: "delta num" }, `Δ ${comSinal(result.delta)}`),
      scoreColumn(result.enemyName, result.them),
    ),
    h("button", { class: "btn-primary", "data-act": "continuar" }, "Continuar"),
  );
}

function scoreColumn(title: string, side: SideScore): HTMLElement {
  const rows: [string, number][] = [
    ["E carga", side.e],
    ["S posição", side.s],
    ["A postura", side.a],
    ["M equipa", side.m],
    ["R incerteza", side.r],
  ];
  return h(
    "div",
    { class: "score-col" },
    h("p", { class: "kicker" }, title),
    ...rows.map(([label, value]) => h("p", {}, h("span", {}, label), h("span", { class: "num" }, dec(value)))),
    h("p", { class: "score-p" }, h("span", {}, "P"), h("span", { class: "num" }, dec(side.p))),
  );
}

function transbordoDock(state: MatchState, ui: BootUi): HTMLElement {
  const prompt = state.transbordo;
  if (!prompt) return h("div", { class: "dock" });
  const me = player(state);
  return h(
    "div",
    { class: "dock" },
    h(
      "div",
      { class: "fight-head" },
      h("p", { class: "kicker" }, `Membro ${prompt.memberId}`),
      h("h2", {}, "Transbordo"),
      h("p", {}, "Não é um duelo. Escolhe a estação por onde o membro reentra na equipa."),
      h("p", { class: "num" }, `${creditos(me.money)} créditos`),
    ),
    h(
      "div",
      { class: "lines" },
      ...prompt.lines.map((line) => lineCard(line, me.money, ui.priority)),
    ),
    h(
      "button",
      {
        class: `btn ${ui.priority ? "is-on" : ""}`,
        "data-act": "prioridade",
        "aria-pressed": ui.priority ? "true" : "false",
      },
      `Lugar reservado · +${balance.transbordo.prioridadeCusto}`,
    ),
  );
}

function lineCard(line: TransbordoLine, money: number, priority: boolean): HTMLElement {
  const extra = priority && !line.closed ? balance.transbordo.prioridadeCusto : 0;
  const cost = line.cost + extra;
  const delay = priority && !line.closed ? line.delay * balance.transbordo.prioridadeAtraso : line.delay;
  const affordable = !line.closed && money >= cost;
  return h(
    "button",
    {
      class: `line-card ${line.closed ? "is-closed" : ""}`,
      "data-act": "linha",
      "data-id": line.id,
      ...(affordable ? {} : { disabled: "true" }),
    },
    h("span", { class: "kicker" }, line.nome),
    h("span", { class: "pick-name" }, zona(line.destinationId).nome),
    h(
      "span",
      { class: "muted" },
      line.closed
        ? "Fora da próxima zona"
        : `${minutos(delay)} · ${cost === 0 ? "sem custo" : `${creditos(cost)} créditos`}${line.contested ? " · estação contestada" : ""}${line.rally ? " · a equipa espera" : ""}`,
    ),
  );
}

function fim(state: MatchState): HTMLElement {
  const summary = state.summary;
  if (!summary) return h("div", {});
  const won = summary.placement === 1;
  const record = recorde(summary);
  const how =
    summary.endedBy === "tempo"
      ? "O tempo acabou e o círculo decidiu pela vitalidade."
      : won
        ? `O círculo fechou em ${zona(summary.finalZoneId).nome}.`
        : `Venceu ${summary.winnerName}, no círculo de ${zona(summary.finalZoneId).nome}.`;
  const moments = state.log.filter((entry) => entry.tone !== "info").slice(-6);
  return h(
    "div",
    { class: "shell briefing-shell" },
    topbar(state, "Fim"),
    h(
      "main",
      { class: "briefing end" },
      h("p", { class: "kicker" }, won ? "Última equipa de pé" : "Partida fechada"),
      h("h1", { class: "place" }, ordinal(summary.placement)),
      h("p", { class: "lede" }, how),
      h("p", { class: "credits num" }, `${summary.points} pontos`),
      h(
        "p",
        { class: `record ${record.isNew ? "is-new" : ""}` },
        record.isNew
          ? record.best == null
            ? "Primeiro recorde guardado neste browser."
            : `Novo recorde. O anterior era ${record.best}.`
          : `Recorde neste browser: ${record.best}.`,
      ),
      h(
        "div",
        { class: "end-grid" },
        endFact("Colocação", String(summary.pointsPlace)),
        endFact("Créditos que sobram", String(summary.pointsMoney)),
        endFact("Contratos", String(summary.contracts)),
        endFact("Confrontos", `${summary.wins} / ${summary.fights}`),
        endFact("Transbordos", String(summary.transbordos)),
        endFact("Duração", minutos(summary.minute)),
      ),
      moments.length ? h("p", { class: "kicker" }, "Momentos") : null,
      moments.length
        ? h("ol", { class: "moments" }, ...moments.map((entry) => h("li", { class: `log-${entry.tone}` }, entry.text)))
        : null,
      h("p", { class: "kicker" }, "Classificação"),
      h(
        "ol",
        { class: "standings" },
        ...summary.standings.map((row) =>
          h("li", { class: row.you ? "is-you" : "" }, h("span", { class: "num" }, ordinal(row.place)), h("span", {}, row.name)),
        ),
      ),
      h(
        "div",
        { class: "end-actions" },
        h("button", { class: "btn-primary", "data-act": "nova" }, "Nova partida"),
        h("button", { class: "btn", "data-act": "repetir" }, "Repetir semente"),
      ),
      h("p", { class: "seed" }, `Semente ${summary.seed}`),
    ),
  );
}

function endFact(label: string, value: string): HTMLElement {
  return h("p", { class: "end-fact" }, h("span", { class: "muted" }, label), h("strong", { class: "num" }, value));
}

function legend(): HTMLElement {
  return h(
    "ul",
    { class: "legend" },
    h("li", {}, h("i", { class: "swatch hot" }), "Zona quente"),
    h("li", {}, h("i", { class: "swatch calm" }), "Bairro calmo"),
    h("li", {}, h("i", { class: "swatch metro" }), "Metro"),
  );
}
