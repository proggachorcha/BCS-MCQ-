import React, { useMemo, useState } from 'react';
import { Calendar, Check, Flame, Pencil, Target, X } from 'lucide-react';
import { getBangladeshDateKey, toBanglaDigits } from '../lib/bangladesh';

const STORAGE_KEY = 'prg_exam_countdown_v1';

interface ExamCountdownConfig {
  examName: string;
  targetDate: string; // YYYY-MM-DD
  targetTotalQuestions: number;
}

function getDefaultTargetDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 90);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadConfig(defaultTotal: number): ExamCountdownConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        examName: 'পরবর্তী BCS প্রিলিমিনারি',
        targetDate: getDefaultTargetDate(),
        targetTotalQuestions: Math.max(500, defaultTotal),
      };
    }
    const parsed = JSON.parse(raw) as Partial<ExamCountdownConfig>;
    return {
      examName: typeof parsed.examName === 'string' && parsed.examName.trim()
        ? parsed.examName.trim()
        : 'পরবর্তী BCS প্রিলিমিনারি',
      targetDate: typeof parsed.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.targetDate)
        ? parsed.targetDate
        : getDefaultTargetDate(),
      targetTotalQuestions: typeof parsed.targetTotalQuestions === 'number' && parsed.targetTotalQuestions >= 50
        ? Math.round(parsed.targetTotalQuestions)
        : Math.max(500, defaultTotal),
    };
  } catch {
    return {
      examName: 'পরবর্তী BCS প্রিলিমিনারি',
      targetDate: getDefaultTargetDate(),
      targetTotalQuestions: Math.max(500, defaultTotal),
    };
  }
}

function saveConfig(cfg: ExamCountdownConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage failures
  }
}

function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export interface ExamCountdownCardProps {
  totalQuestions: number;
  attemptedTotal: number;
  todayQuestionCount: number;
  syllabusCoverage?: { completed: number; total: number; pct: number };
  onOpenSyllabus?: () => void;
  onStartPractice?: () => void;
  compact?: boolean;
}

