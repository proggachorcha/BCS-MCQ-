import React, { useMemo, useState } from 'react';
import { Award, Flame, Lock, Shield, Snowflake, Sparkles, Trophy } from 'lucide-react';
import { getBangladeshDateKey, toBanglaDigits } from '../lib/bangladesh';

const FREEZE_STORAGE_KEY = 'prg_streak_freeze_v1';

interface FreezeState {
  available: number;
  usedDays: string[];
  lastGrantedMilestone: number;
}

function loadFreezeState(): FreezeState {
  try {
    const raw = localStorage.getItem(FREEZE_STORAGE_KEY);
    if (!raw) return { available: 1, usedDays: [], lastGrantedMilestone: 0 };
    const p = JSON.parse(raw) as Partial<FreezeState>;
    return {
      available: typeof p.available === 'number' ? Math.max(0, Math.min(5, p.available)) : 1,
      usedDays: Array.isArray(p.usedDays) ? p.usedDays.filter((d): d is string => typeof d === 'string').slice(-30) : [],
      lastGrantedMilestone: typeof p.lastGrantedMilestone === 'number' ? p.lastGrantedMilestone : 0,
    };
  } catch {
    return { available: 1, usedDays: [], lastGrantedMilestone: 0 };
  }
}

function saveFreezeState(state: FreezeState): void {
  try {
    localStorage.setItem(FREEZE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

interface SecretBadge {
  id: string;
  title: string;
  desc: string;
  unlocked: boolean;
  tone: string;
  Icon: React.FC<{ className?: string }>;
}

export interface StreakFreezeBadgesCardProps {
  streak: number;
  bestStreak: number;
  sessionsCount: number;
  onToast?: (msg: string) => void;
}

export const StreakFreezeBadgesCard: React.FC<StreakFreezeBadgesCardProps> = ({
  streak,
  bestStreak,
  sessionsCount,
  onToast,
}) => {
  const [freeze, setFreeze] = useState<FreezeState>(() => loadFreezeState());
  const todayKey = getBangladeshDateKey();
  const usedToday = freeze.usedDays.includes(todayKey);

  // Auto-grant 1 bonus freeze card at 7-day / 14-day / 30-day milestones
  const effectiveMilestone =
    bestStreak >= 30 ? 30 : bestStreak >= 14 ? 14 : bestStreak >= 7 ? 7 : 0;

  const availableFreezes =
    effectiveMilestone > freeze.lastGrantedMilestone
      ? Math.min(5, freeze.available + 1)
      : freeze.available;

  const handleClaimMilestoneFreeze = () => {
    if (effectiveMilestone <= freeze.lastGrantedMilestone) return;
    const next: FreezeState = {
      available: Math.min(5, freeze.available + 1),
      usedDays: freeze.usedDays,
      lastGrantedMilestone: effectiveMilestone,
    };
    setFreeze(next);
    saveFreezeState(next);
    onToast?.(`${toBanglaDigits(effectiveMilestone)} দিনের স্ট্রিক বোনাস হিসেবে ১টি ফ্রিজ কার্ড পেয়েছেন!`);
  };

  const handleUseFreezeToday = () => {
    if (usedToday) return;
    if (availableFreezes <= 0) {
      onToast?.('আপনার কাছে কোনো স্ট্রিক ফ্রিজ কার্ড বাকি নেই।');
      return;
    }
    const next: FreezeState = {
      available: Math.max(0, availableFreezes - 1),
      usedDays: [...freeze.usedDays, todayKey].slice(-30),
      lastGrantedMilestone: Math.max(freeze.lastGrantedMilestone, effectiveMilestone),
    };
    setFreeze(next);
    saveFreezeState(next);
    onToast?.('আজকের জন্য স্ট্রিক ফ্রিজ চালু হয়েছে! আপনার স্ট্রিক সুরক্ষিত।');
  };

  const secretBadges = useMemo<SecretBadge[]>(
    () => [
      {
        id: 'secret-7',
        title: 'সাপ্তাহিক অগ্নিশিখা',
        desc: 'টানা ৭ দিন পড়াশোনা সম্পন্ন করুন',
        unlocked: bestStreak >= 7,
        tone: 'text-amber-700 bg-amber-100 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700/50',
        Icon: Flame,
      },
      {
        id: 'secret-14',
        title: 'পাক্ষিক অধ্যবসায়',
        desc: 'টানা ১৪ দিন ধারাবাহিক অনুশীলন',
        unlocked: bestStreak >= 14,
        tone: 'text-emerald-deep bg-emerald-tint border-ok-line',
        Icon: Shield,
      },
      {
        id: 'secret-30',
        title: 'মাসিক কিংবদন্তি',
        desc: 'টানা ৩০ দিনের অসাধারণ স্ট্রিক',
        unlocked: bestStreak >= 30,
        tone: 'text-yellow-800 bg-yellow-100 border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-700/50',
        Icon: Trophy,
      },
      {
        id: 'secret-sessions',
        title: 'নিয়মিত সাধক',
        desc: 'মোট ২৫টি অনুশীলন বা পরীক্ষা সম্পন্ন',
        unlocked: sessionsCount >= 25,
        tone: 'text-sky-800 bg-sky-100 border-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:border-sky-700/50',
        Icon: Award,
      },
    ],
    [bestStreak, sessionsCount],
  );

  const unlockedCount = secretBadges.filter((b) => b.unlocked).length;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
      {/* Header + Streak Freeze Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 border border-sky-200 dark:bg-sky-900/35 dark:text-sky-300 dark:border-sky-700/50">
            <Snowflake className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-ink truncate">
              সিক্রেট ব্যাজ ও স্ট্রিক ফ্রিজ
            </h3>
            <p className="text-xs text-ink-muted tabular-nums">
              আনলক: {toBanglaDigits(unlockedCount)}/{toBanglaDigits(secretBadges.length)} · বর্তমান স্ট্রিক {toBanglaDigits(streak)} দিন
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveMilestone > freeze.lastGrantedMilestone && (
            <button
              type="button"
              onClick={handleClaimMilestoneFreeze}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-warn-line bg-warn-bg px-3 text-xs font-bold text-warn hover:brightness-95 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              +১ ফ্রিজ কার্ড নিন
            </button>
          )}
          <button
            type="button"
            disabled={usedToday || availableFreezes <= 0}
            onClick={handleUseFreezeToday}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
              usedToday
                ? 'border-sky-300 bg-sky-100 text-sky-800 dark:bg-sky-900/35 dark:text-sky-200'
                : availableFreezes > 0
                  ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:bg-sky-900/25 dark:text-sky-200 cursor-pointer'
                  : 'border-line bg-canvas text-ink-soft opacity-60'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5" />
            {usedToday
              ? 'আজ ফ্রিজ চালু ✓'
              : `ফ্রিজ কার্ড (${toBanglaDigits(availableFreezes)})`}
          </button>
        </div>
      </div>

      {/* Secret Badges Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {secretBadges.map((b) => {
          const Icon = b.Icon;
          return (
            <div
              key={b.id}
              className={`rounded-xl border p-3.5 space-y-1.5 ${
                b.unlocked
                  ? b.tone
                  : 'border-dashed border-line-strong bg-canvas/50 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface/75">
                  {b.unlocked ? (
                    <Icon className="h-4 w-4" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-ink-soft" />
                  )}
                </span>
                <span className="text-[10.5px] font-bold">
                  {b.unlocked ? 'অর্জিত ✓' : 'গোপন'}
                </span>
              </div>
              <p className="text-xs font-extrabold leading-tight">
                {b.unlocked ? b.title : 'সিক্রেট ব্যাজ'}
              </p>
              <p className="text-[11px] opacity-85 leading-snug">{b.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
