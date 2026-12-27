import type { RoomPlayer } from '../firebase/roomService';
import {
  BOMB_BITE_PENALTY,
  CLEAN_BITE_POINTS,
  SNIFF_COST,
  type CakeItem,
  type NegotiationSession,
} from './types';

export type BotPersonality = 'careful' | 'bold' | 'bluffer' | 'tactician';

export interface BotCakeMemory {
  /** Confirmed bomb bite number (1..3) discovered by this bot via sniff */
  knownBombBite?: number;
  /** Bite numbers confirmed clean by this bot via sniff */
  knownCleanBites: number[];
  /** True if this bot intentionally dumped this cake away */
  dumpedByMe?: boolean;
  /** True if an opponent sniffed this cake and immediately avoided biting it */
  suspiciousFromOpponent?: boolean;
}

export interface CakeRiskEstimate {
  cake: CakeItem;
  nextBite: number;
  isKnownBombNow: boolean;
  hasFutureKnownBomb: boolean;
  isNextBiteKnownClean: boolean;
  isWholeCakeGuaranteedSafe: boolean;
  cakeBombProb: number;
  nextBiteBombProb: number;
  isSuspicious: boolean;
  expectedRemainingValue: number;
}

export interface TableKnowledgeSummary {
  totalStartingBombs: number;
  explodedCount: number;
  remainingBombs: number;
  knownUnexplodedBombCount: number;
  unaccountedBombs: number;
  unknownPoolCount: number;
  baseCakeBombProb: number;
}

export type BotMoveType =
  | 'bite'
  | 'sniff'
  | 'take_center'
  | 'swap_center'
  | 'proactive_trade'
  | 'wait';

