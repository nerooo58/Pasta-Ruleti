import React, { useEffect } from 'react';
import { Award, Clock, Crown, Medal, Trophy, X } from 'lucide-react';
import type { HourlyLeaderboardEntry } from '../firebase/leaderboardService';

interface LeaderboardModalProps {
  isOpen: boolean;
  entries: HourlyLeaderboardEntry[];
  currentUid: string | null;
  msUntilReset: number;
  permissionDenied: boolean;
  onClose: () => void;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  entries,
  currentUid,
  msUntilReset,
  permissionDenied,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const renderRankBadge = (rank: number) => {
    if (rank === 1) {
      return (
        <span
          title="1. Altın Madalya"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#FFF6D1] bg-gradient-to-b from-[#FFD95E] via-[#F2B529] to-[#C67E0C] text-[#6E3E04] shadow-[0_3px_8px_rgba(168,104,10,0.38)]"
        >
          <Crown className="h-4 w-4" strokeWidth={2.5} fill="#FFF2BA" />
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span
          title="2. Gümüş Madalya"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-b from-[#F4F7FB] via-[#CFD7E3] to-[#98A4B8] text-[#434E61] shadow-[0_3px_8px_rgba(74,88,112,0.3)]"
        >
          <Medal className="h-4 w-4" strokeWidth={2.5} />
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span
          title="3. Bronz Madalya"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#FFE6D0] bg-gradient-to-b from-[#F7B989] via-[#D98245] to-[#A3511B] text-[#4E1F05] shadow-[0_3px_8px_rgba(140,66,18,0.32)]"
        >
          <Award className="h-4 w-4" strokeWidth={2.5} />
        </span>
      );
    }
    return (
      <span className="font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D8B98D] bg-[#F5E4C8] text-xs font-bold text-[#6E4524] tabular-nums">
        {rank}.
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#3B1D14]/45 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hourly-leaderboard-title"
    >
      <div
        className="animate-modal-pop relative flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#E3C8A0] bg-[#FFF8EC] p-4 shadow-[0_20px_48px_rgba(68,31,14,0.38)] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#E3C8A0]/70 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#FFF3CA] bg-gradient-to-b from-[#FFD452] via-[#F2A622] to-[#C6740C] text-[#663604] shadow-[0_3px_0_#9E5706]">
              <Trophy className="h-5 w-5" strokeWidth={2.4} />
            </span>
            <div>
              <h2
                id="hourly-leaderboard-title"
                className="font-display text-lg leading-tight font-bold tracking-wide text-[#9A3356] sm:text-xl"
              >
                Saatlik Sıralama
              </h2>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-extrabold text-[#7D522D] tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#C46F1D]" strokeWidth={2.4} />
                Sıfırlanmaya: <span className="text-[#9A3356]">{formatCountdown(msUntilReset)}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#D9B684] bg-[#F8E7CA] text-[#784920] transition-colors hover:bg-[#F1D6AA]"
          >
            <X className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </div>

        {/* List Body */}
        <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {permissionDenied ? (
            <div className="rounded-2xl border border-[#E7959B] bg-[#FFF0F1] p-4 text-center text-xs leading-relaxed font-bold text-[#A82735]">
              Sıralama verileri okunamıyor. Realtime Database kurallarına güncel `database.rules.json`
              içeriğini ekleyip yayınla.
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFBE8C] bg-[#FDF1DB]/75 px-4 py-7 text-center">
              <p className="font-display text-sm font-bold text-[#7C4B24]">
                Bu saat henüz puan toplanmadı!
              </p>
              <p className="mt-1 text-xs font-semibold text-[#9B724B]">
                Oda kur veya katıl, ilk 3 madalyadan birini kap.
              </p>
            </div>
          ) : (
            entries.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = Boolean(currentUid && entry.uid === currentUid);

              let rowClasses = 'border-[#E6CFA8] bg-[#FDF3E0] text-[#4E2D16]';
              if (rank === 1) {
                rowClasses =
                  'border-[#E7B842] bg-gradient-to-r from-[#FFF5CF] via-[#FFF9E6] to-[#FFEFC1] text-[#5B3305] shadow-[0_3px_10px_rgba(218,162,32,0.18)]';
              } else if (rank === 2) {
                rowClasses =
                  'border-[#BFC8D6] bg-gradient-to-r from-[#F4F7FC] to-[#EAEFF7] text-[#333D4D] shadow-[0_2px_8px_rgba(120,136,160,0.14)]';
              } else if (rank === 3) {
                rowClasses =
                  'border-[#DCA06E] bg-gradient-to-r from-[#FDEFE2] to-[#FCE5D0] text-[#5A2D0C] shadow-[0_2px_8px_rgba(176,102,42,0.14)]';
              }

              return (
                <div
                  key={entry.uid}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 ${rowClasses} ${
                    isMe ? 'ring-2 ring-[#C9416B] ring-offset-1 ring-offset-[#FFF8EC]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {renderRankBadge(rank)}
                    <div className="min-w-0">
                      <p className="font-display flex items-center gap-1.5 truncate text-sm font-bold">
                        <span className="truncate">{entry.name}</span>
                        {isMe && (
                          <span className="shrink-0 rounded-md bg-[#9A3356] px-1.5 py-0.5 text-[9px] leading-none font-bold text-white uppercase">
                            Sen
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] font-bold opacity-70">
                        {rank === 1
                          ? 'Altın Şef'
                          : rank === 2
                            ? 'Gümüş Şef'
                            : rank === 3
                              ? 'Bronz Şef'
                              : `${rank}. Sıra`}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="font-display text-sm font-bold tabular-nums sm:text-base">
                      {entry.score.toLocaleString('tr-TR')}
                    </span>
                    <span className="ml-1 text-[10px] font-extrabold opacity-75">puan</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Rule Note & Close */}
        <div className="mt-3 border-t border-[#E3C8A0]/70 pt-2.5 text-center">
          <p className="text-[10.5px] leading-snug font-bold text-[#8B623C]">
            Saat başı tüm puanlar ve isimler sıfırlanır. Her ismi o saatte yalnızca 1 oyuncu
            alabilir; botlar sayılmaz.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="font-display mt-2.5 min-h-[40px] cursor-pointer rounded-xl border-b-4 border-[#A64F06] bg-gradient-to-b from-[#F9AF3E] via-[#EC8B1E] to-[#CA670D] px-8 py-1.5 text-sm font-bold whitespace-nowrap text-white shadow-[0_5px_12px_rgba(140,65,10,0.25)] transition-transform duration-150 hover:brightness-105 active:translate-y-[2px] active:border-b-2"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
