import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Play,
  Share2,
  TrendingDown,
} from 'lucide-react';
import type { HistoryEntry } from '../types';
import type { UserStats } from '../lib/gamification';
import { formatScoreBn, toBanglaDigits } from '../lib/bangladesh';

export interface StudyInsightsSummary {
  readinessPct: number;
  activeDays90: number;
}

interface StudyInsightsSectionProps {
  history: HistoryEntry[];
  stats?: UserStats;
  syllabusPct?: number;
  userRank?: number | null;
  onGoExam?: () => void;
  onStartSubjectPractice?: (subject: string) => void;
  onOpenMilestonePoster?: (summary: StudyInsightsSummary) => void;
}

interface SubjectPenaltyRow {
  subject: string;
  correct: number;
  wrong: number;
  total: number;
  accuracy: number;
  estNegativeLoss: number;
}

interface HeatmapCell {
  key: string;
  dateLabel: string;
  sessions: number;
  questions: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

const HEATMAP_DAYS = 91; // Exact 13 weeks (7 rows x 13 columns)

function localDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeBcsReadiness(params: {
  accuracy: number;
  syllabusPct: number;
  streak: number;
  attemptedTotal: number;
}): number {
  const accPart = Math.min(1, Math.max(0, params.accuracy / 85)) * 40;
  const sylPart = Math.min(1, Math.max(0, params.syllabusPct / 100)) * 25;
  const streakPart = Math.min(1, Math.max(0, params.streak / 14)) * 20;
  const volPart = Math.min(1, Math.max(0, params.attemptedTotal / 300)) * 15;
  return Math.round(accPart + sylPart + streakPart + volPart);
}

export const StudyInsightsSection: React.FC<StudyInsightsSectionProps> = ({
  history,
  stats,
  syllabusPct = 0,
  userRank = null,
  onGoExam,
  onStartSubjectPractice,
  onOpenMilestonePoster,
}) => {
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  const heatmap = useMemo(() => {
    const byDay = new Map<string, { sessions: number; questions: number }>();
    for (const entry of history) {
      if (!entry.d || !Number.isFinite(entry.d)) continue;
      const k = localDayKey(entry.d);
      const prev = byDay.get(k) || { sessions: 0, questions: 0 };
      prev.sessions += 1;
      prev.questions += Math.max(0, Number(entry.total) || 0);
      byDay.set(k, prev);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayKey = localDayKey(today.getTime());

    const cells: HeatmapCell[] = [];
    let activeDays = 0;
    let totalQuestions90 = 0;
    let maxDayQuestions = 1;

    for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset--) {
      const dt = new Date(today.getTime() - offset * 86400000);
      const key = localDayKey(dt.getTime());
      const found = byDay.get(key);
      const qCount = found?.questions || 0;
      if (qCount > maxDayQuestions) maxDayQuestions = qCount;
      if (found) {
        activeDays += 1;
        totalQuestions90 += qCount;
      }
      cells.push({
        key,
        dateLabel: dt.toLocaleDateString('bn-BD', {
          month: 'short',
          day: 'numeric',
        }),
        sessions: found?.sessions || 0,
        questions: qCount,
        level: 0,
        isToday: key === todayKey,
      });
    }

    // Assign 5 calm intensity buckets relative to learner's own peak
    for (const cell of cells) {
      if (cell.sessions === 0) {
        cell.level = 0;
      } else {
        const ratio = cell.questions / maxDayQuestions;
        cell.level =
          ratio >= 0.78 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
      }
    }

    // Group into 13 columns of 7 days
    const weeks: HeatmapCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }

    return { weeks, activeDays, totalQuestions90 };
  }, [history]);

  const readinessPct = useMemo(() => {
    const acc = stats?.accuracy ?? 0;
    const streak = stats?.streak ?? 0;
    const attempted = stats?.attemptedTotal ?? 0;
    return computeBcsReadiness({
      accuracy: acc,
      syllabusPct,
      streak,
      attemptedTotal: attempted,
    });
  }, [stats, syllabusPct]);

  const readinessLabel =
    readinessPct >= 80
      ? 'চমৎকার প্রস্তুতি'
      : readinessPct >= 55
        ? 'ভালো অগ্রগতি'
        : readinessPct >= 25
          ? 'ধারাবাহিকতা বাড়ান'
          : 'প্রস্তুতি শুরু করুন';

