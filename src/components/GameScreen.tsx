import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, CakeSlice, Crown, Flame, Medal, Search, Trophy, Volume2, VolumeX } from 'lucide-react';
import { soundFX } from '../audio/soundEffects';
import {
  clearDisconnectCleanup,
  configureDisconnectCleanup,
  leaveRoom,
  sortRoomPlayers,
  subscribeToRoom,
  type PlayerColor,
  type RoomData,
  type RoomPlayer,
} from '../firebase/roomService';
import {
  armCountdown,
  beginActiveRound,
  closeNegotiation,
  directGiveCake,
  directSwapCakes,
  giveCakeInNegotiation,
  hostPeekCakeNextBiteIsBomb,
  hostResolveAction,
  hostResolveRoundTimeout,
  openNegotiation,
  proposeSwapOffer,
  respondSwapOffer,
  returnRoomToLobby,
  sendNegotiationMessage,
  startNextRound,
  submitGameAction,
  subscribeToGameState,
  subscribeToPrivateSniffResult,
  subscribeToServerTimeOffset,
  takeOrSwapCenterCake,
} from '../game/gameService';
import {
  decideBotSwapResponse,
  decideBotTurnAction,
  ensureCakeMemory,
  getBotActionDelayMs,
  getBotChatReply,
  getBotGiftMessage,
  getBotGreeting,
  getBotProactiveMessage,
  pickRandom,
  type BotCakeMemory,
} from '../game/botAI';
import {
  CENTER_CAKE_OWNER,
  getRoundDurationSeconds,
  SNIFF_COST,
  type CakeItem,
  type GameStateData,
} from '../game/types';
import { GameScene3D, type ExplosionTrigger, type ReactionTrigger } from './GameScene3D';
import { NegotiationModal, PlayerPickerModal } from './NegotiationPanel';

interface GameScreenProps {
  roomCode: string;
  currentUid: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onReturnToLobby: (notice?: string) => void;
  onExitToMenu: (notice?: string) => void;
}

const COLOR_DOT_BG: Record<PlayerColor, string> = {
  red: 'bg-[#E8516B]',
  blue: 'bg-[#4EA0E6]',
  yellow: 'bg-[#EEB632]',
  green: 'bg-[#49B854]',
};

