import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  FileCheck2,
  Layers,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  buildBcs200MockExam,
  buildCustomSectionExam,
  getBcsBucketCoverage,
} from '../lib/bcsFeatures';
import type { Question } from '../types';

export interface BcsSimulatorLaunchConfig {
  questions: Question[];
  mode: 'practice' | 'exam';
  minutes: number;
  neg: number;
  title: string;
}

interface BcsSimulatorModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  onStartExam: (config: BcsSimulatorLaunchConfig) => void;
  onOpenOmr?: () => void;
  onToast?: (msg: string) => void;
}

type SimulatorTab = 'bcs200' | 'custom';

const DEFAULT_CUSTOM_QUOTAS: Record<string, number> = {
  bangla: 15,
  english: 15,
  bd: 15,
  intl: 10,
  math_mental: 15,
  science_ict: 15,
  geo_ethics: 15,
};

const QUICK_PRESETS: Array<{
  id: string;
  label: string;
  quotas: Record<string, number>;
}> = [
  {
    id: 'half100',
    label: '১০০ নম্বর প্রিলি (অর্ধেক)',
    quotas: {
      bangla: 18,
      english: 18,
      bd: 15,
      intl: 10,
      math_mental: 15,
      science_ict: 14,
      geo_ethics: 10,
    },
  },
  {
    id: 'lang_math',
    label: 'ভাষা ও গণিত (৬০)',
    quotas: {
      bangla: 20,
      english: 20,
      bd: 0,
      intl: 0,
      math_mental: 20,
      science_ict: 0,
      geo_ethics: 0,
    },
  },
  {
    id: 'gk_sci',
    label: 'জিকে, বিজ্ঞান ও ভূগোল (৬০)',
    quotas: {
      bangla: 0,
      english: 0,
      bd: 20,
      intl: 15,
      math_mental: 0,
      science_ict: 15,
      geo_ethics: 10,
    },
  },
  {
    id: 'sprint50',
    label: 'সকল বিষয় ৫০',
    quotas: {
      bangla: 8,
      english: 8,
      bd: 8,
      intl: 6,
      math_mental: 7,
      science_ict: 7,
      geo_ethics: 6,
    },
  },
];

