import type { ConsumableId, ContractKind, KitId, LootTier, PostureId, RouteId, UtilityId, ZonePhase } from "../sim/types";

/**
 * Balanço de Última Capital.
 *
 * É aqui que se afina a partida, sem mexer no resto do código.
 * A fórmula do confronto e os limiares de Δ seguem o documento de design.
 *
 * Carga mais pesada: mais E no início, rotação mais lenta, menos contratos.
 * No mapa não há armas — só créditos, reservas, consumíveis e reforços.
 */

export interface KitDef {
  id: KitId;
  nome: string;
  peso: number;
  eInicial: number;
  slots: number;
  /** Multiplicador do tempo de rota. Abaixo de 1 é mais rápido. */
  rotacao: number;
  reservas: number;
  /** Reservas gastas por minuto. */
  drenagem: number;
  /** Multiplicador de ser apanhado ao sair de uma zona ocupada. */
  apanhado: number;
  /** Multiplicador dos reforços ganhos em saque e contratos. A carga leve tira mais de cada um. */
  reforco: number;
  melhor: string;
}

export interface RouteDef {
  id: RouteId;
  nome: string;
  /** Minutos, antes do multiplicador da carga. */
  baseMin: number;
  /** Hipótese de encontro no caminho, se houver uma equipa perto. */
  encontro: number;
  /** Multiplicador de ser apanhado ao abandonar uma zona ocupada. */
  apanhado: number;
  /** Soma à posição (S) ao chegar. Negativo = exposto. */
  s: number;
  flanco: boolean;
  nota: string;
}

