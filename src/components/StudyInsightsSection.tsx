import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, TrendingDown } from 'lucide-react';
import type { HistoryEntry } from '../types';
import { formatScoreBn, getBangladeshDateKey, toBanglaDigits } from '../lib/bangladesh';

interface StudyInsightsSectionProps {
  history: HistoryEntry[];
  onGoExam?: () => void;
}

interface DayCell {
  key: string;
  label: string;
  questions: number;
  sessions: number;
  isFuture?: boolean;
  isToday?: boolean;
}

interface SubjectPenaltyRow {
  subject: string;
  correct: number;
  wrong: number;
  total: number;
  accuracy: number;
  estNegativeLoss: number;
}

const BN_MONTHS_SHORT = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

function formatBnDateFromKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const [, month, day] = parts;
  const monthName = BN_MONTHS_SHORT[(month - 1 + 12) % 12] || '';
  return `${toBanglaDigits(day)} ${monthName}`;
}

export const StudyInsightsSection: React.FC<StudyInsightsSectionProps> = ({
  history,
  onGoExam,
}) => {
  const [selectedDay, setSelectedDay] = useState<DayCell | null>(null);

  const heatmapData = useMemo(() => {
    const byDay = new Map<string, { questions: number; sessions: number }>();
    for (const entry of history) {
      if (!entry || typeof entry.d !== 'number') continue;
      const key = getBangladeshDateKey(entry.d);
      const prev = byDay.get(key) || { questions: 0, sessions: 0 };
      prev.questions += Math.max(0, Number(entry.total) || 0);
      prev.sessions += 1;
      byDay.set(key, prev);
    }

    const todayKey = getBangladeshDateKey(Date.now());
    const nowMs = Date.now();
    const totalDays = 91; // 13 complete weeks
    const cells: DayCell[] = [];
    let activeDays = 0;
    let totalQuestions = 0;
    let maxDaily = 0;

    for (let offset = totalDays - 1; offset >= 0; offset--) {
      const ms = nowMs - offset * 24 * 60 * 60 * 1000;
      const key = getBangladeshDateKey(ms);
      const rec = byDay.get(key) || { questions: 0, sessions: 0 };
      if (rec.questions > 0) activeDays += 1;
      totalQuestions += rec.questions;
      if (rec.questions > maxDaily) maxDaily = rec.questions;
      cells.push({
        key,
        label: formatBnDateFromKey(key),
        questions: rec.questions,
        sessions: rec.sessions,
        isToday: key === todayKey,
      });
    }

    // Group into 13 columns of 7 rows for clean GitHub-style horizontal grid
    const weeks: DayCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }

    return { weeks, activeDays, totalQuestions, maxDaily };
  }, [history]);

  const negativeRadar = useMemo(() => {
    let totalWrong = 0;
    let totalSkipped = 0;
    let totalAttempted = 0;
    let totalNegLoss = 0;

    const subjectMap = new Map<string, { correct: number; wrong: number; total: number; estLoss: number }>();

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
          const prev = subjectMap.get(subName) || { correct: 0, wrong: 0, total: 0, estLoss: 0 };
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

  const getCellTone = (count: number): string => {
    if (count <= 0) return 'bg-surface-subtle/90 border-line/70';
    if (count < 15) return 'bg-emerald-brand/28 border-emerald-brand/35';
    if (count < 35) return 'bg-emerald-brand/55 border-emerald-brand/60';
    if (count < 60) return 'bg-emerald-brand/82 border-emerald-brand';
    return 'bg-emerald-deep border-emerald-deep';
  };

  const maxLoss = Math.max(
    0.5,
    ...negativeRadar.topRiskSubjects.map((r) => r.estNegativeLoss),
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 90-Day Study Heatmap */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <CalendarDays className="h-4.5 w-4.5 text-emerald-brand shrink-0" />
              <span>৯০ দিনের পড়াশোনার হিটম্যাপ</span>
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              কোনো ঘরে ট্যাপ করলে ওই দিনের অনুশীলন সংখ্যা দেখাবে
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0 pt-1 text-[10px] text-ink-soft">
            <span>কম</span>
            <span className="h-2.5 w-2.5 rounded-[3px] bg-surface-subtle border border-line/70" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-brand/35" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-brand/65" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-deep" />
            <span>বেশি</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1 no-scrollbar">
          <div className="inline-flex gap-1.5 min-w-max">
            {heatmapData.weeks.map((week, wIdx) => (
              <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                {week.map((cell) => {
                  const isSelected = selectedDay?.key === cell.key;
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => setSelectedDay(cell)}
                      onMouseEnter={() => setSelectedDay(cell)}
                      title={`${cell.label}: ${toBanglaDigits(cell.questions)}টি প্রশ্ন`}
                      aria-label={`${cell.label}: ${cell.questions}টি প্রশ্ন`}
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-[4px] border transition-transform cursor-pointer ${getCellTone(
                        cell.questions,
                      )} ${cell.isToday ? 'ring-1 ring-brass ring-offset-1 ring-offset-surface' : ''} ${
                        isSelected ? 'scale-110' : ''
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Selected day readout */}
        <div className="rounded-xl border border-line bg-canvas/65 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          {selectedDay ? (
            <>
              <span className="font-semibold text-ink">
                {selectedDay.label} {selectedDay.isToday ? '(আজ)' : ''}
              </span>
              <span className="font-bold text-emerald-deep dark:text-[#7de0b7]">
                {selectedDay.questions > 0
                  ? `${toBanglaDigits(selectedDay.questions)}টি প্রশ্ন · ${toBanglaDigits(selectedDay.sessions)}টি সেশন`
                  : 'এই দিনে কোনো অনুশীলন নেই'}
              </span>
            </>
          ) : (
            <>
              <span className="text-ink-muted">
                সক্রিয় দিন: <strong className="text-ink">{toBanglaDigits(heatmapData.activeDays)}</strong>
              </span>
              <span className="text-ink-muted">
                মোট: <strong className="text-ink">{toBanglaDigits(heatmapData.totalQuestions)}</strong> প্রশ্ন
              </span>
              <span className="text-ink-muted">
                সর্বোচ্চ: <strong className="text-emerald-deep dark:text-[#7de0b7]">{toBanglaDigits(heatmapData.maxDaily)}</strong>/দিন
              </span>
            </>
          )}
        </div>
      </section>

      {/* Negative Mark & Weakness Radar */}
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
            <span className="rounded-lg border border-warn-line bg-warn-bg px-2.5 py-1 text-xs font-bold text-warn tabular-nums shrink-0">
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
                className="btn-secondary h-8 px-3.5 text-xs mx-auto"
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
                  className="rounded-xl border border-line/80 bg-canvas/55 px-3.5 py-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink truncate flex items-center gap-1.5">
                      {isHighRisk && <AlertTriangle className="h-3.5 w-3.5 text-warn shrink-0" />}
                      <span className="truncate">{row.subject}</span>
                    </span>
                    <span className="font-bold text-warn tabular-nums shrink-0">
                      −{formatScoreBn(row.estNegativeLoss)} · সঠিক {toBanglaDigits(row.accuracy)}%
                    </span>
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
