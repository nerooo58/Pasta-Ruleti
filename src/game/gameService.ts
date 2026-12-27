import {
  get,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { db, isFirebaseConfigured } from '../firebase/config';
import { addHourlyScoreDelta } from '../firebase/leaderboardService';
import type { RoomPlayer, StoredPlayer } from '../firebase/roomService';
import {
  BOMB_BITE_PENALTY,
  CAKE_MAX_BITES,
  CENTER_CAKE_OWNER,
  CLEAN_BITE_POINTS,
  COUNTDOWN_SECONDS,
  getRoundDurationSeconds,
  SNIFF_COST,
  SUMMARY_DURATION_SECONDS,
  TOTAL_ROUNDS,
  type CakeItem,
  type CakeSecret,
  type GameActionRequest,
  type GameEventEffect,
  type GameStateData,
  type NegotiationMessage,
  type NegotiationSession,
  type PrivateSniffResult,
  type RoundStatEntry,
  type RoundSummaryEntry,
  type TradeOffer,
} from './types';

function requireDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase yapılandırması eksik');
  }
  return db;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildRoundCakesAndSecrets(
  players: RoomPlayer[],
  round: number,
  nowMs: number,
): {
  cakes: Record<string, CakeItem>;
  secrets: Record<string, CakeSecret>;
  roundStats: Record<string, RoundStatEntry>;
} {
  const cakes: Record<string, CakeItem> = {};
  const secrets: Record<string, CakeSecret> = {};
  const roundStats: Record<string, RoundStatEntry> = {};

  const ids: string[] = [];

  players.forEach((player, idx) => {
    const cakeId = `c_r${round}_${idx}_${secureRandomInt(1_000_000).toString(36)}`;
    ids.push(cakeId);
    cakes[cakeId] = {
      id: cakeId,
      ownerUid: player.uid,
      bitesLeft: CAKE_MAX_BITES,
      maxBites: CAKE_MAX_BITES,
      exploded: false,
      createdAt: nowMs,
    };

    roundStats[player.uid] = {
      cleanBites: 0,
      bombsHit: 0,
      roundDelta: 0,
    };
  });

  // Extra shared cake right in the center of the table (5 cakes total for 4 players)
  const centerCakeId = `c_r${round}_center_${secureRandomInt(1_000_000).toString(36)}`;
  ids.push(centerCakeId);
  cakes[centerCakeId] = {
    id: centerCakeId,
    ownerUid: CENTER_CAKE_OWNER,
    bitesLeft: CAKE_MAX_BITES,
    maxBites: CAKE_MAX_BITES,
    exploded: false,
    createdAt: nowMs + 1,
  };

  // Cryptographically unbiased double-shuffle across ALL cakes (including center cake)
  // so 2 bombs are placed completely randomly out of all cakes every round.
  const shuffled = secureShuffle(secureShuffle(ids));

  const bombCount = shuffled.length === 0 ? 0 : Math.min(2, shuffled.length);
  shuffled.forEach((cakeId, idx) => {
    if (idx < bombCount) {
      // Strictly ONE random bite (1, 2, or 3) contains the bomb — never all bites.
      secrets[cakeId] = { bombBite: 1 + secureRandomInt(CAKE_MAX_BITES) };
    } else {
      secrets[cakeId] = { bombBite: 0 };
    }
  });

  return { cakes, secrets, roundStats };
}

export function subscribeToServerTimeOffset(onOffset: (offsetMs: number) => void): Unsubscribe {
  const database = requireDb();
  const offsetRef = ref(database, '.info/serverTimeOffset');
  return onValue(offsetRef, (snap) => {
    const val = snap.val();
    onOffset(typeof val === 'number' ? val : 0);
  });
}

export function subscribeToGameState(
  code: string,
  onData: (game: GameStateData | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const database = requireDb();
  return onValue(
    ref(database, `rooms/${code}/game`),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.val() as GameStateData);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeToPrivateSniffResult(
  code: string,
  uid: string,
  onData: (result: PrivateSniffResult | null) => void,
): Unsubscribe {
  const database = requireDb();
  return onValue(
    ref(database, `rooms/${code}/privateResults/${uid}`),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.val() as PrivateSniffResult);
    },
    () => {
      // Ignore transient permission errors gracefully
    },
  );
}

