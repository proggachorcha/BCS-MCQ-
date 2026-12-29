/**
 * XP Rewards Shop catalog & state helpers.
 * Spending XP is tracked separately (`spentXp`) so it NEVER reduces a learner's
 * Leaderboard merit XP or weekly/monthly ranking!
 */

export interface ShopFrameItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  ringClass: string;
  badgeText?: string;
  badgeBgClass?: string;
  previewGrad: string;
}

export interface ShopTitleItem {
  id: string;
  label: string;
  desc: string;
  cost: number;
  pillClass: string;
}

export interface UserRewardsState {
  spentXp: number;
  unlockedFrames: string[];
  unlockedTitles: string[];
  equippedFrame: string;
  equippedTitle: string;
}

export const SHOP_FRAMES: ShopFrameItem[] = [
  {
    id: 'default',
    name: 'সাধারণ ফ্রেম',
    desc: 'সবার জন্য উন্মুক্ত মৌলিক গোল্ডেন-বর্ডার',
    cost: 0,
    ringClass: 'ring-2 ring-[#f0d07a]/75',
    previewGrad: 'from-[#e4d4b4] to-[#cfb88c]',
  },
  {
    id: 'emerald_glow',
    name: 'এমেরাল্ড আভা',
    desc: 'উজ্জ্বল পান্না সবুজ আভা ও দ্বৈত বর্ডার',
    cost: 150,
    ringClass:
      'ring-[3px] ring-[#10b981] shadow-[0_0_16px_rgba(16,185,129,0.55)]',
    badgeText: '🌿',
    badgeBgClass: 'bg-emerald-700 text-white border-emerald-300',
    previewGrad: 'from-[#059669] via-[#34d399] to-[#065f46]',
  },
  {
    id: 'golden_laurel',
    name: 'গোল্ডেন লরেল',
    desc: 'সোনালী বিজয়ী রিং ও রাজকীয় দ্যুতি',
    cost: 350,
    ringClass:
      'ring-[3.5px] ring-[#f59e0b] shadow-[0_0_18px_rgba(245,158,11,0.55)]',
    badgeText: '🏆',
    badgeBgClass: 'bg-amber-600 text-white border-amber-200',
    previewGrad: 'from-[#fbbf24] via-[#f59e0b] to-[#b45309]',
  },
  {
    id: 'royal_brass',
    name: 'রয়্যাল ব্রাস',
    desc: 'পিতল-স্বর্ণ মিশ্রিত আভিজাত্যপূর্ণ ডাবল রিং',
    cost: 600,
    ringClass:
      'ring-[3.5px] ring-[#d97706] outline outline-2 outline-offset-2 outline-[#fde68a] shadow-[0_0_18px_rgba(217,119,6,0.45)]',
    badgeText: '✦',
    badgeBgClass: 'bg-[#78350f] text-[#fde68a] border-[#fcd34d]',
    previewGrad: 'from-[#f59e0b] via-[#b45309] to-[#78350f]',
  },
  {
    id: 'crimson_flame',
    name: 'অগ্নিশিখা চ্যাম্পিয়ন',
    desc: 'টানা স্ট্রিক ও লড়াকু প্রস্তুতির লাল-সোনালী ফ্রেম',
    cost: 950,
    ringClass:
      'ring-[3.5px] ring-[#ef4444] outline outline-2 outline-offset-1 outline-[#fbbf24] shadow-[0_0_20px_rgba(239,68,68,0.55)]',
    badgeText: '🔥',
    badgeBgClass: 'bg-rose-700 text-white border-amber-300',
    previewGrad: 'from-[#f43f5e] via-[#ef4444] to-[#f59e0b]',
  },
  {
    id: 'royal_diamond',
    name: 'প্রজ্ঞা হীরক মুকুট',
    desc: 'সর্বোচ্চ মর্যাদার পান্না-স্বর্ণ-সায়ান হীরক বৃত্ত',
    cost: 1500,
    ringClass:
      'ring-[4px] ring-[#06b6d4] outline outline-2 outline-offset-2 outline-[#facc15] shadow-[0_0_22px_rgba(6,182,212,0.6)]',
    badgeText: '👑',
    badgeBgClass: 'bg-gradient-to-br from-cyan-600 to-emerald-700 text-amber-200 border-amber-300',
    previewGrad: 'from-[#06b6d4] via-[#10b981] to-[#eab308]',
  },
];

