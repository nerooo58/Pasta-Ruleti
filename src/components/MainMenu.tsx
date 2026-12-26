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
      {/* 2D Warm Pastel Bakery Kitchen + Confetti */}
      <BakeryBackground animateConfetti={isVisible} />

      {/* Top-right Sound & Help (?) Icon Buttons */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2.5 sm:top-5 sm:right-6 sm:gap-3">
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

        <button
          type="button"
          onClick={handleOpenHelp}
          aria-label="Nasıl Oynanır?"
          title="Nasıl Oynanır?"
          className="font-display relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#D4B185] bg-gradient-to-b from-[#FFFDF7] via-[#F7E5C8] to-[#E5C69A] text-2xl leading-none font-bold text-[#7D4F27] shadow-[0_4px_0_#C29B6B,0_8px_16px_rgba(88,43,16,0.24)] transition-transform duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[2px] active:shadow-[0_2px_0_#C29B6B,0_4px_10px_rgba(88,43,16,0.22)] sm:h-13 sm:w-13 sm:text-[28px]"
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/60" />
          <span className="relative">?</span>
        </button>
      </div>

      {/* Main 2D Stage */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-3 pt-2 pb-3 sm:px-6 sm:py-4">
        {/* Title Lockup */}
        <div className="flex shrink-0 items-center justify-center">
          <PastaRuletiLogo />
        </div>

        {/* Center Strawberry Cake with Sparkler */}
        <div className="-mt-[clamp(6px,1.5dvh,16px)] flex shrink-0 items-center justify-center">
          <CenterCake />
        </div>

        {/* Interactive Controls Dock overlapping lower pedestal just like reference */}
        <div className="relative z-20 -mt-[clamp(22px,6dvh,52px)] flex w-full max-w-[660px] flex-col items-center gap-[clamp(8px,1.7dvh,14px)]">
          {/* Nickname Input Card */}
          <div
            className={`flex h-[clamp(42px,6.2dvh,52px)] w-[clamp(240px,42vw,345px)] items-center gap-2.5 rounded-xl border-2 border-[#E3CCA8] bg-gradient-to-b from-[#FFFDF8] to-[#FBF1DF] px-3.5 shadow-[0_5px_14px_rgba(92,48,18,0.18),inset_0_2px_0_rgba(255,255,255,0.9)] transition-colors focus-within:border-[#D98F47] ${
              shakeTarget === 'nickname' ? 'animate-input-shake border-[#D8434E]' : ''
            }`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E5CCA8]/55 text-[#B48A5E]">
              <User className="h-4 w-4" strokeWidth={2.5} />
            </span>
            <input
              ref={nicknameInputRef}
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={18}
              placeholder="Takma Ad"
              aria-label="Takma Ad"
              className="font-body h-full w-full bg-transparent text-[clamp(15px,2.2dvh,18px)] font-bold text-[#5D3C22] placeholder:font-semibold placeholder:text-[#9F7E5B] focus:outline-none"
            />
          </div>

          {/* Action Buttons Row */}
          <div className="flex flex-nowrap items-center justify-center gap-2.5 sm:gap-4">
            {/* Green Oda Oluştur Button */}
            <div className="rounded-2xl border border-[#E1C8A3] bg-[#F7E8D0] p-[4px] shadow-[0_6px_14px_rgba(88,43,16,0.22)]">
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={isSubmitting}
                className="font-display relative flex h-[clamp(42px,6.4dvh,54px)] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#1D6710] bg-gradient-to-b from-[#59C93C] via-[#3DA823] to-[#267F14] px-[clamp(18px,3.2vw,36px)] text-[clamp(16px,2.5dvh,22px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6710] active:translate-y-[2px] active:border-b-[2px] disabled:cursor-wait disabled:opacity-75"
              >
                <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/25" />
                <span className="relative drop-shadow-[0_1px_1px_rgba(12,56,6,0.45)]">
                  Oda Oluştur
                </span>
              </button>
            </div>

            {/* Orange Odaya Katıl + 4-digit Code Box */}
            <div
              className={`flex items-center rounded-2xl border border-[#E1C8A3] bg-[#F8ECDA] p-[4px] shadow-[0_6px_14px_rgba(88,43,16,0.22)] ${
                shakeTarget === 'code' ? 'animate-input-shake border-[#D8434E]' : ''
              }`}
            >
              <button
                type="button"
                onClick={handleJoinRoom}
                disabled={isSubmitting}
                className="font-display relative flex h-[clamp(42px,6.4dvh,54px)] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-b-[4px] border-[#9F4B05] bg-gradient-to-b from-[#FAB243] via-[#EC8B1E] to-[#CA670C] px-[clamp(16px,2.8vw,30px)] text-[clamp(16px,2.5dvh,22px)] font-bold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] transition-all duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9F4B05] active:translate-y-[2px] active:border-b-[2px] disabled:cursor-wait disabled:opacity-75"
              >
                <span className="pointer-events-none absolute inset-x-2 top-1 h-[38%] rounded-full bg-white/25" />
                <span className="relative drop-shadow-[0_1px_1px_rgba(92,38,4,0.4)]">
                  Odaya Katıl
                </span>
              </button>

              <input
                ref={codeInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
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
                className="font-display h-[clamp(42px,6.4dvh,54px)] w-[clamp(78px,11vw,112px)] bg-transparent px-2 text-center text-[clamp(19px,2.8dvh,26px)] font-bold tracking-wider text-[#6A4220] tabular-nums placeholder:text-[#986B43]/55 focus:outline-none"
              />
            </div>
          </div>

          {/* Concise Validation / Firebase Warning Toast */}
          <div className="pointer-events-none flex h-6 items-center justify-center">
            {(feedback || (!isFirebaseConfigured && firebaseConfigError)) && (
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
            )}
          </div>
        </div>
      </div>

      {/* How to Play Modal */}
      <HowToPlayModal isOpen={isHelpOpen} onClose={handleCloseHelp} />
    </main>
  );
};