/**
 * Host initializes Round 1 (waits for loading screen before 3s countdown begins)
 * and transitions room status to 'playing'.
 */
export async function startMatch(
  code: string,
  players: RoomPlayer[],
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const scores: Record<string, number> = {};
  players.forEach((p) => {
    scores[p.uid] = 0;
  });

  const roundDuration = getRoundDurationSeconds(players.length);
  const { cakes, secrets, roundStats } = buildRoundCakesAndSecrets(players, 1, serverNowMs);

  const gameState: GameStateData = {
    phase: 'countdown',
    round: 1,
    totalRounds: TOTAL_ROUNDS,
    waitingForLoad: true,
    roundDurationSeconds: roundDuration,
    countdownEndsAt: serverNowMs + 60_000,
    roundEndsAt: serverNowMs + (60 + roundDuration) * 1000,
    summaryEndsAt: 0,
    scores,
    cakes,
    roundStats,
    busyMap: {},
    eliminatedUids: {},
    lastEvent: null,
  };

  await update(ref(database, `rooms/${code}`), {
    status: 'playing',
    game: gameState,
    gameSecrets: { cakes: secrets },
    privateResults: null,
  });
}

/**
 * Host arms the 3-second Round 1 countdown once the loading screen completes.
 */
export async function armCountdown(
  code: string,
  serverNowMs: number,
  roundDurationSeconds?: number,
): Promise<void> {
  const database = requireDb();
  const dur = roundDurationSeconds ?? getRoundDurationSeconds(4);
  await update(ref(database, `rooms/${code}/game`), {
    waitingForLoad: false,
    roundDurationSeconds: dur,
    countdownEndsAt: serverNowMs + COUNTDOWN_SECONDS * 1000,
    roundEndsAt: serverNowMs + (COUNTDOWN_SECONDS + dur) * 1000,
  });
}

/**
 * Host starts the player-count round timer once the 3s countdown reaches 0.
 */
export async function beginActiveRound(
  code: string,
  serverNowMs: number,
  roundDurationSeconds?: number,
): Promise<void> {
  const database = requireDb();
  const dur = roundDurationSeconds ?? getRoundDurationSeconds(4);
  await update(ref(database, `rooms/${code}/game`), {
    phase: 'playing',
    waitingForLoad: false,
    roundDurationSeconds: dur,
    roundEndsAt: serverNowMs + dur * 1000,
  });
}

/**
 * Host starts the next round (2..5) with fresh cakes and a 3s countdown.
 */
export async function startNextRound(
  code: string,
  players: RoomPlayer[],
  currentGame: GameStateData,
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const nextRound = currentGame.round + 1;

  if (nextRound > TOTAL_ROUNDS) {
    await update(ref(database, `rooms/${code}/game`), {
      phase: 'finished',
    });
    return;
  }

  const roundDuration = getRoundDurationSeconds(players.length);
  const { cakes, secrets, roundStats } = buildRoundCakesAndSecrets(players, nextRound, serverNowMs);

  await update(ref(database, `rooms/${code}`), {
    'game/phase': 'countdown',
    'game/round': nextRound,
    'game/waitingForLoad': false,
    'game/roundDurationSeconds': roundDuration,
    'game/countdownEndsAt': serverNowMs + COUNTDOWN_SECONDS * 1000,
    'game/roundEndsAt': serverNowMs + (COUNTDOWN_SECONDS + roundDuration) * 1000,
    'game/summaryEndsAt': 0,
    'game/cakes': cakes,
    'game/roundStats': roundStats,
    'game/busyMap': {},
    'game/eliminatedUids': null,
    'game/negotiations': null,
    'game/actions': null,
    'game/lastEvent': null,
    gameSecrets: { cakes: secrets },
    privateResults: null,
  });
}

const inFlightActionIds = new Set<string>();
const resolvedActionIds = new Set<string>();
let actionQueue: Promise<void> = Promise.resolve();

function rememberResolvedAction(id: string): void {
  resolvedActionIds.add(id);
  if (resolvedActionIds.size > 300) {
    const oldest = resolvedActionIds.values().next().value;
    if (oldest) resolvedActionIds.delete(oldest);
  }
}

