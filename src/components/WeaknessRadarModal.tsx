import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Play,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatScoreBn, toBanglaDigits } from '../lib/bangladesh';
import {
  computeWeaknessReadiness,
  getBoostQuestionsForSubject,
  type ReadinessTier,
} from '../lib/weaknessAnalytics';
import type { SyllabusSubject } from '../lib/bcsFeatures';
import type { HistoryEntry, Question } from '../types';

export interface WeaknessRadarModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  history: HistoryEntry[];
  mistakeIds: string[];
  syllabusDone: Record<string, boolean>;
  onStartBoostPractice: (picked: Question[], title: string) => void;
  onOpenSyllabus?: () => void;
  onToast: (msg: string) => void;
}

const TIER_META: Record<
  ReadinessTier,
  { label: string; textCls: string; barCls: string }
> = {
  strong: {
    label: 'শক্তিশালী',
    textCls: 'text-ok',
    barCls: 'bg-ok',
  },
  moderate: {
    label: 'মাঝারি',
    textCls: 'text-warn',
    barCls: 'bg-amber-500',
  },
  weak: {
    label: 'দুর্বল — অগ্রাধিকার',
    textCls: 'text-bad',
    barCls: 'bg-bad',
  },
  nodata: {
    label: 'অপর্যাপ্ত ডেটা',
    textCls: 'text-ink-soft',
    barCls: 'bg-line-strong',
  },
};

