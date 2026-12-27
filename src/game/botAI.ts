import type { RoomPlayer } from '../firebase/roomService';
import { SNIFF_COST, type CakeItem, type NegotiationSession } from './types';

export type BotPersonality = 'careful' | 'bold' | 'bluffer' | 'tactician';

export interface BotSniffMemo {
  biteNumber: number;
  isBomb: boolean;
}

const NAME_TO_PERSONALITY: Record<string, BotPersonality> = {
  'Şef Pamuk': 'careful',
  'Şef Tarçın': 'bold',
  'Şef Çilek': 'bluffer',
  'Şef Vanilya': 'tactician',
};

const PERSONALITY_LIST: BotPersonality[] = ['careful', 'bold', 'bluffer', 'tactician'];

export function getBotPersonality(bot: Pick<RoomPlayer, 'uid' | 'name'>): BotPersonality {
  if (NAME_TO_PERSONALITY[bot.name]) return NAME_TO_PERSONALITY[bot.name];
  let hash = 0;
  for (let i = 0; i < bot.uid.length; i++) {
    hash = (hash * 31 + bot.uid.charCodeAt(i)) | 0;
  }
  return PERSONALITY_LIST[Math.abs(hash) % PERSONALITY_LIST.length];
}

export function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

const GREETINGS_BY_PERSONALITY: Record<BotPersonality, string[]> = {
  careful: [
    'Selam şef, çok dikkatli oynuyorum bugün. Takas mı düşünüyorsun?',
    'Merhaba! Pastanın kokusu nasıl sence?',
  ],
  bold: [
    'Hey! Ben korkmuyorum, var mısın cesur bir takasa?',
    'Selam şampiyon! Hızlı bir takas yapalım mı?',
  ],
  bluffer: [
    'Ooo hoş geldin! Elimdeki pasta efsane temiz... belki de değil? 😉',
    'Selam şef, sana çok adil bir takasım var... güven bana!',
  ],
  tactician: [
    'Merhaba! Puan tablosuna bakılırsa ikimizin de hamleye ihtiyacı var.',
    'Selam şef, mantıklı bir takas teklifi dinlemeye hazırım.',
  ],
};

const PROACTIVE_BOMB_BLUFFS = [
  'Bu pasta bana fazla büyük geldi, seninle değiştirelim mi? 😄',
  'İçimden bir ses bu pastanın sana daha çok yakışacağını söylüyor!',
  'Gel takas yapalım, risk seven kazanır!',
  'Benim pastam harika kokuyor, seninkini merak ettim. Değişelim mi?',
];

const PROACTIVE_FRIENDLY_OFFERS = [
  'Sıkıldım, heyecan katmak için pastalarımızı değiştirelim mi?',
  'Hadi bir takas deneyelim, şans kimin yanında görelim!',
  'Senin pastan daha çilekli duruyor, takas?',
];

const REPLIES_BOMB: Record<BotPersonality, string[]> = {
  careful: [
    'Bomba kelimesini duyunca bile gerildim... Koklamam gerek!',
    'Ciddi misin? Eğer bombaysa hiç yaklaşmam!',
  ],
  bold: [
    'Bomba mı? Olursa olsun, heyecanı burada!',
    'Bomba beni korkutmaz ama önce teklifini göreyim!',
  ],
  bluffer: [
    'Hadi oradan, asıl senin pastanda bomba var gibi bakıyorsun!',
    'Bomba dediğine göre gerçekten temiz olabilir... şüpheliyim! 😉',
  ],
  tactician: [
    'Bomba ihtimalini hesaba katarım. Hangi pastayı öneriyorsun?',
    'Önce verilere bakalım, takas teklifini yolla.',
  ],
};

const REPLIES_CLEAN: Record<BotPersonality, string[]> = {
  careful: [
    'Temizse neden takas etmek istiyorsun ki? 🤔',
    'Eğer gerçekten temizse bu iyi bir fırsat olabilir.',
  ],
  bold: [
    'Temiz diyorsan hemen değiştirelim, bekleme!',
    'Sözüne güveniyorum şef, yolla teklifi!',
  ],
  bluffer: [
    'Tabii tabii, hepsi "temiz" zaten! 😂',
    'Benimki de %100 temiz... yersen!',
  ],
  tactician: [
    'Temiz olduğundan eminsen senin için dezavantajlı olurdu, ilginç.',
    'Takas oranına göre değerlendireceğim, teklifini gönder.',
  ],
};

const REPLIES_TRADE: string[] = [
  'Sağ taraftan takas teklifi yollarsan hemen değerlendiririm!',
  'Olur gibi, önce teklifini görmek istiyorum.',
  'Hangi pastayı istiyorsun? Seçip yolla şef!',
];

