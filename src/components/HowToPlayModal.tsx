import React, { useEffect } from 'react';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ isOpen, onClose }) => {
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#3B1D14]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
    >
      <div
        className="animate-modal-pop relative w-full max-w-md rounded-3xl border-2 border-[#E3C8A0] bg-[#FFF8EC] p-5 shadow-[0_20px_48px_rgba(68,31,14,0.38)] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id="how-to-play-title"
          className="font-display text-center text-2xl font-bold tracking-wide text-[#9A3356] sm:text-[26px]"
        >
          Nasıl Oynanır?
        </h2>

        <ul className="mt-3.5 space-y-2 text-[13.5px] leading-snug font-semibold text-[#5E3B22] sm:mt-4 sm:space-y-2.5 sm:text-[15px]">
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#E65D88]" />
            <span>
              <strong className="text-[#452714]">4 oyuncu</strong> sırayla masadaki pastalardan seçim yapar.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#F29C2B]" />
            <span>
              Masada oyuncuların önündekilerle birlikte ortadaki pasta dahil{' '}
              <strong className="text-[#452714]">2 rastgele bomba pasta</strong> bulunur.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#41AC29]" />
            <span>
              <strong className="text-[#452714]">Isırık Al:</strong> Temiz ısırık{' '}
              <strong className="text-[#2C8219]">+70 puan</strong> kazandırır, bomba çıkarsa patlar ve elenirsin.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#4CAEE8]" />
            <span>
              <strong className="text-[#452714]">Takas & Orta Pasta:</strong> Oyuncularla takas yapabilir veya ortadaki pastayla kendi pastanı değiştirebilir (elin boşsa ortayı alabilirsin).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#9D6CE0]" />
            <span>
              <strong className="text-[#452714]">Kokla (60p):</strong> Pastayı ısırmadan önce bir sonraki ısırığı kontrol edebilirsin.{' '}
              <strong className="text-[#452714]">5 tur</strong> sonunda en yüksek puanı toplayan kazanır.
            </span>
          </li>
        </ul>

        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="font-display min-h-[44px] cursor-pointer rounded-xl border-b-4 border-[#A64F06] bg-gradient-to-b from-[#F9AF3E] via-[#EC8B1E] to-[#CA670D] px-8 py-2 text-base font-bold whitespace-nowrap text-white shadow-[0_6px_14px_rgba(140,65,10,0.28)] transition-transform duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3356] active:translate-y-[2px] active:border-b-2"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
