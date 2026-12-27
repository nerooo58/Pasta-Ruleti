import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Trophy, Volume2, VolumeX } from 'lucide-react';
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
} from '../game/gameService';
import {
  decideBotMove,
  decideBotSwapResponse,
  getBotActionDelayMs,
  getBotChatReply,
  getBotGiftMessage,
  getBotGreeting,
  getBotProactiveMessage,
  type BotSniffMemo,
} from '../game/botAI';
import { SNIFF_COST, type CakeItem, type GameStateData } from '../game/types';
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
  const [isActing, setIsActing] = useState(false);
  const [boomFlash, setBoomFlash] = useState(false);
  const [explosionTrigger, setExplosionTrigger] = useState<ExplosionTrigger | null>(null);
  const [reactionTrigger, setReactionTrigger] = useState<ReactionTrigger | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'clean' | 'bomb' | 'info' } | null>(
    null,
  );
  const [sniffBanner, setSniffBanner] = useState<{ result: 'clean' | 'bomb' } | null>(null);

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
  const botSniffMemoRef = useRef<Record<string, BotSniffMemo>>({});
  const botGreetedNegRef = useRef<Set<string>>(new Set());
  const botLastRepliedMsgRef = useRef<Record<string, string>>({});
  const botHandledOfferRef = useRef<Set<string>>(new Set());
  const botLastProactiveNegAtRef = useRef<number>(0);
  const botRoundRef = useRef<number>(0);
  const botTimersRef = useRef<Set<number>>(new Set());
  const botBusyActingRef = useRef<Set<string>>(new Set());
  const latestGameRef = useRef<GameStateData | null>(null);
  const latestPlayersRef = useRef<RoomPlayer[]>([]);
  const latestServerOffsetRef = useRef<number>(0);
  const isActingRef = useRef(false);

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

  // Live clock tick (every 250ms — smooth 1s countdown with fewer React re-renders on low-RAM tablets)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 250);
    return () => window.clearInterval(interval);
  }, [serverOffsetMs]);

  // Cleanup timers on unmount
  useEffect(() => {
    const pendingBotTimers = botTimersRef.current;
    return () => {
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

  // Host timer phase transitions: countdown -> playing -> round_summary -> next round / finished
  useEffect(() => {
    if (!isHost || !game) return;
    const serverNow = nowMs;

    if (game.phase === 'countdown' && serverNow >= game.countdownEndsAt) {
      const key = `begin_${game.round}`;
      if (phaseTriggerRef.current !== key) {
        phaseTriggerRef.current = key;
        void beginActiveRound(roomCode, serverNow);
      }
    } else if (game.phase === 'playing') {
      const allCakes = Object.values(game.cakes ?? {});
      const noneLeft =
        allCakes.length > 0 && allCakes.every((c) => c.exploded || c.bitesLeft <= 0);
      if (serverNow >= game.roundEndsAt) {
        const key = `timeout_${game.round}`;
        if (phaseTriggerRef.current !== key) {
          phaseTriggerRef.current = key;
          void hostResolveRoundTimeout(roomCode, players, serverNow);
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

  // Reset bot sniff memory when a new round begins
  useEffect(() => {
    if (!game) return;
    if (botRoundRef.current !== game.round) {
      botRoundRef.current = game.round;
      botSniffMemoRef.current = {};
      botNextActionRef.current = {};
      botGreetedNegRef.current.clear();
      botLastRepliedMsgRef.current = {};
      botHandledOfferRef.current.clear();
      botBusyActingRef.current.clear();
      botLastProactiveNegAtRef.current = Date.now() - 4000;
    }
  }, [game?.round]);

  // Host-only upgraded Bot AI loop (4 personalities, sniff strategy, proactive bluff trades)
  useEffect(() => {
    if (!isHost) return;

    const scheduleBot = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        botTimersRef.current.delete(id);
        fn();
      }, delayMs);
      botTimersRef.current.add(id);
    };

    const interval = window.setInterval(() => {
      const g = latestGameRef.current;
      const plist = latestPlayersRef.current;
      if (!g || g.phase !== 'playing') return;

      const bots = plist.filter((p) => p.isBot);
      if (bots.length === 0) return;

      const now = Date.now();
      const serverNow = now + latestServerOffsetRef.current;
      const timeLeftSec = Math.max(0, (g.roundEndsAt - serverNow) / 1000);
      const busy = g.busyMap ?? {};
      const allCakes = Object.values(g.cakes ?? {});

      bots.forEach((bot) => {
        if (busy[bot.uid]) return;
        if (botBusyActingRef.current.has(bot.uid)) return;

        const nextAllowed = botNextActionRef.current[bot.uid] ?? 0;
        if (nextAllowed === 0) {
          botNextActionRef.current[bot.uid] = now + 1800 + Math.random() * 2400;
          return;
        }
        if (now < nextAllowed) return;

        const aliveCakes = allCakes.filter(
          (c) => c.ownerUid === bot.uid && !c.exploded && c.bitesLeft > 0,
        );
        if (aliveCakes.length === 0) {
          botNextActionRef.current[bot.uid] = now + 3500;
          return;
        }

        const botScore = g.scores?.[bot.uid] ?? 0;
        const maxOtherScore = plist.reduce((max, p) => {
          if (p.uid === bot.uid) return max;
          return Math.max(max, g.scores?.[p.uid] ?? 0);
        }, 0);

        const decision = decideBotMove({
          bot,
          aliveCakes,
          score: botScore,
          maxOtherScore,
          timeLeftSec,
          sniffMemo: botSniffMemoRef.current,
        });

        // Proactive negotiation or cake gift: bots actively swap, bluff & hand off cakes!
        const knowsBomb = Boolean(decision.knownBombCake);
        const hasSpareCake = aliveCakes.length >= 2;
        const canProactivelyTrade =
          timeLeftSec > 10 &&
          now - botLastProactiveNegAtRef.current > (knowsBomb ? 8500 : 12500) &&
          (knowsBomb ? Math.random() < 0.78 : Math.random() < (hasSpareCake ? 0.42 : 0.28));

        if (canProactivelyTrade) {
          const availableTargets = plist.filter((p) => p.uid !== bot.uid && !busy[p.uid]);
          // Prefer human player when available, otherwise trade/give with another bot
          const humanTargets = availableTargets.filter((p) => !p.isBot);
          const pool = humanTargets.length > 0 && Math.random() < 0.72 ? humanTargets : availableTargets;
          const target = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;

          if (target) {
            const offerCake = decision.knownBombCake ?? aliveCakes[0];
            const targetCakes = allCakes.filter(
              (c) => c.ownerUid === target.uid && !c.exploded && c.bitesLeft > 0,
            );
            const targetCake = targetCakes[0];
            const shouldGiveInsteadOfSwap =
              !targetCake || (knowsBomb && (hasSpareCake || Math.random() < 0.32)) || (hasSpareCake && Math.random() < 0.45);

            botLastProactiveNegAtRef.current = now;
            botNextActionRef.current[bot.uid] = now + 4200;
            botBusyActingRef.current.add(bot.uid);

            if (target.isBot) {
              // Instant lively bot-to-bot give or swap right on the 3D table
              void (async () => {
                try {
                  if (shouldGiveInsteadOfSwap) {
                    await directGiveCake(roomCode, bot.uid, target.uid, offerCake.id, serverNow);
                  } else if (targetCake) {
                    await directSwapCakes(
                      roomCode,
                      bot.uid,
                      offerCake.id,
                      target.uid,
                      targetCake.id,
                      serverNow,
                    );
                  }
                } finally {
                  botBusyActingRef.current.delete(bot.uid);
                }
              })();
              return;
            }

            // Human target: open real negotiation chat + send bluff/gift or swap offer!
            void (async () => {
              try {
                const negId = await openNegotiation(roomCode, bot.uid, target.uid, serverNow);
                botGreetedNegRef.current.add(negId);
                scheduleBot(600, () => {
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
                  scheduleBot(1450, () => {
                    const curNeg = latestGameRef.current?.negotiations?.[negId];
                    if (!curNeg || curNeg.status !== 'active') return;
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
                  scheduleBot(1350, () => {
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
        }

        botNextActionRef.current[bot.uid] = now + getBotActionDelayMs(bot, timeLeftSec);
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
              botSniffMemoRef.current[chosenCake.id] = { biteNumber: nextBite, isBomb };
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

      // Handle active negotiations involving a bot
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

        // 1. One-time personality greeting
        if (!botGreetedNegRef.current.has(neg.id)) {
          botGreetedNegRef.current.add(neg.id);
          scheduleBot(650 + Math.random() * 450, () => {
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

        // 2. Context-aware personality reply to newest human message
        const msgs = Object.values(neg.messages ?? {}).sort((a, b) => a.createdAt - b.createdAt);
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
            const replyText = getBotChatReply(botMember, latestMsg.text);
            scheduleBot(850 + Math.random() * 550, () => {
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

        // 3. Smart swap offer evaluation using personality + sniff memory + score gap
        const offer = neg.offer;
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
            botScore: g.scores?.[botMember.uid] ?? 0,
            partnerScore: partnerMember ? (g.scores?.[partnerMember.uid] ?? 0) : 0,
            sniffMemo: botSniffMemoRef.current,
          });
          scheduleBot(1050 + Math.random() * 550, () => {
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
            scheduleBot(500, () => {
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
      });
    }, 1500);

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
      } else {
        showToast(`${actorName} pastasından kokladı.`, 'info');
      }
    } else if (ev.type === 'give' || ev.type === 'swap') {
      soundFX.playTradeBell();
      setReactionTrigger({
        id: ev.id,
        kind: 'trade',
        actorUid: ev.actorUid,
        cakeId: ev.cakeId,
      });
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
    } else if (ev.type === 'timeout_resolve') {
      soundFX.playRoundEnd();
      showToast('Süre doldu! Kalan pastalar yenildi.', 'info');
    }
  }, [game?.lastEvent, players, currentUid, showToast]);

  // Countdown tick-tock during last 3 seconds of pre-round countdown
  const countdownLeft = useMemo(() => {
    if (!game || game.phase !== 'countdown') return 0;
    return Math.max(0, Math.ceil((game.countdownEndsAt - nowMs) / 1000));
  }, [game, nowMs]);

  useEffect(() => {
    if (!game || game.phase !== 'countdown') {
      lastTickRef.current = -1;
      return;
    }
    if (countdownLeft > 0 && countdownLeft <= 3 && countdownLeft !== lastTickRef.current) {
      lastTickRef.current = countdownLeft;
      soundFX.playTick(countdownLeft === 1);
    }
  }, [game, countdownLeft]);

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

  const myAliveCakes = aliveCakesByOwner[currentUid] ?? [];
  const myScore = game?.scores?.[currentUid] ?? 0;

  // Keep selectedCakeId pointing to a valid alive cake owned by self
  useEffect(() => {
    if (myAliveCakes.length === 0) {
      setSelectedCakeId(null);
      return;
    }
    if (!myAliveCakes.some((c) => c.id === selectedCakeId)) {
      setSelectedCakeId(myAliveCakes[0].id);
    }
  }, [myAliveCakes, selectedCakeId]);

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
    if (!game) return 90;
    if (game.phase === 'countdown') return 90;
    if (game.phase !== 'playing') return 0;
    return Math.max(0, Math.ceil((game.roundEndsAt - nowMs) / 1000));
  }, [game, nowMs]);

  const summarySecondsLeft = useMemo(() => {
    if (!game || game.phase !== 'round_summary') return 0;
    return Math.max(0, Math.ceil((game.summaryEndsAt - nowMs) / 1000));
  }, [game, nowMs]);

  const controlsLocked =
    !game || game.phase !== 'playing' || Boolean(activeSession) || isActing;
  const canBite = !controlsLocked && Boolean(selectedCakeId);
  const canTrade = !controlsLocked && players.length >= 2;
  const canSniff = !controlsLocked && Boolean(selectedCakeId) && myScore >= SNIFF_COST;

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
        if (pickerOpen) {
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

      if (e.code === 'KeyK' || e.code === 'KeyF') {
        if (canSniff && !pickerOpen) {
          e.preventDefault();
          void handleSniff();
        }
        return;
      }

      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && !activeSession) {
        const idx = Number(e.code.slice(5)) - 1;
        const targetCake = myAliveCakes[idx];
        if (targetCake) {
          soundFX.playClick();
          setSelectedCakeId(targetCake.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pickerOpen,
    activeSession,
    partnerUid,
    roomCode,
    currentUid,
    onToggleSound,
    canBite,
    canTrade,
    canSniff,
    handleBite,
    handleSniff,
    handleOpenTradePicker,
    myAliveCakes,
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

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#F1C2B2]">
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
        onSelectCake={(cakeId) => {
          soundFX.playClick();
          setSelectedCakeId(cakeId);
        }}
      />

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

      {/* === TOP BAR HUD (solid/rgba surfaces — NO backdrop-filter over WebGL!) === */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-2.5 pt-2.5 sm:px-5 sm:pt-3.5">
        {/* Left: Round & Timer */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="rounded-2xl border-2 border-[#D9B16A] bg-[#FFF8EC]/95 px-3 py-1 shadow-[0_4px_12px_rgba(65,30,10,0.28)] sm:px-4 sm:py-1.5">
            <span className="font-display text-[clamp(12px,2dvh,16px)] font-bold whitespace-nowrap text-[#7C3F1B] tabular-nums">
              Tur {game?.round ?? 1}/{game?.totalRounds ?? 5}
            </span>
          </div>

          <div
            className={`rounded-2xl border-2 px-3 py-1 shadow-[0_4px_12px_rgba(65,30,10,0.28)] sm:px-4 sm:py-1.5 ${
              game?.phase === 'playing' && roundSecondsLeft <= 15
                ? 'border-[#D94A56] bg-[#FFF0F1]/95 text-[#B42230]'
                : 'border-[#D9B16A] bg-[#FFF8EC]/95 text-[#5A341C]'
            }`}
          >
            <span className="font-display text-[clamp(14px,2.3dvh,19px)] font-bold whitespace-nowrap tabular-nums">
              {formatTime(roundSecondsLeft)}
            </span>
          </div>
        </div>

        {/* Center: Player Score Badges */}
        <div className="pointer-events-auto hidden max-w-[54vw] items-center justify-center gap-1.5 overflow-x-auto sm:flex">
          {players.map((p) => {
            const pScore = game?.scores?.[p.uid] ?? 0;
            const isBusy = Boolean(busyMap[p.uid]);
            const isSelf = p.uid === currentUid;
            return (
              <div
                key={p.uid}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 shadow-sm ${
                  isSelf
                    ? 'border-[#D6A044] bg-[#FFFDF8]/95'
                    : 'border-[#E0C293] bg-[#FFF6E5]/95'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_DOT_BG[p.color]}`}
                />
                <span className="font-display max-w-[74px] truncate text-xs font-bold text-[#5A341C]">
                  {p.name}
                </span>
                {p.isBot && (
                  <span className="rounded bg-[#6B3D1E] px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                    BOT
                  </span>
                )}
                <span className="font-display text-xs font-bold text-[#9A3356] tabular-nums">
                  {pScore}
                </span>
                {isBusy && (
                  <span className="rounded bg-[#FBE3E5] px-1.5 py-0.2 text-[10px] font-extrabold text-[#B22B39]">
                    Meşgul
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Sound Toggle */}
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          className="pointer-events-auto relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#D4B185] bg-gradient-to-b from-[#FFFDF7] via-[#F7E5C8] to-[#E5C69A] text-[#7D4F27] shadow-[0_3px_0_#C29B6B,0_6px_12px_rgba(88,43,16,0.28)] hover:brightness-105 active:translate-y-[1px] sm:h-11 sm:w-11"
        >
          {soundEnabled ? (
            <Volume2 className="h-5 w-5" strokeWidth={2.5} />
          ) : (
            <VolumeX className="h-5 w-5 opacity-80" strokeWidth={2.5} />
          )}
        </button>
      </header>

      {/* Compact mobile score strip below top bar on narrow screens */}
      <div className="pointer-events-none absolute inset-x-0 top-13 z-20 flex justify-center gap-1 px-2 sm:hidden">
        {players.map((p) => (
          <div
            key={p.uid}
            className="flex items-center gap-1 rounded-lg border border-[#D9B886] bg-[#FFF8EC]/95 px-1.5 py-0.5 text-[10px] font-bold text-[#5A341C] shadow-sm"
          >
            <span className={`h-2 w-2 rounded-full ${COLOR_DOT_BG[p.color]}`} />
            <span className="max-w-[44px] truncate">{p.name}</span>
            {p.isBot && (
              <span className="rounded bg-[#6B3D1E] px-1 text-[8px] leading-tight font-bold text-[#FFE49A]">
                B
              </span>
            )}
            <span className="text-[#9A3356] tabular-nums">{game?.scores?.[p.uid] ?? 0}</span>
            {busyMap[p.uid] && <span className="text-[9px] text-[#B22B39]">•M</span>}
          </div>
        ))}
      </div>

      {/* === 10-SECOND PRE-ROUND COUNTDOWN OVERLAY === */}
      {game?.phase === 'countdown' && countdownLeft > 0 && (
        <div className="pointer-events-none fixed inset-0 z-25 flex flex-col items-center justify-center">
          <div className="rounded-3xl border-[3px] border-[#FCE07A] bg-[#452110]/78 px-8 py-4 text-center shadow-[0_14px_38px_rgba(30,12,4,0.45)] sm:px-12 sm:py-6">
            <p className="font-display text-sm font-bold tracking-wider text-[#FFE29C] sm:text-base">
              Tur {game.round} Başlıyor
            </p>
            <p className="font-display text-[clamp(58px,16dvh,112px)] leading-none font-bold text-white tabular-nums drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
              {countdownLeft}
            </p>
          </div>
        </div>
      )}

      {/* === PRIVATE SNIFF RESULT BANNER (only visible to sniffer) === */}
      {sniffBanner && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2 sm:top-20">
          <div
            className={`font-display rounded-2xl border-[3px] px-5 py-2 text-base font-bold shadow-[0_10px_24px_rgba(40,14,6,0.36)] sm:text-xl ${
              sniffBanner.result === 'bomb'
                ? 'border-[#C9292E] bg-[#FFF0F1] text-[#B01F28]'
                : 'border-[#2E911C] bg-[#EEFCEB] text-[#1F7012]'
            }`}
          >
            {sniffBanner.result === 'bomb' ? 'BOMBA 💣' : 'TEMİZ ✅'}
          </div>
        </div>
      )}

      {/* === ACTION TOAST === */}
      {toast && !sniffBanner && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-25 -translate-x-1/2">
          <div
            className={`font-body rounded-xl border-2 px-4 py-1 text-xs font-extrabold shadow-md sm:text-sm ${
              toast.tone === 'bomb'
                ? 'border-[#E06872] bg-[#FFF0F1]/95 text-[#A8202D]'
                : toast.tone === 'clean'
                  ? 'border-[#7ECA72] bg-[#F0FCEB]/95 text-[#226E16]'
                  : 'border-[#E0BF88] bg-[#FFF8EC]/95 text-[#663E20]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* === BOTTOM CENTER ACTION DOCK (3 Main Glossy Buttons) === */}
      <div className="pointer-events-none fixed inset-x-0 bottom-2.5 z-20 flex flex-col items-center gap-1.5 px-2 sm:bottom-4 sm:gap-2">
        {/* Compact Cake Switcher when player holds 2+ cakes */}
        {myAliveCakes.length > 1 && (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border-2 border-[#DEC295] bg-[#FFF7E8]/95 px-2.5 py-1 shadow-md">
            <span className="text-[11px] font-extrabold text-[#7D502B]">Pasta:</span>
            {myAliveCakes.map((c, idx) => {
              const active = c.id === selectedCakeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setSelectedCakeId(c.id);
                  }}
                  className={`cursor-pointer rounded-lg border-2 px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? 'border-[#C8740D] bg-[#FFE4B5] text-[#5C3107]'
                      : 'border-[#E2CBA5] bg-white text-[#7A5431]'
                  }`}
                >
                  #{idx + 1} ({c.bitesLeft}/3)
                </button>
              );
            })}
          </div>
        )}

        {/* The 3 Core Action Buttons */}
        <div className="pointer-events-auto flex flex-nowrap items-center justify-center gap-2 sm:gap-4">
          {/* 1. Green Isırık Al */}
          <div className="rounded-2xl border border-[#E1C8A3] bg-[#F7E8D0]/95 p-[3px] shadow-[0_6px_16px_rgba(48,22,8,0.3)] sm:p-[4px]">
            <button
              type="button"
              disabled={!canBite}
              onClick={handleBite}
              className={`font-display relative flex h-[clamp(42px,6.4dvh,54px)] items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#1D6710] bg-gradient-to-b from-[#59C93C] via-[#3DA823] to-[#267F14] px-[clamp(14px,3vw,30px)] text-[clamp(14px,2.3dvh,20px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 ${
                canBite
                  ? 'cursor-pointer hover:brightness-105 active:translate-y-[2px] active:border-b-[2px]'
                  : 'cursor-not-allowed opacity-45'
              }`}
            >
              <span className="pointer-events-none absolute inset-x-2 top-1 h-[36%] rounded-full bg-white/25" />
              <span className="relative flex items-center gap-1.5 drop-shadow-[0_1px_1px_rgba(12,56,6,0.45)]">
                <span>Isırık Al</span>
                {selectedCake && !selectedCake.exploded && selectedCake.bitesLeft > 0 && (
                  <span className="rounded bg-black/20 px-1.5 py-0.5 font-sans text-[11px] leading-none font-extrabold tabular-nums">
                    {selectedCake.bitesLeft}/{selectedCake.maxBites}
                  </span>
                )}
                <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 font-sans text-[10px] font-bold md:inline">
                  E
                </kbd>
              </span>
            </button>
          </div>

          {/* 2. Orange-Caramel Takasla */}
          <div className="rounded-2xl border border-[#E1C8A3] bg-[#F8ECDA]/95 p-[3px] shadow-[0_6px_16px_rgba(48,22,8,0.3)] sm:p-[4px]">
            <button
              type="button"
              disabled={!canTrade}
              onClick={handleOpenTradePicker}
              className={`font-display relative flex h-[clamp(42px,6.4dvh,54px)] items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#9F4B05] bg-gradient-to-b from-[#FAB243] via-[#EC8B1E] to-[#CA670C] px-[clamp(14px,3vw,30px)] text-[clamp(14px,2.3dvh,20px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 ${
                canTrade
                  ? 'cursor-pointer hover:brightness-105 active:translate-y-[2px] active:border-b-[2px]'
                  : 'cursor-not-allowed opacity-45'
              }`}
            >
              <span className="pointer-events-none absolute inset-x-2 top-1 h-[36%] rounded-full bg-white/25" />
              <span className="relative drop-shadow-[0_1px_1px_rgba(92,38,4,0.4)]">
                Takasla
                <kbd className="ml-1.5 hidden rounded bg-black/20 px-1.5 py-0.5 font-sans text-[10px] font-bold md:inline">
                  T
                </kbd>
              </span>
            </button>
          </div>

          {/* 3. Pink Kokla (with 75 puan badge) */}
          <div className="relative rounded-2xl border border-[#E1C8A3] bg-[#FCEBF0]/95 p-[3px] shadow-[0_6px_16px_rgba(48,22,8,0.3)] sm:p-[4px]">
            <span className="font-display pointer-events-none absolute -top-2.5 right-2 z-10 rounded-full border border-[#FFF5F8] bg-[#8E2248] px-2 py-0.5 text-[10px] leading-none font-bold text-white shadow-sm tabular-nums">
              75 puan
            </span>
            <button
              type="button"
              disabled={!canSniff}
              onClick={handleSniff}
              className={`font-display relative flex h-[clamp(42px,6.4dvh,54px)] items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#9E2452] bg-gradient-to-b from-[#FF8BB4] via-[#F25A8E] to-[#CC3267] px-[clamp(14px,3vw,30px)] text-[clamp(14px,2.3dvh,20px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 ${
                canSniff
                  ? 'cursor-pointer hover:brightness-105 active:translate-y-[2px] active:border-b-[2px]'
                  : 'cursor-not-allowed opacity-45'
              }`}
            >
              <span className="pointer-events-none absolute inset-x-2 top-1 h-[36%] rounded-full bg-white/25" />
              <span className="relative drop-shadow-[0_1px_1px_rgba(92,14,42,0.45)]">
                Kokla
                <kbd className="ml-1.5 hidden rounded bg-black/20 px-1.5 py-0.5 font-sans text-[10px] font-bold md:inline">
                  K
                </kbd>
              </span>
            </button>
          </div>
        </div>

        {/* Subtle desktop-only keyboard/mouse legend */}
        <p className="font-body hidden text-[11px] font-bold text-[#FFF8EC] drop-shadow-[0_1px_2px_rgba(38,16,4,0.85)] md:block">
          Fare: sürükle/tıkla · Tekerlek: yakınlaştır · WASD/Oklar: bak · E/Space: Isır · T: Takas · K: Kokla · M: Ses
        </p>
      </div>

      {/* === PLAYER PICKER MODAL === */}
      <PlayerPickerModal
        isOpen={pickerOpen}
        players={players}
        currentUid={currentUid}
        busyMap={busyMap}
        cakesByOwner={aliveCakesByOwner}
        onSelectPartner={handleSelectPartner}
        onClose={() => setPickerOpen(false)}
      />

      {/* === NEGOTIATION & CHAT MODAL === */}
      {activeSession && partnerPlayer && selfPlayer && game?.phase === 'playing' && (
        <NegotiationModal
          session={activeSession}
          currentUid={currentUid}
          currentPlayerName={selfPlayer.name}
          partner={partnerPlayer}
          myCakes={myAliveCakes}
          partnerCakes={aliveCakesByOwner[partnerPlayer.uid] ?? []}
          onSendMessage={handleSendChat}
          onGiveCake={handleGiveCake}
          onProposeSwap={handleProposeSwap}
          onRespondSwap={handleRespondSwap}
          onClose={handleCloseNegotiation}
        />
      )}

      {/* === ROUND SUMMARY OVERLAY (5s) === */}
      {game?.phase === 'round_summary' && (
        <div className="fixed inset-0 z-35 flex items-center justify-center bg-[#2A150E]/65 p-3">
          <div className="w-full max-w-md rounded-3xl border-[3px] border-[#E0B76A] bg-[#FFF8EC] p-5 text-center shadow-[0_20px_50px_rgba(25,10,4,0.5)]">
            <h2 className="font-display text-xl font-bold text-[#9A3356] sm:text-2xl">
              Tur {game.round} Sonu Özeti
            </h2>
            <div className="mt-3 space-y-2">
              {(game.lastSummary ?? []).map((entry) => (
                <div
                  key={entry.uid}
                  className="flex items-center justify-between rounded-2xl border-2 border-[#E7CEA7] bg-[#FFFDF8] px-3.5 py-2"
                >
                  <div className="text-left">
                    <p className="font-display flex items-center gap-1.5 text-sm font-bold text-[#5A341C]">
                      <span>{entry.name}</span>
                      {playersByUid[entry.uid]?.isBot && (
                        <span className="rounded bg-[#6B3D1E] px-1 py-0.5 text-[9px] leading-none font-bold text-[#FFE49A]">
                          BOT
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-bold text-[#8E6947] tabular-nums">
                      {entry.cleanBites} temiz · {entry.bombsHit} bomba
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-display text-sm font-bold tabular-nums ${
                        entry.roundDelta >= 0 ? 'text-[#287D18]' : 'text-[#B82532]'
                      }`}
                    >
                      {entry.roundDelta >= 0 ? `+${entry.roundDelta}` : entry.roundDelta}
                    </p>
                    <p className="text-[11px] font-extrabold text-[#7D4B24] tabular-nums">
                      Toplam: {entry.totalScore}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="font-body mt-3 text-xs font-extrabold text-[#8A5A32] tabular-nums">
              {game.round < game.totalRounds
                ? `Sonraki tur ${summarySecondsLeft} sn içinde başlıyor...`
                : `Final sonuçları ${summarySecondsLeft} sn içinde...`}
            </p>
          </div>
        </div>
      )}

      {/* === FINAL VICTORY SCREEN (End of Round 5) === */}
      {game?.phase === 'finished' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2A150E]/70 p-3">
          <canvas
            ref={confettiCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl border-[3px] border-[#F2C349] bg-[#FFF8EC] p-5 text-center shadow-[0_22px_54px_rgba(20,8,2,0.55)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#FFF3BE] bg-gradient-to-b from-[#FFD75E] to-[#D48A10] text-[#6B3C04] shadow-md">
              <Trophy className="h-6 w-6" strokeWidth={2.5} />
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-[#9A3356]">
              Oyun Bitti!
            </h2>
            {finalStandings[0] && (
              <p className="font-display mt-0.5 text-sm font-bold text-[#7A4414]">
                Kazanan: {finalStandings[0].name} ({finalStandings[0].score} puan)
              </p>
            )}

            <div className="mt-3 space-y-1.5">
              {finalStandings.map((p, idx) => (
                <div
                  key={p.uid}
                  className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-2 ${
                    idx === 0
                      ? 'border-[#E6B33E] bg-[#FFF3D1]'
                      : 'border-[#E7CEA7] bg-[#FFFDF8]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#8E5B2D] tabular-nums">
                      #{idx + 1}
                    </span>
                    {idx === 0 && <Crown className="h-4 w-4 text-[#CC8610]" fill="#FFD966" />}
                    <span className={`h-3 w-3 rounded-full ${COLOR_DOT_BG[p.color]}`} />
                    <span className="font-display text-sm font-bold text-[#5A341C]">{p.name}</span>
                    {p.isBot && (
                      <span className="rounded bg-[#6B3D1E] px-1 py-0.5 text-[9px] leading-none font-bold text-[#FFE49A]">
                        BOT
                      </span>
                    )}
                  </div>
                  <span className="font-display text-sm font-bold text-[#9A3356] tabular-nums">
                    {p.score} puan
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col items-center gap-2">
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={handleReturnLobby}
                  className={`font-display rounded-xl border-b-[4px] border-[#1D6710] bg-gradient-to-b from-[#59C93C] to-[#267F14] px-5 py-2 text-sm font-bold text-white shadow-md ${
                    isHost
                      ? 'cursor-pointer hover:brightness-105 active:translate-y-[1px]'
                      : 'cursor-not-allowed opacity-55'
                  }`}
                >
                  Lobiye Dön
                </button>
                <button
                  type="button"
                  onClick={handleExitMenu}
                  className="font-display cursor-pointer rounded-xl border-b-[4px] border-[#9F1E22] bg-gradient-to-b from-[#FF6D68] to-[#C9292E] px-5 py-2 text-sm font-bold text-white shadow-md hover:brightness-105 active:translate-y-[1px]"
                >
                  Ana Menü
                </button>
              </div>
              {!isHost && (
                <p className="text-[11px] font-bold text-[#7D502B]">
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
