import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { db, ensureAnonymousAuth, isFirebaseConfigured } from './config';
import { claimHourlyNickname, encodeNicknameKey } from './leaderboardService';

export type PlayerColor = 'red' | 'blue' | 'yellow' | 'green';
export type RoomStatus = 'waiting' | 'starting' | 'playing';

export interface StoredPlayer {
  name: string;
  color: PlayerColor;
  isHost: boolean;
  isBot?: boolean;
  joinedAt: number;
}

export interface RoomPlayer extends StoredPlayer {
  uid: string;
}

export interface RoomData {
  code: string;
  hostUid: string;
  status: RoomStatus;
  createdAt: number;
  players: Record<string, StoredPlayer>;
}

const ALL_COLORS: PlayerColor[] = ['blue', 'red', 'yellow', 'green'];
const BOT_NAMES: string[] = ['Şef Pamuk', 'Şef Tarçın', 'Şef Çilek', 'Şef Vanilya'];

function requireDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase yapılandırması eksik');
  }
  return db;
}

function generateFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function pickAvailableColor(players: Record<string, StoredPlayer> | undefined): PlayerColor {
  const used = new Set(Object.values(players ?? {}).map((p) => p.color));
  const preferredOrder: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];
  for (const c of preferredOrder) {
    if (!used.has(c)) return c;
  }
  return ALL_COLORS[Object.keys(players ?? {}).length % ALL_COLORS.length];
}

export async function createRoom(nickname: string): Promise<{ code: string; uid: string }> {
  const database = requireDb();
  const uid = await ensureAnonymousAuth();
  const cleanName = nickname.trim().slice(0, 18);
  await claimHourlyNickname(uid, cleanName);

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateFourDigitCode();
    const roomRef = ref(database, `rooms/${code}`);
    const existing = await get(roomRef);
    if (existing.exists()) continue;

    const now = Date.now();
    const payload = {
      hostUid: uid,
      status: 'waiting' as RoomStatus,
      createdAt: now,
      players: {
        [uid]: {
          name: cleanName,
          color: 'blue' as PlayerColor,
          isHost: true,
          joinedAt: now,
        },
      },
    };

    try {
      await set(roomRef, payload);
      return { code, uid };
    } catch {
      // Retry with a different code if another user claimed it simultaneously
    }
  }

  throw new Error('Oda oluşturulamadı, lütfen tekrar deneyin.');
}

export async function joinRoom(
  code: string,
  nickname: string,
): Promise<{ code: string; uid: string }> {
  const database = requireDb();
  const uid = await ensureAnonymousAuth();
  const cleanName = nickname.trim().slice(0, 18);
  const roomRef = ref(database, `rooms/${code}`);
  const snapshot = await get(roomRef);

  if (!snapshot.exists()) {
    throw new Error('Bu kodla oda bulunamadı');
  }

  const room = snapshot.val() as Omit<RoomData, 'code'>;
  const players = room.players ?? {};
  const isAlreadyInRoom = Boolean(players[uid]);

  if (!isAlreadyInRoom && room.status !== 'waiting') {
    throw new Error('Bu oyun çoktan başladı');
  }

  const otherCount = Object.keys(players).filter((id) => id !== uid).length;
  if (!isAlreadyInRoom && otherCount >= 4) {
    throw new Error('Oda dolu (maks. 4 kişi)');
  }

  const wantedKey = encodeNicknameKey(cleanName);
  const duplicateInRoom = Object.entries(players).some(
    ([pUid, p]) => pUid !== uid && !p.isBot && encodeNicknameKey(p.name) === wantedKey,
  );
  if (duplicateInRoom) {
    throw new Error('Bu odada bu ismi kullanan başka bir oyuncu var! Farklı bir isim seç.');
  }

  await claimHourlyNickname(uid, cleanName);

  const chosenColor = isAlreadyInRoom
    ? players[uid].color
    : pickAvailableColor(players);

  const playerRef = ref(database, `rooms/${code}/players/${uid}`);
  const nextPlayer: StoredPlayer = {
    name: cleanName,
    color: chosenColor,
    isHost: isAlreadyInRoom ? players[uid].isHost : false,
    joinedAt: isAlreadyInRoom ? players[uid].joinedAt : Date.now(),
  };

  try {
    await runTransaction(playerRef, (current) => {
      if (current) {
        return {
          ...(current as StoredPlayer),
          name: cleanName,
        };
      }
      return nextPlayer;
    });
  } catch {
    const latest = await get(roomRef);
    if (!latest.exists()) {
      throw new Error('Bu kodla oda bulunamadı');
    }
    const latestRoom = latest.val() as Omit<RoomData, 'code'>;
    if (latestRoom.status !== 'waiting') {
      throw new Error('Bu oyun çoktan başladı');
    }
    if (Object.keys(latestRoom.players ?? {}).length >= 4) {
      throw new Error('Oda dolu (maks. 4 kişi)');
    }
    throw new Error('Odaya katılınamadı, lütfen tekrar deneyin.');
  }

  return { code, uid };
}