const REPLIES_GREETING: string[] = [
  'Selam şef! Bu tur güzel gidiyor.',
  'Merhaba! Pastana güveniyor musun?',
  'Hey! Çilekli pastalar hazır, planın ne?',
];

const REPLIES_TRUST: string[] = [
  'Bu oyunda kimseye tam güvenilmez ama... hadi bakalım!',
  'Gözlerime bak şef, sence blöf yapıyor muyum?',
  'Doğruyu mu söylüyorsun yoksa beni mi kandırıyorsun?',
];

const REPLIES_GENERIC: Record<BotPersonality, string[]> = {
  careful: [
    'Acele etmeyelim, süreye göre karar vereceğim.',
    'Hmm, risk almak istemiyorum ama teklifine bakarım.',
  ],
  bold: [
    'Çok konuşmaya gerek yok, bir ısırık daha almaya hazırım!',
    'Cesur olan kazanır şef!',
  ],
  bluffer: [
    'Biraz önce kokladım... yüzümden anlıyor musun? 😏',
    'İki pasta da masum görünüyor ama biri yalan söylüyor!',
  ],
  tactician: [
    'Kalan ısırık sayısına bakınca her hamle kritik.',
    'Puanı korumak için akıllı oynamak şart.',
  ],
};

export function getBotGreeting(bot: RoomPlayer): string {
  const personality = getBotPersonality(bot);
  return pickRandom(GREETINGS_BY_PERSONALITY[personality]);
}

const PROACTIVE_GIFT_BLUFFS = [
  'Sana özel bir ikram şef, benden olsun! 🎁',
  'Bu kadar pastayı tek başıma bitiremem, afiyet olsun!',
  'Gözün kaldı diye sana bıraktım, hemen bir ısırık al! 😄',
  'Sana hediye pasta! Bana sonra teşekkür edersin!',
];

export function getBotProactiveMessage(knowsOwnIsBomb: boolean): string {
  return knowsOwnIsBomb
    ? pickRandom(PROACTIVE_BOMB_BLUFFS)
    : pickRandom(PROACTIVE_FRIENDLY_OFFERS);
}

export function getBotGiftMessage(knowsOwnIsBomb: boolean): string {
  return knowsOwnIsBomb
    ? pickRandom(PROACTIVE_GIFT_BLUFFS)
    : pickRandom(['Al bakalım şef, ikramım olsun!', 'Paylaşmak güzeldir, afiyet olsun!']);
}

export function getBotChatReply(bot: RoomPlayer, userText: string): string {
  const personality = getBotPersonality(bot);
  const lower = userText.toLocaleLowerCase('tr-TR');

  if (lower.includes('bomba') || lower.includes('patla')) {
    return pickRandom(REPLIES_BOMB[personality]);
  }
  if (lower.includes('temiz') || lower.includes('güvenli') || lower.includes('guvenli')) {
    return pickRandom(REPLIES_CLEAN[personality]);
  }
  if (lower.includes('yemin') || lower.includes('blöf') || lower.includes('yalan') || lower.includes('gerçek')) {
    return pickRandom(REPLIES_TRUST);
  }
  if (lower.includes('takas') || lower.includes('teklif') || lower.includes('değiş') || lower.includes('ver')) {
    return pickRandom(REPLIES_TRADE);
  }
  if (lower.includes('selam') || lower.includes('merhaba') || lower.includes('hey') || lower.includes('naber')) {
    return pickRandom(REPLIES_GREETING);
  }
  return pickRandom(REPLIES_GENERIC[personality]);
}

export function getBotActionDelayMs(bot: RoomPlayer, timeLeftSec: number): number {
  const personality = getBotPersonality(bot);
  const urgencyFactor = timeLeftSec <= 22 ? 0.62 : 1.0;
  let baseMin = 3000;
  let baseSpan = 2600;
  if (personality === 'bold') {
    baseMin = 2400;
    baseSpan = 2000;
  } else if (personality === 'careful') {
    baseMin = 3400;
    baseSpan = 2800;
  } else if (personality === 'tactician') {
    baseMin = 2800;
    baseSpan = 2400;
  }
  return (baseMin + Math.random() * baseSpan) * urgencyFactor;
}

