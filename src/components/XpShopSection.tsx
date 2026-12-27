import React, { useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Loader2,
  Lock,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  SHOP_FRAMES,
  SHOP_TITLES,
  getShopFrameMeta,
  sanitizeRewardsState,
  type UserRewardsState,
} from '../lib/xpShop';
import { FramedAvatar, TitleBadge } from './FramedAvatar';

interface XpShopSectionProps {
  totalEarnedXp: number;
  rewardsState: UserRewardsState;
  displayName: string;
  uid?: string;
  avatarUrl?: string;
  onSaveRewards: (next: UserRewardsState) => Promise<void>;
  onToast?: (msg: string) => void;
}

export const XpShopSection: React.FC<XpShopSectionProps> = ({
  totalEarnedXp,
  rewardsState,
  displayName,
  uid,
  avatarUrl,
  onSaveRewards,
  onToast,
}) => {
  const [tab, setTab] = useState<'frames' | 'titles'>('frames');
  const [busyId, setBusyId] = useState<string | null>(null);

  const availableXp = Math.max(0, totalEarnedXp - rewardsState.spentXp);
  const activeFrameMeta = getShopFrameMeta(rewardsState.equippedFrame);

  const showInsufficientXpToast = (itemLabel: string, cost: number) => {
    const needed = cost - availableXp;
    if (rewardsState.spentXp > 0) {
      onToast?.(
        `মোট ${toBanglaDigits(totalEarnedXp)} XP-এর মধ্যে ${toBanglaDigits(rewardsState.spentXp)} XP শপে ইতিমধ্যে খরচ হয়েছে, তাই বাকি ${toBanglaDigits(availableXp)} XP। ${itemLabel} আনলক করতে আরও ${toBanglaDigits(needed)} XP অর্জন করুন।`,
      );
    } else {
      onToast?.(
        `${itemLabel} আনলক করতে আরও ${toBanglaDigits(needed)} XP প্রয়োজন।`,
      );
    }
  };

  const handleUnlockAndEquipFrame = async (frameId: string, cost: number, isUnlocked: boolean) => {
    if (busyId) return;
    if (!isUnlocked && availableXp < cost) {
      showInsufficientXpToast('এই ফ্রেমটি', cost);
      return;
    }

    setBusyId(`frame:${frameId}`);
    try {
      const next = sanitizeRewardsState({
        ...rewardsState,
        spentXp: isUnlocked ? rewardsState.spentXp : rewardsState.spentXp + cost,
        unlockedFrames: isUnlocked
          ? rewardsState.unlockedFrames
          : [...rewardsState.unlockedFrames, frameId],
        equippedFrame: frameId,
      });
      await onSaveRewards(next);
      onToast?.(isUnlocked ? 'প্রোফাইল ফ্রেম সক্রিয় হয়েছে!' : 'নতুন প্রোফাইল ফ্রেম আনলক ও সক্রিয় হয়েছে!');
    } catch {
      onToast?.('ফ্রেম সেভ করা যায়নি — আবার চেষ্টা করুন।');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlockOrToggleTitle = async (titleId: string, cost: number, isUnlocked: boolean) => {
    if (busyId) return;
    if (!isUnlocked && availableXp < cost) {
      showInsufficientXpToast('এই টাইটেলটি', cost);
      return;
    }

    setBusyId(`title:${titleId}`);
    try {
      const isCurrentlyEquipped = rewardsState.equippedTitle === titleId;
      const next = sanitizeRewardsState({
        ...rewardsState,
        spentXp: isUnlocked ? rewardsState.spentXp : rewardsState.spentXp + cost,
        unlockedTitles: isUnlocked
          ? rewardsState.unlockedTitles
          : [...rewardsState.unlockedTitles, titleId],
        equippedTitle: isUnlocked && isCurrentlyEquipped ? '' : titleId,
      });
      await onSaveRewards(next);
      if (!isUnlocked) {
        onToast?.('নতুন টাইটেল আনলক ও প্রোফাইলে যুক্ত হয়েছে!');
      } else {
        onToast?.(isCurrentlyEquipped ? 'টাইটেল সরানো হয়েছে।' : 'বিশেষ টাইটেল সক্রিয় হয়েছে!');
      }
    } catch {
      onToast?.('টাইটেল সেভ করা যায়নি — আবার চেষ্টা করুন।');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="xp-rewards-shop"
      className="surface-card rounded-3xl p-5 sm:p-6 space-y-5 border border-brass-line/80"
    >
      {/* Shop Header & XP Balance */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <FramedAvatar
            uid={uid}
            displayName={displayName}
            avatarUrl={avatarUrl}
            frameId={rewardsState.equippedFrame}
            sizeClass="h-14 w-14"
            textClass="text-base"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-emerald-deep dark:text-ink flex items-center gap-1.5">
                <ShoppingBag className="h-4.5 w-4.5 text-brass shrink-0" />
                XP রিওয়ার্ডস শপ
              </h3>
              <TitleBadge titleId={rewardsState.equippedTitle} />
            </div>
            <p className="mt-1 text-xs text-ink-muted leading-relaxed">
              পরীক্ষা ও অনুশীলন থেকে পাওয়া XP খরচ করে প্রোফাইল ফ্রেম ও বিশেষ টাইটেল আনলক করুন।
              <span className="font-semibold text-emerald-deep dark:text-emerald-300 ml-1">
                (এতে লিডারবোর্ডের র‍্যাংক বা সাপ্তাহিক XP কমবে না!)
              </span>
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-deep dark:text-emerald-300">
              সক্রিয় ফ্রেম: {activeFrameMeta.name}
              {rewardsState.unlockedFrames.length > 1 || rewardsState.unlockedTitles.length > 0
                ? ` · আনলককৃত: ${toBanglaDigits(rewardsState.unlockedFrames.length)} ফ্রেম, ${toBanglaDigits(rewardsState.unlockedTitles.length)} টাইটেল`
                : ''}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-3 rounded-2xl border border-brass-line bg-brass-tint px-4 py-2.5 self-start sm:self-center">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-warn">
            <Star className="h-5 w-5 fill-current" />
          </span>
          <div>
            <p className="text-[10.5px] font-bold text-ink-muted">ব্যবহারযোগ্য শপ XP</p>
            <p className="text-lg font-black text-emerald-deep dark:text-ink tabular-nums leading-tight">
              {toBanglaDigits(availableXp.toLocaleString('en-US'))} XP
            </p>
            <p className="text-[10px] font-semibold text-ink-muted tabular-nums">
              মোট অর্জিত {toBanglaDigits(totalEarnedXp.toLocaleString('en-US'))}
              {rewardsState.spentXp > 0
                ? ` · শপে ব্যয় ${toBanglaDigits(rewardsState.spentXp.toLocaleString('en-US'))}`
                : ''}
            </p>
          </div>
        </div>
      </div>

      {availableXp === 0 && (
        <div className="rounded-2xl border border-brass-line/80 bg-brass-tint/55 px-4 py-3 text-xs text-ink leading-relaxed">
          {rewardsState.spentXp > 0 ? (
            <>
              <span className="font-bold text-emerald-deep dark:text-emerald-300">
                শপ ব্যালেন্স ০ XP:
              </span>{' '}
              আপনার অর্জিত মোট {toBanglaDigits(totalEarnedXp)} XP-এর মধ্যে{' '}
              {toBanglaDigits(rewardsState.spentXp)} XP ইতিমধ্যে আনলক করা ফ্রেম/টাইটেলে ব্যবহার হয়ে গেছে।
              নতুন ফ্রেম বা টাইটেল কিনতে আরও অনুশীলন বা পরীক্ষা দিন (প্রতি সেশনে +২৫ XP ও সঠিক উত্তরে +১০ XP)।
            </>
          ) : (
            <>
              নতুন ফ্রেম বা টাইটেল আনলক করতে অনুশীলন বা মডেল টেস্ট দিন (প্রতি সেশনে +২৫ XP ও প্রতিটি সঠিক উত্তরে +১০ XP)।
            </>
          )}
        </div>
      )}

      {/* Category Switcher */}
      <div className="grid grid-cols-2 rounded-2xl border border-line bg-canvas p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('frames')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
            tab === 'frames'
              ? 'bg-emerald-deep text-white shadow-sm'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          প্রোফাইল ফ্রেম ({toBanglaDigits(rewardsState.unlockedFrames.length)}/{toBanglaDigits(SHOP_FRAMES.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('titles')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
            tab === 'titles'
              ? 'bg-emerald-deep text-white shadow-sm'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Crown className="h-3.5 w-3.5" />
          বিশেষ টাইটেল ({toBanglaDigits(rewardsState.unlockedTitles.length)}/{toBanglaDigits(SHOP_TITLES.length)})
        </button>
      </div>

      {/* Frames Grid */}
      {tab === 'frames' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SHOP_FRAMES.map((frame) => {
            const isUnlocked = frame.cost === 0 || rewardsState.unlockedFrames.includes(frame.id);
            const isEquipped = rewardsState.equippedFrame === frame.id;
            const canAfford = availableXp >= frame.cost;
            const isBusy = busyId === `frame:${frame.id}`;

            return (
              <div
                key={frame.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                  isEquipped
                    ? 'border-2 border-emerald-brand bg-emerald-tint/45'
                    : isUnlocked
                      ? 'border-ok-line bg-emerald-tint/20'
                      : 'border-line bg-canvas/65'
                }`}
              >
                <div className="flex items-start gap-3">
                  <FramedAvatar
                    uid={uid}
                    displayName={displayName}
                    avatarUrl={avatarUrl}
                    frameId={frame.id}
                    sizeClass="h-12 w-12"
                    textClass="text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <h4 className="text-sm font-extrabold text-ink truncate">{frame.name}</h4>
                      {isUnlocked && frame.cost > 0 && (
                        <span className="shrink-0 rounded-md bg-emerald-tint px-1.5 py-0.5 text-[10px] font-bold text-emerald-deep border border-ok-line">
                          কেনা আছে
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-ink-muted leading-snug">
                      {frame.desc}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/70">
                  <span className="text-xs font-extrabold tabular-nums text-warn">
                    {frame.cost === 0 ? 'ফ্রি' : `${toBanglaDigits(frame.cost)} XP`}
                  </span>

                  <button
                    type="button"
                    disabled={isBusy || isEquipped}
                    aria-disabled={!isUnlocked && !canAfford}
                    onClick={() => void handleUnlockAndEquipFrame(frame.id, frame.cost, isUnlocked)}
                    className={`inline-flex h-8.5 items-center gap-1 rounded-xl px-3 text-xs font-bold transition ${
                      isEquipped
                        ? 'bg-emerald-deep text-white cursor-default'
                        : isUnlocked
                          ? 'bg-emerald-tint text-emerald-deep border border-ok-line hover:bg-emerald-deep hover:text-white cursor-pointer'
                          : canAfford
                            ? 'bg-emerald-deep text-white hover:brightness-110 cursor-pointer'
                            : 'bg-surface-subtle text-ink-soft border border-line hover:border-brass-line cursor-pointer'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isEquipped ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        সক্রিয়
                      </>
                    ) : isUnlocked ? (
                      'ব্যবহার করুন'
                    ) : canAfford ? (
                      'আনলক করুন'
                    ) : (
                      <>
                        <Lock className="h-3 w-3" />
                        {toBanglaDigits(frame.cost)} XP
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Titles Grid */}
      {tab === 'titles' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SHOP_TITLES.map((title) => {
            const isUnlocked = rewardsState.unlockedTitles.includes(title.id);
            const isEquipped = rewardsState.equippedTitle === title.id;
            const canAfford = availableXp >= title.cost;
            const isBusy = busyId === `title:${title.id}`;

            return (
              <div
                key={title.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                  isEquipped
                    ? 'border-2 border-emerald-brand bg-emerald-tint/45'
                    : isUnlocked
                      ? 'border-ok-line bg-emerald-tint/20'
                      : 'border-line bg-canvas/65'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <TitleBadge titleId={title.id} />
                    {isUnlocked ? (
                      <span className="shrink-0 rounded-md bg-emerald-tint px-1.5 py-0.5 text-[10px] font-bold text-emerald-deep border border-ok-line">
                        কেনা আছে
                      </span>
                    ) : (
                      <Award className="h-4 w-4 text-brass shrink-0" />
                    )}
                  </div>
                  <p className="text-[11.5px] text-ink-muted leading-snug">{title.desc}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/70">
                  <span className="text-xs font-extrabold tabular-nums text-warn">
                    {toBanglaDigits(title.cost)} XP
                  </span>

                  <button
                    type="button"
                    disabled={isBusy}
                    aria-disabled={!isUnlocked && !canAfford}
                    onClick={() => void handleUnlockOrToggleTitle(title.id, title.cost, isUnlocked)}
                    className={`inline-flex h-8.5 items-center gap-1 rounded-xl px-3 text-xs font-bold transition ${
                      isEquipped
                        ? 'bg-emerald-deep text-white hover:brightness-110 cursor-pointer'
                        : isUnlocked
                          ? 'bg-emerald-tint text-emerald-deep border border-ok-line hover:bg-emerald-deep hover:text-white cursor-pointer'
                          : canAfford
                            ? 'bg-emerald-deep text-white hover:brightness-110 cursor-pointer'
                            : 'bg-surface-subtle text-ink-soft border border-line hover:border-brass-line cursor-pointer'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isEquipped ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        সক্রিয় (সরান)
                      </>
                    ) : isUnlocked ? (
                      'ব্যবহার করুন'
                    ) : canAfford ? (
                      'আনলক করুন'
                    ) : (
                      <>
                        <Lock className="h-3 w-3" />
                        {toBanglaDigits(title.cost)} XP
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