export function subscribeToRoom(
  code: string,
  onData: (room: RoomData | null) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const database = requireDb();
  const roomRef = ref(database, `rooms/${code}`);

  return onValue(
    roomRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const val = snapshot.val() as Omit<RoomData, 'code'>;
      onData({
        code,
        hostUid: val.hostUid,
        status: val.status ?? 'waiting',
        createdAt: val.createdAt ?? 0,
        players: val.players ?? {},
      });
    },
    () => {
      onError('Oda bağlantısı kesildi.');
    },
  );
}

export async function configureDisconnectCleanup(
  code: string,
  uid: string,
  isSoloPlayer: boolean,
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const roomRef = ref(db, `rooms/${code}`);
  const playerRef = ref(db, `rooms/${code}/players/${uid}`);

  await Promise.all([onDisconnect(roomRef).cancel(), onDisconnect(playerRef).cancel()]);

  if (isSoloPlayer) {
    await onDisconnect(roomRef).remove();
  } else {
    await onDisconnect(playerRef).remove();
  }
}

export async function clearDisconnectCleanup(code: string, uid: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const roomRef = ref(db, `rooms/${code}`);
  const playerRef = ref(db, `rooms/${code}/players/${uid}`);
  await Promise.all([onDisconnect(roomRef).cancel(), onDisconnect(playerRef).cancel()]);
}

export async function updatePlayerColor(
  code: string,
  uid: string,
  color: PlayerColor,
): Promise<void> {
  const database = requireDb();
  await update(ref(database, `rooms/${code}/players/${uid}`), { color });
}

export async function kickPlayer(code: string, targetUid: string): Promise<void> {
  const database = requireDb();
  await remove(ref(database, `rooms/${code}/players/${targetUid}`));
}

export async function addBotToRoom(code: string, existingPlayers: RoomPlayer[]): Promise<void> {
  const database = requireDb();
  if (existingPlayers.length >= 4) {
    throw new Error('Oda dolu (maks. 4 kişi)');
  }

  const playersMap: Record<string, StoredPlayer> = {};
  const usedNames = new Set<string>();
  existingPlayers.forEach((p) => {
    playersMap[p.uid] = p;
    usedNames.add(p.name);
  });

  const botName =
    BOT_NAMES.find((name) => !usedNames.has(name)) ?? `Bot Şef ${existingPlayers.length + 1}`;
  const color = pickAvailableColor(playersMap);
  const botUid = `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const botPlayer: StoredPlayer = {
    name: botName,
    color,
    isHost: false,
    isBot: true,
    joinedAt: Date.now(),
  };

  await set(ref(database, `rooms/${code}/players/${botUid}`), botPlayer);
}

export async function startGame(code: string): Promise<void> {
  const database = requireDb();
  await update(ref(database, `rooms/${code}`), { status: 'starting' });
}

export async function claimHostIfMissing(
  code: string,
  currentUid: string,
  room: RoomData,
): Promise<void> {
  const database = requireDb();
  const players = room.players ?? {};
  if (players[room.hostUid]) return;

  const sortedUids = Object.entries(players)
    .filter(([, p]) => !p.isBot)
    .sort((a, b) => {
      const diff = (a[1].joinedAt ?? 0) - (b[1].joinedAt ?? 0);
      return diff !== 0 ? diff : a[0].localeCompare(b[0]);
    })
    .map(([id]) => id);

  if (sortedUids.length === 0) return;
  if (sortedUids[0] !== currentUid) return;

  await update(ref(database, `rooms/${code}`), {
    hostUid: currentUid,
    [`players/${currentUid}/isHost`]: true,
  });
}

export async function leaveRoom(code: string, uid: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  await clearDisconnectCleanup(code, uid);

  const roomRef = ref(db, `rooms/${code}`);
  const snapshot = await get(roomRef);
  if (!snapshot.exists()) return;

  const room = snapshot.val() as Omit<RoomData, 'code'>;
  const players = room.players ?? {};
  const remaining = Object.entries(players)
    .filter(([id]) => id !== uid)
    .sort((a, b) => {
      const diff = (a[1].joinedAt ?? 0) - (b[1].joinedAt ?? 0);
      return diff !== 0 ? diff : a[0].localeCompare(b[0]);
    });

  const remainingHumans = remaining.filter(([, p]) => !p.isBot);

  if (remainingHumans.length === 0) {
    await remove(roomRef);
    return;
  }

  if (room.hostUid === uid) {
    const nextHostUid = remainingHumans[0][0];
    await update(roomRef, {
      hostUid: nextHostUid,
      [`players/${uid}`]: null,
      [`players/${nextHostUid}/isHost`]: true,
    });
    return;
  }

  await remove(ref(db, `rooms/${code}/players/${uid}`));
}

export function sortRoomPlayers(players: Record<string, StoredPlayer>): RoomPlayer[] {
  return Object.entries(players)
    .map(([uid, data]) => ({ uid, ...data }))
    .sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      const diff = (a.joinedAt ?? 0) - (b.joinedAt ?? 0);
      return diff !== 0 ? diff : a.uid.localeCompare(b.uid);
    });
}