/**
 * Host resolves a player's 'bite' or 'sniff' action against secret bomb positions.
 * Deduplicated by action.id and strictly serialized so concurrent onValue/direct calls
 * can never deduct two bites or double-charge sniff on a single click.
 */
export async function hostResolveAction(
  code: string,
  action: GameActionRequest,
  serverNowMs: number,
): Promise<void> {
  if (inFlightActionIds.has(action.id) || resolvedActionIds.has(action.id)) {
    return;
  }
  inFlightActionIds.add(action.id);

  const run = actionQueue.then(async () => {
    try {
      if (resolvedActionIds.has(action.id)) return;
      const database = requireDb();
      const actionRef = ref(database, `rooms/${code}/game/actions/${action.id}`);

      // Mark resolved and remove action immediately so duplicate listeners never re-process it
      rememberResolvedAction(action.id);
      await remove(actionRef);

      const [gameSnap, secretSnap, actorSnap] = await Promise.all([
        get(ref(database, `rooms/${code}/game`)),
        get(ref(database, `rooms/${code}/gameSecrets/cakes/${action.cakeId}`)),
        get(ref(database, `rooms/${code}/players/${action.actorUid}`)),
      ]);

      if (!gameSnap.exists()) return;
      const game = gameSnap.val() as GameStateData;
      if (game.phase !== 'playing') return;
      if (game.eliminatedUids?.[action.actorUid]) return;

      const cake = game.cakes?.[action.cakeId];
      if (!cake || cake.ownerUid !== action.actorUid || cake.exploded || cake.bitesLeft <= 0) {
        return;
      }

      const actorPlayer = (actorSnap.exists() ? actorSnap.val() : null) as StoredPlayer | null;
      const actorIsBot = Boolean(actorPlayer?.isBot) || action.actorUid.startsWith('bot_');
      const actorName = actorPlayer?.name ?? 'Şef';

      const secret = (secretSnap.exists() ? secretSnap.val() : { bombBite: 0 }) as CakeSecret;
      const nextBiteNumber = cake.maxBites - cake.bitesLeft + 1;
      const isBomb = secret.bombBite === nextBiteNumber;
      const currentScore = game.scores?.[action.actorUid] ?? 0;
      const currentStat: RoundStatEntry = game.roundStats?.[action.actorUid] ?? {
        cleanBites: 0,
        bombsHit: 0,
        roundDelta: 0,
      };

      if (action.type === 'sniff') {
        if (currentScore < SNIFF_COST) return;
        const newScore = Math.max(0, currentScore - SNIFF_COST);
        const actualDelta = newScore - currentScore;
        const ev: GameEventEffect = {
          id: makeId('ev'),
          type: 'sniff',
          actorUid: action.actorUid,
          cakeId: action.cakeId,
          delta: actualDelta,
          createdAt: serverNowMs,
        };
        const privResult: PrivateSniffResult = {
          id: makeId('snf'),
          cakeId: action.cakeId,
          biteNumber: nextBiteNumber,
          result: isBomb ? 'bomb' : 'clean',
          createdAt: serverNowMs,
        };

        await update(ref(database, `rooms/${code}`), {
          [`game/scores/${action.actorUid}`]: newScore,
          [`game/roundStats/${action.actorUid}/roundDelta`]: currentStat.roundDelta + actualDelta,
          'game/lastEvent': ev,
          [`privateResults/${action.actorUid}`]: privResult,
        });
        if (!actorIsBot && actualDelta !== 0) {
          void addHourlyScoreDelta(action.actorUid, actorName, actualDelta, serverNowMs, false);
        }
        return;
      }

      // BITE action (strictly 1 bite per action: 3 -> 2 -> 1 -> 0)
      if (isBomb) {
        const newScore = Math.max(0, currentScore - BOMB_BITE_PENALTY);
        const actualDelta = newScore - currentScore;
        const ev: GameEventEffect = {
          id: makeId('ev'),
          type: 'bite_bomb',
          actorUid: action.actorUid,
          cakeId: action.cakeId,
          delta: actualDelta,
          createdAt: serverNowMs,
        };

        const bombUpdates: Record<string, unknown> = {
          [`cakes/${action.cakeId}/bitesLeft`]: 0,
          [`cakes/${action.cakeId}/exploded`]: true,
          [`scores/${action.actorUid}`]: newScore,
          [`eliminatedUids/${action.actorUid}`]: true,
          [`roundStats/${action.actorUid}`]: {
            cleanBites: currentStat.cleanBites,
            bombsHit: currentStat.bombsHit + 1,
            roundDelta: currentStat.roundDelta + actualDelta,
          },
          lastEvent: ev,
        };

        // Close any active negotiation involving the eliminated player so nobody can trade/give with them
        const negs = game.negotiations ?? {};
        Object.values(negs).forEach((neg) => {
          if (
            neg.status === 'active' &&
            (neg.initiatorUid === action.actorUid || neg.partnerUid === action.actorUid)
          ) {
            bombUpdates[`negotiations/${neg.id}/status`] = 'closed';
            bombUpdates[`negotiations/${neg.id}/offer`] = null;
            bombUpdates[`busyMap/${neg.initiatorUid}`] = null;
            bombUpdates[`busyMap/${neg.partnerUid}`] = null;
          }
        });

        await update(ref(database, `rooms/${code}/game`), bombUpdates);
        if (!actorIsBot && actualDelta !== 0) {
          void addHourlyScoreDelta(action.actorUid, actorName, actualDelta, serverNowMs, false);
        }
      } else {
        const nextBitesLeft = Math.max(0, cake.bitesLeft - 1);
        const newScore = currentScore + CLEAN_BITE_POINTS;
        const ev: GameEventEffect = {
          id: makeId('ev'),
          type: 'bite_clean',
          actorUid: action.actorUid,
          cakeId: action.cakeId,
          delta: CLEAN_BITE_POINTS,
          createdAt: serverNowMs,
        };

        await update(ref(database, `rooms/${code}/game`), {
          [`cakes/${action.cakeId}/bitesLeft`]: nextBitesLeft,
          [`scores/${action.actorUid}`]: newScore,
          [`roundStats/${action.actorUid}`]: {
            cleanBites: currentStat.cleanBites + 1,
            bombsHit: currentStat.bombsHit,
            roundDelta: currentStat.roundDelta + CLEAN_BITE_POINTS,
          },
          lastEvent: ev,
        });
        if (!actorIsBot) {
          void addHourlyScoreDelta(action.actorUid, actorName, CLEAN_BITE_POINTS, serverNowMs, false);
        }
      }
    } finally {
      inFlightActionIds.delete(action.id);
    }
  });

  actionQueue = run.catch(() => {});
  await run;
}

