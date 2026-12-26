import {
  get,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { db, isFirebaseConfigured } from '../firebase/config';
import type { RoomPlayer } from '../firebase/roomService';
import {
  BOMB_BITE_PENALTY,
  CAKE_MAX_BITES,
  CLEAN_BITE_POINTS,
  COUNTDOWN_SECONDS,
  ROUND_DURATION_SECONDS,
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
    const cakeId = `c_r${round}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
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

  // Fisher-Yates shuffle so bomb cakes are distributed completely randomly.
  // For 4 players: EXACTLY 2 bomb cakes and 2 clean cakes.
  // For 3 players: 2 bomb, 1 clean. For 2 players: 1 bomb, 1 clean.
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const bombCount = shuffled.length === 0 ? 0 : Math.min(shuffled.length, Math.ceil(shuffled.length / 2));
  shuffled.forEach((cakeId, idx) => {
    if (idx < bombCount) {
      // Strictly ONE random bite (1, 2, or 3) contains the bomb — never all bites.
      secrets[cakeId] = { bombBite: 1 + Math.floor(Math.random() * CAKE_MAX_BITES) };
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
 * Host initializes Round 1 (10s countdown before 01:30 timer begins)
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

  const { cakes, secrets, roundStats } = buildRoundCakesAndSecrets(players, 1, serverNowMs);

  const gameState: GameStateData = {
    phase: 'countdown',
    round: 1,
    totalRounds: TOTAL_ROUNDS,
    countdownEndsAt: serverNowMs + COUNTDOWN_SECONDS * 1000,
    roundEndsAt: serverNowMs + (COUNTDOWN_SECONDS + ROUND_DURATION_SECONDS) * 1000,
    summaryEndsAt: 0,
    scores,
    cakes,
    roundStats,
    busyMap: {},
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
 * Host starts the 01:30 round timer once the 10s countdown reaches 0.
 */
export async function beginActiveRound(code: string, serverNowMs: number): Promise<void> {
  const database = requireDb();
  await update(ref(database, `rooms/${code}/game`), {
    phase: 'playing',
    roundEndsAt: serverNowMs + ROUND_DURATION_SECONDS * 1000,
  });
}

/**
 * Host starts the next round (2..5) with fresh cakes and a 10s countdown.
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

  const { cakes, secrets, roundStats } = buildRoundCakesAndSecrets(players, nextRound, serverNowMs);

  await update(ref(database, `rooms/${code}`), {
    'game/phase': 'countdown',
    'game/round': nextRound,
    'game/countdownEndsAt': serverNowMs + COUNTDOWN_SECONDS * 1000,
    'game/roundEndsAt': serverNowMs + (COUNTDOWN_SECONDS + ROUND_DURATION_SECONDS) * 1000,
    'game/summaryEndsAt': 0,
    'game/cakes': cakes,
    'game/roundStats': roundStats,
    'game/busyMap': {},
    'game/negotiations': null,
    'game/actions': null,
    'game/lastEvent': null,
    gameSecrets: { cakes: secrets },
    privateResults: null,
  });
}

/**
 * Host resolves a player's 'bite' or 'sniff' action against secret bomb positions.
 */
export async function hostResolveAction(
  code: string,
  action: GameActionRequest,
  serverNowMs: number,
): Promise<void> {
  const database = requireDb();
  const actionRef = ref(database, `rooms/${code}/game/actions/${action.id}`);

  // Remove action first so duplicate listeners never double-process it
  await remove(actionRef);

  const [gameSnap, secretSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game`)),
    get(ref(database, `rooms/${code}/gameSecrets/cakes/${action.cakeId}`)),
  ]);

  if (!gameSnap.exists()) return;
  const game = gameSnap.val() as GameStateData;
  if (game.phase !== 'playing') return;

  const cake = game.cakes?.[action.cakeId];
  if (!cake || cake.ownerUid !== action.actorUid || cake.exploded || cake.bitesLeft <= 0) {
    return;
  }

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
    const ev: GameEventEffect = {
      id: makeId('ev'),
      type: 'sniff',
      actorUid: action.actorUid,
      cakeId: action.cakeId,
      delta: -SNIFF_COST,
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
      [`game/roundStats/${action.actorUid}/roundDelta`]: currentStat.roundDelta - SNIFF_COST,
      'game/lastEvent': ev,
      [`privateResults/${action.actorUid}`]: privResult,
    });
    return;
  }

  // BITE action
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

    await update(ref(database, `rooms/${code}/game`), {
      [`cakes/${action.cakeId}/bitesLeft`]: 0,
      [`cakes/${action.cakeId}/exploded`]: true,
      [`scores/${action.actorUid}`]: newScore,
      [`roundStats/${action.actorUid}`]: {
        cleanBites: currentStat.cleanBites,
        bombsHit: currentStat.bombsHit + 1,
        roundDelta: currentStat.roundDelta + actualDelta,
      },
      lastEvent: ev,
    });
  } else {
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
      [`cakes/${action.cakeId}/bitesLeft`]: cake.bitesLeft - 1,
      [`scores/${action.actorUid}`]: newScore,
      [`roundStats/${action.actorUid}`]: {
        cleanBites: currentStat.cleanBites + 1,
        bombsHit: currentStat.bombsHit,
        roundDelta: currentStat.roundDelta + CLEAN_BITE_POINTS,
      },
      lastEvent: ev,
    });
  }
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

  Object.values(updatedCakes).forEach((cake) => {
    if (cake.exploded || cake.bitesLeft <= 0) return;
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
        cake.exploded = true;
        cake.bitesLeft = 0;
        break;
      } else {
        score += CLEAN_BITE_POINTS;
        stat.cleanBites += 1;
        stat.roundDelta += CLEAN_BITE_POINTS;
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
  const busySnap = await get(ref(database, `rooms/${code}/game/busyMap`));
  const busy = (busySnap.exists() ? busySnap.val() : {}) as Record<string, string | null>;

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
  const cakeSnap = await get(ref(database, `rooms/${code}/game/cakes/${cakeId}`));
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

  const [fromCakeSnap, toCakeSnap] = await Promise.all([
    get(ref(database, `rooms/${code}/game/cakes/${offer.fromCakeId}`)),
    get(ref(database, `rooms/${code}/game/cakes/${offer.toCakeId}`)),
  ]);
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