export const ExamCountdownCard: React.FC<ExamCountdownCardProps> = ({
  totalQuestions,
  attemptedTotal,
  todayQuestionCount,
  syllabusCoverage,
  onOpenSyllabus,
  onStartPractice,
  compact = false,
}) => {
  const [config, setConfig] = useState<ExamCountdownConfig>(() =>
    loadConfig(totalQuestions > 0 ? totalQuestions : 1000),
  );
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(config.examName);
  const [draftDate, setDraftDate] = useState(config.targetDate);
  const [draftTargetQ, setDraftTargetQ] = useState(String(config.targetTotalQuestions));

  const todayKey = getBangladeshDateKey();

  const metrics = useMemo(() => {
    const daysLeft = daysBetween(todayKey, config.targetDate);
    const goalTotal = Math.max(config.targetTotalQuestions, 50);
    const remainingQ = Math.max(0, goalTotal - attemptedTotal);
    const effectiveDays = Math.max(1, daysLeft);
    const dailyNeeded = remainingQ > 0 ? Math.ceil(remainingQ / effectiveDays) : 0;
    const progressPct = Math.min(100, Math.round((attemptedTotal / goalTotal) * 100));
    const syllabusPct = syllabusCoverage?.pct ?? 0;
    const syllabusRemaining = syllabusCoverage
      ? Math.max(0, syllabusCoverage.total - syllabusCoverage.completed)
      : 0;
    const topicsPerWeek = syllabusRemaining > 0 && daysLeft > 0
      ? Math.max(1, Math.ceil((syllabusRemaining / daysLeft) * 7))
      : 0;
    const todayPct = dailyNeeded > 0
      ? Math.min(100, Math.round((todayQuestionCount / dailyNeeded) * 100))
      : 100;

    return {
      daysLeft,
      goalTotal,
      remainingQ,
      dailyNeeded,
      progressPct,
      syllabusPct,
      syllabusRemaining,
      topicsPerWeek,
      todayPct,
    };
  }, [todayKey, config, attemptedTotal, syllabusCoverage, todayQuestionCount]);

  const handleOpenEdit = () => {
    setDraftName(config.examName);
    setDraftDate(config.targetDate);
    setDraftTargetQ(String(config.targetTotalQuestions));
    setEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedQ = Math.max(50, Math.min(20000, parseInt(draftTargetQ, 10) || 1000));
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(draftDate)
      ? draftDate
      : getDefaultTargetDate();
    const next: ExamCountdownConfig = {
      examName: draftName.trim() || 'পরবর্তী BCS প্রিলিমিনারি',
      targetDate: cleanDate,
      targetTotalQuestions: parsedQ,
    };
    setConfig(next);
    saveConfig(next);
    setEditing(false);
  };

  const formattedDate = useMemo(() => {
    try {
      const [y, m, d] = config.targetDate.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('bn-BD', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return config.targetDate;
    }
  }, [config.targetDate]);

  return (
    <section
      className={`surface-card rounded-2xl border border-ok-line/60 bg-gradient-to-br from-emerald-tint/35 via-surface to-surface ${
        compact ? 'p-4' : 'p-4 sm:p-5'
      } space-y-3.5`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a] shadow-xs">
            <Calendar className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-emerald-brand uppercase tracking-wide">
              এক্সাম কাউন্টডাউন ও স্টাডি ড্যাশবোর্ড
            </p>
            <h3 className="text-sm sm:text-base font-bold text-ink truncate">
              {config.examName}
            </h3>
            <p className="text-[11.5px] text-ink-muted">
              টার্গেট তারিখ: {formattedDate}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : handleOpenEdit())}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-ink hover:border-line-strong cursor-pointer"
          title="টার্গেট পরিবর্তন করুন"
        >
          {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{editing ? 'বাতিল' : 'এডিট'}</span>
        </button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="rounded-xl border border-line bg-canvas/80 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-ink-muted">পরীক্ষার নাম</span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={60}
                placeholder="যেমন: ৪৭তম BCS প্রিলি"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-ink-muted">টার্গেট তারিখ</span>
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-ink-muted">মোট লক্ষ্য (প্রশ্ন)</span>
              <input
                type="number"
                min={50}
                max={20000}
                value={draftTargetQ}
                onChange={(e) => setDraftTargetQ(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink tabular-nums outline-none focus:border-emerald-brand"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-secondary h-8 px-3 text-xs"
            >
              বাতিল
            </button>
            <button type="submit" className="btn-primary h-8 px-3.5 text-xs">
              <Check className="h-3.5 w-3.5" />
              সংরক্ষণ করুন
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-ok-line bg-emerald-tint/60 p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-deep tabular-nums leading-none">
                {metrics.daysLeft > 0
                  ? toBanglaDigits(metrics.daysLeft)
                  : metrics.daysLeft === 0
                    ? 'আজ!'
                    : 'শেষ'}
              </p>
              <p className="text-[11px] font-semibold text-ink-muted mt-1">
                {metrics.daysLeft > 0 ? 'দিন বাকি' : metrics.daysLeft === 0 ? 'পরীক্ষার দিন' : 'নতুন তারিখ দিন'}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-canvas/70 p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-ink tabular-nums leading-none">
                {toBanglaDigits(metrics.dailyNeeded)}
              </p>
              <p className="text-[11px] font-semibold text-ink-muted mt-1">
                দৈনিক লক্ষ্য (প্রশ্ন)
              </p>
            </div>

            <div className="rounded-xl border border-line bg-canvas/70 p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-brass tabular-nums leading-none">
                {toBanglaDigits(metrics.syllabusPct)}%
              </p>
              <p className="text-[11px] font-semibold text-ink-muted mt-1">
                সিলেবাস সম্পন্ন
              </p>
            </div>

            <div className="rounded-xl border border-line bg-canvas/70 p-3 text-center">
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-brand tabular-nums leading-none">
                {toBanglaDigits(todayQuestionCount)}/{toBanglaDigits(Math.max(1, metrics.dailyNeeded))}
              </p>
              <p className="text-[11px] font-semibold text-ink-muted mt-1">
                আজকের অগ্রগতি
              </p>
            </div>
          </div>

          {/* Daily pace bar & smart suggestion */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
                <Target className="h-3.5 w-3.5 text-emerald-brand" />
                লক্ষ্য: {toBanglaDigits(attemptedTotal)} / {toBanglaDigits(metrics.goalTotal)} প্রশ্ন ({toBanglaDigits(metrics.progressPct)}%)
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-deep tabular-nums">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                আজ {toBanglaDigits(metrics.todayPct)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-line/70">
              <div
                className="h-full rounded-full bg-emerald-brand transition-all duration-300"
                style={{ width: `${Math.max(3, metrics.progressPct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-ink-muted">
              <span>
                {metrics.remainingQ === 0
                  ? 'অভিনন্দন! আপনার নির্ধারিত প্রশ্ন লক্ষ্য পূরণ হয়েছে।'
                  : metrics.daysLeft > 0
                    ? `প্রতিদিন ${toBanglaDigits(metrics.dailyNeeded)}টি প্রশ্ন${
                        metrics.topicsPerWeek > 0
                          ? ` ও সপ্তাহে ~${toBanglaDigits(metrics.topicsPerWeek)}টি টপিক`
                          : ''
                      } পড়লে সিলেবাস সময়মতো শেষ হবে।`
                    : 'নতুন পরীক্ষার তারিখ সেট করে আবার প্ল্যান তৈরি করুন।'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenSyllabus && (
                  <button
                    type="button"
                    onClick={onOpenSyllabus}
                    className="font-bold text-emerald-brand hover:underline cursor-pointer"
                  >
                    সিলেবাস দেখুন
                  </button>
                )}
                {onStartPractice && (
                  <button
                    type="button"
                    onClick={onStartPractice}
                    className="font-bold text-emerald-deep hover:underline cursor-pointer"
                  >
                    এখনই অনুশীলন ›
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
