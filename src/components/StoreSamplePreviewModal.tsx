import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  FileText,
  Film,
  Lock,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import { OPTION_LETTERS } from '../lib/constants';
import { splitOpts } from '../lib/parser';
import {
  getStoreProductTotalLessons,
  isValidHttpsUrl,
  type StoreProduct,
} from '../lib/storeApi';
import type { Question } from '../types';
import { MathText } from './MathText';

interface StoreSamplePreviewModalProps {
  product: StoreProduct;
  allProducts: StoreProduct[];
  questions?: Question[];
  unlocked: boolean;
  storeEnabled: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onBuy: () => void;
  onOpenUnlocked: () => void;
}

function formatBdt(amount: number): string {
  if (amount <= 0) return 'ফ্রি';
  return `৳${toBanglaDigits(amount)}`;
}

function pickTopicQuestions(product: StoreProduct, questions: Question[]): Question[] {
  if (!questions.length) return [];
  const topicWords = `${product.topic} ${product.title}`
    .toLowerCase()
    .split(/[\s,·|/\-()]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  const scored: { q: Question; score: number }[] = [];
  for (const q of questions) {
    const catLower = (q.cat || '').toLowerCase();
    const qLower = (q.q || '').toLowerCase();
    let score = 0;
    for (const w of topicWords) {
      if (catLower.includes(w)) score += 4;
      if (qLower.includes(w)) score += 1;
    }
    if (q.exp && q.exp.trim().length > 12) score += 2;
    if (score > 0) scored.push({ q, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, 5).map((s) => s.q);
  if (picked.length >= 4) return picked;

  const pickedIds = new Set(picked.map((x) => x.id));
  const fallback = questions
    .filter((q) => !pickedIds.has(q.id) && q.exp && q.exp.trim().length > 10)
    .slice(0, 5 - picked.length);
  return [...picked, ...fallback];
}

export const StoreSamplePreviewModal: React.FC<StoreSamplePreviewModalProps> = ({
  product,
  allProducts,
  questions = [],
  unlocked,
  storeEnabled,
  isAdmin,
  onClose,
  onBuy,
  onOpenUnlocked,
}) => {
  useBackHandler(true, onClose, 'store-sample-preview');
  const [page, setPage] = useState<1 | 2>(1);
  const [pickedSampleAnswers, setPickedSampleAnswers] = useState<Record<string, number>>({});

  const isCombo = product.type === 'combo_pass';
  const isCourse = product.type === 'animation_bundle';
  const hasExternalPreview = Boolean(
    product.previewUrl && isValidHttpsUrl(product.previewUrl),
  );

  const includedOtherProducts = useMemo(
    () =>
      allProducts.filter(
        (p) => p.id !== product.id && p.type !== 'combo_pass' && p.status === 'published',
      ),
    [allProducts, product.id],
  );

  const comboTotalIndividualPrice = useMemo(
    () => includedOtherProducts.reduce((sum, p) => sum + Math.max(0, p.priceBdt || 0), 0),
    [includedOtherProducts],
  );

  const sampleQuestions = useMemo(
    () => pickTopicQuestions(product, questions),
    [product, questions],
  );

  const curriculum = product.curriculum || [];
  const totalLessons = getStoreProductTotalLessons(product);

  return createPortal(
    <div
      className="fixed inset-0 z-[126] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`ফ্রি ২ পৃষ্ঠার প্রিভিউ — ${product.title}`}
    >
      <div
        className="surface-card flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="hero-surface flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 text-white shrink-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f0d07a]">
              <BookOpen className="h-3.5 w-3.5" />
              ফ্রি প্রিভিউ (পৃষ্ঠা {toBanglaDigits(page)}/২)
            </span>
            <h3 className="mt-0.5 text-sm sm:text-base font-extrabold truncate">
              {product.title}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-black/25 p-0.5 border border-white/15">
              <button
                type="button"
                onClick={() => setPage(1)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  page === 1 ? 'bg-[#f0d07a] text-[#11221c]' : 'text-white/80 hover:text-white'
                }`}
              >
                পৃষ্ঠা ১
              </button>
              <button
                type="button"
                onClick={() => setPage(2)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  page === 2 ? 'bg-[#f0d07a] text-[#11221c]' : 'text-white/80 hover:text-white'
                }`}
              >
                পৃষ্ঠা ২
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Editorial A4-like Sheet Viewport */}
        <div className="flex-1 overflow-y-auto bg-canvas/85 p-3 sm:p-5">
          <div className="mx-auto max-w-xl rounded-2xl border border-brass-line/50 bg-surface p-5 sm:p-7 shadow-md space-y-5">
            {/* Sheet Running Header */}
            <div className="flex items-center justify-between border-b border-line pb-3 text-[10.5px] font-bold text-ink-soft">
              <span className="text-emerald-brand">প্রজ্ঞাচর্চা ডিজিটাল প্রিভিউ</span>
              <span className="tabular-nums">পৃষ্ঠা {toBanglaDigits(page)} / ২</span>
            </div>

            {page === 1 ? (
              /* PAGE 1: Cover Sheet & Table of Contents */
              <div className="space-y-5">
                <div className="hero-surface relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white">
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-[#f0d07a]/25" />
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#f0d07a]/35 bg-black/25 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#f0d07a]">
                    {isCombo ? (
                      <>
                        <Crown className="h-3 w-3" /> অল-ইন-ওয়ান কমবো পাস
                      </>
                    ) : isCourse ? (
                      <>
                        <Film className="h-3 w-3" /> ইন্টারেক্টিভ কোর্স প্যাক
                      </>
                    ) : (
                      <>
                        <FileText className="h-3 w-3" /> প্রিমিয়াম PDF নোট
                      </>
                    )}
                  </span>
                  <h4 className="mt-3 text-lg sm:text-xl font-extrabold leading-snug">
                    {product.title}
                  </h4>
                  <p className="mt-1.5 text-xs text-white/80">
                    বিষয়: <strong className="text-[#f0d07a]">{product.topic}</strong>
                    {' · '}
                    {isCombo
                      ? `${toBanglaDigits(includedOtherProducts.length)}টি প্রিমিয়াম প্যাক ও PDF`
                      : isCourse
                        ? `${toBanglaDigits(totalLessons)}টি লেসন`
                        : product.pageCount > 0
                          ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
                          : 'A4 পূর্ণাঙ্গ গাইড'}
                  </p>
                </div>

                {product.description && (
                  <div className="space-y-1.5">
                    <h5 className="text-xs font-extrabold text-ink">সারসংক্ষেপ</h5>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-ink-muted whitespace-pre-wrap">
                      {product.description}
                    </p>
                  </div>
                )}

                {product.highlights.length > 0 && (
                  <div className="rounded-2xl border border-line bg-canvas/50 p-4 space-y-2.5">
                    <h5 className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-brand" />
                      সূচিপত্র ও মূল বৈশিষ্ট্য
                    </h5>
                    <ul className="space-y-2">
                      {product.highlights.map((hl, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-ink-muted leading-snug"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {isCourse && curriculum.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-xs font-extrabold text-ink">
                      অধ্যায় ও লেসন তালিকা ({toBanglaDigits(curriculum.length)}টি)
                    </h5>
                    <div className="rounded-xl border border-line divide-y divide-line/70">
                      {curriculum.slice(0, 8).map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-ink truncate">
                            {toBanglaDigits(idx + 1)}. {item.title}
                          </span>
                          {item.duration && (
                            <span className="shrink-0 text-[11px] text-ink-soft tabular-nums">
                              {item.duration}
                            </span>
                          )}
                        </div>
                      ))}
                      {curriculum.length > 8 && (
                        <div className="px-3 py-2 text-[11px] font-bold text-emerald-brand">
                          + আরও {toBanglaDigits(curriculum.length - 8)}টি লেসন...
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isCombo && includedOtherProducts.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-xs font-extrabold text-ink">
                      এই কমবো পাসে যা যা সাথে সাথে আনলক হবে ({toBanglaDigits(includedOtherProducts.length)}টি)
                    </h5>
                    <div className="rounded-xl border border-line divide-y divide-line/70">
                      {includedOtherProducts.slice(0, 8).map((item, idx) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-ink truncate">
                            {toBanglaDigits(idx + 1)}. {item.title}
                          </span>
                          <span className="shrink-0 text-[11px] font-bold text-ink-soft tabular-nums">
                            {item.priceBdt > 0 ? formatBdt(item.priceBdt) : 'ফ্রি'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {hasExternalPreview && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-brand/30 bg-emerald-tint/40 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-emerald-deep dark:text-[#f0d07a]">
                      অতিরিক্ত বহিঃস্থ নমুনা ফাইল যুক্ত আছে
                    </span>
                    <a
                      href={product.previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-extrabold text-emerald-brand hover:underline"
                    >
                      খুলুন <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              /* PAGE 2: Sample Content / Questions Teaser + Lock Banner */
              <div className="space-y-4">
                {isCombo ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-brass-line bg-brass-tint/45 p-4 space-y-2">
                      <h5 className="text-sm font-extrabold text-ink flex items-center gap-1.5">
                        <Crown className="h-4 w-4 text-[#b7851c] dark:text-[#f0d07a]" />
                        কেন অল-ইন-ওয়ান কমবো পাস সেরা?
                      </h5>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        আলাদা আলাদা করে স্টোরের সব PDF ও কোর্স নিতে গেলে মোট খরচ পড়ত{' '}
                        <strong className="text-ink tabular-nums">
                          {formatBdt(Math.max(comboTotalIndividualPrice, product.originalPriceBdt))}
                        </strong>
                        । অথচ কমবো পাস নিলে মাত্র{' '}
                        <strong className="text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                          {formatBdt(product.priceBdt)}
                        </strong>
                        -এ একসাথে সব বর্তমান ও আসন্ন কনটেন্ট আনলক থাকবে!
                      </p>
                    </div>

                    {sampleQuestions.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="text-xs font-extrabold text-ink">
                            ইন্টারেক্টিভ নমুনা প্রশ্নব্যাংক ও সমাধান
                          </h5>
                          <span className="rounded-md bg-emerald-tint px-2 py-0.5 text-[10px] font-extrabold text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                            প্রথম ২টি প্রশ্ন ট্যাপ করে যাচাই করুন
                          </span>
                        </div>
                        {sampleQuestions.slice(0, 3).map((q, idx) => {
                          const opts = splitOpts(q.opts);
                          const ansLetter = OPTION_LETTERS[q.ans] || 'A';
                          const interactive = idx < 2;
                          const picked = pickedSampleAnswers[q.id];
                          const hasPicked = typeof picked === 'number';
                          const isCorrect = hasPicked && picked === q.ans;
                          return (
                            <div
                              key={q.id}
                              className="rounded-xl border border-line bg-canvas/55 p-3.5 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-ink leading-snug">
                                  <span className="text-emerald-brand mr-1">
                                    {toBanglaDigits(idx + 1)}.
                                  </span>
                                  <MathText text={q.q} cat={q.cat} />
                                </p>
                                {interactive && hasPicked && (
                                  <span
                                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                                      isCorrect
                                        ? 'bg-ok-bg text-ok border border-ok-line'
                                        : 'bg-bad-bg text-bad border border-bad-line'
                                    }`}
                                  >
                                    {isCorrect ? 'সঠিক ✓' : 'ভুল'}
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11.5px]">
                                {opts.slice(0, 4).map((opt, oi) =>
                                  interactive ? (
                                    <button
                                      key={oi}
                                      type="button"
                                      onClick={() =>
                                        setPickedSampleAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: oi,
                                        }))
                                      }
                                      className={`flex items-baseline gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                        hasPicked
                                          ? oi === q.ans
                                            ? 'border-ok-line bg-ok-bg font-bold text-ok'
                                            : oi === picked
                                              ? 'border-bad-line bg-bad-bg font-bold text-bad'
                                              : 'border-line bg-surface/60 text-ink-soft'
                                          : 'border-line bg-surface text-ink hover:border-emerald-brand/60 hover:bg-emerald-tint/30'
                                      }`}
                                    >
                                      <span className="font-extrabold">({OPTION_LETTERS[oi]})</span>
                                      <span>
                                        <MathText text={opt} cat={q.cat} />
                                      </span>
                                    </button>
                                  ) : (
                                    <span
                                      key={oi}
                                      className={
                                        oi === q.ans
                                          ? 'font-bold text-emerald-deep dark:text-[#f0d07a]'
                                          : 'text-ink-muted'
                                      }
                                    >
                                      ({OPTION_LETTERS[oi]}) <MathText text={opt} cat={q.cat} />
                                    </span>
                                  ),
                                )}
                              </div>
                              {(!interactive || hasPicked) && (
                                <p className="rounded-lg bg-emerald-tint/45 px-2.5 py-1.5 text-[11px] font-semibold text-ink dark:bg-emerald-deep/25">
                                  <strong className="text-emerald-deep dark:text-[#f0d07a]">
                                    উত্তর ({ansLetter}):
                                  </strong>{' '}
                                  {q.exp ? <MathText text={q.exp} cat={q.cat} /> : opts[q.ans] || ''}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : isCourse && sampleQuestions.length === 0 ? (
                  <div className="space-y-3">
                    <h5 className="text-xs font-extrabold text-ink">
                      নমুনা লেসন ও শেখার রোডম্যাপ
                    </h5>
                    <div className="rounded-2xl border border-line bg-canvas/55 p-4 space-y-3 text-xs leading-relaxed text-ink-muted">
                      <p>
                        এই ইন্টারেক্টিভ কোর্সে প্রতিটি জটিল অধ্যায় ধাপে ধাপে অ্যানিমেটেড লেসন,
                        ভিজ্যুয়াল উদাহরণ ও দ্রুত মনে রাখার টেকনিকসহ সাজানো হয়েছে।
                      </p>
                      {curriculum.slice(0, 3).map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="rounded-xl border border-line bg-surface p-3"
                        >
                          <p className="font-bold text-ink">
                            লেসন {toBanglaDigits(idx + 1)}: {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-soft">
                            ধাপ-ভিত্তিক ভিজ্যুয়াল ব্যাখ্যা ও প্র্যাকটিস উদাহরণ ({item.duration || '৫–১০ মি.'})
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : sampleQuestions.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs font-extrabold text-ink">
                        ইন্টারেক্টিভ নমুনা প্রশ্ন ও সমাধান ({product.topic})
                      </h5>
                      <span className="rounded-md bg-emerald-tint px-2 py-0.5 text-[10px] font-extrabold text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                        প্রথম ২টি নিজেই দাগিয়ে দেখুন
                      </span>
                    </div>

                    {sampleQuestions.slice(0, 4).map((q, idx) => {
                      const opts = splitOpts(q.opts);
                      const ansLetter = OPTION_LETTERS[q.ans] || 'A';
                      const interactive = idx < 2;
                      const picked = pickedSampleAnswers[q.id];
                      const hasPicked = typeof picked === 'number';
                      const isCorrect = hasPicked && picked === q.ans;
                      return (
                        <article
                          key={q.id}
                          className="rounded-xl border border-line bg-canvas/55 p-3.5 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-ink leading-snug">
                              <span className="text-emerald-brand mr-1.5">
                                {toBanglaDigits(idx + 1)}.
                              </span>
                              <MathText text={q.q} cat={q.cat} />
                            </p>
                            {interactive && hasPicked && (
                              <span
                                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                                  isCorrect
                                    ? 'bg-ok-bg text-ok border border-ok-line'
                                    : 'bg-bad-bg text-bad border border-bad-line'
                                }`}
                              >
                                {isCorrect ? 'সঠিক ✓' : 'ভুল'}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11.5px]">
                            {opts.slice(0, 4).map((opt, oi) =>
                              interactive ? (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() =>
                                    setPickedSampleAnswers((prev) => ({
                                      ...prev,
                                      [q.id]: oi,
                                    }))
                                  }
                                  className={`flex items-baseline gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                    hasPicked
                                      ? oi === q.ans
                                        ? 'border-ok-line bg-ok-bg font-bold text-ok'
                                        : oi === picked
                                          ? 'border-bad-line bg-bad-bg font-bold text-bad'
                                          : 'border-line bg-surface/60 text-ink-soft'
                                      : 'border-line bg-surface text-ink hover:border-emerald-brand/60 hover:bg-emerald-tint/30'
                                  }`}
                                >
                                  <span className="font-extrabold">({OPTION_LETTERS[oi]})</span>
                                  <span>
                                    <MathText text={opt} cat={q.cat} />
                                  </span>
                                </button>
                              ) : (
                                <div
                                  key={oi}
                                  className={`pl-2 ${
                                    oi === q.ans
                                      ? 'font-bold text-emerald-deep dark:text-[#f0d07a]'
                                      : 'text-ink-muted'
                                  }`}
                                >
                                  ({OPTION_LETTERS[oi]}) <MathText text={opt} cat={q.cat} />
                                </div>
                              ),
                            )}
                          </div>
                          {(!interactive || hasPicked) && (
                            <div className="rounded-lg bg-emerald-tint/45 px-2.5 py-1.5 text-[11px] leading-relaxed text-ink dark:bg-emerald-deep/25">
                              <strong className="text-emerald-deep dark:text-[#f0d07a]">
                                সঠিক উত্তর ({ansLetter}):
                              </strong>{' '}
                              {q.exp ? (
                                <MathText text={q.exp} cat={q.cat} />
                              ) : (
                                opts[q.ans] || ''
                              )}
                            </div>
                          )}
                          {interactive && !hasPicked && (
                            <p className="text-[11px] font-semibold text-ink-soft">
                              যেকোনো একটি অপশনে ট্যাপ করলে সঠিক উত্তর ও ব্যাখ্যা দেখাবে
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-line bg-canvas/50 p-5 text-center space-y-2 text-xs text-ink-muted">
                    <FileText className="mx-auto h-7 w-7 text-emerald-brand" />
                    <p className="font-bold text-ink">
                      {product.title} — নমুনা পাতা
                    </p>
                    <p>
                      এই প্যাকে {product.topic} বিষয়ের বাছাইকৃত শর্টকাট, সাজেশন ও ব্যাখ্যা
                      সুন্দরভাবে সাজানো রয়েছে।
                    </p>
                  </div>
                )}

                {/* Blurred Teaser Lock Overlay when locked */}
                {!unlocked && (
                  <div className="relative overflow-hidden rounded-2xl border border-brass-line bg-canvas/60 p-4 text-center">
                    <div className="pointer-events-none select-none opacity-25 blur-[2px] text-left text-[11px] space-y-1.5">
                      <p>৫. বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে নাগরিকের মৌলিক অধিকার...</p>
                      <p>৬. নিচের কোন বানানটি বাংলা একাডেমি প্রমিত বানান অনুযায়ী শুদ্ধ...</p>
                      <p>৭. শর্টকাট সূত্র ও বিশেষ পরীক্ষামূলক বিশ্লেষণ...</p>
                    </div>
                    <div className="relative z-10 -mt-10 flex flex-col items-center gap-2 rounded-xl bg-surface/92 px-4 py-3.5 shadow-sm border border-line backdrop-blur-xs">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-deep text-[#f0d07a]">
                        <Lock className="h-4 w-4" />
                      </span>
                      <p className="text-xs font-extrabold text-ink">
                        ফ্রি ২ পৃষ্ঠার প্রিভিউ শেষ — বাকি সব অধ্যায় আনলক করুন
                      </p>
                      <p className="text-[11px] text-ink-soft">
                        {isCourse
                          ? `সম্পূর্ণ ${toBanglaDigits(totalLessons)}টি লেসন ও সমাধান দেখতে আনলক করুন`
                          : isCombo
                            ? `একবার আনলক করলেই স্টোরের সব PDF ও কোর্স পাবেন`
                            : `পূর্ণাঙ্গ ${product.pageCount > 0 ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠার ` : ''}PDF ও শর্টকাট পেতে এখনই নিন`}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line bg-surface px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage(1)}
              disabled={page === 1}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink disabled:opacity-45 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              পৃষ্ঠা ১
            </button>
            <button
              type="button"
              onClick={() => setPage(2)}
              disabled={page === 2}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink disabled:opacity-45 cursor-pointer"
            >
              পৃষ্ঠা ২
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {unlocked ? (
              <button
                type="button"
                onClick={onOpenUnlocked}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-deep px-4 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer"
              >
                <Unlock className="h-3.5 w-3.5" />
                সম্পূর্ণ খুলুন
              </button>
            ) : (
              <button
                type="button"
                disabled={!storeEnabled && !isAdmin}
                onClick={onBuy}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-deep px-4 text-xs font-extrabold text-white hover:brightness-110 cursor-pointer disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5 text-[#f0d07a]" />
                {formatBdt(product.priceBdt)} · এখনই নিন
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