export const SHOP_TITLES: ShopTitleItem[] = [
  {
    id: 'warrior',
    label: 'বিসিএস যোদ্ধা',
    desc: 'দৃঢ় প্রস্তুতি ও নিয়মিত অনুশীলনের প্রথম উপাধি',
    cost: 120,
    pillClass: 'bg-emerald-tint text-emerald-deep border-ok-line',
  },
  {
    id: 'first_boy',
    label: 'ফার্স্ট-বয়',
    desc: 'দ্রুতগতির উত্তর ও শীর্ষ তালিকার তারকা',
    cost: 280,
    pillClass: 'bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700',
  },
  {
    id: 'pandit',
    label: 'পণ্ডিত',
    desc: 'গভীর জ্ঞান ও ব্যাখ্যাভিত্তিক দক্ষতার প্রতীক',
    cost: 450,
    pillClass: 'bg-brass-tint text-warn border-brass-line',
  },
  {
    id: 'csp',
    label: 'সিএসপি',
    desc: 'ক্যাডার মানসিকতা ও অভিজাত নেতৃত্বের ব্যাজ',
    cost: 750,
    pillClass: 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-950/65 dark:text-amber-200 dark:border-amber-600',
  },
  {
    id: 'golden_scholar',
    label: 'গোল্ডেন স্কলার',
    desc: 'মডেল টেস্ট ও লাইভ চ্যালেঞ্জের উজ্জ্বল মেধাবী',
    cost: 1100,
    pillClass: 'bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-950 border-amber-400 dark:from-amber-900/55 dark:to-yellow-900/45 dark:text-amber-100 dark:border-amber-500',
  },
  {
    id: 'pragga_ratna',
    label: 'প্রজ্ঞা রত্ন',
    desc: 'প্রজ্ঞাচর্চার সর্বোচ্চ সম্মানসূচক উপাধি',
    cost: 1800,
    pillClass: 'bg-gradient-to-r from-emerald-900 to-teal-800 text-[#fde68a] border-[#f0d07a]',
  },
];

const REWARDS_STORAGE_PREFIX = 'prg_xp_rewards_v1_';

export function getDefaultRewardsState(): UserRewardsState {
  return {
    spentXp: 0,
    unlockedFrames: ['default'],
    unlockedTitles: [],
    equippedFrame: 'default',
    equippedTitle: '',
  };
}

export function sanitizeRewardsState(raw?: Partial<UserRewardsState> | null): UserRewardsState {
  const validFrameIds = new Set(SHOP_FRAMES.map((f) => f.id));
  const validTitleIds = new Set(SHOP_TITLES.map((t) => t.id));

  const unlockedFrames = Array.from(
    new Set([
      'default',
      ...(Array.isArray(raw?.unlockedFrames)
        ? raw!.unlockedFrames.filter((x): x is string => typeof x === 'string' && validFrameIds.has(x))
        : []),
    ]),
  ).slice(0, 25);

  const unlockedTitles = Array.from(
    new Set(
      Array.isArray(raw?.unlockedTitles)
        ? raw!.unlockedTitles.filter((x): x is string => typeof x === 'string' && validTitleIds.has(x))
        : [],
    ),
  ).slice(0, 25);

  const equippedFrame =
    typeof raw?.equippedFrame === 'string' && unlockedFrames.includes(raw.equippedFrame)
      ? raw.equippedFrame
      : 'default';

  const equippedTitle =
    typeof raw?.equippedTitle === 'string' && unlockedTitles.includes(raw.equippedTitle)
      ? raw.equippedTitle
      : '';

  const spentXp = Math.max(0, Math.min(10000000, Math.round(Number(raw?.spentXp) || 0)));

  return {
    spentXp,
    unlockedFrames,
    unlockedTitles,
    equippedFrame,
    equippedTitle,
  };
}

export function loadLocalRewardsState(uid?: string | null): UserRewardsState {
  try {
    const raw = localStorage.getItem(`${REWARDS_STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return getDefaultRewardsState();
    return sanitizeRewardsState(JSON.parse(raw) as Partial<UserRewardsState>);
  } catch {
    return getDefaultRewardsState();
  }
}

export function saveLocalRewardsState(state: UserRewardsState, uid?: string | null): void {
  try {
    localStorage.setItem(
      `${REWARDS_STORAGE_PREFIX}${uid || 'guest'}`,
      JSON.stringify(sanitizeRewardsState(state)),
    );
  } catch {
    // ignore storage errors
  }
}

export function getShopFrameMeta(frameId?: string | null): ShopFrameItem {
  return SHOP_FRAMES.find((f) => f.id === frameId) || SHOP_FRAMES[0];
}

export function getShopTitleMeta(titleId?: string | null): ShopTitleItem | null {
  if (!titleId) return null;
  return SHOP_TITLES.find((t) => t.id === titleId) || null;
}