/**
 * Player requests a bite or sniff action (resolved securely by host against gameSecrets).
 */
export async function submitGameAction(
  code: string,
  isHost: boolean,
  action: Omit<GameActionRequest, 'id' | 'createdAt'>,
  serverNowMs: number,
): Promise<void> {
  const req: GameActionRequest = {
    ...action,
    id: makeId('act'),
    createdAt: serverNowMs,
  };
  const database = requireDb();
  await set(ref(database, `rooms/${code}/game/actions/${req.id}`), req);
  if (isHost) {
    await hostResolveAction(code, req, serverNowMs);
  }
}

/**
 * Host resolves round timeout (00:00): every player must eat all remaining cakes.
 */
export async function hostResolveRoundTimeout(
  code: string,
  players: RoomPlayer[],
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const [gameSnap, secretsSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game`)),
    get(ref(database, `rooms/${code}/gameSecrets/cakes`)),
  ]);
  if (!gameSnap.exists()) return;

  const game = gameSnap.val() as GameStateData;
  if (game.phase !== 'playing') return;

  const secrets = (secretsSnap.exists() ? secretsSnap.val() : {}) as Record<string, CakeSecret>;
  const updatedCakes: Record<string, CakeItem> = { ...(game.cakes ?? {}) };
  const updatedScores: Record<string, number> = { ...(game.scores ?? {}) };
  const updatedStats: Record<string, RoundStatEntry> = { ...(game.roundStats ?? {}) };

  players.forEach((p) => {
    if (updatedScores[p.uid] === undefined) updatedScores[p.uid] = 0;
    if (!updatedStats[p.uid]) {
      updatedStats[p.uid] = { cleanBites: 0, bombsHit: 0, roundDelta: 0 };
    }
  });

  const eliminated = game.eliminatedUids ?? {};
  const timeoutDeltaByUid: Record<string, number> = {};

  Object.values(updatedCakes).forEach((cake) => {
    if (
      cake.exploded ||
      cake.bitesLeft <= 0 ||
      cake.ownerUid === CENTER_CAKE_OWNER ||
      eliminated[cake.ownerUid]
    ) {
      return;
    }

    const secret = secrets[cake.id] ?? { bombBite: 0 };
    const startBite = cake.maxBites - cake.bitesLeft + 1;
    let score = updatedScores[cake.ownerUid] ?? 0;
    const stat = updatedStats[cake.ownerUid] ?? { cleanBites: 0, bombsHit: 0, roundDelta: 0 };

    for (let bite = startBite; bite <= cake.maxBites; bite++) {
      if (secret.bombBite === bite) {
        const nextScore = Math.max(0, score - BOMB_BITE_PENALTY);
        const delta = nextScore - score;
        score = nextScore;
        stat.bombsHit += 1;
        stat.roundDelta += delta;
        timeoutDeltaByUid[cake.ownerUid] = (timeoutDeltaByUid[cake.ownerUid] ?? 0) + delta;
        cake.exploded = true;
        cake.bitesLeft = 0;
        break;
      } else {
        score += CLEAN_BITE_POINTS;
        stat.cleanBites += 1;
        stat.roundDelta += CLEAN_BITE_POINTS;
        timeoutDeltaByUid[cake.ownerUid] =
          (timeoutDeltaByUid[cake.ownerUid] ?? 0) + CLEAN_BITE_POINTS;
        cake.bitesLeft = Math.max(0, cake.bitesLeft - 1);
      }
    }

    updatedScores[cake.ownerUid] = score;
    updatedStats[cake.ownerUid] = stat;
  });

  const lastSummary: RoundSummaryEntry[] = players
    .map((p) => ({
      uid: p.uid,
      name: p.name,
      cleanBites: updatedStats[p.uid]?.cleanBites ?? 0,
      bombsHit: updatedStats[p.uid]?.bombsHit ?? 0,
      roundDelta: updatedStats[p.uid]?.roundDelta ?? 0,
      totalScore: updatedScores[p.uid] ?? 0,
    }))
    .sort((a, b) => b.totalScore - a.totalScore);

  const ev: GameEventEffect = {
    id: makeId('ev'),
    type: 'timeout_resolve',
    actorUid: 'system',
    createdAt: serverNowMs,
  };

  await update(ref(database, `rooms/${code}/game`), {
    phase: 'round_summary',
    summaryEndsAt: serverNowMs + SUMMARY_DURATION_SECONDS * 1000,
    cakes: updatedCakes,
    scores: updatedScores,
    roundStats: updatedStats,
    lastSummary,
    busyMap: {},
    negotiations: null,
    actions: null,
    lastEvent: ev,
  });

  players.forEach((p) => {
    const delta = timeoutDeltaByUid[p.uid] ?? 0;
    if (!p.isBot && delta !== 0) {
      void addHourlyScoreDelta(p.uid, p.name, delta, serverNowMs, false);
    }
  });
}

/**
 * Open a private 1-to-1 negotiation/chat session; marks both players as Busy.
 */
export async function openNegotiation(
  code: string,
  initiatorUid: string,
  partnerUid: string,
  serverNowMs: number,
): Promise<string> {
  const database = requireDb();
  const [busySnap, elimSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/busyMap`)),
    get(ref(database, `rooms/${code}/game/eliminatedUids`)),
  ]);
  const busy = (busySnap.exists() ? busySnap.val() : {}) as Record<string, string | null>;
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;

  if (eliminated[initiatorUid]) {
    throw new Error('Bu tur elendin, pazarlık yapamazsın.');
  }
  if (eliminated[partnerUid]) {
    throw new Error('Bu oyuncu bu tur elendi, pasta verilemez.');
  }
  if (busy[initiatorUid]) {
    throw new Error('Zaten başka bir pazarlıktasın.');
  }
  if (busy[partnerUid]) {
    throw new Error('Bu oyuncu şu an meşgul.');
  }

  const negId = makeId('neg');
  const session: NegotiationSession = {
    id: negId,
    participants: {
      [initiatorUid]: true,
      [partnerUid]: true,
    },
    initiatorUid,
    partnerUid,
    status: 'active',
    createdAt: serverNowMs,
    offer: null,
  };

  await update(ref(database, `rooms/${code}/game`), {
    [`busyMap/${initiatorUid}`]: negId,
    [`busyMap/${partnerUid}`]: negId,
    [`negotiations/${negId}`]: session,
  });

  return negId;
}