export interface BotStrategicDecision {
  action: BotMoveType;
  cake: CakeItem | null;
  knownBombCake: CakeItem | null;
  bestCleanCake: CakeItem | null;
  targetUid?: string;
  targetCake?: CakeItem | null;
  preferGive?: boolean;
  knowledge: TableKnowledgeSummary;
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

export function ensureCakeMemory(
  memoryMap: Record<string, BotCakeMemory>,
  cakeId: string,
): BotCakeMemory {
  if (!memoryMap[cakeId]) {
    memoryMap[cakeId] = { knownCleanBites: [] };
  }
  return memoryMap[cakeId];
}

export function computeTableKnowledge(
  allCakes: CakeItem[],
  botMemory: Record<string, BotCakeMemory>,
): TableKnowledgeSummary {
  const totalStartingBombs = Math.min(2, allCakes.length);
  const explodedCount = allCakes.filter((c) => c.exploded).length;
  const remainingBombs = Math.max(0, totalStartingBombs - explodedCount);

  let knownUnexplodedBombCount = 0;
  let unknownPoolCount = 0;

  for (const cake of allCakes) {
    if (cake.exploded) continue;
    const mem = botMemory[cake.id];
    const nextBite = cake.maxBites - cake.bitesLeft + 1;
    if (mem?.knownBombBite !== undefined && mem.knownBombBite >= nextBite) {
      knownUnexplodedBombCount += 1;
    } else if (cake.bitesLeft > 0) {
      // Check if all remaining bites were sniffed clean
      let remainingUnsniffed = 0;
      for (let b = nextBite; b <= cake.maxBites; b++) {
        if (!mem?.knownCleanBites?.includes(b)) {
          remainingUnsniffed += 1;
        }
      }
      if (remainingUnsniffed > 0) {
        unknownPoolCount += 1;
      }
    }
  }

  const unaccountedBombs = Math.max(0, remainingBombs - knownUnexplodedBombCount);
  const baseCakeBombProb =
    unknownPoolCount > 0 ? Math.min(1, unaccountedBombs / unknownPoolCount) : 0;

  return {
    totalStartingBombs,
    explodedCount,
    remainingBombs,
    knownUnexplodedBombCount,
    unaccountedBombs,
    unknownPoolCount,
    baseCakeBombProb,
  };
}

export function evaluateCakeRisk(
  cake: CakeItem,
  botMemory: Record<string, BotCakeMemory>,
  knowledge: TableKnowledgeSummary,
): CakeRiskEstimate {
  const nextBite = cake.maxBites - cake.bitesLeft + 1;
  const mem = botMemory[cake.id];
  const isSuspicious = Boolean(mem?.suspiciousFromOpponent || mem?.dumpedByMe);

  // Case 1: Confirmed bomb on the exact next bite
  if (mem?.knownBombBite !== undefined && mem.knownBombBite === nextBite) {
    return {
      cake,
      nextBite,
      isKnownBombNow: true,
      hasFutureKnownBomb: false,
      isNextBiteKnownClean: false,
      isWholeCakeGuaranteedSafe: false,
      cakeBombProb: 1,
      nextBiteBombProb: 1,
      isSuspicious: true,
      expectedRemainingValue: -BOMB_BITE_PENALTY,
    };
  }

  // Case 2: Confirmed bomb exists on a LATER bite of this cake (next bite is clean!)
  if (mem?.knownBombBite !== undefined && mem.knownBombBite > nextBite) {
    const cleanBitesBeforeBomb = mem.knownBombBite - nextBite;
    return {
      cake,
      nextBite,
      isKnownBombNow: false,
      hasFutureKnownBomb: true,
      isNextBiteKnownClean: true,
      isWholeCakeGuaranteedSafe: false,
      cakeBombProb: 1,
      nextBiteBombProb: 0,
      isSuspicious: true,
      expectedRemainingValue: cleanBitesBeforeBomb * CLEAN_BITE_POINTS - BOMB_BITE_PENALTY,
    };
  }

  // Count how many remaining bites have NOT been sniffed clean
  let unsniffedBitesLeft = 0;
  for (let b = nextBite; b <= cake.maxBites; b++) {
    if (!mem?.knownCleanBites?.includes(b)) {
      unsniffedBitesLeft += 1;
    }
  }

  // Case 3: No unaccounted bombs remain on the entire table OR every remaining bite sniffed clean!
  if (knowledge.unaccountedBombs === 0 || unsniffedBitesLeft === 0) {
    return {
      cake,
      nextBite,
      isKnownBombNow: false,
      hasFutureKnownBomb: false,
      isNextBiteKnownClean: true,
      isWholeCakeGuaranteedSafe: true,
      cakeBombProb: 0,
      nextBiteBombProb: 0,
      isSuspicious: false,
      expectedRemainingValue: cake.bitesLeft * CLEAN_BITE_POINTS,
    };
  }

  const isNextBiteKnownClean = Boolean(mem?.knownCleanBites?.includes(nextBite));

  // Bayesian posterior probability that this cake has a bomb given survived bites & sniffed clean bites
  let p0 = knowledge.baseCakeBombProb;
  if (isSuspicious) {
    p0 = Math.min(0.88, p0 * 1.55 + 0.16);
  }

  const survivalRatio = unsniffedBitesLeft / Math.max(1, cake.maxBites);
  const numerator = p0 * survivalRatio;
  const denominator = numerator + (1 - p0);
  const cakeBombProb = denominator > 0 ? Math.min(1, numerator / denominator) : 0;

  const nextBiteBombProb = isNextBiteKnownClean
    ? 0
    : Math.min(1, cakeBombProb / Math.max(1, unsniffedBitesLeft));

  // Estimated EV if held through timeout (auto-eats remaining bites until finished or bomb hits)
  const expectedCleanBitesIfBombed = (unsniffedBitesLeft - 1) * 0.5 + (cake.bitesLeft - unsniffedBitesLeft);
  const expectedRemainingValue =
    (1 - cakeBombProb) * (cake.bitesLeft * CLEAN_BITE_POINTS) +
    cakeBombProb * (expectedCleanBitesIfBombed * CLEAN_BITE_POINTS - BOMB_BITE_PENALTY);

  return {
    cake,
    nextBite,
    isKnownBombNow: false,
    hasFutureKnownBomb: false,
    isNextBiteKnownClean,
    isWholeCakeGuaranteedSafe: false,
    cakeBombProb,
    nextBiteBombProb,
    isSuspicious,
    expectedRemainingValue,
  };
}

// ---------- Pro Dialogue & Bluffing Library ----------

const GREETINGS_BY_PERSONALITY: Record<BotPersonality, string[]> = {
  careful: [
    'Selam şef, çok dikkatli oynuyorum bugün. Takas mı düşünüyorsun?',
    'Merhaba! Bu pastada içime sinmeyen bir şey var, seninki nasıl?',
  ],
  bold: [
    'Hey! Ben korkmuyorum, var mısın cesur bir takasa?',
    'Selam şampiyon! Hızlı bir takas yapalım mı?',
  ],
  bluffer: [
    'Ooo hoş geldin! Elimdeki pasta efsane temiz... belki de değil? 😉',
    'Selam şef, sana çok kârlı bir takasım var... güven bana!',
  ],
  tactician: [
    'Merhaba! Puan tablosuna bakılırsa ikimizin de hamleye ihtiyacı var.',
    'Selam şef, mantıklı bir takas teklifi dinlemeye hazırım.',
  ],
};

const PROACTIVE_BOMB_BLUFFS = [
  'Bu pasta bana fazla büyük geldi, seninle değiştirelim mi? 😄',
  'İçimden bir ses bu pastanın sana daha çok yakışacağını söylüyor!',
  'Yeni kokladım, mis gibi çilek kokuyor! Takas yapalım mı? 😉',
  'Benim pastam harika görünüyor, seninkini merak ettim. Değişelim mi?',
];

const PROACTIVE_FRIENDLY_OFFERS = [
  'Senin pastan daha taze duruyor, mantıklı bir takas yapalım mı?',
  'Hadi bir takas deneyelim, şans kimin yanında görelim!',
  'Süre azalıyor şef, pastaları değişip şansımızı artıralım mı?',
];

const PROACTIVE_GIFT_BLUFFS = [
  'Sana özel bir ikram şef, benden olsun! 🎁',
  'Bu kadar pastayı tek başıma bitiremem, afiyet olsun!',
  'Gözün kaldı diye sana bıraktım, hemen bir ısırık al! 😄',
  'Sana hediye pasta! Bana sonra teşekkür edersin!',
];

export function getBotGreeting(bot: RoomPlayer): string {
  const personality = getBotPersonality(bot);
  return pickRandom(GREETINGS_BY_PERSONALITY[personality]);
}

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

export function getBotChatReply(
  bot: RoomPlayer,
  userText: string,
  context?: {
    knowsOwnIsBomb?: boolean;
    knowsOwnIsClean?: boolean;
    scoreDiff?: number;
  },
): string {
  const personality = getBotPersonality(bot);
  const lower = userText.toLocaleLowerCase('tr-TR');

  if (lower.includes('bomba') || lower.includes('patla')) {
    if (context?.knowsOwnIsBomb && personality === 'bluffer') {
      return 'Bomba mı? Yok canım, tamamen çilekli kremadan! 😂';
    }
    if (personality === 'careful') {
      return pickRandom([
        'Bomba kelimesini duyunca bile gerildim... Koklamam gerek!',
        'Eğer bombaysa hiç yaklaşmam şef!',
      ]);
    }
    if (personality === 'bold') {
      return pickRandom([
        'Bomba mı? Olursa olsun, heyecanı burada!',
        'Bomba beni korkutmaz ama önce teklifini göreyim!',
      ]);
    }
    if (personality === 'tactician') {
      return pickRandom([
        'Masadaki bomba ihtimalini zaten hesapladım. Teklifini görelim.',
        'Kalan pastalara bakılırsa bomba oranı ortada, açık konuş şef.',
      ]);
    }
    return pickRandom([
      'Hadi oradan, asıl senin pastanda bomba var gibi bakıyorsun!',
      'Bomba dediğine göre senin pastan temiz olabilir... şüpheliyim! 😉',
    ]);
  }

  if (lower.includes('temiz') || lower.includes('güvenli') || lower.includes('guvenli')) {
    if (context?.knowsOwnIsClean) {
      return 'Benimki gerçekten temiz çıktı, değiştirmek için çok iyi sebep lazım!';
    }
    if (personality === 'careful') {
      return 'Temizse neden takas etmek istiyorsun ki? 🤔';
    }
    if (personality === 'bold') {
      return 'Temiz diyorsan hemen değiştirelim, bekleme!';
    }
    if (personality === 'tactician') {
      return 'Temiz pastayı vermek mantıksız olurdu, başka bir planın mı var?';
    }
    return 'Tabii tabii, hepsi "%100 temiz" zaten! 😂';
  }

  if (
    lower.includes('yemin') ||
    lower.includes('blöf') ||
    lower.includes('blof') ||
    lower.includes('yalan') ||
    lower.includes('gerçek')
  ) {
    return pickRandom([
      'Bu oyunda kimseye tam güvenilmez ama... hadi bakalım!',
      'Gözlerime bak şef, sence blöf yapıyor muyum?',
      'Doğruyu mu söylüyorsun yoksa beni mi kandırıyorsun?',
    ]);
  }

  if (
    lower.includes('takas') ||
    lower.includes('teklif') ||
    lower.includes('değiş') ||
    lower.includes('ver')
  ) {
    if (context?.knowsOwnIsBomb) {
      return 'Hemen yapalım! Sağdan teklif yolla ya da benimkini al!';
    }
    return pickRandom([
      'Sağ taraftan takas teklifi yollarsan hemen değerlendiririm!',
      'Olur gibi, önce hangi pastayı önerdiğini göreyim.',
      'Mantıklı gelirse anında kabul ederim, teklifini yolla şef!',
    ]);
  }

  if (lower.includes('selam') || lower.includes('merhaba') || lower.includes('hey') || lower.includes('naber')) {
    return pickRandom([
      'Selam şef! Hesaplarımı yaptım, planın ne?',
      'Merhaba! Pastana güveniyor musun?',
      'Hey! Çilekli pastalar hazır, takas var mı?',
    ]);
  }

  if (context?.knowsOwnIsBomb) {
    return pickRandom([
      'Bu pasta bana biraz şanssız geliyor, değiştirmeye ne dersin? 😉',
      'İstersen hızlıca takas yapalım, zamanımız varken!',
    ]);
  }

  return pickRandom({
    careful: [
      'Acele etmeyelim, ihtimallere göre karar vereceğim.',
      'Risk yüksekse pas geçerim ama mantıklı teklife bakarım.',
    ],
    bold: [
      'Çok konuşmaya gerek yok, bir ısırık daha almaya hazırım!',
      'Cesur olan kazanır şef, var mısın hamleye?',
    ],
    bluffer: [
      'Biraz önce kokladım... yüzümden anlıyor musun? 😏',
      'İki pasta da masum görünüyor ama biri patlayacak!',
    ],
    tactician: [
      'Kalan bomba ve ısırık oranına bakınca her hamle kritik.',
      'Puanı korumak için akıllı oynamak şart.',
    ],
  }[personality]);
}

export function getBotActionDelayMs(bot: RoomPlayer, timeLeftSec: number): number {
  const personality = getBotPersonality(bot);
  const urgencyFactor = timeLeftSec <= 18 ? 0.56 : timeLeftSec <= 30 ? 0.78 : 1.0;
  let baseMin = 760;
  let baseSpan = 620;
  if (personality === 'bold') {
    baseMin = 560;
    baseSpan = 480;
  } else if (personality === 'careful') {
    baseMin = 920;
    baseSpan = 720;
  } else if (personality === 'tactician') {
    baseMin = 700;
    baseSpan = 560;
  }
  return Math.max(420, (baseMin + Math.random() * baseSpan) * urgencyFactor);
}

/**
 * Selects the best strategic opponent to target:
 * - When offloading a bomb/risky cake: prioritize non-eliminated, non-busy score LEADER (maximizes lead swing!).
 * - When seeking a safe/fresh cake: target someone who holds a cake we prefer (known clean or highest bitesLeft).
 */
function pickStrategicTarget(params: {
  bot: RoomPlayer;
  rivals: RoomPlayer[];
  allCakes: CakeItem[];
  scores: Record<string, number>;
  botMemory: Record<string, BotCakeMemory>;
  knowledge: TableKnowledgeSummary;
  offloadingDanger: boolean;
}): { target: RoomPlayer; targetCake: CakeItem | null } | null {
  const { rivals, allCakes, scores, botMemory, knowledge, offloadingDanger } = params;
  if (rivals.length === 0) return null;

  let bestScore = -Infinity;
  let chosen: { target: RoomPlayer; targetCake: CakeItem | null } | null = null;

  for (const rival of rivals) {
    const rivalScore = scores[rival.uid] ?? 0;
    const rivalCakes = allCakes.filter(
      (c) => c.ownerUid === rival.uid && !c.exploded && c.bitesLeft > 0,
    );

    // Find the best cake the bot would WANT to receive from this rival
    let bestRivalCake: CakeItem | null = null;
    let bestRivalCakeUtility = -999;

    for (const rc of rivalCakes) {
      const est = evaluateCakeRisk(rc, botMemory, knowledge);
      if (est.isKnownBombNow || est.hasFutureKnownBomb) {
        // Bot knows this rival's cake has a bomb — avoid requesting it in a swap!
        const utility = -500;
        if (utility > bestRivalCakeUtility) {
          bestRivalCakeUtility = utility;
          bestRivalCake = rc;
        }
        continue;
      }
      const utility =
        (est.isWholeCakeGuaranteedSafe ? 250 : 0) +
        (est.isNextBiteKnownClean ? 120 : 0) +
        rc.bitesLeft * 35 -
        est.nextBiteBombProb * 180 -
        (est.isSuspicious ? 65 : 0);
      if (utility > bestRivalCakeUtility) {
        bestRivalCakeUtility = utility;
        bestRivalCake = rc;
      }
    }

    let priority = 0;
    if (offloadingDanger) {
      // Attack the score leader first! Humans get slight extra social fun if tied
      priority += rivalScore * 1.4;
      if (bestRivalCake && bestRivalCakeUtility > 0) {
        priority += bestRivalCakeUtility * 0.45;
      }
      if (!rival.isBot) priority += 28;
    } else {
      // Looking for a mutually viable swap / fresh cake upgrade
      if (!bestRivalCake || bestRivalCakeUtility < -200) continue;
      priority += bestRivalCakeUtility + rivalScore * 0.25;
      if (!rival.isBot) priority += 18;
    }

    priority += Math.random() * 22;

    if (priority > bestScore) {
      bestScore = priority;
      chosen = { target: rival, targetCake: bestRivalCake };
    }
  }

  return chosen;
}

/**
 * Full-spectrum pro strategic planner: uses Bayesian bomb counting, sniff memory
 * across the entire table (self, center, opponents), center cake claims/swaps,
 * sniffs, bites, and leader-targeted gifts/swaps.
 */
export function decideBotTurnAction(params: {
  bot: RoomPlayer;
  aliveCakes: CakeItem[];
  allCakes: CakeItem[];
  centerCake: CakeItem | null;
  availableRivals: RoomPlayer[];
  scores: Record<string, number>;
  score: number;
  maxOtherScore: number;
  timeLeftSec: number;
  botMemory: Record<string, BotCakeMemory>;
  allowProactiveTrade: boolean;
}): BotStrategicDecision {
  const {
    bot,
    aliveCakes,
    allCakes,
    centerCake,
    availableRivals,
    scores,
    score,
    maxOtherScore,
    timeLeftSec,
    botMemory,
    allowProactiveTrade,
  } = params;

  const personality = getBotPersonality(bot);
  const knowledge = computeTableKnowledge(allCakes, botMemory);
  const centerEst = centerCake ? evaluateCakeRisk(centerCake, botMemory, knowledge) : null;
  const centerIsSafeToTake = Boolean(
    centerCake &&
      centerEst &&
      !centerEst.isKnownBombNow &&
      !centerEst.hasFutureKnownBomb &&
      !(botMemory[centerCake.id]?.dumpedByMe),
  );

  // 1. EMPTY-HANDED LOGIC: Should bot take the shared center cake?
  if (aliveCakes.length === 0) {
    if (centerCake && centerEst && !centerEst.isKnownBombNow && !centerEst.hasFutureKnownBomb && timeLeftSec > 2.5) {
      const leadMargin = score - maxOtherScore;
      // Don't take an obviously suspicious/dumped bomb back unless 0 bombs remain on table!
      if (knowledge.unaccountedBombs === 0) {
        return {
          action: 'take_center',
          cake: centerCake,
          knownBombCake: null,
          bestCleanCake: null,
          knowledge,
        };
      }
      if (!centerIsSafeToTake) {
        return {
          action: 'wait',
          cake: null,
          knownBombCake: null,
          bestCleanCake: null,
          knowledge,
        };
      }
      // Protect a huge late-round lead if center risk is high
      const hugeSafeLead = leadMargin >= 150 && timeLeftSec <= 12 && centerEst.cakeBombProb > 0.3;
      if (!hugeSafeLead && (centerEst.expectedRemainingValue > 10 || score < maxOtherScore || personality === 'bold')) {
        return {
          action: 'take_center',
          cake: centerCake,
          knownBombCake: null,
          bestCleanCake: null,
          knowledge,
        };
      }
    }
    return {
      action: 'wait',
      cake: null,
      knownBombCake: null,
      bestCleanCake: null,
      knowledge,
    };
  }

  // Evaluate ALL cakes owned by this bot
  const estimates = aliveCakes.map((c) => evaluateCakeRisk(c, botMemory, knowledge));

  // Separate immediate bombs, safe bites, and unknown risky cakes
  const knownBombEsts = estimates
    .filter((e) => e.isKnownBombNow)
    .sort((a, b) => a.cake.bitesLeft - b.cake.bitesLeft);

  const safeBiteEsts = estimates
    .filter((e) => !e.isKnownBombNow && (e.isWholeCakeGuaranteedSafe || e.isNextBiteKnownClean))
    .sort((a, b) => {
      if (a.isWholeCakeGuaranteedSafe !== b.isWholeCakeGuaranteedSafe) {
        return a.isWholeCakeGuaranteedSafe ? -1 : 1;
      }
      if (a.hasFutureKnownBomb !== b.hasFutureKnownBomb) {
        return a.hasFutureKnownBomb ? 1 : -1;
      }
      return b.cake.bitesLeft - a.cake.bitesLeft;
    });

  const unknownEsts = estimates
    .filter((e) => !e.isKnownBombNow && !e.isWholeCakeGuaranteedSafe && !e.isNextBiteKnownClean)
    .sort((a, b) => {
      // Best to eat: lowest nextBiteBombProb, then freshest bitesLeft
      const diff = a.nextBiteBombProb - b.nextBiteBombProb;
      if (Math.abs(diff) > 0.015) return diff;
      return b.cake.bitesLeft - a.cake.bitesLeft;
    });

  const knownBombCake = knownBombEsts[0]?.cake ?? null;
  const bestCleanCake = safeBiteEsts[0]?.cake ?? null;

  // 2. EMERGENCY ENDGAME BOMB DISPOSAL (known bomb MUST leave hand before 00:00!)
  if (knownBombCake && timeLeftSec <= 13) {
    // Try swapping with safe/unknown center cake first if available (instant!)
    if (centerCake && centerIsSafeToTake && (timeLeftSec <= 8 || Math.random() < 0.65)) {
      return {
        action: 'swap_center',
        cake: knownBombCake,
        knownBombCake,
        bestCleanCake,
        knowledge,
      };
    }
    // Otherwise target score leader to dump/swap bomb!
    if (availableRivals.length > 0 && timeLeftSec > 4.5) {
      const targetInfo = pickStrategicTarget({
        bot,
        rivals: availableRivals,
        allCakes,
        scores,
        botMemory,
        knowledge,
        offloadingDanger: true,
      });
      if (targetInfo) {
        const hasSpare = aliveCakes.length >= 2;
        return {
          action: 'proactive_trade',
          cake: knownBombCake,
          knownBombCake,
          bestCleanCake,
          targetUid: targetInfo.target.uid,
          targetCake: targetInfo.targetCake,
          preferGive:
            !targetInfo.targetCake ||
            hasSpare ||
            Boolean(bestCleanCake) ||
            timeLeftSec <= 9,
          knowledge,
        };
      }
    }
    if (centerCake && centerIsSafeToTake) {
      return {
        action: 'swap_center',
        cake: knownBombCake,
        knownBombCake,
        bestCleanCake,
        knowledge,
      };
    }
  }

  // 3. CONFIRMED SAFE BITES: Collect free +70 points immediately!
  //    (Wait: if holding a bomb and still >14s left, eat clean bites first so we keep points before swapping!)
  if (bestCleanCake) {
    return {
      action: 'bite',
      cake: bestCleanCake,
      knownBombCake,
      bestCleanCake,
      knowledge,
    };
  }

  // 4. KNOWN BOMB DISPOSAL (normal mid-round when no free clean bites remain)
  if (knownBombCake) {
    const canSwapCenter = Boolean(centerCake && centerIsSafeToTake);
    // Prefer trading with the score leader when we can bluff them into eating -100, OR swap with center!
    if (allowProactiveTrade && availableRivals.length > 0 && timeLeftSec > 8) {
      const targetInfo = pickStrategicTarget({
        bot,
        rivals: availableRivals,
        allCakes,
        scores,
        botMemory,
        knowledge,
        offloadingDanger: true,
      });
      if (targetInfo) {
        const targetCakeKnownBomb =
          targetInfo.targetCake &&
          (botMemory[targetInfo.targetCake.id]?.knownBombBite !== undefined);
        const hasSpare = aliveCakes.length >= 2;
        const shouldGive =
          !targetInfo.targetCake ||
          Boolean(targetCakeKnownBomb) ||
          hasSpare ||
          (personality === 'bluffer' ? Math.random() < 0.35 : Math.random() < 0.45);
        // If swapping with center gives an untouched 3-bite cake and bot has only 1 cake, mix smartly!
        if (!canSwapCenter || Math.random() < 0.65) {
          return {
            action: 'proactive_trade',
            cake: knownBombCake,
            knownBombCake,
            bestCleanCake,
            targetUid: targetInfo.target.uid,
            targetCake: targetInfo.targetCake,
            preferGive: shouldGive,
            knowledge,
          };
        }
      }
    }

    if (canSwapCenter && timeLeftSec > 3.5) {
      return {
        action: 'swap_center',
        cake: knownBombCake,
        knownBombCake,
        bestCleanCake,
        knowledge,
      };
    }
  }

  // 5. UNKNOWN CAKES: Smart Comparison — Center Swap vs Sniff vs Trade vs Bite!
  if (unknownEsts.length > 0) {
    const safestUnknown = unknownEsts[0];
    const riskiestUnknown = unknownEsts[unknownEsts.length - 1];

    // 5a. Smart Center Swap on non-confirmed risky/low-bite/suspicious cake!
    if (centerCake && centerEst && centerIsSafeToTake && timeLeftSec > 5) {
      const upgradingLowBiteOrSuspicious =
        (riskiestUnknown.isSuspicious && !centerEst.isSuspicious) ||
        (centerEst.isWholeCakeGuaranteedSafe && !riskiestUnknown.isWholeCakeGuaranteedSafe) ||
        (centerEst.isNextBiteKnownClean && !riskiestUnknown.isNextBiteKnownClean) ||
        (riskiestUnknown.cake.bitesLeft === 1 && centerCake.bitesLeft >= 2) ||
        (personality === 'tactician' &&
          centerEst.nextBiteBombProb + 0.04 < riskiestUnknown.nextBiteBombProb);

      if (upgradingLowBiteOrSuspicious && Math.random() < 0.78) {
        return {
          action: 'swap_center',
          cake: riskiestUnknown.cake,
          knownBombCake,
          bestCleanCake,
          knowledge,
        };
      }
    }

    // 5b. Proactive tactical trade on risky/spare cakes (so bots actively negotiate & bluff too!)
    if (allowProactiveTrade && availableRivals.length > 0 && timeLeftSec > 12) {
      const hasSpare = aliveCakes.length >= 2;
      const shouldTrade =
        riskiestUnknown.isSuspicious ||
        (hasSpare && riskiestUnknown.cake.bitesLeft <= 2 && Math.random() < 0.62) ||
        (riskiestUnknown.cake.bitesLeft === 1 && Math.random() < 0.48) ||
        (personality === 'bluffer' && Math.random() < 0.36) ||
        (personality === 'tactician' && Math.random() < 0.28);

      if (shouldTrade) {
        const targetInfo = pickStrategicTarget({
          bot,
          rivals: availableRivals,
          allCakes,
          scores,
          botMemory,
          knowledge,
          offloadingDanger: riskiestUnknown.isSuspicious || hasSpare,
        });
        if (targetInfo && targetInfo.targetCake) {
          const targetRisk = evaluateCakeRisk(targetInfo.targetCake, botMemory, knowledge);
          const swapMakesSense =
            !targetRisk.isKnownBombNow &&
            !targetRisk.hasFutureKnownBomb &&
            (targetRisk.expectedRemainingValue >= riskiestUnknown.expectedRemainingValue - 15 ||
              personality === 'bluffer' ||
              hasSpare);

          if (swapMakesSense || (hasSpare && timeLeftSec < 22)) {
            return {
              action: 'proactive_trade',
              cake: riskiestUnknown.cake,
              knownBombCake,
              bestCleanCake,
              targetUid: targetInfo.target.uid,
              targetCake: targetInfo.targetCake,
              preferGive: hasSpare && riskiestUnknown.isSuspicious && Math.random() < 0.6,
              knowledge,
            };
          }
        }
      }
    }

    // 5c. Mathematical EV Sniff Decision!
    // Never sniff if unaccountedBombs === 0 (already handled above) or score < SNIFF_COST!
    const canSniff = score >= SNIFF_COST && knowledge.unaccountedBombs > 0;
    if (canSniff && timeLeftSec > 7) {
      const p = safestUnknown.nextBiteBombProb;
      // Sniffing prevents -100 bomb hit + lost future clean bites (~70*(bitesLeft-1)) + bomb dump edge (~50) for cost 60
      const preventedLossValue =
        p * (BOMB_BITE_PENALTY + Math.max(0, safestUnknown.cake.bitesLeft - 1) * CLEAN_BITE_POINTS * 0.7 + 45);
      const sniffEVAdvantage = preventedLossValue - SNIFF_COST;

      let sniffProb = 0;
      if (sniffEVAdvantage >= 15 || safestUnknown.isSuspicious) {
        sniffProb = 0.85;
      } else if (sniffEVAdvantage >= -10) {
        sniffProb = 0.52;
      } else {
        sniffProb = 0.24;
      }

      // Personality & score state adjustments
      if (personality === 'careful') sniffProb = Math.min(0.92, sniffProb + 0.2);
      else if (personality === 'tactician') {
        sniffProb = score >= maxOtherScore || score >= 140 ? Math.min(0.88, sniffProb + 0.14) : sniffProb * 0.85;
      } else if (personality === 'bold') {
        sniffProb *= 0.42;
      } else if (personality === 'bluffer') {
        sniffProb = Math.min(0.75, sniffProb + 0.05);
      }

      // If far behind near timeout, gamble with direct bite instead of paying 60!
      if (timeLeftSec <= 16 && score < maxOtherScore - 40) {
        sniffProb *= 0.22;
      }
      // If leading late with plenty of points, verify safety!
      if (timeLeftSec <= 18 && score > maxOtherScore && score >= 140) {
        sniffProb = Math.max(sniffProb, 0.72);
      }

      if (Math.random() < sniffProb) {
        return {
          action: 'sniff',
          cake: safestUnknown.cake,
          knownBombCake,
          bestCleanCake,
          knowledge,
        };
      }
    }

    // 5d. Bite safest unknown cake!
    return {
      action: 'bite',
      cake: safestUnknown.cake,
      knownBombCake,
      bestCleanCake,
      knowledge,
    };
  }

  // 6. ONLY KNOWN BOMB CAKE(S) REMAIN: Try to dump/swap right up until deadline rather than suiciding!
  if (knownBombCake && timeLeftSec > 4) {
    return {
      action: 'wait',
      cake: null,
      knownBombCake,
      bestCleanCake,
      knowledge,
    };
  }

  return {
    action: knownBombCake && timeLeftSec <= 2 ? 'bite' : 'wait',
    cake: knownBombCake && timeLeftSec <= 2 ? knownBombCake : null,
    knownBombCake,
    bestCleanCake,
    knowledge,
  };
}

/**
 * Pro-level incoming swap offer evaluator: compares BOTH cakes using
 * private sniff memory, table bomb counting, remaining bites, and score lead.
 */
export function decideBotSwapResponse(params: {
  bot: RoomPlayer;
  session?: NegotiationSession;
  botCake: CakeItem | undefined;
  partnerCake: CakeItem | undefined;
  allCakes: CakeItem[];
  botScore: number;
  partnerScore: number;
  timeLeftSec: number;
  botMemory: Record<string, BotCakeMemory>;
}): { accept: boolean; comment: string } {
  const {
    bot,
    botCake,
    partnerCake,
    allCakes,
    botScore,
    partnerScore,
    timeLeftSec,
    botMemory,
  } = params;
  const personality = getBotPersonality(bot);
  const knowledge = computeTableKnowledge(allCakes, botMemory);

  if (!botCake || !partnerCake) {
    return { accept: false, comment: 'Bu takas şu an mantıklı görünmüyor.' };
  }

  const botEst = evaluateCakeRisk(botCake, botMemory, knowledge);
  const partnerEst = evaluateCakeRisk(partnerCake, botMemory, knowledge);

  // Rule 1: NEVER accept a cake that THIS bot ALREADY knows has a bomb unless bot's own cake is ALSO a confirmed immediate bomb and partner's bomb is later!
  if (partnerEst.isKnownBombNow) {
    if (botEst.isKnownBombNow && partnerCake.bitesLeft > botCake.bitesLeft) {
      return { accept: true, comment: 'Zor karar ama değiştirelim bakalım!' };
    }
    return {
      accept: false,
      comment: pickRandom([
        'Beni kandıramazsın şef, o pastada ne olduğunu biliyorum! 💣',
        'Güzel deneme ama o pastaya kesinlikle dokunmam!',
      ]),
    };
  }
  if (partnerEst.hasFutureKnownBomb && !botEst.isKnownBombNow) {
    return {
      accept: false,
      comment: 'O pastanın sonu pek hayırlı görünmüyor, pas!',
    };
  }

  // Rule 2: If bot's own cake IS a confirmed bomb -> Eagerly accept!
  if (botEst.isKnownBombNow || botEst.hasFutureKnownBomb) {
    return {
      accept: true,
      comment:
        personality === 'bluffer'
          ? pickRandom(['Harika teklif, şanslı günündesin! 😉', 'Anlaştık şef, çabuk ısır!'])
          : 'Kabul ediyorum, iyi şanslar şef!',
    };
  }

  // Rule 3: Bot's cake is guaranteed 100% safe or next bite sniffed clean!
  if (botEst.isWholeCakeGuaranteedSafe) {
    // Only give up a 100% safe cake if partner's cake is ALSO guaranteed safe with MORE bites & we're behind
    if (
      partnerEst.isWholeCakeGuaranteedSafe &&
      partnerCake.bitesLeft > botCake.bitesLeft &&
      botScore < partnerScore
    ) {
      return { accept: true, comment: 'Daha fazla ısırık işime gelir, anlaştık!' };
    }
    return {
      accept: false,
      comment: 'Bu pastadan vazgeçemem, %100 güveniyorum!',
    };
  }

  if (botEst.isNextBiteKnownClean && !partnerEst.isNextBiteKnownClean) {
    const desperate = botScore < partnerScore - 110 && partnerCake.bitesLeft > botCake.bitesLeft && timeLeftSec <= 14;
    return {
      accept: desperate,
      comment: desperate
        ? 'Puanda gerideyim, riski göze alıyorum!'
        : 'Az önce kokladım, temiz görünüyor. Şimdilik vermem!',
    };
  }

  // Rule 4: Both unknown (or partner cake guaranteed safe!): Compare EV & bite-danger!
  if (partnerEst.isWholeCakeGuaranteedSafe) {
    return { accept: true, comment: 'Harika teklif şef, hemen değiştirelim!' };
  }

  const evDiff = partnerEst.expectedRemainingValue - botEst.expectedRemainingValue;
  const riskAdvantage = botEst.nextBiteBombProb - partnerEst.nextBiteBombProb;

  let acceptProb = 0.48;
  if (evDiff >= 25 || riskAdvantage >= 0.04) {
    acceptProb = 0.86;
  } else if (evDiff <= -30 || partnerEst.isSuspicious) {
    acceptProb = 0.18;
  } else if (botCake.bitesLeft < partnerCake.bitesLeft && botScore < partnerScore) {
    acceptProb = 0.78;
  }

  if (personality === 'bold') acceptProb = Math.min(0.92, acceptProb + 0.15);
  else if (personality === 'careful') acceptProb = Math.max(0.1, acceptProb - 0.12);
  else if (personality === 'tactician') {
    acceptProb = evDiff >= 0 ? 0.84 : 0.22;
  }

  const accept = Math.random() < acceptProb;
  return {
    accept,
    comment: accept
      ? pickRandom(['Hesabıma uydu, kabul şef!', 'Anlaştık, bakalım kimin şansı yaver gidecek!'])
      : pickRandom(['Risk-getiri oranı bana uymadı, pas!', 'Şimdilik kendi pastamla devam edeyim.']),
  };
}
