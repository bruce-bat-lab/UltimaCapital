export type KitId = "ligeira" | "equilibrada" | "pesada";
export type UtilityId = "sonda" | "reserva" | "cobertura";
export type RouteId = "rio" | "telhados" | "metro";
export type PostureId = "empurrar" | "flanquear" | "esperar" | "recuar";
export type ContractKind = "caca" | "ocupacao" | "recolha";
export type ConsumableId = "penso" | "cobertura" | "sonda";
export type Temperament = "jogador" | "agressivo" | "cauteloso" | "oportunista";
export type MemberStatus = "ativo" | "pendente" | "transbordo" | "fora";
export type Phase =
  | "carga"
  | "queda"
  | "acao"
  | "confronto"
  | "resultado"
  | "transbordo"
  | "fim";
export type ZonePhase = 0 | 1 | 2 | 3;
export type ZoneId =
  | "torre-eiffel"
  | "louvre"
  | "arco"
  | "notre-dame"
  | "sacre-coeur"
  | "montmartre"
  | "margens"
  | "latin";
export type Terrain = "aberto" | "cruzamento" | "denso" | "altura" | "ilha" | "rio";
export type LootTier = "muito-alto" | "alto" | "medio";
export type Band = "clara" | "cara" | "confusa" | "recuo" | "queda";

export interface Member {
  id: number;
  vitality: number;
  status: MemberStatus;
  transbordoUsed: boolean;
  returnAt: number | null;
  via: string | null;
  destination: ZoneId | null;
}

export interface Contract {
  id: string;
  kind: ContractKind;
  targetSquadId?: string;
  targetZoneId?: ZoneId;
  progress: number;
  goal: number;
  zonesLooted: ZoneId[];
  touched: boolean;
  status: "ativo" | "cumprido" | "falhado";
}

export interface Offer {
  id: string;
  kind: ContractKind;
  targetSquadId?: string;
  targetZoneId?: ZoneId;
  expiresAt: number;
}

export interface Travel {
  to: ZoneId;
  route: RouteId;
  arriveAt: number;
  from: ZoneId;
}

export interface Squad {
  id: string;
  name: string;
  isPlayer: boolean;
  temperament: Temperament;
  kit: KitId;
  utility: UtilityId;
  zoneId: ZoneId | null;
  members: Member[];
  moral: number;
  money: number;
  information: number;
  reserves: number;
  reinforcement: number;
  consumables: ConsumableId[];
  contracts: Contract[];
  lastRoute: RouteId | null;
  coverCharge: number;
  nextDecisionAt: number;
  cooldownUntil: number;
  travel: Travel | null;
  submerged: boolean;
  placement: number | null;
  reserveWarned: boolean;
  fights: number;
  wins: number;
  transbordos: number;
  contractsDone: number;
  loots: number;
}

export interface ZoneRuntime {
  piles: number;
  lastFightMinute: number;
}

export interface TransbordoLine {
  id: string;
  nome: string;
  destinationId: ZoneId;
  cost: number;
  delay: number;
  contested: boolean;
  closed: boolean;
  rally: boolean;
  service: boolean;
}

export interface TransbordoPrompt {
  memberId: number;
  lines: TransbordoLine[];
}

export interface SideScore {
  posture: PostureId;
  e: number;
  s: number;
  a: number;
  m: number;
  r: number;
  p: number;
}

export interface FightResult {
  delta: number;
  band: Band;
  you: SideScore;
  them: SideScore;
  title: string;
  text: string;
  enemyName: string;
  zoneId: ZoneId;
  disengage: boolean;
}

export interface PendingFight {
  enemyId: string;
  enemyPosture: PostureId;
  caughtRotating: boolean;
  caughtLooting: boolean;
  zoneId: ZoneId;
}

export interface LogEntry {
  t: number;
  text: string;
  tone: "info" | "alert" | "good";
}

export interface Standing {
  place: number;
  name: string;
  you: boolean;
}

export interface EndSummary {
  placement: number;
  points: number;
  pointsPlace: number;
  pointsMoney: number;
  money: number;
  contracts: number;
  fights: number;
  wins: number;
  transbordos: number;
  finalZoneId: ZoneId;
  minute: number;
  winnerName: string;
  seed: number;
  standings: Standing[];
  endedBy: "eliminacao" | "tempo";
}

export interface MatchState {
  seed: number;
  rngState: number;
  minute: number;
  turn: number;
  phase: Phase;
  squads: Squad[];
  zones: Record<ZoneId, ZoneRuntime>;
  finalZoneId: ZoneId;
  finalRevealed: boolean;
  zonePhase: ZonePhase;
  log: LogEntry[];
  offers: Offer[];
  nextOfferAt: number;
  pendingFight: PendingFight | null;
  fightResult: FightResult | null;
  transbordoQueue: number[];
  transbordo: TransbordoPrompt | null;
  summary: EndSummary | null;
  visibilityUntil: number;
  seq: number;
  settling: boolean;
  timedOut: boolean;
}

export type Order =
  | { type: "saquear" }
  | { type: "aguardar" }
  | { type: "usar"; item: ConsumableId }
  | { type: "aceitar"; offerId: string }
  | { type: "abandonar"; contractId: string }
  | { type: "rodar"; to: ZoneId; route: RouteId }
  | { type: "confrontar" };

export interface FightContext {
  eAdvantage: number;
  moreMembers: boolean;
  fewerMembers: boolean;
  wounded: boolean;
  enemyCover: number;
  info: number;
  arrivedFlank: boolean;
  dense: boolean;
  open: boolean;
  semiOpen: boolean;
  recentFight: boolean;
  thirdSquad: boolean;
  zoneUnsafe: boolean;
  zoneAboutToClose: boolean;
  moral: number;
  utilitySonda: boolean;
  caughtRotating: boolean;
  caughtLooting: boolean;
}