export async function closeNegotiation(
  code: string,
  negId: string,
  uidA: string,
  uidB: string,
): Promise<void> {
  const database = requireDb();
  await update(ref(database, `rooms/${code}/game`), {
    [`negotiations/${negId}/status`]: 'closed',
    [`negotiations/${negId}/offer`]: null,
    [`busyMap/${uidA}`]: null,
    [`busyMap/${uidB}`]: null,
  });
}

export async function sendNegotiationMessage(
  code: string,
  negId: string,
  senderUid: string,
  senderName: string,
  text: string,
  serverNowMs: number,
): Promise<void> {
  const clean = text.trim().slice(0, 140);
  if (!clean) return;
  const database = requireDb();
  const msgRef = push(ref(database, `rooms/${code}/game/negotiations/${negId}/messages`));
  const msg: NegotiationMessage = {
    id: msgRef.key ?? makeId('msg'),
    senderUid,
    senderName,
    text: clean,
    createdAt: serverNowMs,
  };
  await set(msgRef, msg);
}

export async function giveCakeInNegotiation(
  code: string,
  negId: string,
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
  cakeId: string,
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const [cakeSnap, elimSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/cakes/${cakeId}`)),
    get(ref(database, `rooms/${code}/game/eliminatedUids`)),
  ]);
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;
  if (eliminated[fromUid] || eliminated[toUid]) return;
  if (!cakeSnap.exists()) return;
  const cake = cakeSnap.val() as CakeItem;
  if (cake.ownerUid !== fromUid || cake.exploded || cake.bitesLeft <= 0) return;

  const ev: GameEventEffect = {
    id: makeId('ev'),
    type: 'give',
    actorUid: fromUid,
    targetUid: toUid,
    cakeId,
    createdAt: serverNowMs,
  };

  await update(ref(database, `rooms/${code}/game`), {
    [`cakes/${cakeId}/ownerUid`]: toUid,
    lastEvent: ev,
  });

  await sendNegotiationMessage(
    code,
    negId,
    'system',
    'Masa',
    `${fromName}, ${toName} adlı oyuncuya bir pasta verdi.`,
    serverNowMs,
  );
}

export async function proposeSwapOffer(
  code: string,
  negId: string,
  fromUid: string,
  fromName: string,
  fromCakeId: string,
  toUid: string,
  toCakeId: string,
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const elimSnap = await get(ref(database, `rooms/${code}/game/eliminatedUids`));
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;
  if (eliminated[fromUid] || eliminated[toUid]) return;
  const offer: TradeOffer = {
    id: makeId('off'),
    type: 'swap',
    fromUid,
    fromCakeId,
    toUid,
    toCakeId,
    status: 'pending',
    createdAt: serverNowMs,
  };

  await update(ref(database, `rooms/${code}/game/negotiations/${negId}`), { offer });
  await sendNegotiationMessage(
    code,
    negId,
    'system',
    'Masa',
    `${fromName} pasta takası teklif etti.`,
    serverNowMs,
  );
}

export async function respondSwapOffer(
  code: string,
  negId: string,
  offer: TradeOffer,
  accept: boolean,
  responderName: string,
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  if (!accept) {
    await update(ref(database, `rooms/${code}/game/negotiations/${negId}/offer`), {
      status: 'rejected',
    });
    await sendNegotiationMessage(
      code,
      negId,
      'system',
      'Masa',
      `${responderName} takas teklifini reddetti.`,
      serverNowMs,
    );
    return;
  }

  const [fromCakeSnap, toCakeSnap, elimSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/cakes/${offer.fromCakeId}`)),
    get(ref(database, `rooms/${code}/game/cakes/${offer.toCakeId}`)),
    get(ref(database, `rooms/${code}/game/eliminatedUids`)),
  ]);
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;
  if (eliminated[offer.fromUid] || eliminated[offer.toUid]) {
    await update(ref(database, `rooms/${code}/game/negotiations/${negId}`), { offer: null });
    return;
  }
  if (!fromCakeSnap.exists() || !toCakeSnap.exists()) {
    await update(ref(database, `rooms/${code}/game/negotiations/${negId}`), { offer: null });
    return;
  }

  const fromCake = fromCakeSnap.val() as CakeItem;
  const toCake = toCakeSnap.val() as CakeItem;
  if (
    fromCake.ownerUid !== offer.fromUid ||
    toCake.ownerUid !== offer.toUid ||
    fromCake.exploded ||
    toCake.exploded ||
    fromCake.bitesLeft <= 0 ||
    toCake.bitesLeft <= 0
  ) {
    await update(ref(database, `rooms/${code}/game/negotiations/${negId}`), { offer: null });
    await sendNegotiationMessage(
      code,
      negId,
      'system',
      'Masa',
      'Pastalar değiştiği için takas iptal edildi.',
      serverNowMs,
    );
    return;
  }

  const ev: GameEventEffect = {
    id: makeId('ev'),
    type: 'swap',
    actorUid: offer.fromUid,
    targetUid: offer.toUid,
    createdAt: serverNowMs,
  };

  await update(ref(database, `rooms/${code}/game`), {
    [`cakes/${offer.fromCakeId}/ownerUid`]: offer.toUid,
    [`cakes/${offer.toCakeId}/ownerUid`]: offer.fromUid,
    [`negotiations/${negId}/offer`]: null,
    lastEvent: ev,
  });

  await sendNegotiationMessage(
    code,
    negId,
    'system',
    'Masa',
    `Takas kabul edildi! Pastalar yer değiştirdi.`,
    serverNowMs,
  );
}