function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  roomCode,
  currentUid,
  soundEnabled,
  onToggleSound,
  onReturnToLobby,
  onExitToMenu,
}) => {
  const [room, setRoom] = useState<RoomData | null>(null);
  const [game, setGame] = useState<GameStateData | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedCakeId, setSelectedCakeId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [isActing, setIsActing] = useState(false);
  const [boomFlash, setBoomFlash] = useState(false);
  const [explosionTrigger, setExplosionTrigger] = useState<ExplosionTrigger | null>(null);
  const [reactionTrigger, setReactionTrigger] = useState<ReactionTrigger | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'clean' | 'bomb' | 'info' } | null>(
    null,
  );
  const [sniffBanner, setSniffBanner] = useState<{ result: 'clean' | 'bomb' } | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [sceneProgress, setSceneProgress] = useState(8);
  const [sceneLoadLabel, setSceneLoadLabel] = useState('Fırın hazırlanıyor...');
  const [loadingFading, setLoadingFading] = useState(false);
  const [loadingRemoved, setLoadingRemoved] = useState(false);
  const mountTimeRef = useRef<number>(Date.now());

  const lastEventIdRef = useRef<string | null>(null);
  const lastSniffIdRef = useRef<string | null>(null);
  const lastMsgCountRef = useRef<number>(0);
  const lastTickRef = useRef<number>(-1);
  const victoryPlayedRef = useRef(false);
  const phaseTriggerRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const sniffTimerRef = useRef<number | null>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasConfirmedActiveRef = useRef(false);
  const waitingBounceTimerRef = useRef<number | null>(null);
  const botNextActionRef = useRef<Record<string, number>>({});
  const botMemoryRef = useRef<Record<string, Record<string, BotCakeMemory>>>({});
  const botObservedEventIdRef = useRef<string | null>(null);
  const botRecentSniffRef = useRef<Record<string, { cakeId: string; at: number }>>({});
  const botGreetedNegRef = useRef<Set<string>>(new Set());
  const botLastRepliedMsgRef = useRef<Record<string, string>>({});
  const botHandledOfferRef = useRef<Set<string>>(new Set());
  const botNegMetaRef = useRef<
    Record<
      string,
      {
        openedAt: number;
        lastActivityAt: number;
        lastMsgCount: number;
        lastOfferKey: string;
        offeredInThisSession: boolean;
        handledRejectedOfferId?: string;
        completedTradeAt?: number;
        closedQueued?: boolean;
      }
    >
  >({});
  const botLastProactiveNegAtRef = useRef<number>(0);
  const botRoundRef = useRef<number>(0);
  const botTimersRef = useRef<Set<number>>(new Set());
  const botBusyActingRef = useRef<Set<string>>(new Set());
  const latestGameRef = useRef<GameStateData | null>(null);
  const latestPlayersRef = useRef<RoomPlayer[]>([]);
  const latestServerOffsetRef = useRef<number>(0);
  const isActingRef = useRef(false);
  const armedLoadKeyRef = useRef<string>('');
  const timeoutRunningKeyRef = useRef<string>('');
  const unmountedRef = useRef(false);

  const getServerNow = useCallback(() => Date.now() + serverOffsetMs, [serverOffsetMs]);

  const showToast = useCallback((text: string, tone: 'clean' | 'bomb' | 'info' = 'info') => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Subscribe to Firebase server time offset for synced 10s & 01:30 timers
  useEffect(() => {
    const unsub = subscribeToServerTimeOffset((offset) => {
      setServerOffsetMs(offset);
    });
    return () => unsub();
  }, []);

  // Subscribe to room metadata (guarded against transient optimistic/stale 'waiting' snapshots)
  useEffect(() => {
    hasConfirmedActiveRef.current = false;
    const unsub = subscribeToRoom(
      roomCode,
      (nextRoom) => {
        if (!nextRoom) {
          void clearDisconnectCleanup(roomCode, currentUid);
          onExitToMenu('Oda kapatıldı.');
          return;
        }
        if (nextRoom.status === 'waiting') {
          if (hasConfirmedActiveRef.current) {
            onReturnToLobby();
            return;
          }
          if (waitingBounceTimerRef.current === null) {
            waitingBounceTimerRef.current = window.setTimeout(() => {
              waitingBounceTimerRef.current = null;
              if (!hasConfirmedActiveRef.current) {
                onReturnToLobby(
                  'Firebase Realtime Database kuralları oyunu onaylamadı (database.rules.json güncel mi?).',
                );
              }
            }, 2200);
          }
          return;
        }

        hasConfirmedActiveRef.current = true;
        if (waitingBounceTimerRef.current !== null) {
          window.clearTimeout(waitingBounceTimerRef.current);
          waitingBounceTimerRef.current = null;
        }

        if (!nextRoom.players?.[currentUid]) {
          void clearDisconnectCleanup(roomCode, currentUid);
          onExitToMenu('Odadan çıkarıldın.');
          return;
        }
        setRoom(nextRoom);
      },
      (err) => onExitToMenu(err),
    );
    return () => {
      if (waitingBounceTimerRef.current !== null) {
        window.clearTimeout(waitingBounceTimerRef.current);
        waitingBounceTimerRef.current = null;
      }
      unsub();
    };
  }, [roomCode, currentUid, onReturnToLobby, onExitToMenu]);

  // Subscribe to game state
  useEffect(() => {
    const unsub = subscribeToGameState(
      roomCode,
      (nextGame) => {
        setGame(nextGame);
      },
      (err) => {
        const isPerm = /permission/i.test(err.message);
        onReturnToLobby(
          isPerm
            ? 'Oyun verisine erişim reddedildi! Realtime Database kurallarını güncelle (database.rules.json).'
            : 'Oyun bağlantısı kesildi.',
        );
      },
    );
    return () => unsub();
  }, [roomCode, onReturnToLobby]);

  // Subscribe to private sniff result (only readable by currentUid & host)
  useEffect(() => {
    const unsub = subscribeToPrivateSniffResult(roomCode, currentUid, (res) => {
      if (!res || res.id === lastSniffIdRef.current) return;
      lastSniffIdRef.current = res.id;
      if (sniffTimerRef.current !== null) window.clearTimeout(sniffTimerRef.current);
      setSniffBanner({ result: res.result });
      sniffTimerRef.current = window.setTimeout(() => setSniffBanner(null), 3200);
    });
    return () => unsub();
  }, [roomCode, currentUid]);

  const players = useMemo(() => (room ? sortRoomPlayers(room.players) : []), [room]);
  const playersByUid = useMemo(() => {
    const map: Record<string, (typeof players)[number]> = {};
    players.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [players]);
  const isHost = room?.hostUid === currentUid;
  const selfPlayer = players.find((p) => p.uid === currentUid);

  // Keep latest snapshots in refs for the steady Bot AI loop
  latestGameRef.current = game;
  latestPlayersRef.current = players;
  latestServerOffsetRef.current = serverOffsetMs;

  // Keep disconnect cleanup synced (count only human players)
  const humanCount = players.filter((p) => !p.isBot).length;
  useEffect(() => {
    if (!room) return;
    void configureDisconnectCleanup(roomCode, currentUid, humanCount <= 1);
  }, [roomCode, currentUid, humanCount, Boolean(room)]);

  // Live clock tick (polls every 250ms, ONLY triggers re-render when the whole second changes — 4x fewer renders!)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = Date.now() + serverOffsetMs;
      setNowMs((prev) => (Math.floor(prev / 1000) !== Math.floor(next / 1000) ? next : prev));
    }, 250);
    return () => window.clearInterval(interval);
  }, [serverOffsetMs]);

  const handleLoadProgress = useCallback((progress: number, label: string) => {
    setSceneProgress((prev) => Math.max(prev, progress));
    setSceneLoadLabel(label);
  }, []);

  const handleSceneReady = useCallback(() => {
    setSceneProgress(100);
    setSceneLoadLabel('Hazır!');
    setSceneReady(true);
  }, []);

  const handleSelectCake = useCallback((cakeId: string) => {
    soundFX.playClick();
    setSelectedCakeId(cakeId);
  }, []);

  const dataReady = Boolean(room && game);
  const isFullyLoaded = dataReady && sceneReady;

  // Fade out loading screen only once BOTH Firebase data AND warmed 3D scene (with entities) are ready
  useEffect(() => {
    if (loadingRemoved) return;
    if (!isFullyLoaded) return;
    const elapsed = Date.now() - mountTimeRef.current;
    const settleDelay = Math.max(260, 420 - elapsed);
    const fadeTimer = window.setTimeout(() => {
      setLoadingFading(true);
    }, settleDelay);
    const removeTimer = window.setTimeout(() => {
      setLoadingRemoved(true);
    }, settleDelay + 340);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [isFullyLoaded, loadingRemoved]);

  // Safety fallback so a slow/unusual GPU driver can never hang the loading overlay forever
  useEffect(() => {
    const fallback = window.setTimeout(() => {
      setSceneReady(true);
    }, 14000);
    return () => window.clearTimeout(fallback);
  }, []);

  // Host arms the 3-second countdown ONLY AFTER the loading screen finishes and starts fading out
  useEffect(() => {
    if (!isHost || !game || game.phase !== 'countdown' || !game.waitingForLoad) {
      return;
    }
    if (!loadingFading) return;
    const key = `${game.round}_${game.countdownEndsAt}`;
    if (armedLoadKeyRef.current === key) return;
    armedLoadKeyRef.current = key;
    const roundDur = game.roundDurationSeconds ?? getRoundDurationSeconds(players.length);
    void armCountdown(roomCode, getServerNow(), roundDur);
  }, [isHost, game, loadingFading, roomCode, getServerNow, players.length]);

  // Safety fallback: if host somehow hasn't armed countdown 12s after room+game loaded, arm anyway
  useEffect(() => {
    if (!isHost || !room || !game || game.phase !== 'countdown' || !game.waitingForLoad) return;
    const timer = window.setTimeout(() => {
      const g = latestGameRef.current;
      if (!g || g.phase !== 'countdown' || !g.waitingForLoad) return;
      const key = `${g.round}_${g.countdownEndsAt}`;
      if (armedLoadKeyRef.current === key) return;
      armedLoadKeyRef.current = key;
      const roundDur = g.roundDurationSeconds ?? getRoundDurationSeconds(latestPlayersRef.current.length);
      void armCountdown(roomCode, Date.now() + latestServerOffsetRef.current, roundDur);
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [isHost, Boolean(room), game?.phase, game?.round, game?.waitingForLoad, roomCode]);

  // Cleanup timers on unmount
  useEffect(() => {
    const pendingBotTimers = botTimersRef.current;
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (sniffTimerRef.current !== null) window.clearTimeout(sniffTimerRef.current);
      if (waitingBounceTimerRef.current !== null) window.clearTimeout(waitingBounceTimerRef.current);
      pendingBotTimers.forEach((id) => window.clearTimeout(id));
      pendingBotTimers.clear();
    };
  }, []);

  // Host listener to resolve pending bite/sniff actions against hidden gameSecrets
  useEffect(() => {
    if (!isHost || !game?.actions) return;
    const list = Object.values(game.actions);
    if (list.length === 0) return;
    list.forEach((act) => {
      void hostResolveAction(roomCode, act, getServerNow());
    });
  }, [isHost, game?.actions, roomCode, getServerNow]);

  // Host timer phase transitions: countdown -> playing -> live auto-eat on timeout -> round_summary -> next round / finished
  useEffect(() => {
    if (!isHost || !game) return;
    const serverNow = nowMs;

    if (game.phase === 'countdown') {
      // Wait for loading screen to finish & armCountdown before starting Round 1!
      if (game.waitingForLoad) return;
      if (serverNow >= game.countdownEndsAt) {
        const key = `begin_${game.round}`;
        if (phaseTriggerRef.current !== key) {
          phaseTriggerRef.current = key;
          const roundDur = game.roundDurationSeconds ?? getRoundDurationSeconds(players.length);
          void beginActiveRound(roomCode, serverNow, roundDur);
        }
      }
    } else if (game.phase === 'playing') {
      const allCakes = Object.values(game.cakes ?? {});
      const eliminated = game.eliminatedUids ?? {};
      const anyAlivePlayer = players.some((p) => !eliminated[p.uid]);
      const anyPlayableCake =
        anyAlivePlayer &&
        allCakes.some(
          (c) =>
            !c.exploded &&
            c.bitesLeft > 0 &&
            (c.ownerUid === CENTER_CAKE_OWNER || !eliminated[c.ownerUid]),
        );
      const noneLeft = allCakes.length > 0 && !anyPlayableCake;
      if (serverNow >= game.roundEndsAt) {
        const timeoutKey = `timeout_seq_${game.round}_${game.roundEndsAt}`;
        if (timeoutRunningKeyRef.current !== timeoutKey) {
          timeoutRunningKeyRef.current = timeoutKey;
          const targetRound = game.round;

          const sleep = (ms: number) =>
            new Promise<void>((resolve) => {
              const id = window.setTimeout(() => {
                botTimersRef.current.delete(id);
                resolve();
              }, ms);
              botTimersRef.current.add(id);
            });

          void (async () => {
            // Live sequential auto-eat: eat remaining cakes one bite at a time so everyone watches!
            for (let step = 0; step < 60; step++) {
              if (unmountedRef.current) return;
              const g = latestGameRef.current;
              if (!g || g.phase !== 'playing' || g.round !== targetRound) return;

              const elimMap = g.eliminatedUids ?? {};
              const remaining = Object.values(g.cakes ?? {})
                .filter((c) => !c.exploded && c.bitesLeft > 0 && c.ownerUid !== CENTER_CAKE_OWNER && !elimMap[c.ownerUid])
                .sort(
                  (a, b) =>
                    a.ownerUid.localeCompare(b.ownerUid) ||
                    a.createdAt - b.createdAt ||
                    a.id.localeCompare(b.id),
                );

              if (remaining.length === 0) break;

              const nextCake = remaining[0];
              const prevEventId = g.lastEvent?.id ?? null;

              try {
                await submitGameAction(
                  roomCode,
                  true,
                  { type: 'bite', actorUid: nextCake.ownerUid, cakeId: nextCake.id },
                  Date.now() + latestServerOffsetRef.current,
                );
              } catch {
                // Retry next step or break if state moved on
              }

              // Wait briefly for lastEvent snapshot to update so we know if it was a bomb
              let wasBomb = false;
              for (let w = 0; w < 6; w++) {
                await sleep(60);
                if (unmountedRef.current) return;
                const after = latestGameRef.current;
                if (!after || after.phase !== 'playing' || after.round !== targetRound) return;
                if (after.lastEvent && after.lastEvent.id !== prevEventId) {
                  wasBomb = after.lastEvent.type === 'bite_bomb';
                  break;
                }
                const afterCake = after.cakes?.[nextCake.id];
                if (afterCake?.exploded) {
                  wasBomb = true;
                  break;
                }
              }

              await sleep(wasBomb ? 1250 : 680);
            }

            if (unmountedRef.current) return;
            const gFinal = latestGameRef.current;
            if (!gFinal || gFinal.phase !== 'playing' || gFinal.round !== targetRound) return;
            await sleep(850);
            if (unmountedRef.current) return;
            const gConfirm = latestGameRef.current;
            if (!gConfirm || gConfirm.phase !== 'playing' || gConfirm.round !== targetRound) return;

            await hostResolveRoundTimeout(
              roomCode,
              latestPlayersRef.current,
              Date.now() + latestServerOffsetRef.current,
            );
          })();
        }
      } else if (noneLeft) {
        const key = `all_eaten_${game.round}`;
        if (phaseTriggerRef.current !== key) {
          phaseTriggerRef.current = key;
          const timerId = window.setTimeout(() => {
            botTimersRef.current.delete(timerId);
            const g = latestGameRef.current;
            if (!g || g.phase !== 'playing' || g.round !== game.round) return;
            void hostResolveRoundTimeout(
              roomCode,
              latestPlayersRef.current,
              Date.now() + latestServerOffsetRef.current,
            );
          }, 950);
          botTimersRef.current.add(timerId);
        }
      }
    } else if (game.phase === 'round_summary' && serverNow >= game.summaryEndsAt) {
      const key = `next_${game.round}`;
      if (phaseTriggerRef.current !== key) {
        phaseTriggerRef.current = key;
        void startNextRound(roomCode, players, game, serverNow);
      }
    }
  }, [isHost, game, nowMs, players, roomCode]);

  // Reset bot memory & negotiation trackers when a new round begins
  useEffect(() => {
    if (!game) return;
    if (botRoundRef.current !== game.round) {
      botRoundRef.current = game.round;
      botMemoryRef.current = {};
      botObservedEventIdRef.current = null;
      botRecentSniffRef.current = {};
      botNextActionRef.current = {};
      botGreetedNegRef.current.clear();
      botLastRepliedMsgRef.current = {};
      botHandledOfferRef.current.clear();
      botNegMetaRef.current = {};
      botBusyActingRef.current.clear();
      botLastProactiveNegAtRef.current = Date.now() - 4000;
    }
  }, [game?.round]);

  // Host-only Pro Bot AI loop: Bayesian bomb counting, per-bot private memory,
  // center cake claiming/swapping, leader-targeted negotiations, and auto-closing stalls.
  useEffect(() => {
    if (!isHost) return;

    const scheduleBot = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        botTimersRef.current.delete(id);
        fn();
      }, delayMs);
      botTimersRef.current.add(id);
    };

    const getBotMem = (botUid: string): Record<string, BotCakeMemory> => {
      if (!botMemoryRef.current[botUid]) {
        botMemoryRef.current[botUid] = {};
      }
      return botMemoryRef.current[botUid];
    };

    const interval = window.setInterval(() => {
      const g = latestGameRef.current;
      const plist = latestPlayersRef.current;
      if (!g || g.phase !== 'playing') return;

      const bots = plist.filter((p) => p.isBot);
      if (bots.length === 0) return;

      const now = Date.now();
      const serverNow = now + latestServerOffsetRef.current;
      // Pause Bot AI once round clock hits 00:00 so sequential live auto-eat owns the finale
      if (serverNow >= g.roundEndsAt) return;
      const timeLeftSec = Math.max(0, (g.roundEndsAt - serverNow) / 1000);
      const busy = g.busyMap ?? {};
      const eliminated = g.eliminatedUids ?? {};
      const scores = g.scores ?? {};
      const allCakes = Object.values(g.cakes ?? {});
      const liveCenterCake =
        allCakes.find((c) => c.ownerUid === CENTER_CAKE_OWNER && !c.exploded && c.bitesLeft > 0) ??
        null;

      // Passive public table observation: watch opponents' sniffs, bites, and suspicious swaps/gives
      const lastEv = g.lastEvent;
      if (lastEv && lastEv.id !== botObservedEventIdRef.current) {
        botObservedEventIdRef.current = lastEv.id;
        if (lastEv.type === 'sniff' && lastEv.cakeId) {
          botRecentSniffRef.current[lastEv.actorUid] = { cakeId: lastEv.cakeId, at: now };
        } else if (lastEv.type === 'bite_clean' && lastEv.cakeId) {
          delete botRecentSniffRef.current[lastEv.actorUid];
          bots.forEach((b) => {
            const mem = botMemoryRef.current[b.uid]?.[lastEv.cakeId!];
            if (mem) mem.suspiciousFromOpponent = false;
          });
        } else if (lastEv.type === 'swap' || lastEv.type === 'give') {
          const sniffed = botRecentSniffRef.current[lastEv.actorUid];
          if (sniffed && now - sniffed.at < 25000 && (!lastEv.cakeId || lastEv.cakeId === sniffed.cakeId)) {
            // Actor sniffed that cake and then passed/swapped instead of eating it — flag suspicion for bots!
            bots.forEach((b) => {
              if (b.uid === lastEv.actorUid) return;
              const mem = ensureCakeMemory(getBotMem(b.uid), sniffed.cakeId);
              mem.suspiciousFromOpponent = true;
            });
            delete botRecentSniffRef.current[lastEv.actorUid];
          }
        }
      }

      bots.forEach((bot) => {
        if (eliminated[bot.uid]) return;
        if (busy[bot.uid]) return;
        if (botBusyActingRef.current.has(bot.uid)) return;

        const nextAllowed = botNextActionRef.current[bot.uid] ?? 0;
        if (nextAllowed === 0) {
          botNextActionRef.current[bot.uid] = now + 350 + Math.random() * 550;
          return;
        }
        if (now < nextAllowed) return;

        const botOwnedCakes = allCakes.filter(
          (c) => c.ownerUid === bot.uid && !c.exploded && c.bitesLeft > 0,
        );
        const botScore = scores[bot.uid] ?? 0;
        const maxOtherScore = plist.reduce((max, p) => {
          if (p.uid === bot.uid) return max;
          return Math.max(max, scores[p.uid] ?? 0);
        }, 0);

        const availableRivals = plist.filter(
          (p) => p.uid !== bot.uid && !busy[p.uid] && !eliminated[p.uid],
        );
        const botMem = getBotMem(bot.uid);
        const allowProactiveTrade = now - botLastProactiveNegAtRef.current > 2800;

        const decision = decideBotTurnAction({
          bot,
          aliveCakes: botOwnedCakes,
          allCakes,
          centerCake: liveCenterCake,
          availableRivals,
          scores,
          score: botScore,
          maxOtherScore,
          timeLeftSec,
          botMemory: botMem,
          allowProactiveTrade,
        });

        botNextActionRef.current[bot.uid] = now + getBotActionDelayMs(bot, timeLeftSec);

        if (decision.action === 'take_center') {
          if (!liveCenterCake) return;
          botBusyActingRef.current.add(bot.uid);
          void (async () => {
            try {
              await takeOrSwapCenterCake(roomCode, bot.uid, null, serverNow);
            } finally {
              botBusyActingRef.current.delete(bot.uid);
            }
          })();
          return;
        }

        if (decision.action === 'swap_center' && decision.cake && liveCenterCake) {
          const cakeToDump = decision.cake;
          if (decision.knownBombCake?.id === cakeToDump.id) {
            ensureCakeMemory(botMem, cakeToDump.id).dumpedByMe = true;
          }
          botBusyActingRef.current.add(bot.uid);
          void (async () => {
            try {
              await takeOrSwapCenterCake(roomCode, bot.uid, cakeToDump.id, serverNow);
            } finally {
              botBusyActingRef.current.delete(bot.uid);
            }
          })();
          return;
        }

        if (decision.action === 'proactive_trade' && decision.cake && decision.targetUid) {
          const target = plist.find((p) => p.uid === decision.targetUid);
          if (!target || busy[target.uid] || eliminated[target.uid]) return;
          const offerCake = decision.cake;
          const targetCake = decision.targetCake ?? null;
          const knowsBomb = decision.knownBombCake?.id === offerCake.id;
          const shouldGiveInsteadOfSwap = Boolean(decision.preferGive || !targetCake);

          botLastProactiveNegAtRef.current = now;
          botNextActionRef.current[bot.uid] = now + 1450;
          botBusyActingRef.current.add(bot.uid);

          if (target.isBot) {
            void (async () => {
              try {
                if (shouldGiveInsteadOfSwap) {
                  if (knowsBomb) ensureCakeMemory(botMem, offerCake.id).dumpedByMe = true;
                  await directGiveCake(roomCode, bot.uid, target.uid, offerCake.id, serverNow);
                } else if (targetCake) {
                  // Receiving bot runs its own honest pro evaluation before accepting a direct swap!
                  const targetEval = decideBotSwapResponse({
                    bot: target,
                    botCake: targetCake,
                    partnerCake: offerCake,
                    allCakes,
                    botScore: scores[target.uid] ?? 0,
                    partnerScore: botScore,
                    timeLeftSec,
                    botMemory: getBotMem(target.uid),
                  });
                  if (targetEval.accept) {
                    if (knowsBomb) ensureCakeMemory(botMem, offerCake.id).dumpedByMe = true;
                    await directSwapCakes(
                      roomCode,
                      bot.uid,
                      offerCake.id,
                      target.uid,
                      targetCake.id,
                      serverNow,
                    );
                  } else if (knowsBomb && (botOwnedCakes.length >= 2 || timeLeftSec <= 11)) {
                    // Partner saw through the swap; force-gift the bomb rather than taking -100!
                    ensureCakeMemory(botMem, offerCake.id).dumpedByMe = true;
                    await directGiveCake(roomCode, bot.uid, target.uid, offerCake.id, serverNow);
                  }
                }
              } finally {
                botBusyActingRef.current.delete(bot.uid);
              }
            })();
            return;
          }

          // Human target: open real negotiation modal + chat + offer/gift!
          void (async () => {
            try {
              const negId = await openNegotiation(roomCode, bot.uid, target.uid, serverNow);
              botGreetedNegRef.current.add(negId);
              botNegMetaRef.current[negId] = {
                openedAt: Date.now(),
                lastActivityAt: Date.now(),
                lastMsgCount: 0,
                lastOfferKey: 'none_none',
                offeredInThisSession: true,
              };

              scheduleBot(240, () => {
                const curNeg = latestGameRef.current?.negotiations?.[negId];
                if (!curNeg || curNeg.status !== 'active') return;
                void sendNegotiationMessage(
                  roomCode,
                  negId,
                  bot.uid,
                  bot.name,
                  shouldGiveInsteadOfSwap
                    ? getBotGiftMessage(knowsBomb)
                    : getBotProactiveMessage(knowsBomb),
                  Date.now() + latestServerOffsetRef.current,
                );
              });

              if (shouldGiveInsteadOfSwap) {
                scheduleBot(540, () => {
                  const curNeg = latestGameRef.current?.negotiations?.[negId];
                  if (!curNeg || curNeg.status !== 'active') return;
                  if (knowsBomb) ensureCakeMemory(botMem, offerCake.id).dumpedByMe = true;
                  const meta = botNegMetaRef.current[negId];
                  if (meta) meta.completedTradeAt = Date.now();
                  void giveCakeInNegotiation(
                    roomCode,
                    negId,
                    bot.uid,
                    bot.name,
                    target.uid,
                    target.name,
                    offerCake.id,
                    Date.now() + latestServerOffsetRef.current,
                  );
                });
              } else if (offerCake && targetCake) {
                scheduleBot(500, () => {
                  const curNeg = latestGameRef.current?.negotiations?.[negId];
                  if (!curNeg || curNeg.status !== 'active' || curNeg.offer) return;
                  void proposeSwapOffer(
                    roomCode,
                    negId,
                    bot.uid,
                    bot.name,
                    offerCake.id,
                    target.uid,
                    targetCake.id,
                    Date.now() + latestServerOffsetRef.current,
                  );
                });
              }
            } catch {
              // Player may have become busy simultaneously
            } finally {
              botBusyActingRef.current.delete(bot.uid);
            }
          })();
          return;
        }

        if (decision.action === 'wait' || !decision.cake) return;

        const chosenCake = decision.cake;
        const nextBite = chosenCake.maxBites - chosenCake.bitesLeft + 1;
        botBusyActingRef.current.add(bot.uid);

        if (decision.action === 'sniff') {
          void (async () => {
            try {
              const isBomb = await hostPeekCakeNextBiteIsBomb(roomCode, chosenCake);
              await submitGameAction(
                roomCode,
                true,
                { type: 'sniff', actorUid: bot.uid, cakeId: chosenCake.id },
                serverNow,
              );
              const mem = ensureCakeMemory(botMem, chosenCake.id);
              if (isBomb) {
                mem.knownBombBite = nextBite;
              } else if (!mem.knownCleanBites.includes(nextBite)) {
                mem.knownCleanBites.push(nextBite);
              }
            } finally {
              botBusyActingRef.current.delete(bot.uid);
            }
          })();
        } else {
          void (async () => {
            try {
              await submitGameAction(
                roomCode,
                true,
                { type: 'bite', actorUid: bot.uid, cakeId: chosenCake.id },
                serverNow,
              );
            } finally {
              botBusyActingRef.current.delete(bot.uid);
            }
          })();
        }
      });

      // Handle active negotiations involving a bot (chat, respond, proactive counter-offer, & clean exit!)
      const negs = Object.values(g.negotiations ?? {});
      negs.forEach((neg) => {
        if (neg.status !== 'active') return;
        const botMember = plist.find(
          (p) => p.isBot && (p.uid === neg.initiatorUid || p.uid === neg.partnerUid),
        );
        if (!botMember) return;

        const partnerMember = plist.find(
          (p) => p.uid !== botMember.uid && (p.uid === neg.initiatorUid || p.uid === neg.partnerUid),
        );
        const botMem = getBotMem(botMember.uid);
        const msgs = Object.values(neg.messages ?? {}).sort((a, b) => a.createdAt - b.createdAt);
        const offer = neg.offer ?? null;
        const offerKey = `${offer?.id ?? 'none'}_${offer?.status ?? 'none'}`;

        let meta = botNegMetaRef.current[neg.id];
        if (!meta) {
          meta = {
            openedAt: now,
            lastActivityAt: now,
            lastMsgCount: msgs.length,
            lastOfferKey: offerKey,
            offeredInThisSession: false,
          };
          botNegMetaRef.current[neg.id] = meta;
        }
        if (msgs.length !== meta.lastMsgCount || offerKey !== meta.lastOfferKey) {
          meta.lastMsgCount = msgs.length;
          meta.lastOfferKey = offerKey;
          meta.lastActivityAt = now;
        }

        if (meta.closedQueued) return;

        // Detect system confirmation of completed trade/give
        const latestSysMsg = [...msgs].reverse().find((m) => m.senderUid === 'system');
        if (
          latestSysMsg &&
          (latestSysMsg.text.includes('Takas kabul edildi') ||
            latestSysMsg.text.includes('pasta verdi')) &&
          !meta.completedTradeAt
        ) {
          meta.completedTradeAt = now;
        }

        // Context flags for bot chat replies
        const botCakesInNeg = allCakes.filter(
          (c) => c.ownerUid === botMember.uid && !c.exploded && c.bitesLeft > 0,
        );
        const knowsOwnIsBomb = botCakesInNeg.some((c) => {
          const nextBite = c.maxBites - c.bitesLeft + 1;
          return botMem[c.id]?.knownBombBite === nextBite;
        });
        const knowsOwnIsClean = botCakesInNeg.some((c) => {
          const nextBite = c.maxBites - c.bitesLeft + 1;
          return botMem[c.id]?.knownCleanBites?.includes(nextBite);
        });

        // A. Emergency / Completed / Stale Auto-Close so bots never stay locked in busyMap!
        if (timeLeftSec <= 4.5) {
          meta.closedQueued = true;
          void sendNegotiationMessage(
            roomCode,
            neg.id,
            botMember.uid,
            botMember.name,
            'Süre bitiyor şef, masaya dönüyorum!',
            serverNow,
          ).finally(() => {
            scheduleBot(320, () => {
              void closeNegotiation(roomCode, neg.id, neg.initiatorUid, neg.partnerUid);
            });
          });
          return;
        }

        if (meta.completedTradeAt && now - meta.completedTradeAt >= 1250) {
          meta.closedQueued = true;
          void closeNegotiation(roomCode, neg.id, neg.initiatorUid, neg.partnerUid);
          return;
        }

        if (offer && offer.status === 'rejected' && offer.fromUid === botMember.uid && now - meta.lastActivityAt >= 1500) {
          meta.closedQueued = true;
          void closeNegotiation(roomCode, neg.id, neg.initiatorUid, neg.partnerUid);
          return;
        }

        if (now - meta.lastActivityAt >= 6800) {
          meta.closedQueued = true;
          void sendNegotiationMessage(
            roomCode,
            neg.id,
            botMember.uid,
            botMember.name,
            'Fazla uzadı şef, ben pastama dönüyorum!',
            serverNow,
          ).finally(() => {
            scheduleBot(420, () => {
              void closeNegotiation(roomCode, neg.id, neg.initiatorUid, neg.partnerUid);
            });
          });
          return;
        }

        // B. One-time personality greeting
        if (!botGreetedNegRef.current.has(neg.id)) {
          botGreetedNegRef.current.add(neg.id);
          scheduleBot(220 + Math.random() * 200, () => {
            const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
            if (!currentNeg || currentNeg.status !== 'active') return;
            void sendNegotiationMessage(
              roomCode,
              neg.id,
              botMember.uid,
              botMember.name,
              getBotGreeting(botMember),
              Date.now() + latestServerOffsetRef.current,
            );
          });
        }

        // C. Context-aware reply to newest human message
        const latestMsg = msgs[msgs.length - 1];
        if (
          latestMsg &&
          latestMsg.senderUid !== 'system' &&
          latestMsg.senderUid !== botMember.uid &&
          botLastRepliedMsgRef.current[neg.id] !== latestMsg.id
        ) {
          const sender = plist.find((p) => p.uid === latestMsg.senderUid);
          if (sender && !sender.isBot) {
            botLastRepliedMsgRef.current[neg.id] = latestMsg.id;
            const replyText = getBotChatReply(botMember, latestMsg.text, {
              knowsOwnIsBomb,
              knowsOwnIsClean,
              scoreDiff: (scores[botMember.uid] ?? 0) - (scores[sender.uid] ?? 0),
            });
            scheduleBot(280 + Math.random() * 240, () => {
              const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
              if (!currentNeg || currentNeg.status !== 'active') return;
              void sendNegotiationMessage(
                roomCode,
                neg.id,
                botMember.uid,
                botMember.name,
                replyText,
                Date.now() + latestServerOffsetRef.current,
              );
            });
          }
        }

        // D. Evaluate incoming pending swap offer with Bayesian EV + full sniff memory
        if (
          offer &&
          offer.status === 'pending' &&
          offer.toUid === botMember.uid &&
          !botHandledOfferRef.current.has(offer.id)
        ) {
          botHandledOfferRef.current.add(offer.id);
          const evalResult = decideBotSwapResponse({
            bot: botMember,
            session: neg,
            botCake: g.cakes?.[offer.toCakeId],
            partnerCake: g.cakes?.[offer.fromCakeId],
            allCakes,
            botScore: scores[botMember.uid] ?? 0,
            partnerScore: partnerMember ? (scores[partnerMember.uid] ?? 0) : 0,
            timeLeftSec,
            botMemory: botMem,
          });
          if (evalResult.accept && knowsOwnIsBomb && offer.toCakeId) {
            ensureCakeMemory(botMem, offer.toCakeId).dumpedByMe = true;
          }
          scheduleBot(380 + Math.random() * 280, () => {
            const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
            if (
              !currentNeg ||
              currentNeg.status !== 'active' ||
              !currentNeg.offer ||
              currentNeg.offer.id !== offer.id ||
              currentNeg.offer.status !== 'pending'
            ) {
              return;
            }
            const tNow = Date.now() + latestServerOffsetRef.current;
            void respondSwapOffer(
              roomCode,
              neg.id,
              currentNeg.offer,
              evalResult.accept,
              botMember.name,
              tNow,
            );
            scheduleBot(220, () => {
              const afterNeg = latestGameRef.current?.negotiations?.[neg.id];
              if (!afterNeg || afterNeg.status !== 'active') return;
              void sendNegotiationMessage(
                roomCode,
                neg.id,
                botMember.uid,
                botMember.name,
                evalResult.comment,
                Date.now() + latestServerOffsetRef.current,
              );
            });
          });
        }

        // E. React cleanly if human rejected the bot's offer
        if (
          offer &&
          offer.status === 'rejected' &&
          offer.fromUid === botMember.uid &&
          meta.handledRejectedOfferId !== offer.id
        ) {
          meta.handledRejectedOfferId = offer.id;
          scheduleBot(280, () => {
            const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
            if (!currentNeg || currentNeg.status !== 'active') return;
            void sendNegotiationMessage(
              roomCode,
              neg.id,
              botMember.uid,
              botMember.name,
              pickRandom([
                'Pekala, zorlamıyorum şef!',
                'Anlaşıldı, başka hamlelere bakalım!',
              ]),
              Date.now() + latestServerOffsetRef.current,
            );
          });
        }

        // F. Proactive counter-move when a human opened the negotiation & hasn't offered yet
        if (
          neg.initiatorUid !== botMember.uid &&
          !offer &&
          !meta.offeredInThisSession &&
          !meta.completedTradeAt &&
          now - meta.openedAt >= 1200 &&
          timeLeftSec > 5.5 &&
          partnerMember &&
          botCakesInNeg.length > 0
        ) {
          const partnerCakesInNeg = allCakes.filter(
            (c) => c.ownerUid === partnerMember.uid && !c.exploded && c.bitesLeft > 0,
          );
          const bombCake = botCakesInNeg.find((c) => {
            const nb = c.maxBites - c.bitesLeft + 1;
            return botMem[c.id]?.knownBombBite === nb;
          });

          if (bombCake || (partnerCakesInNeg.length > 0 && !knowsOwnIsClean && Math.random() < 0.72)) {
            meta.offeredInThisSession = true;
            const myCake = bombCake ?? botCakesInNeg[0];
            // Pick partner cake not known-bomb by us, preferring freshest bitesLeft
            const safePartnerCakes = [...partnerCakesInNeg].sort((a, b) => {
              const aBomb = botMem[a.id]?.knownBombBite !== undefined ? 1 : 0;
              const bBomb = botMem[b.id]?.knownBombBite !== undefined ? 1 : 0;
              if (aBomb !== bBomb) return aBomb - bBomb;
              return b.bitesLeft - a.bitesLeft;
            });
            const theirCake = safePartnerCakes[0] ?? null;

            if (bombCake && (!theirCake || (botCakesInNeg.length >= 2 && timeLeftSec < 18))) {
              ensureCakeMemory(botMem, myCake.id).dumpedByMe = true;
              meta.completedTradeAt = now + 450;
              scheduleBot(320, () => {
                const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
                if (!currentNeg || currentNeg.status !== 'active') return;
                void giveCakeInNegotiation(
                  roomCode,
                  neg.id,
                  botMember.uid,
                  botMember.name,
                  partnerMember.uid,
                  partnerMember.name,
                  myCake.id,
                  Date.now() + latestServerOffsetRef.current,
                );
              });
            } else if (theirCake && botMem[theirCake.id]?.knownBombBite === undefined) {
              scheduleBot(340, () => {
                const currentNeg = latestGameRef.current?.negotiations?.[neg.id];
                if (!currentNeg || currentNeg.status !== 'active' || currentNeg.offer) return;
                void proposeSwapOffer(
                  roomCode,
                  neg.id,
                  botMember.uid,
                  botMember.name,
                  myCake.id,
                  partnerMember.uid,
                  theirCake.id,
                  Date.now() + latestServerOffsetRef.current,
                );
              });
            }
          }
        }
      });
    }, 550);

    return () => {
      window.clearInterval(interval);
    };
  }, [isHost, roomCode]);

  // Play sounds & trigger 3D explosion bursts on game.lastEvent
  useEffect(() => {
    const ev = game?.lastEvent;
    if (!ev || ev.id === lastEventIdRef.current) return;
    lastEventIdRef.current = ev.id;

    const actorName = players.find((p) => p.uid === ev.actorUid)?.name ?? 'Oyuncu';
    if (ev.type === 'bite_clean') {
      soundFX.playBite();
      setReactionTrigger({
        id: ev.id,
        kind: 'clean',
        actorUid: ev.actorUid,
        cakeId: ev.cakeId,
      });
      if (ev.actorUid === currentUid) {
        showToast('+70 puan! Temiz ısırık!', 'clean');
      } else {
        showToast(`${actorName} temiz ısırık aldı (+70).`, 'clean');
      }
    } else if (ev.type === 'bite_bomb') {
      soundFX.playExplosion();
      setExplosionTrigger({
        id: ev.id,
        cakeId: ev.cakeId ?? '',
        ownerUid: ev.actorUid,
      });
      setReactionTrigger({
        id: ev.id,
        kind: 'bomb',
        actorUid: ev.actorUid,
        cakeId: ev.cakeId,
      });
      if (ev.actorUid === currentUid) {
        setBoomFlash(true);
        window.setTimeout(() => setBoomFlash(false), 320);
        showToast(`BOOM! ${ev.delta ?? -100} puan`, 'bomb');
      } else {
        showToast(`BOOM! ${actorName} bombaya bastı!`, 'bomb');
      }
    } else if (ev.type === 'sniff') {
      setReactionTrigger({
        id: ev.id,
        kind: 'sniff',
        actorUid: ev.actorUid,
        cakeId: ev.cakeId,
      });
      if (ev.actorUid === currentUid) {
        soundFX.playSniff();
      }
    } else if (ev.type === 'give' || ev.type === 'swap') {
      soundFX.playTradeBell();
      setReactionTrigger({
        id: ev.id,
        kind: 'trade',
        actorUid: ev.actorUid,
        cakeId: ev.cakeId,
      });
      if (ev.targetUid === CENTER_CAKE_OWNER) {
        showToast(
          ev.type === 'swap'
            ? `${actorName} ortadaki pastayla takas yaptı!`
            : `${actorName} ortadaki pastayı aldı!`,
          'info',
        );
      } else {
        const targetName = ev.targetUid
          ? (players.find((p) => p.uid === ev.targetUid)?.name ?? 'Oyuncu')
          : '';
        showToast(
          ev.type === 'swap'
            ? targetName
              ? `${actorName} ↔ ${targetName} pasta takas etti!`
              : 'Pastalar takas edildi!'
            : targetName
              ? `${actorName}, ${targetName} adlı oyuncuya pasta verdi!`
              : 'Pasta devredildi!',
          'info',
        );
      }
    } else if (ev.type === 'timeout_resolve') {
      soundFX.playRoundEnd();
    }
  }, [game?.lastEvent, players, currentUid, showToast]);

  // Countdown tick-tock during 3-second pre-round countdown (suppressed while waiting for load)
  const countdownLeft = useMemo(() => {
    if (!game || game.phase !== 'countdown' || game.waitingForLoad || !loadingFading) return 0;
    return Math.max(0, Math.ceil((game.countdownEndsAt - nowMs) / 1000));
  }, [game, nowMs, loadingFading]);

  useEffect(() => {
    if (!game || game.phase !== 'countdown' || game.waitingForLoad || !loadingFading) {
      lastTickRef.current = -1;
      return;
    }
    if (countdownLeft > 0 && countdownLeft <= 3 && countdownLeft !== lastTickRef.current) {
      lastTickRef.current = countdownLeft;
      soundFX.playTick(countdownLeft === 1);
    }
  }, [game, countdownLeft, loadingFading]);

  // Victory sound & simple 2D confetti canvas on game finish
  useEffect(() => {
    if (game?.phase !== 'finished') {
      victoryPlayedRef.current = false;
      return;
    }
    if (!victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      soundFX.playVictory();
    }

    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLowEnd =
      ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4) <= 3 ||
      (navigator.hardwareConcurrency ?? 8) <= 4;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#F6C945', '#EF5D66', '#4CAEE8', '#9D6CE0', '#70CB6E', '#FF94B4'];
    const bits = Array.from({ length: isLowEnd ? 28 : 48 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height - canvas.height,
      vy: 60 + Math.random() * 110,
      vx: (Math.random() - 0.5) * 40,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 4,
      color: colors[i % colors.length],
      w: 8 + Math.random() * 6,
      h: 4 + Math.random() * 4,
    }));

    let raf = 0;
    let running = !document.hidden;
    let last = performance.now();
    const loop = (t: number) => {
      if (!running) {
        raf = 0;
        return;
      }
      const dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vRot * dt;
        if (b.y > canvas.height + 20) {
          b.y = -20;
          b.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    const onVis = () => {
      if (document.hidden) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    if (running) raf = requestAnimationFrame(loop);
    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [game?.phase]);

  // Group live cakes by owner
  const cakesMap = game?.cakes ?? {};
  const busyMap = game?.busyMap ?? {};
  const eliminatedUids = game?.eliminatedUids ?? {};
  const amEliminated = Boolean(eliminatedUids[currentUid]);

  const aliveCakesByOwner = useMemo(() => {
    const out: Record<string, CakeItem[]> = {};
    Object.values(cakesMap).forEach((c) => {
      if (c.exploded || c.bitesLeft <= 0) return;
      const arr = out[c.ownerUid] ?? [];
      arr.push(c);
      out[c.ownerUid] = arr;
    });
    Object.values(out).forEach((arr) =>
      arr.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
    );
    return out;
  }, [cakesMap]);

  const myOwnedCakes = aliveCakesByOwner[currentUid] ?? [];
  const centerCake = (aliveCakesByOwner[CENTER_CAKE_OWNER] ?? [])[0] ?? null;
  const myScore = game?.scores?.[currentUid] ?? 0;

  // Keep selectedCakeId strictly pointing to a valid alive cake owned by self
  useEffect(() => {
    if (myOwnedCakes.length === 0) {
      setSelectedCakeId(null);
      return;
    }
    if (!myOwnedCakes.some((c) => c.id === selectedCakeId)) {
      setSelectedCakeId(myOwnedCakes[0].id);
    }
  }, [myOwnedCakes, selectedCakeId]);

  // Active negotiation session if current player is busy
  const activeNegId = busyMap[currentUid] ?? null;
  const activeSession =
    activeNegId && game?.negotiations?.[activeNegId]?.status === 'active'
      ? game.negotiations[activeNegId]
      : null;

  // Subtle chat message pop sound on incoming message
  useEffect(() => {
    if (!activeSession) {
      lastMsgCountRef.current = 0;
      return;
    }
    const msgs = Object.values(activeSession.messages ?? {});
    if (msgs.length > lastMsgCountRef.current && lastMsgCountRef.current > 0) {
      const latest = msgs[msgs.length - 1];
      if (latest && latest.senderUid !== currentUid) {
        soundFX.playChatPop();
      }
    }
    lastMsgCountRef.current = msgs.length;
  }, [activeSession, currentUid]);

  const partnerUid = activeSession
    ? activeSession.initiatorUid === currentUid
      ? activeSession.partnerUid
      : activeSession.initiatorUid
    : null;
  const partnerPlayer = partnerUid ? players.find((p) => p.uid === partnerUid) ?? null : null;

  const roundSecondsLeft = useMemo(() => {
    const fallbackDuration = game?.roundDurationSeconds ?? getRoundDurationSeconds(players.length);
    if (!game) return fallbackDuration;
    if (game.phase === 'countdown') return fallbackDuration;
    if (game.phase !== 'playing') return 0;
    return Math.max(0, Math.ceil((game.roundEndsAt - nowMs) / 1000));
  }, [game, nowMs, players.length]);

  const summarySecondsLeft = useMemo(() => {
    if (!game || game.phase !== 'round_summary') return 0;
    return Math.max(0, Math.ceil((game.summaryEndsAt - nowMs) / 1000));
  }, [game, nowMs]);

  const isTimeoutResolving = Boolean(
    game && game.phase === 'playing' && !game.waitingForLoad && nowMs >= game.roundEndsAt,
  );

  const controlsLocked =
    !game ||
    game.phase !== 'playing' ||
    Boolean(activeSession) ||
    isActing ||
    amEliminated ||
    isTimeoutResolving;
  const canBite = !controlsLocked && Boolean(selectedCakeId);
  const canTrade = !controlsLocked && players.length >= 2;
  const canCenterAction = !controlsLocked && Boolean(centerCake);
  const hasOwnedCake = myOwnedCakes.length > 0;
  const canSniff = !controlsLocked && Boolean(selectedCakeId) && myScore >= SNIFF_COST;

  useEffect(() => {
    if ((amEliminated || isTimeoutResolving) && pickerOpen) {
      setPickerOpen(false);
    }
  }, [amEliminated, isTimeoutResolving, pickerOpen]);

  const selectedCake = selectedCakeId ? cakesMap[selectedCakeId] ?? null : null;

  const handleBite = useCallback(async () => {
    if (!canBite || !selectedCakeId || isActingRef.current) return;
    isActingRef.current = true;
    setIsActing(true);
    try {
      await submitGameAction(
        roomCode,
        isHost,
        { type: 'bite', actorUid: currentUid, cakeId: selectedCakeId },
        getServerNow(),
      );
    } catch {
      showToast('Hamle gönderilemedi.', 'info');
    } finally {
      isActingRef.current = false;
      setIsActing(false);
    }
  }, [canBite, selectedCakeId, roomCode, isHost, currentUid, getServerNow, showToast]);

  const handleSniff = useCallback(async () => {
    if (!canSniff || !selectedCakeId || isActingRef.current) return;
    isActingRef.current = true;
    setIsActing(true);
    try {
      await submitGameAction(
        roomCode,
        isHost,
        { type: 'sniff', actorUid: currentUid, cakeId: selectedCakeId },
        getServerNow(),
      );
    } catch {
      showToast('Koklama gönderilemedi.', 'info');
    } finally {
      isActingRef.current = false;
      setIsActing(false);
    }
  }, [canSniff, selectedCakeId, roomCode, isHost, currentUid, getServerNow, showToast]);

  const handleCenterCakeAction = useCallback(async () => {
    if (!canCenterAction || isActingRef.current) return;
    isActingRef.current = true;
    setIsActing(true);
    try {
      const result = await takeOrSwapCenterCake(
        roomCode,
        currentUid,
        selectedCakeId,
        getServerNow(),
      );
      if (result === 'unavailable') {
        showToast('Ortadaki pasta artık müsait değil.', 'info');
      } else {
        soundFX.playTradeBell();
      }
    } catch {
      showToast('Ortadaki pastayla işlem yapılamadı.', 'info');
    } finally {
      isActingRef.current = false;
      setIsActing(false);
    }
  }, [canCenterAction, roomCode, currentUid, selectedCakeId, getServerNow, showToast]);

  const handleOpenTradePicker = useCallback(() => {
    if (!canTrade) return;
    soundFX.playClick();
    setPickerOpen((prev) => !prev);
  }, [canTrade]);

  // Keyboard shortcuts for desktop players (ignores text inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Escape') {
        if (rankingOpen) {
          setRankingOpen(false);
        } else if (pickerOpen) {
          setPickerOpen(false);
        } else if (activeSession && partnerUid) {
          soundFX.playClick();
          void closeNegotiation(roomCode, activeSession.id, currentUid, partnerUid);
        }
        return;
      }

      if (e.code === 'KeyM') {
        onToggleSound();
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
        if (canBite && !pickerOpen) {
          e.preventDefault();
          void handleBite();
        }
        return;
      }

      if (e.code === 'KeyT') {
        if (pickerOpen || canTrade) {
          e.preventDefault();
          if (pickerOpen) setPickerOpen(false);
          else handleOpenTradePicker();
        }
        return;
      }

      if (e.code === 'KeyC') {
        if (canCenterAction && !pickerOpen) {
          e.preventDefault();
          void handleCenterCakeAction();
        }
        return;
      }

      if (e.code === 'KeyK' || e.code === 'KeyF') {
        if (canSniff && !pickerOpen) {
          e.preventDefault();
          void handleSniff();
        }
        return;
      }

      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && !activeSession) {
        const idx = Number(e.code.slice(5)) - 1;
        const targetCake = myOwnedCakes[idx];
        if (targetCake) {
          soundFX.playClick();
          setSelectedCakeId(targetCake.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    rankingOpen,
    pickerOpen,
    activeSession,
    partnerUid,
    roomCode,
    currentUid,
    onToggleSound,
    canBite,
    canTrade,
    canCenterAction,
    canSniff,
    handleBite,
    handleSniff,
    handleCenterCakeAction,
    handleOpenTradePicker,
    myOwnedCakes,
  ]);

  const handleSelectPartner = async (targetUid: string) => {
    setPickerOpen(false);
    soundFX.playTradeBell();
    try {
      await openNegotiation(roomCode, currentUid, targetUid, getServerNow());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pazarlık başlatılamadı.', 'info');
    }
  };

  const handleCloseNegotiation = async () => {
    if (!activeSession || !partnerUid) return;
    soundFX.playClick();
    await closeNegotiation(roomCode, activeSession.id, currentUid, partnerUid);
  };

  const handleSendChat = async (text: string) => {
    if (!activeSession || !selfPlayer) return;
    soundFX.playChatPop();
    await sendNegotiationMessage(
      roomCode,
      activeSession.id,
      currentUid,
      selfPlayer.name,
      text,
      getServerNow(),
    );
  };

  const handleGiveCake = async (cakeId: string) => {
    if (!activeSession || !selfPlayer || !partnerPlayer) return;
    soundFX.playTradeBell();
    await giveCakeInNegotiation(
      roomCode,
      activeSession.id,
      currentUid,
      selfPlayer.name,
      partnerPlayer.uid,
      partnerPlayer.name,
      cakeId,
      getServerNow(),
    );
  };

  const handleProposeSwap = async (myCakeId: string, theirCakeId: string) => {
    if (!activeSession || !selfPlayer || !partnerPlayer) return;
    soundFX.playTradeBell();
    await proposeSwapOffer(
      roomCode,
      activeSession.id,
      currentUid,
      selfPlayer.name,
      myCakeId,
      partnerPlayer.uid,
      theirCakeId,
      getServerNow(),
    );
  };

  const handleRespondSwap = async (accept: boolean) => {
    if (!activeSession || !activeSession.offer || !selfPlayer) return;
    soundFX.playTradeBell();
    await respondSwapOffer(
      roomCode,
      activeSession.id,
      activeSession.offer,
      accept,
      selfPlayer.name,
      getServerNow(),
    );
  };

  const handleReturnLobby = async () => {
    soundFX.playClick();
    if (isHost) {
      await returnRoomToLobby(roomCode);
    }
    onReturnToLobby();
  };

  const handleExitMenu = async () => {
    soundFX.playClick();
    await leaveRoom(roomCode, currentUid);
    onExitToMenu();
  };

  const finalStandings = useMemo(() => {
    return [...players]
      .map((p) => ({ ...p, score: game?.scores?.[p.uid] ?? 0 }))
      .sort((a, b) => b.score - a.score);
  }, [players, game?.scores]);

  const combinedLoadProgress = Math.min(
    100,
    Math.round((room ? 12 : 0) + (game ? 13 : 0) + sceneProgress * 0.75),
  );
  const effectiveLoadLabel = !room
    ? 'Oda bilgileri alınıyor...'
    : !game
      ? 'Oyun masası hazırlanıyor...'
      : sceneLoadLabel;

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#120A07]">
      {/* Isolated First-Person 3D Bakery Kitchen Viewport */}
      <GameScene3D
        players={players}
        currentUid={currentUid}
        cakes={cakesMap}
        busyMap={busyMap}
        selectedCakeId={selectedCakeId}
        round={game?.round ?? 1}
        explosionTrigger={explosionTrigger}
        reactionTrigger={reactionTrigger}
        onSelectCake={handleSelectCake}
        onLoadProgress={handleLoadProgress}
        onSceneReady={handleSceneReady}
      />

      {/* === STAGED GAME LOADING SCREEN (holds until Firebase + shaders + warm-up frames complete) === */}
      {!loadingRemoved && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#120A07] px-6 transition-opacity duration-300 ${
            loadingFading ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 42%, rgba(212,138,44,0.2) 0%, rgba(42,24,14,0.92) 45%, rgba(12,7,5,1) 100%)',
          }}
        >
          <div className="relative flex h-20 w-20 items-center justify-center">
            <div className="absolute inset-0 animate-spin rounded-full border-2 border-[#E6C078]/18 border-t-[#F2C349]" />
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E6C078]/40 bg-[#23150E] text-[#FFE099] shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
              <CakeSlice className="h-7 w-7" strokeWidth={2.1} />
            </div>
          </div>

          <h2 className="font-display mt-5 text-xl font-bold tracking-wide text-[#FFF3DC] sm:text-2xl">
            Pasta Ruleti
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#D6BA92] sm:text-sm">
            {effectiveLoadLabel}
          </p>

          <div className="mt-5 w-full max-w-[260px]">
            <div className="h-2 overflow-hidden rounded-full border border-[#E6C078]/35 bg-[#23150E]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C8630B] via-[#F2C349] to-[#FFE79E] transition-all duration-300 ease-out"
                style={{ width: `${Math.max(6, combinedLoadProgress)}%` }}
              />
            </div>
            <p className="mt-1.5 text-center font-sans text-[11px] font-bold text-[#FFE099]/90 tabular-nums">
              %{combinedLoadProgress}
            </p>
          </div>
        </div>
      )}

      {/* Brief fiery explosion screen flash with dark soot rim */}
      {boomFlash && (
        <div
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            background:
              'radial-gradient(circle at 50% 60%, rgba(255,212,110,0.68) 0%, rgba(255,112,24,0.45) 52%, rgba(22,14,10,0.72) 100%)',
          }}
        />
      )}

      {/* === COMPACT ESPRESSO & BRASS TOP HUD (zero backdrop-blur over WebGL!) === */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-2.5 pt-2 sm:px-4 sm:pt-3">
        {/* Left: Single Sleek Round + Timer Capsule */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[#E6C078]/45 bg-[#1B110C]/80 px-3 py-1 shadow-[0_4px_14px_rgba(8,3,1,0.45)] sm:px-3.5 sm:py-1.5">
          <span className="font-display text-[11px] font-bold tracking-wide whitespace-nowrap text-[#FFE099] tabular-nums sm:text-xs">
            T{game?.round ?? 1}/{game?.totalRounds ?? 5}
          </span>
          <span className="h-3.5 w-px bg-[#E6C078]/30" />
          <span
            className={`font-display text-sm leading-none font-bold whitespace-nowrap tabular-nums sm:text-[15px] ${
              game?.phase === 'playing' && roundSecondsLeft <= 15
                ? 'text-[#FF8585]'
                : 'text-[#FFF5E4]'
            }`}
          >
            {formatTime(roundSecondsLeft)}
          </span>
        </div>

        {/* Right: Compact Ranking Dropdown Toggle + Sound Toggle */}
        <div className="pointer-events-auto relative flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              setRankingOpen((prev) => !prev);
            }}
            aria-label="Sıralama"
            aria-expanded={rankingOpen}
            className={`relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-[0_4px_12px_rgba(8,3,1,0.45)] transition-transform hover:brightness-110 active:translate-y-[1px] sm:h-10 sm:w-10 ${
              rankingOpen
                ? 'border-[#F7CC5E] bg-[#F2C349] text-[#2A1606]'
                : 'border-[#E6C078]/45 bg-[#1B110C]/80 text-[#FFE2A0]'
            }`}
          >
            <Trophy className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.3} />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
            className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E6C078]/45 bg-[#1B110C]/80 text-[#FFE2A0] shadow-[0_4px_12px_rgba(8,3,1,0.45)] transition-transform hover:brightness-110 active:translate-y-[1px] sm:h-10 sm:w-10"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.3} />
            ) : (
              <VolumeX className="h-4 w-4 opacity-75 sm:h-[18px] sm:w-[18px]" strokeWidth={2.3} />
            )}
          </button>

          {/* Translucent Compact Vertical Ranking Popover */}
          {rankingOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setRankingOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute top-11 right-0 z-30 w-52 rounded-2xl border border-[#F0CA7A]/45 bg-[#1B100B]/82 p-2 shadow-[0_12px_30px_rgba(8,3,1,0.6)] sm:top-12 sm:w-56">
                <p className="font-display mb-1.5 px-1.5 text-[10px] font-bold tracking-widest text-[#FFE2A2]/90 uppercase">
                  Sıralama
                </p>
                <div className="space-y-1">
                  {finalStandings.map((p, idx) => {
                    const isElim = Boolean(eliminatedUids[p.uid]);
                    const isBusy = Boolean(busyMap[p.uid]);
                    const isSelf = p.uid === currentUid;
                    return (
                      <div
                        key={p.uid}
                        className={`flex items-center justify-between gap-2 rounded-xl px-2 py-1 ${
                          isSelf
                            ? 'bg-[#FFE29E]/20 ring-1 ring-[#F2C349]/50'
                            : 'bg-white/[0.06]'
                        } ${isElim ? 'opacity-65' : ''}`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="font-display w-4 shrink-0 text-[11px] font-bold text-[#F6CB6C] tabular-nums">
                            {idx + 1}.
                          </span>
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              isElim ? 'bg-[#5A4D48]' : COLOR_DOT_BG[p.color]
                            }`}
                          />
                          <span
                            className={`font-display truncate text-xs font-bold text-[#FFF5E4] ${
                              isElim ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {p.name}
                          </span>
                          {p.isBot && (
                            <span className="shrink-0 rounded bg-[#6B3D1E]/90 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                              BOT
                            </span>
                          )}
                          {isElim && (
                            <span className="shrink-0 rounded bg-[#6B221F]/85 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFD2C9]">
                              Elendi
                            </span>
                          )}
                          {!isElim && isBusy && (
                            <span className="shrink-0 rounded bg-[#6E2A32]/85 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFC0C8]">
                              Meşgul
                            </span>
                          )}
                        </div>
                        <span className="font-display shrink-0 text-xs font-bold text-[#FFE19A] tabular-nums">
                          {p.score}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* === 3-SECOND PRE-ROUND COUNTDOWN OVERLAY (starts only after loading completes) === */}
      {game?.phase === 'countdown' && !game.waitingForLoad && loadingFading && countdownLeft > 0 && (
        <div className="pointer-events-none fixed inset-0 z-25 flex flex-col items-center justify-center">
          <div className="rounded-3xl border border-[#F2CB70]/60 bg-[#1A0F0A]/82 px-8 py-4 text-center shadow-[0_14px_38px_rgba(10,4,1,0.55)] sm:px-10 sm:py-5">
            <p className="font-display text-xs font-bold tracking-widest text-[#FFE29C] uppercase sm:text-sm">
              Tur {game.round}
            </p>
            <p className="font-display text-[clamp(52px,14dvh,96px)] leading-none font-bold text-[#FFF9EC] tabular-nums drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
              {countdownLeft}
            </p>
          </div>
        </div>
      )}

      {/* === LIVE AUTO-EAT TIMEOUT BANNER (while remaining cakes are eaten before summary) === */}
      {isTimeoutResolving && (
        <div className="pointer-events-none fixed top-12 left-1/2 z-30 -translate-x-1/2 sm:top-14">
          <div className="flex items-center gap-2 rounded-full border border-[#F2C349]/55 bg-[#1B110C]/88 px-4 py-1.5 shadow-[0_10px_28px_rgba(8,3,1,0.6)]">
            <Flame className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#FF9B42]" strokeWidth={2.4} />
            <span className="font-display text-xs font-bold whitespace-nowrap text-[#FFE5A4] sm:text-[13px]">
              Süre Bitti! Kalan pastalar yeniliyor...
            </span>
          </div>
        </div>
      )}

      {/* === PRIVATE SNIFF RESULT BANNER (only visible to sniffer, smoked-espresso HUD style) === */}
      {sniffBanner && (
        <div
          className={`pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 ${
            isTimeoutResolving ? 'top-21 sm:top-24' : 'top-12 sm:top-14'
          }`}
        >
          <div
            className={`font-display flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-bold tracking-wide shadow-[0_10px_28px_rgba(8,3,1,0.62)] sm:px-5 sm:text-base ${
              sniffBanner.result === 'bomb'
                ? 'border-[#E2534D]/80 bg-[#26110F]/94 text-[#FFD0C9]'
                : 'border-[#56C240]/75 bg-[#152212]/94 text-[#C8FAC0]'
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                sniffBanner.result === 'bomb' ? 'bg-[#FF6B63]' : 'bg-[#63E24D]'
              }`}
            />
            <span>{sniffBanner.result === 'bomb' ? 'BOMBA' : 'TEMİZ'}</span>
          </div>
        </div>
      )}

      {/* === ACTION TOAST (only explosions, points scored & trades/gifts — smoked-espresso & brass HUD) === */}
      {toast && !sniffBanner && (
        <div
          className={`pointer-events-none fixed left-1/2 z-25 max-w-[calc(100vw-24px)] -translate-x-1/2 ${
            isTimeoutResolving ? 'top-21 sm:top-24' : 'top-12 sm:top-14'
          }`}
        >
          <div
            className={`font-display flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap shadow-[0_8px_22px_rgba(8,3,1,0.58)] sm:px-4 sm:py-1.5 sm:text-xs ${
              toast.tone === 'bomb'
                ? 'border-[#E2534D]/75 bg-[#25100E]/92 text-[#FFD4CE]'
                : toast.tone === 'clean'
                  ? 'border-[#56C240]/65 bg-[#162113]/92 text-[#CFF9C2]'
                  : 'border-[#E6C078]/60 bg-[#1B110C]/92 text-[#FFE5A8]'
            }`}
          >
            {toast.tone === 'bomb' ? (
              <Flame className="h-3.5 w-3.5 shrink-0 text-[#FF7E61]" strokeWidth={2.5} />
            ) : toast.tone === 'clean' ? (
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#62DE4B]" />
            ) : (
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[#F2C349]" strokeWidth={2.4} />
            )}
            <span className="truncate">{toast.text}</span>
          </div>
        </div>
      )}

      {/* === COMPACT BOTTOM ACTION DOCK (Slim Smoked-Espresso & Brass Bar) === */}
      <div className="pointer-events-none fixed inset-x-0 bottom-2 z-20 flex flex-col items-center gap-1.5 px-2 sm:bottom-3">
        {/* Eliminated notice for current round */}
        {amEliminated && game?.phase === 'playing' && (
          <div className="rounded-full border border-[#E8988A]/55 bg-[#2A130F]/86 px-3.5 py-0.5 text-[11px] font-bold text-[#FFD5C8] shadow-md">
            Bombayla elendin — Yeni tur bekleniyor
          </div>
        )}

        {/* Compact Cake Switcher when player owns 2+ cakes */}
        {myOwnedCakes.length > 1 && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#E6C078]/35 bg-[#1B110C]/80 px-2 py-0.5 shadow-md">
            {myOwnedCakes.map((c, idx) => {
              const active = c.id === selectedCakeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setSelectedCakeId(c.id);
                  }}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums transition-colors ${
                    active
                      ? 'bg-[#F2C349] text-[#2A1606]'
                      : 'text-[#FFE2B8]/80 hover:bg-white/10'
                  }`}
                >
                  #{idx + 1} · {c.bitesLeft}/{c.maxBites}
                </button>
              );
            })}
          </div>
        )}

        {/* Sleek single-pill dock with 4 compact action buttons */}
        <div className="pointer-events-auto flex flex-nowrap items-center justify-center gap-1 rounded-2xl border border-[#E6C078]/35 bg-[#180E0A]/78 p-1 shadow-[0_8px_22px_rgba(8,3,1,0.5)] sm:gap-2 sm:p-1.5">
          {/* 1. Isır (Emerald) */}
          <button
            type="button"
            disabled={!canBite}
            onClick={handleBite}
            className={`font-display relative flex h-9 items-center justify-center gap-1 rounded-xl border-b-[2px] border-[#1A590E] bg-gradient-to-b from-[#4FC037] to-[#288216] px-2.5 text-xs font-bold whitespace-nowrap text-white transition-all duration-100 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-[15px] ${
              canBite
                ? 'cursor-pointer hover:brightness-110 active:translate-y-[1px] active:border-b-0'
                : 'cursor-not-allowed opacity-40'
            }`}
          >
            <Flame className="h-3.5 w-3.5 opacity-90 sm:h-4 sm:w-4" strokeWidth={2.5} />
            <span>Isır</span>
            {selectedCake && !selectedCake.exploded && selectedCake.bitesLeft > 0 && (
              <span className="rounded bg-black/25 px-1 py-0.5 font-sans text-[10px] leading-none font-extrabold tabular-nums">
                {selectedCake.bitesLeft}/{selectedCake.maxBites}
              </span>
            )}
            <kbd className="hidden rounded bg-black/25 px-1 py-0.5 font-sans text-[9px] leading-none font-bold md:inline">
              E
            </kbd>
          </button>

          {/* 2. Takas (Amber-Caramel — player-to-player trade) */}
          <button
            type="button"
            disabled={!canTrade}
            onClick={handleOpenTradePicker}
            className={`font-display relative flex h-9 items-center justify-center gap-1 rounded-xl border-b-[2px] border-[#8D4104] bg-gradient-to-b from-[#F5A836] to-[#C8630B] px-2.5 text-xs font-bold whitespace-nowrap text-white transition-all duration-100 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-[15px] ${
              canTrade
                ? 'cursor-pointer hover:brightness-110 active:translate-y-[1px] active:border-b-0'
                : 'cursor-not-allowed opacity-40'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 opacity-90 sm:h-4 sm:w-4" strokeWidth={2.5} />
            <span>Takas</span>
            <kbd className="hidden rounded bg-black/25 px-1 py-0.5 font-sans text-[9px] leading-none font-bold md:inline">
              T
            </kbd>
          </button>

          {/* 3. Ortayı Al / Ortayla Takas (Golden Honey Brass — shared center cake) */}
          <button
            type="button"
            disabled={!canCenterAction}
            onClick={handleCenterCakeAction}
            className={`font-display relative flex h-9 items-center justify-center gap-1 rounded-xl border-b-[2px] border-[#7D4D06] bg-gradient-to-b from-[#F2BD39] to-[#BE7A0A] px-2.5 text-xs font-bold whitespace-nowrap text-[#241304] transition-all duration-100 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-[15px] ${
              canCenterAction
                ? 'cursor-pointer hover:brightness-110 active:translate-y-[1px] active:border-b-0'
                : 'cursor-not-allowed opacity-40'
            }`}
          >
            {hasOwnedCake ? (
              <ArrowLeftRight className="h-3.5 w-3.5 opacity-90 sm:h-4 sm:w-4" strokeWidth={2.5} />
            ) : (
              <CakeSlice className="h-3.5 w-3.5 opacity-90 sm:h-4 sm:w-4" strokeWidth={2.5} />
            )}
            {hasOwnedCake ? (
              <>
                <span className="sm:hidden">Orta Takas</span>
                <span className="hidden sm:inline">Ortayla Takas</span>
              </>
            ) : (
              <span>Ortayı Al</span>
            )}
            <kbd className="hidden rounded bg-black/20 px-1 py-0.5 font-sans text-[9px] leading-none font-bold text-[#1E0F03] md:inline">
              C
            </kbd>
          </button>

          {/* 4. Kokla (Berry Rose with inline 60p cost) */}
          <button
            type="button"
            disabled={!canSniff}
            onClick={handleSniff}
            className={`font-display relative flex h-9 items-center justify-center gap-1 rounded-xl border-b-[2px] border-[#8A1E47] bg-gradient-to-b from-[#EE6C9C] to-[#C42D62] px-2.5 text-xs font-bold whitespace-nowrap text-white transition-all duration-100 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-[15px] ${
              canSniff
                ? 'cursor-pointer hover:brightness-110 active:translate-y-[1px] active:border-b-0'
                : 'cursor-not-allowed opacity-40'
            }`}
          >
            <Search className="h-3.5 w-3.5 opacity-90 sm:h-4 sm:w-4" strokeWidth={2.5} />
            <span>Kokla</span>
            <span className="rounded bg-black/25 px-1 py-0.5 font-sans text-[10px] leading-none font-extrabold tabular-nums">
              {SNIFF_COST}p
            </span>
            <kbd className="hidden rounded bg-black/25 px-1 py-0.5 font-sans text-[9px] leading-none font-bold md:inline">
              K
            </kbd>
          </button>
        </div>
      </div>

      {/* === PLAYER PICKER MODAL === */}
      <PlayerPickerModal
        isOpen={pickerOpen}
        players={players}
        currentUid={currentUid}
        busyMap={busyMap}
        eliminatedUids={eliminatedUids}
        cakesByOwner={aliveCakesByOwner}
        onSelectPartner={handleSelectPartner}
        onClose={() => setPickerOpen(false)}
      />

      {/* === NEGOTIATION & CHAT MODAL === */}
      {activeSession && partnerPlayer && selfPlayer && game?.phase === 'playing' && !isTimeoutResolving && (
        <NegotiationModal
          session={activeSession}
          currentUid={currentUid}
          currentPlayerName={selfPlayer.name}
          partner={partnerPlayer}
          myCakes={myOwnedCakes}
          partnerCakes={aliveCakesByOwner[partnerPlayer.uid] ?? []}
          onSendMessage={handleSendChat}
          onGiveCake={handleGiveCake}
          onProposeSwap={handleProposeSwap}
          onRespondSwap={handleRespondSwap}
          onClose={handleCloseNegotiation}
        />
      )}

      {/* === ROUND SUMMARY OVERLAY (5s — Smoked-Espresso & Antique Brass) === */}
      {game?.phase === 'round_summary' && (() => {
        const sortedSummary = [...(game.lastSummary ?? [])].sort(
          (a, b) => b.totalScore - a.totalScore,
        );
        const progressPct = Math.max(0, Math.min(100, (summarySecondsLeft / 5) * 100));
        return (
          <div className="fixed inset-0 z-35 flex items-center justify-center bg-[#0C0604]/70 p-3">
            <div className="w-full max-w-md rounded-2xl border border-[#E6C078]/50 bg-[#1B110C]/95 p-4 text-center shadow-[0_22px_54px_rgba(4,2,1,0.75)] sm:p-5">
              <div className="flex items-center justify-center gap-2">
                <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#E6C078]/60" />
                <span className="font-display text-[11px] font-bold tracking-widest text-[#FFE099] uppercase">
                  Tur {game.round}/{game.totalRounds}
                </span>
                <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#E6C078]/60" />
              </div>
              <h2 className="font-display mt-0.5 text-lg font-bold text-[#FFF3DC] sm:text-xl">
                Tur Özeti
              </h2>

              <div className="mt-3 space-y-1.5">
                {sortedSummary.map((entry, idx) => {
                  const playerMeta = playersByUid[entry.uid];
                  const isSelf = entry.uid === currentUid;
                  return (
                    <div
                      key={entry.uid}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        isSelf
                          ? 'border-[#F2C349]/55 bg-[#332212]/90'
                          : idx === 0
                            ? 'border-[#E6C078]/35 bg-[#2A1C13]/90'
                            : 'border-white/[0.09] bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5 text-left">
                        <span
                          className={`font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                            idx === 0
                              ? 'bg-[#F2C349] text-[#2A1606]'
                              : idx === 1
                                ? 'bg-[#C9C2B8] text-[#241E1A]'
                                : idx === 2
                                  ? 'bg-[#B97B48] text-[#24140A]'
                                  : 'bg-white/10 text-[#D8C1A2]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-display flex items-center gap-1.5 truncate text-xs font-bold text-[#FFF4E0] sm:text-[13px]">
                            {playerMeta && (
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_DOT_BG[playerMeta.color]}`}
                              />
                            )}
                            <span className="truncate">{entry.name}</span>
                            {playerMeta?.isBot && (
                              <span className="shrink-0 rounded bg-[#6B3D1E]/95 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                                BOT
                              </span>
                            )}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold tabular-nums">
                            <span className="rounded bg-[#1F4A17]/80 px-1.5 py-0.5 text-[#AEEFA0]">
                              {entry.cleanBites} temiz
                            </span>
                            {entry.bombsHit > 0 && (
                              <span className="rounded bg-[#5E1D21]/85 px-1.5 py-0.5 text-[#FFBDB9]">
                                {entry.bombsHit} bomba
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`font-display text-sm leading-tight font-bold tabular-nums ${
                            entry.roundDelta >= 0 ? 'text-[#7EE86B]' : 'text-[#FF8585]'
                          }`}
                        >
                          {entry.roundDelta >= 0 ? `+${entry.roundDelta}` : entry.roundDelta}
                        </p>
                        <p className="text-[10px] font-bold text-[#D9BE96] tabular-nums">
                          Toplam {entry.totalScore}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3.5">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#C8630B] via-[#F2C349] to-[#FFE79E] transition-all duration-300 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] font-semibold text-[#C9AF8B] tabular-nums">
                  {game.round < game.totalRounds
                    ? `Sonraki tur ${summarySecondsLeft} sn içinde başlıyor...`
                    : `Final sonuçları ${summarySecondsLeft} sn içinde...`}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* === FINAL VICTORY SCREEN (End of Round 5 — Candlelit Champion Card) === */}
      {game?.phase === 'finished' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B0503]/76 p-3">
          <canvas
            ref={confettiCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <div
            className="relative z-10 w-full max-w-md rounded-2xl border border-[#F2C349]/60 bg-[#1B110C]/95 p-4 text-center shadow-[0_24px_60px_rgba(4,2,1,0.82)] sm:p-5"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 0%, rgba(242,195,73,0.18) 0%, rgba(27,17,12,0.96) 58%)',
            }}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FFE59C]/75 bg-gradient-to-b from-[#FFD866] to-[#C88010] text-[#3B1F03] shadow-[0_8px_22px_rgba(242,195,73,0.35)]">
              <Trophy className="h-6 w-6" strokeWidth={2.4} />
            </div>
            <h2 className="font-display mt-2 text-xl font-bold tracking-wide text-[#FFF3DC] sm:text-2xl">
              Oyun Bitti!
            </h2>

            {finalStandings[0] && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#F2C349]/60 bg-[#352411]/90 px-3.5 py-2 shadow-inner">
                <div className="flex min-w-0 items-center gap-2">
                  <Crown className="h-4 w-4 shrink-0 text-[#FFD966]" fill="#FFD966" />
                  <span className="font-display truncate text-sm font-bold text-[#FFE5A2]">
                    Şampiyon: {finalStandings[0].name}
                  </span>
                </div>
                <span className="font-display shrink-0 rounded-lg bg-[#F2C349]/20 px-2 py-0.5 text-xs font-bold text-[#FFE5A2] tabular-nums">
                  {finalStandings[0].score}p
                </span>
              </div>
            )}

            <div className="mt-2.5 space-y-1.5">
              {finalStandings.map((p, idx) => (
                <div
                  key={p.uid}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 ${
                    idx === 0
                      ? 'border-[#F2C349]/45 bg-[#2E1F11]/85'
                      : p.uid === currentUid
                        ? 'border-[#E6C078]/35 bg-white/[0.08]'
                        : 'border-white/[0.08] bg-white/[0.04]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      {idx === 0 ? (
                        <Medal className="h-4 w-4 text-[#FFD866]" strokeWidth={2.2} />
                      ) : idx === 1 ? (
                        <Medal className="h-4 w-4 text-[#D6D0C6]" strokeWidth={2.2} />
                      ) : idx === 2 ? (
                        <Medal className="h-4 w-4 text-[#CC8B52]" strokeWidth={2.2} />
                      ) : (
                        <span className="font-display text-xs font-bold text-[#B89D7A] tabular-nums">
                          {idx + 1}.
                        </span>
                      )}
                    </span>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_DOT_BG[p.color]}`} />
                    <span className="font-display truncate text-xs font-bold text-[#FFF4E0] sm:text-[13px]">
                      {p.name}
                    </span>
                    {p.isBot && (
                      <span className="shrink-0 rounded bg-[#6B3D1E]/95 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                        BOT
                      </span>
                    )}
                  </div>
                  <span className="font-display shrink-0 text-xs font-bold text-[#FFE099] tabular-nums sm:text-[13px]">
                    {p.score} puan
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col items-center gap-2">
              <div className="flex w-full items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={handleReturnLobby}
                  className={`font-display flex-1 rounded-xl border-b-2 border-[#1A590E] bg-gradient-to-b from-[#4FC037] to-[#288216] px-4 py-2 text-xs font-bold text-white shadow-md transition-all sm:text-sm ${
                    isHost
                      ? 'cursor-pointer hover:brightness-110 active:translate-y-[1px] active:border-b-0'
                      : 'cursor-not-allowed opacity-45'
                  }`}
                >
                  Lobiye Dön
                </button>
                <button
                  type="button"
                  onClick={handleExitMenu}
                  className="font-display flex-1 cursor-pointer rounded-xl border-b-2 border-[#7E1B20] bg-gradient-to-b from-[#DE4F52] to-[#AC252B] px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:brightness-110 active:translate-y-[1px] active:border-b-0 sm:text-sm"
                >
                  Ana Menü
                </button>
              </div>
              {!isHost && (
                <p className="text-[10px] font-semibold text-[#C9AF8B]">
                  Lobiye dönmek için oda sahibi bekleniyor.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