export const balance = {
  vitalidadeMax: 10,
  moralInicial: 8,
  creditosIniciais: 80,
  infoInicial: 0,

  tetos: {
    reservas: 10,
    reforco: 6,
    info: 10,
    moral: 10,
    vitalidade: 10,
    consumiveis: 4,
    e: 10,
  },

  linhas: {
    ligeira: {
      id: "ligeira",
      nome: "Ligeira",
      peso: 3,
      eInicial: 4,
      slots: 3,
      rotacao: 0.72,
      reservas: 5,
      drenagem: 0.1,
      apanhado: 0.75,
      reforco: 2,
      melhor: "Bairros calmos e contratos de Recolha",
    },
    equilibrada: {
      id: "equilibrada",
      nome: "Equilibrada",
      peso: 6,
      eInicial: 6,
      slots: 2,
      rotacao: 1,
      reservas: 6,
      drenagem: 0.16,
      apanhado: 1,
      reforco: 1.2,
      melhor: "Adaptar ao que encontrares",
    },
    pesada: {
      id: "pesada",
      nome: "Pesada",
      peso: 9,
      eInicial: 8,
      slots: 1,
      rotacao: 1.45,
      reservas: 7,
      drenagem: 0.34,
      apanhado: 1.35,
      reforco: 0.5,
      melhor: "Queda direta num monumento",
    },
  } satisfies Record<KitId, KitDef>,

  utilitarios: {
    sonda: {
      id: "sonda",
      nome: "Sonda",
      descricao: "Informação inicial. Lês as zonas vizinhas e flanqueias melhor.",
      info: 2,
    },
    reserva: {
      id: "reserva",
      nome: "Reserva médica",
      descricao: "Começas com um penso.",
      penso: 1,
    },
    cobertura: {
      id: "cobertura",
      nome: "Cobertura",
      descricao: "Melhor posição em cada confronto.",
      s: 1.5,
    },
  } satisfies Record<
    UtilityId,
    { id: UtilityId; nome: string; descricao: string; info?: number; penso?: number; s?: number }
  >,

  /** P = e·E + s·S + a·A + m·M + r·R. Os pesos somam 1. */
  formula: { e: 0.3, s: 0.25, a: 0.25, m: 0.1, r: 0.1 },

  /** M, o estado da equipa: membros de pé, vitalidade e moral. */
  estadoEquipa: { membros: 0.5, vitalidade: 0.35, moral: 0.15 },

  /**
   * Limiares de Δ = P(tua) − P(rival), como no documento:
   * ≥ 3 clara, ≥ 1 cara, > −1 confusa, > −3 recuo, senão queda.
   */
  limiares: { clara: 3, cara: 1 },

  /** Penalização de E quando as reservas chegam a zero. */
  penalizacaoReservas: 1.6,

  rotas: {
    rio: {
      id: "rio",
      nome: "Rio",
      baseMin: 1.2,
      encontro: 0.06,
      apanhado: 0.45,
      s: 1.6,
      flanco: false,
      nota: "Mais seguro, mais lento",
    },
    telhados: {
      id: "telhados",
      nome: "Telhados",
      baseMin: 0.62,
      encontro: 0.16,
      apanhado: 0.85,
      s: -1.3,
      flanco: true,
      nota: "Rápido e exposto",
    },
    metro: {
      id: "metro",
      nome: "Metro",
      baseMin: 0.78,
      encontro: 0.38,
      apanhado: 0.7,
      s: 0,
      flanco: true,
      nota: "Atalho com risco de encontro",
    },
  } satisfies Record<RouteId, RouteDef>,

  tempos: {
    saque: 0.85,
    aguardar: 0.55,
    consumivel: 0.2,
    contrato: 0.15,
    luta: 0.4,
  },

  /**
   * O relógio começa na aterragem.
   * Fase 0 tudo aberto; 1 fecha a orla; 2 revela o monumento; 3 só o círculo final.
   */
  fases: [
    { id: 0 as ZonePhase, desde: 0, nome: "Abertura" },
    { id: 1 as ZonePhase, desde: 4, nome: "Primeiro fecho" },
    { id: 2 as ZonePhase, desde: 8, nome: "Aperto", revela: true },
    { id: 3 as ZonePhase, desde: 11, nome: "Círculo final" },
  ],

  /** Vitalidade por minuto, por membro, fora da zona segura. */
  tempestadePorMin: { 0: 0, 1: 1.15, 2: 2.35, 3: 4.1 } as Record<ZonePhase, number>,

  minutoLimite: 14.6,

  /** No círculo final não há Transbordo, as lutas doem mais e encadeiam-se mais depressa. */
  circuloFinal: {
    danoMult: 1.6,
    pausaMin: 0.45,
    decisaoBotMin: 0.4,
  },

  confronto: {
    pausaMin: 1.15,
    reservasGastas: 1.15,
    creditosClara: [70, 120] as [number, number],
    creditosCara: [28, 55] as [number, number],
    arranhao: 0.55,
    caraPropria: 2.15,
    caraRival: 3.05,
    confusa: 2.7,
    recuoProprio: 1.25,
    quedaRestantes: 2.3,
    moralVitoria: 0.45,
    moralDerrota: 1.15,
    moralConfusa: 1.05,
    moralBaixa: 1.5,
    limiarMoral: 4,
    extraMoralBaixa: 1.05,
    esperarDano: 0.72,
    empurrarExtraDerrota: 0.45,
    infoVitoria: 0.45,
    infoLuta: 0.15,
  },

  saque: {
    "muito-alto": {
      creditos: [55, 95] as [number, number],
      reservas: [1.2, 2.2] as [number, number],
      reforco: 0.7,
      reforcoValor: 1.4,
      consumivel: 0.4,
      pilhas: 3,
    },
    alto: {
      creditos: [40, 72] as [number, number],
      reservas: [1, 1.8] as [number, number],
      reforco: 0.48,
      reforcoValor: 1.1,
      consumivel: 0.32,
      pilhas: 3,
    },
    medio: {
      creditos: [26, 48] as [number, number],
      reservas: [1.1, 2] as [number, number],
      reforco: 0.2,
      reforcoValor: 0.7,
      consumivel: 0.45,
      pilhas: 2,
    },
  } satisfies Record<
    LootTier,
    {
      creditos: [number, number];
      reservas: [number, number];
      reforco: number;
      reforcoValor: number;
      consumivel: number;
      pilhas: number;
    }
  >,

  contratos: {
    caca: {
      nome: "Caça",
      risco: "Alto",
      pedido: "Abater uma equipa marcada",
      recompensa: "Muitos créditos e um reforço",
      creditos: 170,
      reforco: 1.6,
      info: 1,
      objetivo: 1,
    },
    ocupacao: {
      nome: "Ocupação",
      risco: "Alto",
      pedido: "Manter um monumento",
      recompensa: "Reforço alto e leitura do mapa",
      creditos: 40,
      reforco: 2,
      info: 3,
      objetivo: 2.2,
      visibilidadeMin: 3,
    },
    recolha: {
      nome: "Recolha",
      risco: "Baixo",
      pedido: "Juntar créditos em zonas diferentes",
      recompensa: "Créditos estáveis, um penso e um reforço pequeno",
      creditos: 130,
      reforco: 1,
      info: 0,
      objetivo: 2,
      penso: 1,
    },
  } satisfies Record<
    ContractKind,
    {
      nome: string;
      risco: string;
      pedido: string;
      recompensa: string;
      creditos: number;
      reforco: number;
      info: number;
      objetivo: number;
      visibilidadeMin?: number;
      penso?: number;
    }
  >,

  ofertasCadaMin: 2.6,

  /** A cada fecho, cada zona ainda segura recebe uma pilha de saque nova (até ao valor inicial). */
  reabastecimentoPorFase: 1,

  transbordo: {
    vitalidadeRegresso: 6.5,
    atrasoPorContestacao: 0.55,
    /** A partir daqui, mais gente na mesma estação já não atrasa mais. */
    contestacaoMax: 3,
    prioridadeCusto: 70,
    /** O lugar reservado multiplica o atraso. */
    prioridadeAtraso: 0.55,
    atrasoPorSalto: 0.22,
  },

  consumiveis: {
    penso: { nome: "Penso", descricao: "Recupera o membro mais ferido." },
    cobertura: { nome: "Cobertura extra", descricao: "Sobe a posição no próximo confronto." },
    sonda: { nome: "Sonda descartável", descricao: "Ganhas leitura das redondezas." },
  } satisfies Record<ConsumableId, { nome: string; descricao: string }>,

  pensoVitalidade: 3.2,
  coberturaExtraS: 2,
  sondaInfo: 2,
  aguardarMoral: 0.3,
  aguardarVitalidade: 0.2,

  /** A partir deste valor de informação, a carga inimiga deixa de ser um mistério. */
  infoRevelaCarga: 4,
  /** A partir daqui, vês marcadores nas zonas vizinhas. */
  infoVeVizinhos: 2,

  bots: {
    apanhadoAgressivo: 0.55,
    apanhadoOportunista: 0.28,
    apanhadoCauteloso: 0.12,
    emboscadaSaque: 0.42,
  },

  /** Pontos de fim de partida. Os créditos que sobram são um bónus pequeno, e só até ao 6.º. */
  pontuacao: {
    primeiro: 100,
    podium: 70,
    meio: 40,
    resto: 15,
    creditosPorPonto: 40,
    lugarPodium: 3,
    lugarMeio: 6,
  },

  posturas: {
    empurrar: {
      nome: "Empurrar",
      rende: "Tens melhor carga ou mais gente de pé",
      prejudica: "Estás exposto, ferido, ou eles têm cobertura",
    },
    flanquear: {
      nome: "Flanquear",
      rende: "Tens leitura e chegaste por telhados ou metro",
      prejudica: "O terreno é aberto",
    },
    esperar: {
      nome: "Esperar",
      rende: "Já houve um confronto aqui e entras a seguir",
      prejudica: "A zona fecha ou ninguém se está a bater",
    },
    recuar: {
      nome: "Recuar",
      rende: "Vais a perder ou entra uma terceira equipa",
      prejudica: "Cedes o sítio e o que lá estava",
    },
  } satisfies Record<PostureId, { nome: string; rende: string; prejudica: string }>,

  equipasBot: [
    { nome: "Orla Norte", temperamento: "agressivo" as const },
    { nome: "Cais Seco", temperamento: "agressivo" as const },
    { nome: "Turno Ímpar", temperamento: "agressivo" as const },
    { nome: "Farol Baixo", temperamento: "cauteloso" as const },
    { nome: "Ronda do Cais", temperamento: "cauteloso" as const },
    { nome: "Bruma Sul", temperamento: "cauteloso" as const },
    { nome: "Posto Leste", temperamento: "oportunista" as const },
    { nome: "Vago Central", temperamento: "oportunista" as const },
    { nome: "Linha Curta", temperamento: "oportunista" as const },
  ],
};

export type Balance = typeof balance;