export async function directGiveCake(
  code: string,
  fromUid: string,
  toUid: string,
  cakeId: string,
  serverNowMs: number,
): Promise<boolean> {
  const database = requireDb();
  const [cakeSnap, elimSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/cakes/${cakeId}`)),
    get(ref(database, `rooms/${code}/game/eliminatedUids`)),
  ]);
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;
  if (eliminated[fromUid] || eliminated[toUid]) return false;
  if (!cakeSnap.exists()) return false;
  const cake = cakeSnap.val() as CakeItem;
  if (cake.ownerUid !== fromUid || cake.exploded || cake.bitesLeft <= 0) return false;

  const ev: GameEventEffect = {
    id: makeId('ev'),
    type: 'give',
    actorUid: fromUid,
    targetUid: toUid,
    cakeId,
    createdAt: serverNowMs,
  };
  await update(ref(database, `rooms/${code}/game`), {
    [`cakes/${cakeId}/ownerUid`]: toUid,
    lastEvent: ev,
  });
  return true;
}

export async function directSwapCakes(
  code: string,
  fromUid: string,
  fromCakeId: string,
  toUid: string,
  toCakeId: string,
  serverNowMs: number,
): Promise<boolean> {
  const database = requireDb();
  const [fromSnap, toSnap, elimSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/cakes/${fromCakeId}`)),
    get(ref(database, `rooms/${code}/game/cakes/${toCakeId}`)),
    get(ref(database, `rooms/${code}/game/eliminatedUids`)),
  ]);
  const eliminated = (elimSnap.exists() ? elimSnap.val() : {}) as Record<string, boolean>;
  if (eliminated[fromUid] || eliminated[toUid]) return false;
  if (!fromSnap.exists() || !toSnap.exists()) return false;
  const fromCake = fromSnap.val() as CakeItem;
  const toCake = toSnap.val() as CakeItem;
  if (
    fromCake.ownerUid !== fromUid ||
    toCake.ownerUid !== toUid ||
    fromCake.exploded ||
    toCake.exploded ||
    fromCake.bitesLeft <= 0 ||
    toCake.bitesLeft <= 0
  ) {
    return false;
  }

  const ev: GameEventEffect = {
    id: makeId('ev'),
    type: 'swap',
    actorUid: fromUid,
    targetUid: toUid,
    cakeId: fromCakeId,
    createdAt: serverNowMs,
  };
  await update(ref(database, `rooms/${code}/game`), {
    [`cakes/${fromCakeId}/ownerUid`]: toUid,
    [`cakes/${toCakeId}/ownerUid`]: fromUid,
    lastEvent: ev,
  });
  return true;
}

