import {
  get,
  onValue,
  ref,
  runTransaction,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import { db, isFirebaseConfigured } from './config';

export interface HourlyLeaderboardEntry {
  uid: string;
  name: string;
  score: number;
  updatedAt: number;
}

interface ClaimedNameRecord {
  uid: string;
  displayName: string;
  claimedAt: number;
}

const HOUR_MS = 3_600_000;

export function getHourBucketId(serverNowMs: number): number {
  return Math.floor(serverNowMs / HOUR_MS);
}

export function getMsUntilNextHour(serverNowMs: number): number {
  const nextBucketStart = (getHourBucketId(serverNowMs) + 1) * HOUR_MS;
  return Math.max(0, nextBucketStart - serverNowMs);
}

/**
 * Normalizes a nickname (Turkish locale lowercase + trimmed) and hex-encodes UTF-8 bytes
 * so ANY character is a guaranteed safe, collision-free Firebase RTDB key.
 */
export function encodeNicknameKey(nickname: string): string {
  const normalized = nickname.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
  const bytes = new TextEncoder().encode(normalized);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex || 'empty';
}

export async function resolveServerNowMs(database: Database): Promise<number> {
  try {
    const snap = await Promise.race([
      get(ref(database, '.info/serverTimeOffset')),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 600)),
    ]);
    const offset = snap && typeof snap.val() === 'number' ? snap.val() : 0;
    return Date.now() + offset;
  } catch {
    return Date.now();
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /permission/i.test(code) || /permission/i.test(msg);
}

/**
 * Atomically reserves a globally unique nickname for the current 1-hour window.
 * Only 1 player (uid) can own any given name per hour. Resets automatically next hour.
 */
export async function claimHourlyNickname(
  uid: string,
  displayName: string,
  serverNowMs?: number,
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const cleanName = displayName.trim().slice(0, 18);
  if (!cleanName) {
    throw new Error('Lütfen önce bir takma ad girin.');
  }

  const nowMs = serverNowMs ?? (await resolveServerNowMs(db));
  const bucketId = getHourBucketId(nowMs);
  const nameKey = encodeNicknameKey(cleanName);

  // Check if this uid already had a different name in this hour bucket
  let previousNameKey: string | null = null;
  try {
    const playerSnap = await get(ref(db, `hourlyLeaderboard/${bucketId}/players/${uid}`));
    if (playerSnap.exists()) {
      const prev = playerSnap.val() as HourlyLeaderboardEntry;
      if (prev.name) {
        const prevKey = encodeNicknameKey(prev.name);
        if (prevKey !== nameKey) {
          previousNameKey = prevKey;
        }
      }
    }
  } catch (err) {
    if (isPermissionDeniedError(err)) return;
  }

  const nameRef = ref(db, `hourlyLeaderboard/${bucketId}/names/${nameKey}`);
  let conflictDetected = false;

  try {
    const tx = await runTransaction(nameRef, (current: ClaimedNameRecord | null) => {
      if (current && current.uid !== uid) {
        conflictDetected = true;
        return; // abort
      }
      return {
        uid,
        displayName: cleanName,
        claimedAt: current?.claimedAt ?? nowMs,
      };
    });

    if (!tx.committed || conflictDetected) {
      throw new Error(
        'Bu takma ad bu saat içinde başka bir oyuncu tarafından alındı! Farklı bir isim seç.',
      );
    }
  } catch (err) {
    if (conflictDetected) {
      throw err;
    }
    if (isPermissionDeniedError(err)) {
      // Rules for hourlyLeaderboard not published yet — allow room play without breaking
      return;
    }
    // Re-check directly in case transaction aborted due to concurrent claim
    try {
      const checkSnap = await get(nameRef);
      if (checkSnap.exists()) {
        const holder = checkSnap.val() as ClaimedNameRecord;
        if (holder.uid !== uid) {
          throw new Error(
            'Bu takma ad bu saat içinde başka bir oyuncu tarafından alındı! Farklı bir isim seç.',
          );
        }
      }
    } catch (innerErr) {
      if (innerErr instanceof Error && innerErr.message.includes('takma ad')) {
        throw innerErr;
      }
    }
    throw err;
  }

  // Release old name if user changed nickname cleanly inside the same hour
  if (previousNameKey) {
    try {
      const oldRef = ref(db, `hourlyLeaderboard/${bucketId}/names/${previousNameKey}`);
      await runTransaction(oldRef, (current: ClaimedNameRecord | null) => {
        if (current && current.uid === uid) {
          return null;
        }
        return undefined;
      });
    } catch {
      // ignore cleanup failure
    }
  }

  // Ensure player appears in the current hour's leaderboard (with 0 or preserved score)
  try {
    const entryRef = ref(db, `hourlyLeaderboard/${bucketId}/players/${uid}`);
    await runTransaction(entryRef, (current: HourlyLeaderboardEntry | null) => ({
      uid,
      name: cleanName,
      score: current?.score ?? 0,
      updatedAt: current?.updatedAt ?? nowMs,
    }));
  } catch {
    // ignore non-critical registration failure
  }
}

/**
 * Adds a human player's score delta to the current 1-hour global leaderboard.
 * Strictly ignores bots (`isBot` / `bot_` prefix).
 */
export async function addHourlyScoreDelta(
  uid: string,
  displayName: string,
  delta: number,
  serverNowMs: number,
  isBot?: boolean,
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  if (!uid || isBot || uid.startsWith('bot_') || delta === 0) return;

  const bucketId = getHourBucketId(serverNowMs);
  const entryRef = ref(db, `hourlyLeaderboard/${bucketId}/players/${uid}`);
  const cleanName = displayName.trim().slice(0, 18) || 'Şef';

  try {
    await runTransaction(entryRef, (current: HourlyLeaderboardEntry | null) => {
      const prevScore = current?.score ?? 0;
      const nextScore = Math.max(0, prevScore + delta);
      return {
        uid,
        name: cleanName,
        score: nextScore,
        updatedAt: serverNowMs,
      };
    });
  } catch {
    // Never interrupt active match flow if rules or network fail
  }
}

export function subscribeToHourlyLeaderboard(
  bucketId: number,
  onData: (entries: HourlyLeaderboardEntry[]) => void,
  onPermissionError?: () => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onData([]);
    return () => {};
  }

  const listRef = ref(db, `hourlyLeaderboard/${bucketId}/players`);
  return onValue(
    listRef,
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      const raw = snap.val() as Record<string, HourlyLeaderboardEntry>;
      const entries = Object.values(raw)
        .filter((e) => e && e.uid && !e.uid.startsWith('bot_') && typeof e.score === 'number')
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          const timeDiff = (a.updatedAt ?? 0) - (b.updatedAt ?? 0);
          return timeDiff !== 0 ? timeDiff : a.name.localeCompare(b.name, 'tr-TR');
        });
      onData(entries);
    },
    (err) => {
      if (isPermissionDeniedError(err)) {
        onPermissionError?.();
      }
      onData([]);
    },
  );
}
