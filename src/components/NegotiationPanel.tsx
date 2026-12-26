import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Gift, Send, X } from 'lucide-react';
import type { PlayerColor, RoomPlayer } from '../firebase/roomService';
import type { CakeItem, NegotiationMessage, NegotiationSession } from '../game/types';

const COLOR_DOT_BG: Record<PlayerColor, string> = {
  red: 'bg-[#E8516B]',
  blue: 'bg-[#4EA0E6]',
  yellow: 'bg-[#EEB632]',
  green: 'bg-[#49B854]',
};

interface PlayerPickerModalProps {
  isOpen: boolean;
  players: RoomPlayer[];
  currentUid: string;
  busyMap: Record<string, string | null>;
  cakesByOwner: Record<string, CakeItem[]>;
  onSelectPartner: (partnerUid: string) => void;
  onClose: () => void;
}

export const PlayerPickerModal: React.FC<PlayerPickerModalProps> = ({
  isOpen,
  players,
  currentUid,
  busyMap,
  cakesByOwner,
  onSelectPartner,
  onClose,
}) => {
  if (!isOpen) return null;

  const others = players.filter((p) => p.uid !== currentUid);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#2A150E]/55 p-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Oyuncu Seç"
    >
      <div
        className="w-full max-w-md rounded-3xl border-[3px] border-[#D9B16A] bg-[#FFF8EC] p-4 shadow-[0_18px_40px_rgba(45,18,8,0.45)] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#7A3F1A] sm:text-xl">
            Takas / Pazarlık İçin Oyuncu Seç
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#DEC297] bg-[#F6E4C5] text-[#7A4A23] hover:brightness-95"
          >
            <X className="h-4 w-4" strokeWidth={2.8} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {others.map((p) => {
            const isBusy = Boolean(busyMap[p.uid]);
            const count = cakesByOwner[p.uid]?.length ?? 0;
            return (
              <button
                key={p.uid}
                type="button"
                disabled={isBusy}
                onClick={() => onSelectPartner(p.uid)}
                className={`flex items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 text-left transition-transform duration-150 ${
                  isBusy
                    ? 'cursor-not-allowed border-[#D8C5B0] bg-[#EFE5D8] opacity-65'
                    : 'cursor-pointer border-[#E2C28E] bg-[#FFFDF8] shadow-sm hover:-translate-y-0.5 hover:border-[#D98F3E] active:translate-y-0'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`h-4 w-4 shrink-0 rounded-full border-2 border-white shadow-sm ${COLOR_DOT_BG[p.color]}`}
                  />
                  <div className="min-w-0">
                    <p className="font-display flex items-center gap-1 truncate text-sm font-bold text-[#5A351D]">
                      <span className="truncate">{p.name}</span>
                      {p.isBot && (
                        <span className="shrink-0 rounded bg-[#6B3D1E] px-1 py-0.5 text-[9px] leading-none font-bold text-[#FFE49A]">
                          BOT
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-bold text-[#8E6947] tabular-nums">
                      {count} pasta
                    </p>
                  </div>
                </div>
                {isBusy ? (
                  <span className="shrink-0 rounded-md bg-[#FBE3E5] px-2 py-0.5 text-[11px] font-extrabold text-[#B22B39]">
                    Meşgul
                  </span>
                ) : (
                  <span className="shrink-0 rounded-md bg-[#EAF8E6] px-2 py-0.5 text-[11px] font-extrabold text-[#2A7C19]">
                    Müsait
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface NegotiationModalProps {
  session: NegotiationSession;
  currentUid: string;
  currentPlayerName: string;
  partner: RoomPlayer;
  myCakes: CakeItem[];
  partnerCakes: CakeItem[];
  onSendMessage: (text: string) => void;
  onGiveCake: (cakeId: string) => void;
  onProposeSwap: (myCakeId: string, partnerCakeId: string) => void;
  onRespondSwap: (accept: boolean) => void;
  onClose: () => void;
}

export const NegotiationModal: React.FC<NegotiationModalProps> = ({
  session,
  currentUid,
  currentPlayerName,
  partner,
  myCakes,
  partnerCakes,
  onSendMessage,
  onGiveCake,
  onProposeSwap,
  onRespondSwap,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const [pickedMyCakeId, setPickedMyCakeId] = useState<string>('');
  const [pickedPartnerCakeId, setPickedPartnerCakeId] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!myCakes.some((c) => c.id === pickedMyCakeId)) {
      setPickedMyCakeId(myCakes[0]?.id ?? '');
    }
  }, [myCakes, pickedMyCakeId]);

  useEffect(() => {
    if (!partnerCakes.some((c) => c.id === pickedPartnerCakeId)) {
      setPickedPartnerCakeId(partnerCakes[0]?.id ?? '');
    }
  }, [partnerCakes, pickedPartnerCakeId]);

  const messages = useMemo<NegotiationMessage[]>(() => {
    const raw = Object.values(session.messages ?? {});
    return raw.sort((a, b) => a.createdAt - b.createdAt);
  }, [session.messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft);
    setDraft('');
  };

  const pendingOffer =
    session.offer && session.offer.status === 'pending' ? session.offer : null;
  const isOfferForMe = Boolean(pendingOffer && pendingOffer.toUid === currentUid);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#2A150E]/50 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pazarlık ve Sohbet"
    >
      <div className="flex h-[min(86dvh,420px)] w-full max-w-[680px] flex-col overflow-hidden rounded-3xl border-[3px] border-[#D9B16A] bg-[#FFF8EC] shadow-[0_18px_46px_rgba(40,16,6,0.48)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#E7CFA7] bg-[#FCEFD8] px-4 py-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm ${COLOR_DOT_BG[partner.color]}`}
            />
            <span className="font-display flex items-center gap-1.5 text-sm font-bold text-[#5C371E] sm:text-base">
              <span>{partner.name} ile Pazarlık</span>
              {partner.isBot && (
                <span className="rounded bg-[#6B3D1E] px-1.5 py-0.5 text-[9px] leading-none font-bold text-[#FFE49A]">
                  BOT
                </span>
              )}
            </span>
            <span className="rounded-md bg-[#FBE3E5] px-2 py-0.5 text-[10px] font-extrabold text-[#B22B39]">
              Meşgul
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="font-display cursor-pointer rounded-xl border-b-2 border-[#9F1E22] bg-gradient-to-b from-[#FF6D68] to-[#D6323A] px-3 py-1 text-xs font-bold whitespace-nowrap text-white shadow-sm hover:brightness-105 active:translate-y-[1px]"
          >
            Pazarlığı Bitir
          </button>
        </div>

        {/* Body: Left Chat / Right Trade Controls */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 p-2.5 sm:grid-cols-[1.25fr_1fr] sm:gap-3 sm:p-3">
          {/* Chat Column */}
          <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border-2 border-[#E6D0AC] bg-[#FFFDF8]">
            <div className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2">
              {messages.length === 0 ? (
                <p className="py-4 text-center text-xs font-semibold text-[#9F7E59]">
                  {currentPlayerName}, {partner.name} ile yazışmaya başla...
                </p>
              ) : (
                messages.map((m) => {
                  const isSys = m.senderUid === 'system';
                  const isMe = m.senderUid === currentUid;
                  if (isSys) {
                    return (
                      <div key={m.id} className="text-center">
                        <span className="inline-block rounded-lg bg-[#F5E6CD] px-2.5 py-0.5 text-[11px] font-bold text-[#7A4E28]">
                          {m.text}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <span className="px-1 text-[10px] font-bold text-[#95714E]">
                        {isMe ? 'Sen' : m.senderName}
                      </span>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3 py-1 text-xs font-bold shadow-sm ${
                          isMe
                            ? 'bg-[#4EA0E6] text-white'
                            : 'border border-[#E8D5B8] bg-[#FFF4E0] text-[#533219]'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1.5 border-t border-[#E6D0AC] bg-[#FCF4E5] p-1.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={140}
                placeholder="Mesaj yaz..."
                className="font-body h-8 min-w-0 flex-1 rounded-xl border border-[#DFC498] bg-white px-2.5 text-xs font-bold text-[#5A361D] placeholder:text-[#A3815F] focus:border-[#D98F3E] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Gönder"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#59C93C] to-[#2C8E19] text-white shadow-sm hover:brightness-105 active:translate-y-[1px]"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
            </form>
          </div>

          {/* Trade / Give Controls Column */}
          <div className="flex min-h-0 flex-col justify-between gap-2 overflow-y-auto rounded-2xl border-2 border-[#E6D0AC] bg-[#FCF4E5] p-2.5">
            {/* Incoming/Pending Swap Offer */}
            {pendingOffer && (
              <div className="rounded-xl border-2 border-[#E4B35B] bg-[#FFF9EC] p-2 text-center shadow-sm">
                <p className="font-display text-xs font-bold text-[#7A4414]">
                  {isOfferForMe ? 'Takas Teklifi Geldi!' : 'Takas Teklifi Bekleniyor...'}
                </p>
                {isOfferForMe && (
                  <div className="mt-1.5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondSwap(true)}
                      className="font-display cursor-pointer rounded-lg border-b-2 border-[#1D6710] bg-gradient-to-b from-[#59C93C] to-[#2B8A17] px-3 py-1 text-[11px] font-bold text-white hover:brightness-105"
                    >
                      Kabul Et
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondSwap(false)}
                      className="font-display cursor-pointer rounded-lg border-b-2 border-[#9F1E22] bg-gradient-to-b from-[#FF6D68] to-[#C9292E] px-3 py-1 text-[11px] font-bold text-white hover:brightness-105"
                    >
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Own Cake Selector */}
            <div>
              <p className="text-[11px] font-extrabold text-[#7B522D]">
                Senin Pastaların ({myCakes.length})
              </p>
              {myCakes.length === 0 ? (
                <p className="mt-0.5 text-[11px] font-semibold text-[#9F7E59]">Pasta yok</p>
              ) : (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {myCakes.map((c, idx) => {
                    const selected = c.id === pickedMyCakeId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPickedMyCakeId(c.id)}
                        className={`cursor-pointer rounded-lg border-2 px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          selected
                            ? 'border-[#C8740D] bg-[#FFE6BA] text-[#663608]'
                            : 'border-[#E3CBA2] bg-white text-[#7A5431]'
                        }`}
                      >
                        #{idx + 1} ({c.bitesLeft}/3)
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Partner Cake Selector */}
            <div>
              <p className="text-[11px] font-extrabold text-[#7B522D]">
                {partner.name} Pastaları ({partnerCakes.length})
              </p>
              {partnerCakes.length === 0 ? (
                <p className="mt-0.5 text-[11px] font-semibold text-[#9F7E59]">Pasta yok</p>
              ) : (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {partnerCakes.map((c, idx) => {
                    const selected = c.id === pickedPartnerCakeId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPickedPartnerCakeId(c.id)}
                        className={`cursor-pointer rounded-lg border-2 px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          selected
                            ? 'border-[#C8740D] bg-[#FFE6BA] text-[#663608]'
                            : 'border-[#E3CBA2] bg-white text-[#7A5431]'
                        }`}
                      >
                        #{idx + 1} ({c.bitesLeft}/3)
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Give & Propose Swap Action Buttons */}
            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                disabled={!pickedMyCakeId}
                onClick={() => onGiveCake(pickedMyCakeId)}
                className="font-display flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-b-2 border-[#B33F6A] bg-gradient-to-b from-[#FF90B3] to-[#E05383] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:brightness-105 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Gift className="h-3.5 w-3.5" strokeWidth={2.5} />
                Pasta Ver
              </button>

              <button
                type="button"
                disabled={!pickedMyCakeId || !pickedPartnerCakeId || Boolean(pendingOffer)}
                onClick={() => onProposeSwap(pickedMyCakeId, pickedPartnerCakeId)}
                className="font-display flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-b-2 border-[#9F4B05] bg-gradient-to-b from-[#FAB243] to-[#D16B0D] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:brightness-105 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                Takas Teklif Et
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
