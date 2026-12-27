export const TOTAL_ROUNDS = 5;
export const COUNTDOWN_SECONDS = 3;
export const ROUND_DURATION_SECONDS = 90; // 01:30 (default for 4 players)
export function getRoundDurationSeconds(playerCount: number): number {
  if (playerCount <= 2) return 30; // 00:30 for 2 players
  if (playerCount === 3) return 60; // 01:00 for 3 players
  return 90; // 01:30 for 4+ players
}
export const SUMMARY_DURATION_SECONDS = 5;
export const CAKE_MAX_BITES = 3;
export const CLEAN_BITE_POINTS = 70;
export const BOMB_BITE_PENALTY = 100;
export const SNIFF_COST = 60;
export const CENTER_CAKE_OWNER = '__center__';

export type GamePhase = 'countdown' | 'playing' | 'round_summary' | 'finished';

export interface CakeItem {
  id: string;
  ownerUid: string;
  bitesLeft: number;
  maxBites: number;
  exploded: boolean;
  createdAt: number;
}

export interface CakeSecret {
  /** 0 = clean cake, 1..3 = which bite number triggers the bomb */
  bombBite: number;
}

export interface RoundStatEntry {
  cleanBites: number;
  bombsHit: number;
  roundDelta: number;
}

export interface RoundSummaryEntry {
  uid: string;
  name: string;
  cleanBites: number;
  bombsHit: number;
  roundDelta: number;
  totalScore: number;
}

export interface GameEventEffect {
  id: string;
  type: 'bite_clean' | 'bite_bomb' | 'sniff' | 'give' | 'swap' | 'timeout_resolve';
  actorUid: string;
  targetUid?: string;
  cakeId?: string;
  delta?: number;
  createdAt: number;
}

export interface GameActionRequest {
  id: string;
  type: 'bite' | 'sniff';
  actorUid: string;
  cakeId: string;
  createdAt: number;
}

export interface PrivateSniffResult {
  id: string;
  cakeId: string;
  biteNumber: number;
  result: 'clean' | 'bomb';
  createdAt: number;
}

export interface NegotiationMessage {
  id: string;
  senderUid: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface TradeOffer {
  id: string;
  type: 'swap';
  fromUid: string;
  fromCakeId: string;
  toUid: string;
  toCakeId: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

export interface NegotiationSession {
  id: string;
  participants: Record<string, boolean>;
  initiatorUid: string;
  partnerUid: string;
  status: 'active' | 'closed';
  createdAt: number;
  messages?: Record<string, NegotiationMessage>;
  offer?: TradeOffer | null;
}

export interface GameStateData {
  phase: GamePhase;
  round: number;
  totalRounds: number;
  waitingForLoad?: boolean;
  roundDurationSeconds?: number;
  countdownEndsAt: number;
  roundEndsAt: number;
  summaryEndsAt: number;
  scores: Record<string, number>;
  busyMap?: Record<string, string | null>;
  eliminatedUids?: Record<string, boolean>;
  cakes?: Record<string, CakeItem>;
  roundStats?: Record<string, RoundStatEntry>;
  lastSummary?: RoundSummaryEntry[];
  lastEvent?: GameEventEffect | null;
  negotiations?: Record<string, NegotiationSession>;
  actions?: Record<string, GameActionRequest>;
}
