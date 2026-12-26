import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, Copy, Crown, Plus, Volume2, VolumeX, X } from 'lucide-react';
import { soundFX } from '../audio/soundEffects';
import {
  addBotToRoom,
  claimHostIfMissing,
  clearDisconnectCleanup,
  configureDisconnectCleanup,
  kickPlayer,
  leaveRoom,
  sortRoomPlayers,
  subscribeToRoom,
  updatePlayerColor,
  type PlayerColor,
  type RoomData,
} from '../firebase/roomService';
import { startMatch, subscribeToServerTimeOffset } from '../game/gameService';
import { BakeryBackground } from './BakeryBackground';
import { ChefAvatar } from './ChefAvatar';

interface LobbyScreenProps {
  roomCode: string;
  currentUid: string;
  soundEnabled: boolean;
  externalNotice?: string | null;
  onToggleSound: () => void;
  onEnterGame: () => void;
  onExitToMenu: (notice?: string) => void;
}

const COLOR_DOTS: { color: PlayerColor; bg: string; ring: string; label: string }[] = [
  { color: 'red', bg: 'bg-[#E8516B]', ring: 'ring-[#9C2238]', label: 'Kırmızı' },
  { color: 'blue', bg: 'bg-[#57A6E8]', ring: 'ring-[#2367A3]', label: 'Mavi' },
  { color: 'yellow', bg: 'bg-[#EEB632]', ring: 'ring-[#A67408]', label: 'Sarı' },
  { color: 'green', bg: 'bg-[#49B854]', ring: 'ring-[#217229]', label: 'Yeşil' },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  roomCode,
  currentUid,
  soundEnabled,
  externalNotice,
  onToggleSound,
  onEnterGame,
  onExitToMenu,
}) => {
  const [room, setRoom] = useState<RoomData | null>(null);
  const [copied, setCopied] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isAddingBot, setIsAddingBot] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(externalNotice ?? null);

  const intentionalExitRef = useRef(false);
  const hasJoinedSnapshotRef = useRef(false);
  const isStartingRef = useRef(false);
  const serverOffsetRef = useRef(0);

  useEffect(() => {
    if (externalNotice) {
      setActionMessage(externalNotice);
    }
  }, [externalNotice]);

  useEffect(() => {
    const unsub = subscribeToServerTimeOffset((offset) => {
      serverOffsetRef.current = offset;
    });
    return () => unsub();
  }, []);

  // Subscribe to Realtime Database room changes
  useEffect(() => {
    hasJoinedSnapshotRef.current = false;

    const unsubscribe = subscribeToRoom(
      roomCode,
      (nextRoom) => {
        if (intentionalExitRef.current) return;

        if (!nextRoom) {
          if (hasJoinedSnapshotRef.current) {
            void clearDisconnectCleanup(roomCode, currentUid);
            onExitToMenu('Oda kapatıldı.');
          }
          return;
        }

        const playersMap = nextRoom.players ?? {};
        const selfExists = Boolean(playersMap[currentUid]);

        if (selfExists) {
          hasJoinedSnapshotRef.current = true;
          setRoom(nextRoom);

          // If previous host dropped via onDisconnect, oldest remaining player promotes self
          if (!playersMap[nextRoom.hostUid]) {
            void claimHostIfMissing(roomCode, currentUid, nextRoom);
          }

          // Do NOT switch to GameScreen on the host's optimistic local snapshot;
          // wait until startMatch() resolves on Firebase server so errors aren't swallowed!
          if (
            !isStartingRef.current &&
            (nextRoom.status === 'starting' || nextRoom.status === 'playing')
          ) {
            onEnterGame();
          }
          return;
        }

        // Player was previously in the room and is now gone => kicked by host
        if (hasJoinedSnapshotRef.current) {
          void clearDisconnectCleanup(roomCode, currentUid);
          soundFX.playWarning();
          onExitToMenu('Oda sahibi tarafından odadan çıkarıldın.');
        }
      },
      (errMessage) => {
        if (!intentionalExitRef.current) {
          onExitToMenu(errMessage);
        }
      },
    );

    return () => {
      unsubscribe();
    };
  }, [roomCode, currentUid, onEnterGame, onExitToMenu]);

  const players = useMemo(() => {
    if (!room) return [];
    return sortRoomPlayers(room.players);
  }, [room]);

  const playerCount = players.length;
  const humanCount = players.filter((p) => !p.isBot).length;
  const isOnlyPlayer = humanCount <= 1;

  // Keep onDisconnect handler synced: solo -> delete room, >=2 -> remove own seat
  useEffect(() => {
    if (!room || intentionalExitRef.current) return;
    void configureDisconnectCleanup(roomCode, currentUid, isOnlyPlayer);
  }, [roomCode, currentUid, isOnlyPlayer, Boolean(room)]);

  const isCurrentUserHost = room?.hostUid === currentUid;
  const canStartGame = isCurrentUserHost && playerCount >= 2 && room?.status === 'waiting';

  const handleCopyCode = async () => {
    soundFX.playClick();
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionMessage(`Oda kodu: ${roomCode}`);
      window.setTimeout(() => setActionMessage(null), 1800);
    }
  };

  const handleColorSelect = async (color: PlayerColor) => {
    if (!room || room.status === 'starting') return;
    soundFX.playClick();
    try {
      await updatePlayerColor(roomCode, currentUid, color);
    } catch {
      setActionMessage('Renk güncellenemedi.');
      window.setTimeout(() => setActionMessage(null), 1800);
    }
  };

  const handleKickPlayer = async (targetUid: string) => {
    if (!isCurrentUserHost || targetUid === currentUid) return;
    soundFX.playClick();
    try {
      await kickPlayer(roomCode, targetUid);
    } catch {
      setActionMessage('Oyuncu çıkarılamadı.');
      window.setTimeout(() => setActionMessage(null), 1800);
    }
  };

  const handleAddBot = async () => {
    if (!isCurrentUserHost || room?.status !== 'waiting' || isAddingBot || playerCount >= 4) {
      return;
    }
    setIsAddingBot(true);
    soundFX.playClick();
    try {
      await addBotToRoom(roomCode, players);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Bot eklenemedi.');
      window.setTimeout(() => setActionMessage(null), 1800);
    } finally {
      setIsAddingBot(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (isLeaving) return;
    setIsLeaving(true);
    intentionalExitRef.current = true;
    soundFX.playClick();
    try {
      await leaveRoom(roomCode, currentUid);
    } finally {
      onExitToMenu();
    }
  };

  const handleStartGame = async () => {
    if (!canStartGame || isStarting) return;
    setIsStarting(true);
    isStartingRef.current = true;
    setActionMessage(null);
    soundFX.playSuccess();
    try {
      await startMatch(roomCode, players, Date.now() + serverOffsetRef.current);
      onEnterGame();
    } catch (err) {
      isStartingRef.current = false;
      setIsStarting(false);
      const raw = err instanceof Error ? err.message : String(err);
      const errCode = (err as { code?: string })?.code ?? '';
      const isPermDenied = /permission/i.test(raw) || /permission/i.test(errCode);
      soundFX.playWarning();
      setActionMessage(
        isPermDenied
          ? 'Firebase kuralları güncel değil! Realtime Database → Kurallar kısmına database.rules.json içeriğini yapıştırıp Yayınla.'
          : 'Oyun başlatılamadı. İnternet bağlantını kontrol edip tekrar dene.',
      );
      window.setTimeout(() => setActionMessage(null), 7000);
    }
  };

  const slots = [0, 1, 2, 3];

  return (
    <main className="animate-menu-fade-in relative h-dvh w-screen overflow-hidden">
      {/* Warm Pastel Bakery Kitchen + Confetti */}
      <BakeryBackground animateConfetti={true} />

      {/* Top-right Sound Toggle Button */}
      <div className="absolute top-3 right-3 z-20 flex items-center sm:top-5 sm:right-6">
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#D4B185] bg-gradient-to-b from-[#FFFDF7] via-[#F7E5C8] to-[#E5C69A] text-[#7D4F27] shadow-[0_4px_0_#C29B6B,0_8px_16px_rgba(88,43,16,0.24)] transition-transform duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[2px] active:shadow-[0_2px_0_#C29B6B,0_4px_10px_rgba(88,43,16,0.22)] sm:h-13 sm:w-13"
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/60" />
          {soundEnabled ? (
            <Volume2 className="relative h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.6} />
          ) : (
            <VolumeX className="relative h-5 w-5 opacity-80 sm:h-6 sm:w-6" strokeWidth={2.6} />
          )}
        </button>
      </div>

      {/* Main Landscape Lobby Layout */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-between px-3 py-2.5 sm:px-6 sm:py-5">
        {/* Top Center: ODA KODU Plaque */}
        <div className="relative mt-0.5 flex flex-col items-center sm:mt-1">
          {/* Small Arch Tab: ODA KODU */}
          <div className="relative z-10 -mb-2.5 rounded-t-xl border-2 border-b-0 border-[#D9B16A] bg-gradient-to-b from-[#FFFDF8] to-[#F7E4C3] px-5 py-0.5 shadow-sm sm:px-7 sm:py-1">
            <span className="font-display text-[clamp(12px,1.9dvh,15px)] font-bold tracking-wider text-[#9A683B]">
              ODA KODU
            </span>
          </div>

          {/* Main Code Plaque */}
          <div className="relative flex items-center gap-3 rounded-2xl border-[3px] border-[#D9B16A] bg-gradient-to-b from-[#FFFDF8] to-[#FBF0DA] px-5 py-2 shadow-[0_8px_20px_rgba(92,48,18,0.2),inset_0_2px_0_rgba(255,255,255,0.9)] sm:gap-4 sm:px-7 sm:py-2.5">
            <span className="font-display text-[clamp(26px,4.8dvh,42px)] leading-none font-bold tracking-widest text-[#8E3143] tabular-nums">
              {roomCode}
            </span>

            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Oda kodunu kopyala"
              title="Kopyala"
              className="flex h-[clamp(32px,5dvh,42px)] w-[clamp(32px,5dvh,42px)] cursor-pointer items-center justify-center rounded-xl border-2 border-[#D9B67F] bg-gradient-to-b from-[#FFFDF8] to-[#F0D9B3] text-[#8B5B34] shadow-[0_2px_0_#C59E68] transition-transform duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[1px]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#2C8219] sm:h-5 sm:w-5" strokeWidth={2.8} />
              ) : (
                <Copy className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.4} />
              )}
            </button>

            {copied && (
              <span className="font-body absolute -bottom-7 left-1/2 -translate-x-1/2 rounded-lg border border-[#9CD694] bg-[#F1FCEB] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-[#266D1B] shadow-md">
                Kopyalandı!
              </span>
            )}
          </div>
        </div>

        {/* Middle: 4 Player Cards in One Single Row */}
        <div className="grid w-full max-w-[920px] grid-cols-4 gap-2 sm:gap-4 md:gap-5">
          {slots.map((slotIndex) => {
            const player = players[slotIndex];

            if (!player) {
              return (
                <div
                  key={`empty-${slotIndex}`}
                  className="flex h-[clamp(164px,48dvh,308px)] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D3B58C] bg-[#FFF8EB]/72 p-2 text-center shadow-[0_6px_16px_rgba(92,48,18,0.1)] backdrop-blur-[1px] sm:rounded-3xl sm:p-4"
                >
                  {/* Outline Chef Hat Icon */}
                  <svg
                    viewBox="0 0 80 72"
                    className="h-[clamp(38px,9dvh,66px)] w-auto text-[#CDAE85]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M 18 44 C 8 42, 6 24, 19 20 C 23 8, 36 7, 40 12 C 44 7, 57 8, 61 20 C 74 24, 72 42, 62 44 Z"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    />
                    <rect
                      x="18"
                      y="44"
                      width="44"
                      height="13"
                      rx="3"
                      stroke="currentColor"
                      strokeWidth="3"
                    />
                  </svg>
                  <p className="font-body mt-2 text-[clamp(11px,1.9dvh,16px)] leading-tight font-bold text-[#9F7E59]">
                    Oyuncu
                    <br />
                    bekleniyor...
                  </p>
                  {isCurrentUserHost && room?.status === 'waiting' && (
                    <button
                      type="button"
                      disabled={isAddingBot}
                      onClick={handleAddBot}
                      className="font-display mt-2.5 flex cursor-pointer items-center gap-1 rounded-xl border-b-[3px] border-[#9F4B05] bg-gradient-to-b from-[#FAB243] via-[#EC8B1E] to-[#CA670C] px-2.5 py-1 text-[clamp(10px,1.7dvh,13px)] font-bold whitespace-nowrap text-white shadow-[0_3px_8px_rgba(120,60,12,0.28)] transition-transform duration-150 hover:brightness-105 active:translate-y-[1px] active:border-b-[1px] disabled:opacity-60 sm:px-3 sm:py-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                      Bot Ekle
                    </button>
                  )}
                </div>
              );
            }

            const isSelf = player.uid === currentUid;
            const canKick = isCurrentUserHost && !player.isHost && !isSelf;

            return (
              <div
                key={player.uid}
                className={`relative flex h-[clamp(164px,48dvh,308px)] flex-col items-center justify-between rounded-2xl border-[3px] bg-gradient-to-b from-[#FFFDF8] to-[#FBF0DA] p-2 shadow-[0_10px_22px_rgba(88,43,16,0.2),inset_0_2px_0_rgba(255,255,255,0.9)] sm:rounded-3xl sm:p-3.5 ${
                  isSelf ? 'border-[#D19D49]' : 'border-[#DFBE83]'
                }`}
              >
                {/* Host Gold Crown Badge (Top-Right) */}
                {player.isHost && (
                  <div
                    title="Oda Sahibi"
                    aria-label="Oda Sahibi"
                    className="absolute -top-2.5 -right-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFF6D1] bg-gradient-to-b from-[#FFD75E] via-[#F2B329] to-[#CC8410] text-[#784605] shadow-[0_4px_10px_rgba(128,74,10,0.35)] sm:-top-3 sm:-right-3 sm:h-10 sm:w-10"
                  >
                    <Crown className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} fill="#FFF2BA" />
                  </div>
                )}

                {/* Host Kick Button (Top-Left, only host sees on other players) */}
                {canKick && (
                  <button
                    type="button"
                    onClick={() => handleKickPlayer(player.uid)}
                    aria-label={`${player.name} oyuncusunu odadan at`}
                    title="Odadan At"
                    className="absolute -top-2 -left-2 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-[#FFF2F2] bg-gradient-to-b from-[#FF6B6B] to-[#D6323A] text-white shadow-[0_3px_8px_rgba(145,25,30,0.4)] transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A71E20] active:scale-95 sm:-top-2.5 sm:-left-2.5 sm:h-8 sm:w-8"
                  >
                    <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3} />
                  </button>
                )}

                {/* Chef Portrait Frame */}
                <div className="relative aspect-square max-h-[60%] w-full overflow-hidden rounded-xl border-2 border-[#E3C89E] shadow-inner">
                  <ChefAvatar color={player.color} />
                  {player.isBot && (
                    <span className="font-display absolute right-1.5 bottom-1.5 flex items-center gap-0.5 rounded-md border border-[#FFF4D6] bg-[#6B3D1E]/90 px-1.5 py-0.5 text-[9px] leading-none font-bold tracking-wide text-[#FFE49A] shadow-sm sm:text-[10px]">
                      <Bot className="h-2.5 w-2.5 sm:h-3 sm:w-3" strokeWidth={2.5} />
                      BOT
                    </span>
                  )}
                </div>

                {/* Nickname */}
                <p className="font-display w-full truncate px-1 text-center text-[clamp(13px,2.4dvh,20px)] leading-tight font-bold text-[#5A3820]">
                  {player.name}
                </p>

                {/* Color Selection Dots (Interactive strictly on current user's own card) */}
                <div className="flex h-[clamp(20px,3.2dvh,28px)] items-center justify-center gap-1.5 sm:gap-2">
                  {isSelf &&
                    COLOR_DOTS.map((dot) => {
                      const active = player.color === dot.color;
                      return (
                        <button
                          key={dot.color}
                          type="button"
                          onClick={() => handleColorSelect(dot.color)}
                          aria-label={`Renk seç: ${dot.label}`}
                          title={dot.label}
                          className={`h-[clamp(14px,2.3dvh,20px)] w-[clamp(14px,2.3dvh,20px)] cursor-pointer rounded-full border-2 border-white shadow-sm transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-1 ${dot.bg} ${
                            active ? `scale-110 ring-2 ${dot.ring}` : 'opacity-85'
                          }`}
                        />
                      );
                    })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Center: Starting Banner / Odadan Ayrıl + Oyunu Başlat */}
        <div className="flex flex-col items-center gap-1.5">
          {room?.status === 'starting' && (
            <div
              role="status"
              aria-live="polite"
              className="font-display rounded-xl border-2 border-[#9CD694] bg-[#F1FCEB] px-4 py-1.5 text-center text-xs font-bold text-[#256D1A] shadow-md sm:text-sm"
            >
              Oyun başlıyor...
            </div>
          )}

          {actionMessage && room?.status !== 'starting' && (
            <div
              role="status"
              aria-live="polite"
              className="max-w-[92vw] rounded-lg border border-[#E7959B] bg-[#FFF0F1] px-3 py-1 text-center text-[11px] leading-snug font-bold text-[#A82735] shadow-sm sm:text-xs"
            >
              {actionMessage}
            </div>
          )}

          <div className="flex flex-nowrap items-center justify-center gap-3 sm:gap-5">
            {/* Red Odadan Ayrıl Button */}
            <div className="rounded-2xl border border-[#E1C8A3] bg-[#F8E9D2] p-[4px] shadow-[0_6px_14px_rgba(88,43,16,0.22)]">
              <button
                type="button"
                onClick={handleLeaveRoom}
                disabled={isLeaving}
                className="font-display relative flex h-[clamp(38px,6dvh,52px)] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#9F1E22] bg-gradient-to-b from-[#FF6D68] via-[#E84345] to-[#C9292E] px-[clamp(18px,3vw,34px)] text-[clamp(15px,2.3dvh,20px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.4)] transition-all duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9F1E22] active:translate-y-[2px] active:border-b-[2px] disabled:opacity-65"
              >
                <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/25" />
                <span className="relative drop-shadow-[0_1px_1px_rgba(88,10,12,0.45)]">
                  Odadan Ayrıl
                </span>
              </button>
            </div>

            {/* Green Oyunu Başlat Button (Host Only) */}
            {isCurrentUserHost && (
              <div className="rounded-2xl border border-[#E1C8A3] bg-[#F7E8D0] p-[4px] shadow-[0_6px_14px_rgba(88,43,16,0.22)]">
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!canStartGame || isStarting}
                  className={`font-display relative flex h-[clamp(38px,6dvh,52px)] items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#1D6710] bg-gradient-to-b from-[#59C93C] via-[#3DA823] to-[#267F14] px-[clamp(18px,3vw,34px)] text-[clamp(15px,2.3dvh,20px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6710] ${
                    canStartGame && !isStarting
                      ? 'cursor-pointer hover:brightness-105 active:translate-y-[2px] active:border-b-[2px]'
                      : 'cursor-not-allowed opacity-55'
                  }`}
                >
                  <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/25" />
                  <span className="relative drop-shadow-[0_1px_1px_rgba(12,56,6,0.45)]">
                    Oyunu Başlat
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Minimum 2 players note when host is solo */}
          {isCurrentUserHost && playerCount < 2 && room?.status === 'waiting' && (
            <p className="font-body text-[11px] font-bold text-[#7A4B28] sm:text-xs">
              En az 2 oyuncu gerekiyor (boş yere bot ekleyebilirsin)
            </p>
          )}
        </div>
      </div>
    </main>
  );
};
