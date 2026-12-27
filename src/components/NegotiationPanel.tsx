import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Gift, Handshake, Send, X } from 'lucide-react';
import type { PlayerColor, RoomPlayer } from '../firebase/roomService';
import type { CakeItem, NegotiationMessage, NegotiationSession } from '../game/types';

const COLOR_DOT_BG: Record<PlayerColor, string> = {
  red: 'bg-[#E8516B]',
  blue: 'bg-[#4EA0E6]',
  yellow: 'bg-[#EEB632]',
  green: 'bg-[#49B854]',
};

const COLOR_RING_BORDER: Record<PlayerColor, string> = {
  red: 'ring-[#E8516B]/55',
  blue: 'ring-[#4EA0E6]/55',
  yellow: 'ring-[#EEB632]/55',
  green: 'ring-[#49B854]/55',
};

interface PlayerPickerModalProps {
  isOpen: boolean;
  players: RoomPlayer[];
  currentUid: string;
  busyMap: Record<string, string | null>;
  eliminatedUids?: Record<string, boolean>;
  cakesByOwner: Record<string, CakeItem[]>;
  onSelectPartner: (partnerUid: string) => void;
  onClose: () => void;
}

export const PlayerPickerModal: React.FC<PlayerPickerModalProps> = ({
  isOpen,
  players,
  currentUid,
  busyMap,
  eliminatedUids = {},
  cakesByOwner,
  onSelectPartner,
  onClose,
}) => {
  if (!isOpen) return null;

  const others = players.filter((p) => p.uid !== currentUid);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0C0604]/68 p-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Oyuncu Seç"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E6C078]/45 bg-[#1B110C]/95 p-3.5 shadow-[0_18px_42px_rgba(4,2,1,0.72)] sm:p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E6C078]/20 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6C078]/35 bg-[#F2C349]/15 text-[#FFE099]">
              <Handshake className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <div>
              <h2 className="font-display text-sm leading-tight font-bold tracking-wide text-[#FFE2A2] sm:text-base">
                Takas Masası
              </h2>
              <p className="text-[10px] font-semibold text-[#C9AF8B]">
                Pazarlık yapmak için oyuncu seç
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E6C078]/35 bg-white/[0.06] text-[#FFE2A2] transition-colors hover:bg-white/[0.14]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.5} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {others.map((p) => {
            const isEliminated = Boolean(eliminatedUids[p.uid]);
            const isBusy = Boolean(busyMap[p.uid]);
            const disabled = isEliminated || isBusy;
            const count = cakesByOwner[p.uid]?.length ?? 0;
            return (
              <button
                key={p.uid}
                type="button"
                disabled={disabled}
                onClick={() => onSelectPartner(p.uid)}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 ${
                  disabled
                    ? 'cursor-not-allowed border-white/[0.08] bg-white/[0.03] opacity-55'
                    : 'cursor-pointer border-[#E6C078]/28 bg-[#281A12]/90 hover:-translate-y-0.5 hover:border-[#F2C349]/70 hover:bg-[#332116] active:translate-y-0'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-offset-1 ring-offset-[#1B110C] ${
                      isEliminated
                        ? 'bg-[#5A4D48] ring-[#5A4D48]/40'
                        : `${COLOR_DOT_BG[p.color]} ${COLOR_RING_BORDER[p.color]}`
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-display flex items-center gap-1.5 truncate text-xs font-bold text-[#FFF4E0] sm:text-[13px]">
                      <span className={`truncate ${isEliminated ? 'line-through opacity-75' : ''}`}>
                        {p.name}
                      </span>
                      {p.isBot && (
                        <span className="shrink-0 rounded bg-[#6B3D1E]/90 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                          BOT
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] font-semibold text-[#C9AF8B] tabular-nums">
                      {isEliminated ? 'Bombayla elendi' : `${count} pasta`}
                    </p>
                  </div>
                </div>
                {isEliminated ? (
                  <span className="shrink-0 rounded-md border border-[#A0453E]/40 bg-[#4E1B18]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#FFCBC1]">
                    Elendi
                  </span>
                ) : isBusy ? (
                  <span className="shrink-0 rounded-md border border-[#C74B5E]/35 bg-[#5E1D27]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#FFC4CE]">
                    Meşgul
                  </span>
                ) : (
                  <span className="shrink-0 rounded-md border border-[#56C240]/35 bg-[#1F4A17]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#B9F7A9] group-hover:bg-[#275C1D]">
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

  const renderCakeChip = (
    c: CakeItem,
    idx: number,
    selected: boolean,
    onSelect: () => void,
    tone: 'self' | 'partner',
  ) => (
    <button
      key={c.id}
      type="button"
      onClick={onSelect}
      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums transition-all ${
        selected
          ? tone === 'self'
            ? 'border-[#F2C349] bg-[#F2C349]/22 text-[#FFE8B0] shadow-[0_0_0_1px_rgba(242,195,73,0.28)]'
            : 'border-[#E9904E] bg-[#E9904E]/22 text-[#FFD8B8] shadow-[0_0_0_1px_rgba(233,144,78,0.28)]'
          : 'border-white/[0.12] bg-white/[0.05] text-[#D8C1A2] hover:border-[#E6C078]/35 hover:bg-white/[0.09]'
      }`}
    >
      <span>#{idx + 1}</span>
      <span className="flex items-center gap-0.5" aria-label={`${c.bitesLeft}/${c.maxBites} ısırık`}>
        {Array.from({ length: c.maxBites }).map((_, pipIdx) => (
          <span
            key={pipIdx}
            className={`h-1.5 w-1.5 rounded-full ${
              pipIdx < c.bitesLeft
                ? selected
                  ? tone === 'self'
                    ? 'bg-[#FFD86E]'
                    : 'bg-[#FFB076]'
                  : 'bg-[#C9AA80]'
                : 'bg-white/15'
            }`}
          />
        ))}
      </span>
      <span className="text-[10px] opacity-80">
        {c.bitesLeft}/{c.maxBites}
      </span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0C0604]/62 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pazarlık ve Sohbet"
    >
      <div className="flex h-[min(86dvh,400px)] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-[#E6C078]/45 bg-[#1B110C]/94 shadow-[0_20px_50px_rgba(4,2,1,0.72)]">
        {/* Compact Smoked-Espresso & Brass Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E6C078]/22 bg-[#251710]/95 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-3 w-3 shrink-0 rounded-full ring-2 ring-offset-1 ring-offset-[#251710] ${COLOR_DOT_BG[partner.color]} ${COLOR_RING_BORDER[partner.color]}`}
            />
            <span className="font-display flex min-w-0 items-center gap-1.5 text-xs font-bold text-[#FFF3DC] sm:text-sm">
              <span className="truncate">{partner.name}</span>
              {partner.isBot && (
                <span className="shrink-0 rounded bg-[#6B3D1E]/95 px-1 py-0.5 text-[8px] leading-none font-bold text-[#FFE49A]">
                  BOT
                </span>
              )}
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-[#E6C078]/25 bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#E6C993] uppercase sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F2C349]" />
              Pazarlık
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="font-display flex cursor-pointer items-center gap-1 rounded-lg border-b-2 border-[#7E1B20] bg-gradient-to-b from-[#DE4F52] to-[#AC252B] px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-white shadow-sm transition-all hover:brightness-110 active:translate-y-[1px] active:border-b-0"
          >
            <X className="h-3 w-3" strokeWidth={2.6} />
            Bitir
          </button>
        </div>

        {/* Body: Left Chat / Right Trade Controls */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 p-2 sm:grid-cols-[1.28fr_1fr] sm:gap-2.5 sm:p-2.5">
          {/* Chat Column */}
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#E6C078]/20 bg-[#120A07]/75">
            <div className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2">
              {messages.length === 0 ? (
                <p className="py-5 text-center text-[11px] font-semibold text-[#A98E6C]">
                  {currentPlayerName}, {partner.name} ile sohbete başla...
                </p>
              ) : (
                messages.map((m) => {
                  const isSys = m.senderUid === 'system';
                  const isMe = m.senderUid === currentUid;
                  if (isSys) {
                    return (
                      <div key={m.id} className="py-0.5 text-center">
                        <span className="inline-block rounded-full border border-[#E6C078]/25 bg-[#2D1D13]/90 px-2.5 py-0.5 text-[10px] font-bold text-[#FFE0A0]">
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
                      <span className="px-1 text-[9px] font-bold text-[#B39570]">
                        {isMe ? 'Sen' : m.senderName}
                      </span>
                      <div
                        className={`max-w-[88%] rounded-2xl px-2.5 py-1 text-[11px] leading-snug font-semibold shadow-sm ${
                          isMe
                            ? 'rounded-tr-sm border border-[#F2C349]/45 bg-[#3A2714] text-[#FFF4DC]'
                            : 'rounded-tl-sm border border-white/[0.12] bg-[#281C16] text-[#F2E4CE]'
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
              className="flex items-center gap-1.5 border-t border-[#E6C078]/18 bg-[#1E130D]/95 p-1.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={140}
                placeholder="Mesaj yaz..."
                className="font-body h-8 min-w-0 flex-1 rounded-lg border border-[#E6C078]/25 bg-[#120A07]/90 px-2.5 text-xs font-semibold text-[#FFF4E0] placeholder:text-[#8E7558] focus:border-[#F2C349]/65 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Gönder"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-b-2 border-[#1A590E] bg-gradient-to-b from-[#4FC037] to-[#288216] text-white shadow-sm transition-all hover:brightness-110 active:translate-y-[1px] active:border-b-0"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
            </form>
          </div>

          {/* Trade / Give Controls Column */}
          <div className="flex min-h-0 flex-col justify-between gap-2 overflow-y-auto rounded-xl border border-[#E6C078]/20 bg-[#23160F]/82 p-2.5">
            {/* Incoming/Pending Swap Offer */}
            {pendingOffer && (
              <div className="rounded-xl border border-[#F2C349]/65 bg-[#352311]/95 p-2 text-center shadow-sm">
                <p className="font-display text-[11px] font-bold tracking-wide text-[#FFE29A]">
                  {isOfferForMe ? 'Takas Teklifi Geldi!' : 'Teklif Yanıtı Bekleniyor...'}
                </p>
                {isOfferForMe && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRespondSwap(true)}
                      className="font-display flex-1 cursor-pointer rounded-lg border-b-2 border-[#1A590E] bg-gradient-to-b from-[#4FC037] to-[#288216] px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-110 active:translate-y-[1px]"
                    >
                      Kabul
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondSwap(false)}
                      className="font-display flex-1 cursor-pointer rounded-lg border-b-2 border-[#7E1B20] bg-gradient-to-b from-[#DE4F52] to-[#AC252B] px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-110 active:translate-y-[1px]"
                    >
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {/* Own Cake Selector */}
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-wider text-[#E6C993] uppercase">
                  Senin Pastaların ({myCakes.length})
                </p>
                {myCakes.length === 0 ? (
                  <p className="text-[10px] font-semibold text-[#9F8564]">Pasta yok</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {myCakes.map((c, idx) =>
                      renderCakeChip(
                        c,
                        idx,
                        c.id === pickedMyCakeId,
                        () => setPickedMyCakeId(c.id),
                        'self',
                      ),
                    )}
                  </div>
                )}
              </div>

              <div className="h-px bg-[#E6C078]/15" />

              {/* Partner Cake Selector */}
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-wider text-[#E6C993] uppercase">
                  {partner.name} ({partnerCakes.length})
                </p>
                {partnerCakes.length === 0 ? (
                  <p className="text-[10px] font-semibold text-[#9F8564]">Pasta yok</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {partnerCakes.map((c, idx) =>
                      renderCakeChip(
                        c,
                        idx,
                        c.id === pickedPartnerCakeId,
                        () => setPickedPartnerCakeId(c.id),
                        'partner',
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Give & Propose Swap Action Buttons */}
            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                disabled={!pickedMyCakeId}
                onClick={() => onGiveCake(pickedMyCakeId)}
                className="font-display flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-b-2 border-[#8A1E47] bg-gradient-to-b from-[#EE6C9C] to-[#C42D62] px-3 text-[11px] font-bold text-white shadow-sm transition-all hover:brightness-110 active:translate-y-[1px] active:border-b-0 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Gift className="h-3.5 w-3.5" strokeWidth={2.4} />
                Pasta Ver
              </button>

              <button
                type="button"
                disabled={!pickedMyCakeId || !pickedPartnerCakeId || Boolean(pendingOffer)}
                onClick={() => onProposeSwap(pickedMyCakeId, pickedPartnerCakeId)}
                className="font-display flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-b-2 border-[#8D4104] bg-gradient-to-b from-[#F5A836] to-[#C8630B] px-3 text-[11px] font-bold text-white shadow-sm transition-all hover:brightness-110 active:translate-y-[1px] active:border-b-0 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                Takas Teklif Et
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
