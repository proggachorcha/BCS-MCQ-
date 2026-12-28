import React, { useMemo } from 'react';
import { AlertTriangle, Play, TrendingDown } from 'lucide-react';
import type { HistoryEntry } from '../types';
import { formatScoreBn, toBanglaDigits } from '../lib/bangladesh';

interface StudyInsightsSectionProps {
  history: HistoryEntry[];
  onGoExam?: () => void;
  onStartSubjectPractice?: (subject: string) => void;
}

interface SubjectPenaltyRow {
  subject: string;
  correct: number;
  wrong: number;
  total: number;
  accuracy: number;
  estNegativeLoss: number;
}

export const StudyInsightsSection: React.FC<StudyInsightsSectionProps> = ({
  history,
  onGoExam,
  onStartSubjectPractice,
}) => {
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

  return (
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
  );
};