/**
 * Atomically take the shared center cake (if player has no cakes) or swap
 * the player's selected cake with the center cake.
 */
export async function takeOrSwapCenterCake(
  code: string,
  actorUid: string,
  myCakeId: string | null,
  serverNowMs: number,
): Promise<'taken' | 'swapped' | 'unavailable'> {
  const database = requireDb();
  const gameSnap = await get(ref(database, `rooms/${code}/game`));
  if (!gameSnap.exists()) return 'unavailable';
  const game = gameSnap.val() as GameStateData;
  if (game.phase !== 'playing') return 'unavailable';
  if (game.eliminatedUids?.[actorUid]) return 'unavailable';

  let outcome: 'taken' | 'swapped' | 'unavailable' = 'unavailable';
  let ev: GameEventEffect | null = null;

  const txResult = await runTransaction(
    ref(database, `rooms/${code}/game/cakes`),
    (current: Record<string, CakeItem> | null) => {
      if (!current) return current;
      const cakes = { ...current };
      const centerCake = Object.values(cakes).find(
        (c) => c.ownerUid === CENTER_CAKE_OWNER && !c.exploded && c.bitesLeft > 0,
      );
      if (!centerCake) {
        outcome = 'unavailable';
        return; // abort transaction cleanly
      }

      const actorAliveCakes = Object.values(cakes)
        .filter((c) => c.ownerUid === actorUid && !c.exploded && c.bitesLeft > 0)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

      if (actorAliveCakes.length === 0) {
        outcome = 'taken';
        ev = {
          id: makeId('ev'),
          type: 'give',
          actorUid,
          targetUid: CENTER_CAKE_OWNER,
          cakeId: centerCake.id,
          createdAt: serverNowMs,
        };
        cakes[centerCake.id] = { ...centerCake, ownerUid: actorUid };
        return cakes;
      }

      const swapSource =
        (myCakeId ? actorAliveCakes.find((c) => c.id === myCakeId) : undefined) ??
        actorAliveCakes[0];
      if (!swapSource) {
        outcome = 'unavailable';
        return;
      }

      outcome = 'swapped';
      ev = {
        id: makeId('ev'),
        type: 'swap',
        actorUid,
        targetUid: CENTER_CAKE_OWNER,
        cakeId: centerCake.id,
        createdAt: serverNowMs,
      };
      cakes[centerCake.id] = { ...centerCake, ownerUid: actorUid };
      cakes[swapSource.id] = { ...swapSource, ownerUid: CENTER_CAKE_OWNER };
      return cakes;
    },
  );

  if (!txResult.committed || !ev) {
    return 'unavailable';
  }

  await update(ref(database, `rooms/${code}/game`), { lastEvent: ev });
  return outcome;
}

export async function hostPeekCakeNextBiteIsBomb(
  code: string,
  cake: CakeItem,
): Promise<boolean> {
  const database = requireDb();
  const secretSnap = await get(ref(database, `rooms/${code}/gameSecrets/cakes/${cake.id}`));
  if (!secretSnap.exists()) return false;
  const secret = secretSnap.val() as CakeSecret;
  const nextBiteNumber = cake.maxBites - cake.bitesLeft + 1;
  return secret.bombBite === nextBiteNumber;
}

export async function returnRoomToLobby(code: string): Promise<void> {
  const database = requireDb();
  await update(ref(database, `rooms/${code}`), {
    status: 'waiting',
    game: null,
    gameSecrets: null,
    privateResults: null,
  });
}