  const negativeRadar = useMemo(() => {
    let totalWrong = 0;
    let totalSkipped = 0;
    let totalAttempted = 0;
    let totalNegLoss = 0;

    const subjectMap = new Map<
      string,
      { correct: number; wrong: number; total: number; estLoss: number }
    >();

    for (const entry of history) {
      const w = Math.max(0, Number(entry.w) || 0);
      const s = Math.max(0, Number(entry.s) || 0);
      const c = Math.max(0, Number(entry.c) || 0);
      const neg = Math.max(0, Number(entry.neg) || 0);
      totalWrong += w;
      totalSkipped += s;
      totalAttempted += c + w;
      totalNegLoss += w * neg;

      if (entry.cm && typeof entry.cm === 'object') {
        for (const [subName, pair] of Object.entries(entry.cm)) {
          if (!Array.isArray(pair) || pair.length < 2) continue;
          const sc = Math.max(0, Number(pair[0]) || 0);
          const st = Math.max(0, Number(pair[1]) || 0);
          const sw = Math.max(0, st - sc);
          const prev = subjectMap.get(subName) || {
            correct: 0,
            wrong: 0,
            total: 0,
            estLoss: 0,
          };
          prev.correct += sc;
          prev.wrong += sw;
          prev.total += st;
          prev.estLoss += sw * neg;
          subjectMap.set(subName, prev);
        }
      }
    }

    const rows: SubjectPenaltyRow[] = Array.from(subjectMap.entries())
      .map(([subject, d]) => ({
        subject,
        correct: d.correct,
        wrong: d.wrong,
        total: d.total,
        accuracy: d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0,
        estNegativeLoss: d.estLoss,
      }))
      .filter((r) => r.total >= 2)
      .sort((a, b) => b.estNegativeLoss - a.estNegativeLoss || a.accuracy - b.accuracy);

    const wrongRate = totalAttempted > 0 ? Math.round((totalWrong / totalAttempted) * 100) : 0;

    return {
      totalWrong,
      totalSkipped,
      totalNegLoss,
      wrongRate,
      topRiskSubjects: rows.slice(0, 4),
    };
  }, [history]);

  const maxLoss = Math.max(
    0.5,
    ...negativeRadar.topRiskSubjects.map((r) => r.estNegativeLoss),
  );

  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (readinessPct / 100) * ringCirc;

  const cellClass = (level: HeatmapCell['level']) => {
    switch (level) {
      case 4:
        return 'bg-brass border-brass-line';
      case 3:
        return 'bg-emerald-deep border-emerald-deep/70';
      case 2:
        return 'bg-emerald-brand/75 border-emerald-brand/40';
      case 1:
        return 'bg-emerald-brand/30 border-emerald-brand/20';
      default:
        return 'bg-surface-subtle/85 border-line/70';
    }
  };

  return (
    <div className="space-y-5">
      {/* Royal BCS Readiness Meter + 90-Day Study Calendar Heatmap */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {/* Animated Readiness Ring */}
            <div className="relative h-24 w-24 shrink-0">
              <svg
                viewBox="0 0 100 100"
                className="h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="readinessGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--color-emerald-brand)" />
                    <stop offset="60%" stopColor="var(--color-brass)" />
                    <stop offset="100%" stopColor="#f3d47d" />
                  </linearGradient>
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--color-surface-subtle)"
                  strokeWidth="9"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#readinessGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="readiness-ring-arc"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold text-ink tabular-nums leading-none">
                  {toBanglaDigits(readinessPct)}%
                </span>
                <span className="text-[10px] font-semibold text-ink-soft mt-0.5">
                  প্রস্তুতি
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="text-base font-bold text-ink leading-snug">
                BCS প্রস্তুতি মিটার · {readinessLabel}
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                সঠিকতা {toBanglaDigits(stats?.accuracy ?? 0)}% · সিলেবাস{' '}
                {toBanglaDigits(syllabusPct)}% · স্ট্রিক{' '}
                {toBanglaDigits(stats?.streak ?? 0)} দিন
                {userRank ? ` · র‍্যাঙ্ক #${toBanglaDigits(userRank)}` : ''}
              </p>
              <p className="text-[11px] text-ink-soft tabular-nums">
                গত ৯০ দিনে সক্রিয়: {toBanglaDigits(heatmap.activeDays)} দিন · সমাধান:{' '}
                {toBanglaDigits(heatmap.totalQuestions90)}টি প্রশ্ন
              </p>
            </div>
          </div>

          {onOpenMilestonePoster && (
            <button
              type="button"
              onClick={() =>
                onOpenMilestonePoster({
                  readinessPct,
                  activeDays90: heatmap.activeDays,
                })
              }
              className="btn-brass h-10 px-4 text-xs shrink-0 whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" />
              মাইলস্টোন পোস্টার
            </button>
          )}
        </div>

        {/* 13-Week GitHub-Style Study Heatmap */}
        <div className="pt-4 border-t border-line/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-ink flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-brand" />
              <span>৯০ দিনের পড়ার ধারাবাহিকতা</span>
            </h4>
            <div className="flex items-center gap-1 text-[10.5px] text-ink-soft">
              <span>কম</span>
              {([0, 1, 2, 3, 4] as const).map((lv) => (
                <span
                  key={lv}
                  className={`h-2.5 w-2.5 rounded-[3px] border ${cellClass(lv)}`}
                  aria-hidden="true"
                />
              ))}
              <span>বেশি</span>
            </div>
          </div>