export function decideBotMove(params: {
  bot: RoomPlayer;
  aliveCakes: CakeItem[];
  score: number;
  maxOtherScore: number;
  timeLeftSec: number;
  sniffMemo: Record<string, BotSniffMemo>;
}): {
  action: 'bite' | 'sniff' | 'wait';
  cake: CakeItem | null;
  knownBombCake: CakeItem | null;
} {
  const { bot, aliveCakes, score, maxOtherScore, timeLeftSec, sniffMemo } = params;
  if (aliveCakes.length === 0) {
    return { action: 'wait', cake: null, knownBombCake: null };
  }

  const personality = getBotPersonality(bot);
  const knownBombCakes: CakeItem[] = [];
  const knownCleanCakes: CakeItem[] = [];
  const unknownCakes: CakeItem[] = [];

  for (const cake of aliveCakes) {
    const nextBite = cake.maxBites - cake.bitesLeft + 1;
    const memo = sniffMemo[cake.id];
    if (memo && memo.biteNumber === nextBite) {
      if (memo.isBomb) {
        knownBombCakes.push(cake);
      } else {
        knownCleanCakes.push(cake);
      }
    } else {
      unknownCakes.push(cake);
    }
  }

  const knownBombCake = knownBombCakes[0] ?? null;

  // Always eat a cake already confirmed clean!
  if (knownCleanCakes.length > 0) {
    return { action: 'bite', cake: pickRandom(knownCleanCakes), knownBombCake };
  }

  // If unknown cakes exist, choose between sniffing and biting smartly
  if (unknownCakes.length > 0) {
    const candidate = pickRandom(unknownCakes);
    const canSniff = score >= SNIFF_COST;

    if (canSniff) {
      let sniffChance = 0.28;
      if (personality === 'careful') sniffChance = 0.48;
      else if (personality === 'bold') sniffChance = 0.16;
      else if (personality === 'bluffer') sniffChance = 0.34;
      else if (personality === 'tactician') {
        sniffChance = score >= maxOtherScore || score >= 140 ? 0.52 : 0.28;
      }
      // Late game panic: bite more if behind and low time
      if (timeLeftSec <= 18 && score < maxOtherScore) {
        sniffChance *= 0.45;
      }
      if (Math.random() < sniffChance) {
        return { action: 'sniff', cake: candidate, knownBombCake };
      }
    }

    return { action: 'bite', cake: candidate, knownBombCake };
  }

  // Only known bomb cakes remain!
  // Hold off while there is time to negotiate/swap it away, unless forced near timeout.
  if (timeLeftSec > 16) {
    return { action: 'wait', cake: null, knownBombCake };
  }
  return {
    action: Math.random() < 0.35 ? 'bite' : 'wait',
    cake: knownBombCake,
    knownBombCake,
  };
}

export function decideBotSwapResponse(params: {
  bot: RoomPlayer;
  session: NegotiationSession;
  botCake: CakeItem | undefined;
  partnerCake: CakeItem | undefined;
  botScore: number;
  partnerScore: number;
  sniffMemo: Record<string, BotSniffMemo>;
}): { accept: boolean; comment: string } {
  const { bot, botCake, partnerCake, botScore, partnerScore, sniffMemo } = params;
  const personality = getBotPersonality(bot);

  if (botCake) {
    const nextBite = botCake.maxBites - botCake.bitesLeft + 1;
    const memo = sniffMemo[botCake.id];
    if (memo && memo.biteNumber === nextBite) {
      if (memo.isBomb) {
        // Eagerly dump the bomb cake!
        return {
          accept: Math.random() < 0.96,
          comment:
            personality === 'bluffer'
              ? 'Anlaştık! Şanslı günündesin 😉'
              : 'Kabul ediyorum, iyi şanslar şef!',
        };
      }
      // Protect a confirmed clean cake
      const desperateAccept = botScore < partnerScore - 120 && Math.random() < 0.25;
      const accept = desperateAccept || (personality === 'bold' && Math.random() < 0.22);
      return {
        accept,
        comment: accept
          ? 'Peki, biraz risk alayım!'
          : 'Bu pastadan vazgeçemem, çok güzel kokuyor!',
      };
    }
  }

  let acceptChance = 0.62;
  if (personality === 'bold') acceptChance = 0.78;
  else if (personality === 'careful') acceptChance = 0.5;
  else if (personality === 'bluffer') acceptChance = 0.66;
  else if (personality === 'tactician') {
    // Tactician prefers swapping when its cake has fewer bites left (later bite = higher risk)
    if (botCake && partnerCake) {
      acceptChance = botCake.bitesLeft <= partnerCake.bitesLeft ? 0.76 : 0.42;
    }
  }

  const accept = Math.random() < acceptChance;
  return {
    accept,
    comment: accept
      ? pickRandom(['Kabul! Bakalım kimin şansı yaver gidecek!', 'Anlaştık şef, değiştirelim!'])
      : pickRandom(['Şimdilik kendi pastamla devam edeyim.', 'Bu sefer pas, biraz riskli geldi.']),
  };
}