export const BcsSimulatorModal: React.FC<BcsSimulatorModalProps> = ({
  open,
  onClose,
  questions,
  onStartExam,
  onOpenOmr,
  onToast,
}) => {
  useBackHandler(open, onClose, 'bcs-simulator');

  const [tab, setTab] = useState<SimulatorTab>('bcs200');
  const [simMode, setSimMode] = useState<'exam' | 'practice'>('exam');
  const [simDuration, setSimDuration] = useState<number>(120);
  const [simNeg, setSimNeg] = useState<number>(0.5);
  const [orderMode, setOrderMode] = useState<'grouped' | 'shuffled'>('grouped');

  // Custom builder state
  const [quotas, setQuotas] = useState<Record<string, number>>(DEFAULT_CUSTOM_QUOTAS);
  const [otherQuota, setOtherQuota] = useState<number>(0);
  const [customMode, setCustomMode] = useState<'exam' | 'practice'>('exam');
  const [customMinutes, setCustomMinutes] = useState<number>(100);
  const [customNeg, setCustomNeg] = useState<number>(0.5);

  const coverage = useMemo(() => getBcsBucketCoverage(questions), [questions]);

  const totalBankCount = questions.length;
  const max200Total = Math.min(200, totalBankCount);

  const customSelectionStats = useMemo(() => {
    let totalRequested = 0;
    let totalPossible = 0;
    for (const bucket of coverage.buckets) {
      const req = Math.max(0, Number(quotas[bucket.id]) || 0);
      totalRequested += req;
      totalPossible += Math.min(req, bucket.availableCount);
    }
    const clampedOther = Math.min(otherQuota, coverage.otherCount);
    totalRequested += otherQuota;
    totalPossible += clampedOther;
    return { totalRequested, totalPossible };
  }, [coverage, quotas, otherQuota]);

  if (!open) return null;

  const updateBucketQuota = (id: string, nextVal: number, maxAvail: number) => {
    const clamped = Math.max(0, Math.min(maxAvail, Math.round(nextVal)));
    setQuotas((prev) => {
      const updated = { ...prev, [id]: clamped };
      const sum =
        Object.values(updated).reduce((a, b) => a + (Number(b) || 0), 0) + otherQuota;
      setCustomMinutes(Math.max(5, sum));
      return updated;
    });
  };

  const applyPreset = (presetQuotas: Record<string, number>) => {
    const next: Record<string, number> = {};
    let total = 0;
    for (const b of coverage.buckets) {
      const wanted = Math.min(presetQuotas[b.id] ?? 0, b.availableCount);
      next[b.id] = wanted;
      total += wanted;
    }
    setQuotas(next);
    setOtherQuota(0);
    setCustomMinutes(Math.max(10, total));
  };

  const resetQuotas = () => {
    const cleared: Record<string, number> = {};
    for (const b of coverage.buckets) cleared[b.id] = 0;
    setQuotas(cleared);
    setOtherQuota(0);
    setCustomMinutes(15);
  };

  const handleLaunch200 = () => {
    if (!questions.length) {
      onToast?.('মক টেস্ট শুরু করার জন্য প্রশ্নব্যাংক লোড হতে দিন।');
      return;
    }
    const built = buildBcs200MockExam(questions, { orderMode });
    if (!built.questions.length) return;
    onClose();
    onStartExam({
      questions: built.questions,
      mode: simMode,
      minutes: simDuration,
      neg: simMode === 'exam' ? simNeg : 0,
      title: '২০০ নম্বরের বিসিএস প্রিলি মক',
    });
  };

  const handleLaunchCustom = () => {
    const built = buildCustomSectionExam(questions, quotas, {
      includeOtherCount: otherQuota,
      orderMode,
    });
    if (!built.questions.length) {
      onToast?.('অন্তত ১টি বিষয়ে প্রশ্ন সংখ্যা নির্বাচন করুন।');
      return;
    }
    onClose();
    onStartExam({
      questions: built.questions,
      mode: customMode,
      minutes: customMinutes,
      neg: customMode === 'exam' ? customNeg : 0,
      title: `কাস্টম বিষয়-বণ্টন সেট (${toBanglaDigits(built.questions.length)} প্রশ্ন)`,
    });
  };

  return createPortal(
    <div
      className="modal-sheet-backdrop z-[75] bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="বিসিএস প্রিলি সিমুলেটর ও কাস্টম বিল্ডার"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet-panel surface-card flex max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-40px)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl">
        <div className="modal-sheet-handle shrink-0" />

        {/* Header */}
        <div className="hero-surface shrink-0 px-4 py-4 sm:px-6 text-white space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#f0d07a]">
                <Award className="h-3.5 w-3.5 shrink-0" />
                <span>পিএসসি সিলেবাসভিত্তিক পূর্ণাঙ্গ অনুশীলন</span>
              </p>
              <h3 className="mt-0.5 text-lg sm:text-xl font-extrabold leading-tight">
                বিসিএস প্রিলি সিমুলেটর ও কাস্টম বিল্ডার
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 transition-colors cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/25 p-1">
            <button
              type="button"
              onClick={() => setTab('bcs200')}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer ${
                tab === 'bcs200'
                  ? 'bg-[#f0d07a] text-[#11221c] shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              ২০০ মার্ক প্রিলি সিমুলেটর
            </button>
            <button
              type="button"
              onClick={() => setTab('custom')}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer ${
                tab === 'custom'
                  ? 'bg-[#f0d07a] text-[#11221c] shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              কাস্টম বিষয়-বণ্টন ({toBanglaDigits(customSelectionStats.totalPossible)})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
          {tab === 'bcs200' ? (
            <>
              <div className="rounded-2xl border border-brass-line bg-brass-tint/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">
                    অফিশিয়াল বিসিএস নম্বর বণ্টন অনুযায়ী সেট তৈরি হবে
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-muted tabular-nums">
                    প্রস্তুত প্রশ্ন: {toBanglaDigits(max200Total)}টি · সময়: {toBanglaDigits(simDuration)} মিনিট · নেগেটিভ: -{toBanglaDigits(simNeg)}
                  </p>
                </div>
                {onOpenOmr && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOmr();
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-brass-line bg-surface px-3 text-[11.5px] font-bold text-ink hover:border-emerald-brand transition-colors cursor-pointer"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-brand" />
                    OMR শিটে দিন
                  </button>
                )}
              </div>

              {/* 7-Subject Breakdown Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-ink-muted">
                  <span>৭টি বিষয়ের নম্বর ও ব্যাংকের প্রাপ্যতা</span>
                  <span className="tabular-nums">মোট লক্ষ্য: ২০০</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {coverage.buckets.map((b) => {
                    const readyCount = Math.min(b.target, b.availableCount);
                    const pct = Math.min(100, Math.round((readyCount / b.target) * 100));
                    return (
                      <div
                        key={b.id}
                        className="rounded-xl border border-line bg-canvas/55 px-3 py-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ink truncate">{b.label}</span>
                          <span className="shrink-0 text-[11.5px] font-extrabold text-emerald-deep dark:text-[#7de0b7] tabular-nums">
                            {toBanglaDigits(readyCount)}/{toBanglaDigits(b.target)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                          <div
                            className={`h-full rounded-full transition-all ${
                              pct >= 100 ? 'bg-emerald-brand' : 'bg-brass'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[10.5px] text-ink-soft tabular-nums">
                          প্রশ্নব্যাংকে আছে {toBanglaDigits(b.availableCount)}টি
                          {b.availableCount < b.target &&
                            ' (বাকি অংশ অন্যান্য বিষয় থেকে পূরণ হবে)'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mode, Timer, Neg, Ordering */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-line pt-3">
                <div className="space-y-1.5">
                  <label className="block text-[11.5px] font-bold text-ink-muted">
                    পরীক্ষার মোড
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-canvas p-1">
                    <button
                      type="button"
                      onClick={() => setSimMode('exam')}
                      className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        simMode === 'exam'
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Timer className="h-3.5 w-3.5" />
                      মডেল টেস্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimMode('practice')}
                      className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        simMode === 'practice'
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <BookOpenCheck className="h-3.5 w-3.5" />
                      অনুশীলন
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11.5px] font-bold text-ink-muted">
                    প্রশ্নের ক্রম
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-canvas p-1">
                    <button
                      type="button"
                      onClick={() => setOrderMode('grouped')}
                      className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        orderMode === 'grouped'
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      বিষয়ক্রম
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderMode('shuffled')}
                      className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        orderMode === 'shuffled'
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      সব মিশ্রিত
                    </button>
                  </div>
                </div>
              </div>

              {simMode === 'exam' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-[11.5px] font-bold text-ink-muted">
                      সময়সীমা (মিনিট)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[90, 120, 150].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSimDuration(m)}
                          className={`h-9 flex-1 rounded-xl border text-xs font-bold tabular-nums cursor-pointer ${
                            simDuration === m
                              ? 'border-emerald-deep bg-emerald-deep text-white'
                              : 'border-line bg-canvas text-ink-muted hover:text-ink'
                          }`}
                        >
                          {toBanglaDigits(m)} মি.
                        </button>
                      ))}
                      <input
                        type="number"
                        min={10}
                        max={240}
                        value={simDuration}
                        onChange={(e) =>
                          setSimDuration(Math.max(10, Math.min(240, Number(e.target.value) || 120)))
                        }
                        aria-label="নিজস্ব সময় (মিনিট)"
                        className="h-9 w-16 rounded-xl border border-line bg-surface px-2 text-center text-xs font-bold tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11.5px] font-bold text-ink-muted">
                      নেগেটিভ মার্ক (প্রতি ভুলে)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { v: 0.5, label: '-০.৫০ (স্ট্যান্ডার্ড)' },
                        { v: 0.25, label: '-০.২৫' },
                        { v: 0, label: 'নেই (০)' },
                      ].map((opt) => (
                        <button
                          key={opt.v}
                          type="button"
                          onClick={() => setSimNeg(opt.v)}
                          className={`h-9 rounded-xl border px-2 text-[11px] font-bold cursor-pointer ${
                            simNeg === opt.v
                              ? 'border-emerald-deep bg-emerald-deep text-white'
                              : 'border-line bg-canvas text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Custom Exam Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-ink-muted">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-brand" />
                    <span>দ্রুত প্রিসেট</span>
                  </p>
                  <button
                    type="button"
                    onClick={resetQuotas}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-soft hover:text-bad cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    সব শূন্য করুন
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.quotas)}
                      className="rounded-xl border border-line bg-canvas/70 px-3 py-1.5 text-[11.5px] font-bold text-ink hover:border-emerald-brand/60 hover:bg-emerald-tint/40 transition-colors cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 7-Subject Quota Stepper Rows */}
              <div className="space-y-2">
                {coverage.buckets.map((b) => {
                  const val = Math.min(b.availableCount, Math.max(0, Number(quotas[b.id]) || 0));
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas/45 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-[13px] font-bold text-ink truncate">
                          {b.label}
                        </p>
                        <p className="text-[10.5px] text-ink-soft tabular-nums">
                          প্রশ্ন আছে: {toBanglaDigits(b.availableCount)}টি · অফিশিয়াল লক্ষ্য: {toBanglaDigits(b.target)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateBucketQuota(b.id, val - 5, b.availableCount)}
                          disabled={val <= 0}
                          aria-label={`${b.label} ৫টি কমান`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={b.availableCount}
                          value={val}
                          onChange={(e) =>
                            updateBucketQuota(b.id, Number(e.target.value) || 0, b.availableCount)
                          }
                          aria-label={`${b.label} প্রশ্ন সংখ্যা`}
                          className="h-8 w-14 rounded-lg border border-line bg-surface text-center text-xs font-extrabold tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateBucketQuota(b.id, val + 5, b.availableCount)}
                          disabled={val >= b.availableCount}
                          aria-label={`${b.label} ৫টি বাড়ান`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {coverage.otherCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas/45 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-[13px] font-bold text-ink truncate">
                        অন্যান্য বিষয়
                      </p>
                      <p className="text-[10.5px] text-ink-soft tabular-nums">
                        প্রশ্ন আছে: {toBanglaDigits(coverage.otherCount)}টি
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOtherQuota((v) => Math.max(0, v - 5))}
                        disabled={otherQuota <= 0}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={coverage.otherCount}
                        value={otherQuota}
                        onChange={(e) =>
                          setOtherQuota(
                            Math.max(0, Math.min(coverage.otherCount, Number(e.target.value) || 0)),
                          )
                        }
                        className="h-8 w-14 rounded-lg border border-line bg-surface text-center text-xs font-extrabold tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setOtherQuota((v) => Math.min(coverage.otherCount, v + 5))}
                        disabled={otherQuota >= coverage.otherCount}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Custom Mode, Order & Timing */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-line pt-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-ink-muted">মোড</label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-canvas p-1">
                    <button
                      type="button"
                      onClick={() => setCustomMode('exam')}
                      className={`h-8 rounded-lg text-[11.5px] font-bold cursor-pointer ${
                        customMode === 'exam' ? 'bg-emerald-deep text-white' : 'text-ink-muted'
                      }`}
                    >
                      মডেল টেস্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomMode('practice')}
                      className={`h-8 rounded-lg text-[11.5px] font-bold cursor-pointer ${
                        customMode === 'practice' ? 'bg-emerald-deep text-white' : 'text-ink-muted'
                      }`}
                    >
                      অনুশীলন
                    </button>
                  </div>
                </div>

                {customMode === 'exam' ? (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-ink-muted">
                        সময়সীমা (মিনিট)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={240}
                        value={customMinutes}
                        onChange={(e) =>
                          setCustomMinutes(Math.max(5, Math.min(240, Number(e.target.value) || 30)))
                        }
                        className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-xs font-bold tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-ink-muted">
                        নেগেটিভ মার্ক
                      </label>
                      <select
                        value={customNeg}
                        onChange={(e) => setCustomNeg(Number(e.target.value))}
                        className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-xs font-bold tabular-nums text-ink focus:border-emerald-brand focus:outline-none"
                      >
                        <option value={0.5}>-০.৫০ (স্ট্যান্ডার্ড)</option>
                        <option value={0.25}>-০.২৫</option>
                        <option value={0}>নেই (০)</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2 flex items-end">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-brand">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>প্রতি প্রশ্নের সাথে তাৎক্ষণিক উত্তর ও ব্যাখ্যা দেখাবে</span>
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-2.5">
          {tab === 'bcs200' ? (
            <>
              <p className="text-xs font-semibold text-ink-muted tabular-nums">
                মোট {toBanglaDigits(max200Total)} প্রশ্ন ·{' '}
                {simMode === 'exam' ? `${toBanglaDigits(simDuration)} মি.` : 'সময়সীমা নেই'}
              </p>
              <button
                type="button"
                onClick={handleLaunch200}
                disabled={max200Total === 0}
                className="btn-primary h-11 px-5 text-xs sm:text-sm font-extrabold disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>২০০ মার্ক সিমুলেটর শুরু করুন</span>
              </button>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold text-ink-muted tabular-nums">
                মোট নির্বাচিত: <strong className="text-ink">{toBanglaDigits(customSelectionStats.totalPossible)}টি</strong> প্রশ্ন
              </p>
              <button
                type="button"
                onClick={handleLaunchCustom}
                disabled={customSelectionStats.totalPossible === 0}
                className="btn-primary h-11 px-5 text-xs sm:text-sm font-extrabold disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>কাস্টম পরীক্ষা শুরু ({toBanglaDigits(customSelectionStats.totalPossible)})</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