          <div className="overflow-x-auto no-scrollbar pb-1">
            <div className="inline-flex gap-1.5 min-w-max">
              {heatmap.weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  {week.map((cell) => {
                    const isSelected = selectedCell?.key === cell.key;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        onClick={() => setSelectedCell(cell)}
                        onMouseEnter={() => setSelectedCell(cell)}
                        title={`${cell.dateLabel}: ${toBanglaDigits(cell.questions)}টি প্রশ্ন (${toBanglaDigits(cell.sessions)}টি সেশন)`}
                        aria-label={`${cell.dateLabel}: ${toBanglaDigits(cell.questions)}টি প্রশ্ন`}
                        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-[4px] border transition-transform duration-150 hover:scale-125 cursor-pointer ${cellClass(cell.level)} ${
                          cell.isToday || isSelected
                            ? 'ring-2 ring-brass ring-offset-1 ring-offset-surface'
                            : ''
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-ink-soft tabular-nums">
            {selectedCell
              ? `${selectedCell.dateLabel}: ${toBanglaDigits(selectedCell.questions)}টি প্রশ্ন · ${toBanglaDigits(selectedCell.sessions)}টি অনুশীলন সেশন`
              : 'যেকোনো ঘরে ট্যাপ বা হোভার করে সেদিনের পড়ার হিসাব দেখুন।'}
          </p>
        </div>
      </section>

      {/* Negative Mark Radar */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <TrendingDown className="h-4.5 w-4.5 text-warn shrink-0" />
              <span>নেগেটিভ মার্ক রাডার</span>
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              অনুমান ও ভুল উত্তরের কারণে কোন বিষয়ে সবচেয়ে বেশি নম্বর কাটা যাচ্ছে
            </p>
          </div>
          {negativeRadar.totalNegLoss > 0 && (
            <span className="text-sm font-extrabold text-warn tabular-nums shrink-0">
              −{formatScoreBn(negativeRadar.totalNegLoss)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl border border-line bg-canvas/60 px-2 py-2.5">
            <p className="text-base font-bold text-bad tabular-nums leading-none">
              {toBanglaDigits(negativeRadar.totalWrong)}
            </p>
            <p className="text-[11px] text-ink-muted mt-1">মোট ভুল</p>
          </div>
          <div className="rounded-xl border border-line bg-canvas/60 px-2 py-2.5">
            <p className="text-base font-bold text-ink tabular-nums leading-none">
              {toBanglaDigits(negativeRadar.totalSkipped)}
            </p>
            <p className="text-[11px] text-ink-muted mt-1">স্কিপড</p>
          </div>
          <div className="rounded-xl border border-line bg-canvas/60 px-2 py-2.5">
            <p className="text-base font-bold text-warn tabular-nums leading-none">
              {toBanglaDigits(negativeRadar.wrongRate)}%
            </p>
            <p className="text-[11px] text-ink-muted mt-1">ভুলের হার</p>
          </div>
        </div>

        {negativeRadar.topRiskSubjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-canvas/50 p-5 text-center space-y-2">
            <p className="text-xs text-ink-muted">
              পর্যাপ্ত পরীক্ষার তথ্য নেই। নেগেটিভ মার্কসহ মডেল টেস্ট দিলে এখানে ঝুঁকিপূর্ণ বিষয়গুলো ধরা পড়বে।
            </p>
            {onGoExam && (
              <button
                type="button"
                onClick={onGoExam}
                className="btn-secondary h-9 px-3.5 text-xs mx-auto"
              >
                মডেল টেস্ট দিন
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {negativeRadar.topRiskSubjects.map((row) => {
              const barPct = Math.max(8, Math.round((row.estNegativeLoss / maxLoss) * 100));
              const isHighRisk = row.accuracy < 55;
              return (
                <div
                  key={row.subject}
                  className="rounded-xl border border-line/80 bg-canvas/55 px-3.5 py-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink truncate flex items-center gap-1.5 min-w-0">
                      {isHighRisk && <AlertTriangle className="h-3.5 w-3.5 text-warn shrink-0" />}
                      <span className="truncate">{row.subject}</span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-warn tabular-nums">
                        −{formatScoreBn(row.estNegativeLoss)} · {toBanglaDigits(row.accuracy)}%
                      </span>
                      {onStartSubjectPractice && (
                        <button
                          type="button"
                          onClick={() => onStartSubjectPractice(row.subject)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-brand/30 bg-emerald-tint/70 px-2 text-[11px] font-bold text-emerald-deep hover:bg-emerald-brand hover:text-white transition-colors cursor-pointer dark:text-[#7de0b7]"
                          title={`${row.subject} অনুশীলন করুন`}
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          অনুশীলন
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isHighRisk ? 'bg-bad' : 'bg-warn'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