export const WeaknessRadarModal: React.FC<WeaknessRadarModalProps> = ({
  open,
  onClose,
  questions,
  history,
  mistakeIds,
  syllabusDone,
  onStartBoostPractice,
  onOpenSyllabus,
  onToast,
}) => {
  const report = useMemo(
    () =>
      computeWeaknessReadiness({
        questions,
        history,
        mistakeIds,
        syllabusDone,
      }),
    [questions, history, mistakeIds, syllabusDone],
  );

  useEffect(() => {
    if (!open) return;
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const launchBoost = (subjectId: SyllabusSubject['id'], subjectName: string) => {
    const picked = getBoostQuestionsForSubject(questions, subjectId, mistakeIds, 10);
    if (!picked.length) {
      onToast('এই বিষয়ে অনুশীলনের জন্য প্রশ্নব্যাংকে প্রশ্ন নেই।');
      return;
    }
    onStartBoostPractice(picked, `কুইক বুস্ট: ${subjectName}`);
    onClose();
  };

  const overallTierLabel =
    report.overallScore >= 75
      ? 'পরীক্ষার জন্য ভালো প্রস্তুতি'
      : report.overallScore >= 50
        ? 'প্রস্তুতি এগিয়ে চলেছে'
        : report.totalAttempted === 0
          ? 'প্রস্তুতি শুরু করুন'
          : 'দুর্বল বিষয়ে জোর দেওয়া প্রয়োজন';

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex h-[100dvh] w-full flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="স্মার্ট সাবজেক্ট উইকনেস ও রেডিনেস স্কোর"
    >
      <header className="hero-surface shrink-0 border-b border-white/15 px-3 py-3 sm:px-6 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/14 border border-white/20 text-[#f0d07a]">
              <Activity className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                স্মার্ট উইকনেস ও রেডিনেস স্কোর
              </h2>
              <p className="text-[11.5px] text-white/80 truncate">
                ৭টি BCS বিষয়ের নির্ভুলতা, সিলেবাস কাভারেজ ও নেগেটিভ মার্ক বিশ্লেষণ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/12 px-3 text-xs font-bold text-white hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">বন্ধ</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-5">
          {/* Top Overall Readiness Summary */}
          <section className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-emerald-brand/30 bg-emerald-tint/60 text-emerald-deep dark:text-[#7de0b7]">
                  <span className="text-3xl font-extrabold tabular-nums leading-none">
                    {toBanglaDigits(report.overallScore)}
                  </span>
                  <span className="text-[10.5px] font-semibold opacity-80 mt-0.5">/১০০</span>
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-ink-muted">সামগ্রিক BCS রেডিনেস স্কোর</p>
                  <h3 className="text-lg sm:text-xl font-extrabold text-ink leading-snug">
                    {overallTierLabel}
                  </h3>
                  <p className="text-xs text-ink-muted tabular-nums">
                    মোট উত্তর: {toBanglaDigits(report.totalAttempted)}টি · গড় নির্ভুলতা: {toBanglaDigits(report.accuracyPct)}% · নেগেটিভ ক্ষতি: −{formatScoreBn(report.totalNegLoss)}
                  </p>
                </div>
              </div>

              {report.recommendedSubject && (
                <button
                  type="button"
                  onClick={() =>
                    launchBoost(report.recommendedSubject!.id, report.recommendedSubject!.shortTitle)
                  }
                  className="btn-primary h-11 px-5 text-xs sm:text-sm font-bold shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  দুর্বল টপিকে ১০ প্রশ্নের বুস্ট
                </button>
              )}
            </div>

            {/* Transparent 4-part score formula breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-line">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">নির্ভুলতা (৪৫)</span>
                  <span className="font-bold text-ink tabular-nums">{toBanglaDigits(report.accuracyScore)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-brand"
                    style={{ width: `${Math.round((report.accuracyScore / 45) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">সিলেবাস (২৫)</span>
                  <span className="font-bold text-ink tabular-nums">{toBanglaDigits(report.syllabusScore)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brass"
                    style={{ width: `${Math.round((report.syllabusScore / 25) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">অনুশীলন (১৫)</span>
                  <span className="font-bold text-ink tabular-nums">{toBanglaDigits(report.volumeScore)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-deep"
                    style={{ width: `${Math.round((report.volumeScore / 15) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">ভুল নিয়ন্ত্রণ (১৫)</span>
                  <span className="font-bold text-ink tabular-nums">{toBanglaDigits(report.controlScore)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-ok"
                    style={{ width: `${Math.round((report.controlScore / 15) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Weak vs Strong Highlights */}
          {(report.weakestSubjects.length > 0 || report.strongestSubjects.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-bad shrink-0" />
                  <h3 className="text-sm font-bold text-ink">সবচেয়ে দুর্বল বিষয়</h3>
                </div>
                {report.weakestSubjects.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    এখনো পর্যাপ্ত পরীক্ষার ডেটা নেই। কয়েকটি কুইজ দিলে এখানে দুর্বল বিষয় দেখাবে।
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {report.weakestSubjects.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink truncate">{s.shortTitle}</p>
                          <p className="text-[11.5px] text-ink-muted tabular-nums">
                            সঠিক {toBanglaDigits(s.accuracy)}% · ভুল {toBanglaDigits(s.mistakeCount)}টি · BCS নম্বর {toBanglaDigits(s.bcsMarks)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => launchBoost(s.id, s.shortTitle)}
                          className="btn-secondary h-8 px-3 text-xs font-bold shrink-0"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          বুস্ট
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Award className="h-4.5 w-4.5 text-ok shrink-0" />
                  <h3 className="text-sm font-bold text-ink">সবচেয়ে শক্তিশালী বিষয়</h3>
                </div>
                {report.strongestSubjects.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    অন্তত ৩টি প্রশ্ন অনুশীলন করা বিষয়গুলো এখানে নির্ভুলতার ভিত্তিতে সাজানো হবে।
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {report.strongestSubjects.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink truncate">{s.shortTitle}</p>
                          <p className="text-[11.5px] text-ink-muted tabular-nums">
                            {toBanglaDigits(s.attempted)} প্রশ্ন অনুশীলিত · সিলেবাস {toBanglaDigits(s.syllabusPct)}%
                          </p>
                        </div>
                        <span className="text-sm font-extrabold text-ok tabular-nums shrink-0">
                          {toBanglaDigits(s.accuracy)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Full 7-Subject BCS Breakdown */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4.5 w-4.5 text-emerald-brand shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-ink">
                  বিষয়ভিত্তিক প্রস্তুতি ও দুর্বলতা বিশ্লেষণ
                </h3>
              </div>
              {onOpenSyllabus && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSyllabus();
                  }}
                  className="text-xs font-bold text-emerald-brand hover:underline cursor-pointer"
                >
                  সিলেবাস ট্র্যাকার খুলুন
                </button>
              )}
            </div>

            <div className="divide-y divide-line">
              {report.subjects.map((row) => {
                const meta = TIER_META[row.tier];
                return (
                  <div key={row.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{row.title}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink-muted tabular-nums mt-0.5">
                          <span>BCS নম্বর: {toBanglaDigits(row.bcsMarks)}</span>
                          <span aria-hidden="true">·</span>
                          <span>অনুশীলন: {toBanglaDigits(row.attempted)}টি</span>
                          <span aria-hidden="true">·</span>
                          <span>সিলেবাস: {toBanglaDigits(row.syllabusDone)}/{toBanglaDigits(row.syllabusTotal)}</span>
                          {row.estNegLoss > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-warn">ক্ষতি −{formatScoreBn(row.estNegLoss)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`inline-flex items-center gap-1 text-xs font-bold ${meta.textCls}`}>
                          {row.tier === 'strong' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : row.tier === 'weak' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <Target className="h-3.5 w-3.5" />
                          )}
                          {meta.label}
                        </span>
                        <span className="text-sm font-extrabold text-ink tabular-nums w-11 text-right">
                          {row.attempted > 0 ? `${toBanglaDigits(row.accuracy)}%` : '—'}
                        </span>
                        <button
                          type="button"
                          disabled={row.bankCount === 0}
                          onClick={() => launchBoost(row.id, row.shortTitle)}
                          className="btn-secondary h-8 px-3 text-xs font-bold disabled:opacity-40"
                        >
                          বুস্ট
                        </button>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${meta.barCls}`}
                        style={{
                          width: `${row.attempted > 0 ? Math.max(6, row.accuracy) : Math.max(3, row.syllabusPct)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
};
