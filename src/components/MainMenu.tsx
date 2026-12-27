import React, { useEffect, useRef, useState } from 'react';
import { User, Volume2, VolumeX } from 'lucide-react';
import { soundFX } from '../audio/soundEffects';
import { firebaseConfigError, isFirebaseConfigured } from '../firebase/config';
import { createRoom, joinRoom } from '../firebase/roomService';
import { BakeryBackground } from './BakeryBackground';
import { CenterCake } from './CenterCake';
import { HowToPlayModal } from './HowToPlayModal';
import { PastaRuletiLogo } from './PastaRuletiLogo';

const NICKNAME_STORAGE_KEY = 'pasta_ruleti_nickname';

interface FeedbackState {
  message: string;
  tone: 'warning' | 'success';
}

interface MainMenuProps {
  isVisible: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  externalNotice: string | null;
  onClearExternalNotice: () => void;
  onEnterLobby: (code: string, uid: string) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  isVisible,
  soundEnabled,
  onToggleSound,
  externalNotice,
  onClearExternalNotice,
  onEnterLobby,
}) => {
  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem(NICKNAME_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [roomCode, setRoomCode] = useState<string>('');
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [shakeTarget, setShakeTarget] = useState<'nickname' | 'code' | null>(null);

  const nicknameInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(NICKNAME_STORAGE_KEY, nickname);
    } catch {
      // ignore storage errors
    }
  }, [nickname]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (message: string, tone: 'warning' | 'success') => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ message, tone });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 2800);
  };

  useEffect(() => {
    if (externalNotice) {
      showFeedback(externalNotice, 'warning');
      onClearExternalNotice();
    }
  }, [externalNotice, onClearExternalNotice]);

  const triggerShake = (target: 'nickname' | 'code') => {
    setShakeTarget(null);
    requestAnimationFrame(() => {
      setShakeTarget(target);
    });
    window.setTimeout(() => setShakeTarget(null), 380);
  };

  const handleOpenHelp = () => {
    soundFX.playModalOpen();
    setIsHelpOpen(true);
  };

  const handleCloseHelp = () => {
    soundFX.playModalClose();
    setIsHelpOpen(false);
  };

  const handleCreateRoom = async () => {
    if (isSubmitting) return;
    const trimmedName = nickname.trim();
    if (!trimmedName) {
      soundFX.playWarning();
      triggerShake('nickname');
      nicknameInputRef.current?.focus();
      showFeedback('Lütfen önce bir takma ad girin.', 'warning');
      return;
    }

    if (!isFirebaseConfigured) {
      soundFX.playWarning();
      showFeedback(firebaseConfigError ?? 'Firebase yapılandırması eksik', 'warning');
      return;
    }

    soundFX.playClick();
    setIsSubmitting(true);
    try {
      const { code, uid } = await createRoom(trimmedName);
      soundFX.playSuccess();
      onEnterLobby(code, uid);
    } catch (error) {
      soundFX.playWarning();
      const message = error instanceof Error ? error.message : 'Oda oluşturulamadı.';
      showFeedback(message, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinRoom = async () => {
    if (isSubmitting) return;
    const trimmedName = nickname.trim();
    if (!trimmedName) {
      soundFX.playWarning();
      triggerShake('nickname');
      nicknameInputRef.current?.focus();
      showFeedback('Lütfen önce bir takma ad girin.', 'warning');
      return;
    }

    if (roomCode.length !== 4) {
      soundFX.playWarning();
      triggerShake('code');
      codeInputRef.current?.focus();
      showFeedback('Lütfen 4 haneli oda kodunu girin.', 'warning');
      return;
    }

    if (!isFirebaseConfigured) {
      soundFX.playWarning();
      showFeedback(firebaseConfigError ?? 'Firebase yapılandırması eksik', 'warning');
      return;
    }

    soundFX.playClick();
    setIsSubmitting(true);
    try {
      const { code, uid } = await joinRoom(roomCode, trimmedName);
      soundFX.playSuccess();
      onEnterLobby(code, uid);
    } catch (error) {
      soundFX.playWarning();
      const message = error instanceof Error ? error.message : 'Odaya katılınamadı.';
      showFeedback(message, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
    setRoomCode(digitsOnly);
  };

  return (
    <main
      className={`relative h-dvh w-screen overflow-hidden ${
        isVisible ? 'animate-menu-fade-in opacity-100' : 'opacity-0'
      }`}
    >
      {/* 2D Atmospheric Lamp-Lit Bakery Kitchen + Dust Motes & Confetti */}
      <BakeryBackground animateConfetti={isVisible} />

      {/* Top-right YouTube, Sound & Help (?) Icon Buttons */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2.5 sm:top-5 sm:right-6 sm:gap-3">
        <a
          href="https://www.youtube.com/@palmwero"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => soundFX.playClick()}
          aria-label="YouTube Kanalım (@palmwero)"
          title="YouTube Kanalım (@palmwero)"
          className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#FFA2A2] bg-gradient-to-b from-[#FF5454] via-[#E11D25] to-[#A80D14] text-white shadow-[0_4px_0_#75080D,0_8px_18px_rgba(88,16,16,0.3)] transition-transform duration-150 hover:-translate-y-px hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D25] active:translate-y-[2px] active:shadow-[0_2px_0_#75080D,0_4px_10px_rgba(88,16,16,0.24)] sm:h-12 sm:w-12"
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/40" />
          <svg
            viewBox="0 0 24 24"
            className="relative h-5 w-5 sm:h-[22px] sm:w-[22px]"
            aria-hidden="true"
          >
            <rect x="2" y="5" width="20" height="14" rx="4.2" fill="#FFFFFF" />
            <path d="M10.2 9.1L15.8 12L10.2 14.9V9.1Z" fill="#D4131B" />
          </svg>
        </a>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
          className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#D4AA74] bg-gradient-to-b from-[#FFFDF7] via-[#F7E5C8] to-[#E2C090] text-[#784920] shadow-[0_4px_0_#BD935E,0_8px_18px_rgba(88,43,16,0.26)] transition-transform duration-150 hover:-translate-y-px hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[2px] active:shadow-[0_2px_0_#BD935E,0_4px_10px_rgba(88,43,16,0.22)] sm:h-12 sm:w-12"
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/65" />
          {soundEnabled ? (
            <Volume2 className="relative h-5 w-5 sm:h-[22px] sm:w-[22px]" strokeWidth={2.6} />
          ) : (
            <VolumeX className="relative h-5 w-5 opacity-80 sm:h-[22px] sm:w-[22px]" strokeWidth={2.6} />
          )}
        </button>

        <button
          type="button"
          onClick={handleOpenHelp}
          aria-label="Nasıl Oynanır?"
          title="Nasıl Oynanır?"
          className="font-display relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#D4AA74] bg-gradient-to-b from-[#FFFDF7] via-[#F7E5C8] to-[#E2C090] text-2xl leading-none font-bold text-[#784920] shadow-[0_4px_0_#BD935E,0_8px_18px_rgba(88,43,16,0.26)] transition-transform duration-150 hover:-translate-y-px hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[2px] active:shadow-[0_2px_0_#BD935E,0_4px_10px_rgba(88,43,16,0.22)] sm:h-12 sm:w-12 sm:text-[26px]"
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/65" />
          <span className="relative">?</span>
        </button>
      </div>

      {/* Main 2D Stage */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-3 pt-1 pb-2 sm:px-6 sm:py-3">
        {/* Title Lockup */}
        <div className="flex shrink-0 items-center justify-center">
          <PastaRuletiLogo />
        </div>

        {/* Center Strawberry Cake with Sparkler */}
        <div className="-mt-[clamp(6px,1.5dvh,16px)] flex shrink-0 items-center justify-center">
          <CenterCake />
        </div>

        {/* Interactive Controls Dock overlapping lower pedestal */}
        <div className="relative z-20 -mt-[clamp(24px,6.2dvh,54px)] flex w-full max-w-[680px] flex-col items-center gap-[clamp(7px,1.5dvh,12px)]">
          {/* Nickname Input Card */}
          <div
            className={`flex h-[clamp(44px,6.4dvh,52px)] w-[clamp(250px,44vw,356px)] items-center gap-2.5 rounded-2xl border-2 border-[#DEC093] bg-gradient-to-b from-[#FFFDF9] to-[#F9EDD7] px-3.5 shadow-[0_7px_18px_rgba(84,41,14,0.2),inset_0_2px_0_rgba(255,255,255,0.95)] transition-all duration-150 focus-within:border-[#D98A3C] focus-within:ring-2 focus-within:ring-[#D98A3C]/25 ${
              shakeTarget === 'nickname' ? 'animate-input-shake border-[#D8434E]' : ''
            }`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E6C79C]/60 text-[#9B6F42]">
              <User className="h-4 w-4" strokeWidth={2.6} />
            </span>
            <input
              ref={nicknameInputRef}
              type="text"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (roomCode.length === 4) {
                    void handleJoinRoom();
                  } else {
                    void handleCreateRoom();
                  }
                }
              }}
              maxLength={18}
              placeholder="Takma Ad"
              aria-label="Takma Ad"
              className="font-body h-full w-full bg-transparent text-[clamp(15px,2.2dvh,18px)] font-extrabold text-[#56351C] placeholder:font-bold placeholder:text-[#A07D58] focus:outline-none"
            />
          </div>

          {/* Action Buttons Row */}
          <div className="flex flex-nowrap items-center justify-center gap-2.5 sm:gap-4">
            {/* Green Oda Oluştur Button */}
            <div className="rounded-[18px] border border-[#DEC094] bg-gradient-to-b from-[#FCF2DF] to-[#F1DCBA] p-[4px] shadow-[0_8px_20px_rgba(78,36,12,0.24),inset_0_1px_0_rgba(255,255,255,0.85)]">
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={isSubmitting}
                className="font-display relative flex h-[clamp(44px,6.6dvh,54px)] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#1D6710] bg-gradient-to-b from-[#60D042] via-[#3DA823] to-[#247C12] px-[clamp(18px,3.2vw,36px)] text-[clamp(16px,2.5dvh,22px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.48)] transition-all duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6710] active:translate-y-[2px] active:border-b-[2px] disabled:cursor-wait disabled:opacity-75"
              >
                <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/28" />
                <span className="relative drop-shadow-[0_1px_2px_rgba(12,56,6,0.48)]">
                  Oda Oluştur
                </span>
              </button>
            </div>

            {/* Orange Odaya Katıl + 4-digit Code Box */}
            <div
              className={`flex items-center rounded-[18px] border border-[#DEC094] bg-gradient-to-b from-[#FCF2DF] to-[#F2DFC0] p-[4px] shadow-[0_8px_20px_rgba(78,36,12,0.24),inset_0_1px_0_rgba(255,255,255,0.85)] transition-all duration-150 focus-within:border-[#D98A3C] focus-within:ring-2 focus-within:ring-[#D98A3C]/25 ${
                shakeTarget === 'code' ? 'animate-input-shake border-[#D8434E]' : ''
              }`}
            >
              <button
                type="button"
                onClick={handleJoinRoom}
                disabled={isSubmitting}
                className="font-display relative flex h-[clamp(44px,6.6dvh,54px)] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#9F4B05] bg-gradient-to-b from-[#FBB84B] via-[#EC8B1E] to-[#C8640A] px-[clamp(16px,2.8vw,30px)] text-[clamp(16px,2.5dvh,22px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.48)] transition-all duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9F4B05] active:translate-y-[2px] active:border-b-[2px] disabled:cursor-wait disabled:opacity-75"
              >
                <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/28" />
                <span className="relative drop-shadow-[0_1px_2px_rgba(92,38,4,0.45)]">
                  Odaya Katıl
                </span>
              </button>

              <span className="mx-1.5 h-7 w-px shrink-0 bg-[#D7B68A]/75" aria-hidden="true" />

              <input
                ref={codeInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                enterKeyHint="go"
                maxLength={4}
                value={roomCode}
                onChange={handleCodeChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void handleJoinRoom();
                  }
                }}
                placeholder="4829"
                aria-label="4 haneli oda kodu"
                className={`font-display h-[clamp(44px,6.6dvh,54px)] w-[clamp(76px,10.5vw,108px)] rounded-xl bg-transparent px-1.5 text-center text-[clamp(19px,2.8dvh,26px)] font-bold tracking-[0.12em] tabular-nums transition-colors placeholder:text-[#986B43]/45 focus:bg-[#FFF9ED] focus:outline-none ${
                  roomCode.length === 4 ? 'text-[#2D6E19]' : 'text-[#6A4220]'
                }`}
              />
            </div>
          </div>

          {/* Concise Validation Toast or Quiet Unboxed Game Meta Line */}
          <div className="pointer-events-none flex h-6 items-center justify-center">
            {feedback || (!isFirebaseConfigured && firebaseConfigError) ? (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-lg px-3.5 py-1 text-xs font-bold shadow-md sm:text-sm ${
                  feedback?.tone === 'success'
                    ? 'border border-[#9CD694] bg-[#F1FCEB] text-[#266D1B]'
                    : 'border border-[#E7959B] bg-[#FFF0F1] text-[#A82735]'
                }`}
              >
                {feedback?.message ?? firebaseConfigError}
              </div>
            ) : (
              <p className="font-body text-[clamp(11px,1.7dvh,13px)] font-extrabold tracking-[0.05em] text-[#FFE8C2]/90 drop-shadow-[0_1px_4px_rgba(12,5,2,0.92)]">
                2–4 Oyuncu · 5 Tur · 1:30 Süre
              </p>
            )}
          </div>
        </div>
      </div>

      {/* How to Play Modal */}
      <HowToPlayModal isOpen={isHelpOpen} onClose={handleCloseHelp} />
    </main>
  );
};
