import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  BookOpen,
  Play,
  Printer,
  Repeat,
  Search,
  Timer,
  X,
} from 'lucide-react';
import {
  BCS_ERA_BUCKETS,
  buildBcsArchiveIndex,
  formatBcsEditionBn,
  type BcsEraId,
} from '../lib/bcsArchive';
import { BCS_SYLLABUS_SUBJECTS, matchCategoryToSyllabusId } from '../lib/bcsFeatures';
import { OPTION_LETTERS } from '../lib/constants';
import { toBanglaDigits } from '../lib/bangladesh';
import { cleanExplanationText } from '../lib/parser';
import { MathText } from './MathText';
import type { Question } from '../types';

export interface BcsArchiveModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  onStartExam: (picked: Question[], mode: 'practice' | 'exam', title: string) => void;
  onOpenPrintBooklet?: (customQuestions: Question[], title: string) => void;
  onToast: (msg: string) => void;
}

export const BcsArchiveModal: React.FC<BcsArchiveModalProps> = ({
  open,
  onClose,
  questions,
  onStartExam,
  onOpenPrintBooklet,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<'editions' | 'repeat' | 'subjects'>('editions');
  const [eraFilter, setEraFilter] = useState<BcsEraId>('all');
  const [selectedEdition, setSelectedEdition] = useState<number | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState(40);

  const archive = useMemo(() => buildBcsArchiveIndex(questions), [questions]);

  useEffect(() => {
    if (!open) return;
    if (archive.totalTaggedCount === 0 && viewMode === 'editions') {
      setViewMode('subjects');
    }
  }, [open, archive.totalTaggedCount, viewMode]);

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

  const filteredEditions = useMemo(() => {
    const bucket = BCS_ERA_BUCKETS.find((b) => b.id === eraFilter) || BCS_ERA_BUCKETS[0];
    return archive.editions.filter((ed) => ed.edition >= bucket.min && ed.edition <= bucket.max);
  }, [archive.editions, eraFilter]);

  const activeQuestions = useMemo(() => {
    const normQ = searchQuery.trim().toLowerCase();
    if (viewMode === 'subjects') {
      return questions
        .filter((q) => {
          if (selectedSubjectId !== 'all' && matchCategoryToSyllabusId(q.cat) !== selectedSubjectId) {
            return false;
          }
          if (!normQ) return true;
          return `${q.q} ${q.cat} ${q.exp}`.toLowerCase().includes(normQ);
        })
        .map((q) => ({ question: q, editions: [] as number[] }));
    }

    const source = viewMode === 'repeat' ? archive.repeatQuestions : archive.taggedQuestions;
    const bucket = BCS_ERA_BUCKETS.find((b) => b.id === eraFilter) || BCS_ERA_BUCKETS[0];
    return source.filter((item) => {
      if (selectedEdition !== null && !item.editions.includes(selectedEdition)) return false;
      if (
        selectedEdition === null &&
        viewMode === 'editions' &&
        eraFilter !== 'all' &&
        !item.editions.some((e) => e >= bucket.min && e <= bucket.max)
      ) {
        return false;
      }
      if (selectedSubjectId !== 'all' && item.syllabusId !== selectedSubjectId) return false;
      if (!normQ) return true;
      return `${item.question.q} ${item.question.cat} ${item.question.exp}`.toLowerCase().includes(normQ);
    });
  }, [viewMode, archive, eraFilter, selectedEdition, selectedSubjectId, searchQuery, questions]);

  const visibleList = activeQuestions.slice(0, visibleLimit);

  if (!open || typeof document === 'undefined') return null;

  const currentTitle =
    selectedEdition !== null
      ? `${formatBcsEditionBn(selectedEdition)} প্রশ্নপত্র`
      : viewMode === 'repeat'
        ? 'সর্বাধিক রিপিট হওয়া BCS প্রশ্ন'
        : selectedSubjectId !== 'all'
          ? `${BCS_SYLLABUS_SUBJECTS.find((s) => s.id === selectedSubjectId)?.title || 'বিষয়ভিত্তিক'} আর্কাইভ`
          : 'BCS বিগত সালের আর্কাইভ';

  const handleLaunch = (mode: 'practice' | 'exam') => {
    const pool = activeQuestions.map((x) => x.question);
    if (!pool.length) {
      onToast('শুরু করার মতো প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    const capped = mode === 'exam' ? pool.slice(0, Math.min(200, pool.length)) : pool.slice(0, Math.min(100, pool.length));
    onStartExam(capped, mode, currentTitle);
    onClose();
  };

  const handlePrint = () => {
    const pool = activeQuestions.map((x) => x.question).slice(0, 100);
    if (!pool.length) {
      onToast('প্রিন্ট করার জন্য অন্তত একটি প্রশ্ন থাকা প্রয়োজন।');
      return;
    }
    onOpenPrintBooklet?.(pool, currentTitle);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex h-[100dvh] w-full flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="BCS বিগত সালের আর্কাইভ"
    >
      {/* Header */}
      <header className="hero-surface shrink-0 border-b border-white/15 px-3 py-3 sm:px-6 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/14 border border-white/20 text-[#f0d07a]">
              <Archive className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                BCS বিগত সালের আর্কাইভ
              </h2>
              <p className="text-[11.5px] text-white/80 truncate tabular-nums">
                {archive.totalTaggedCount > 0
                  ? `${toBanglaDigits(archive.editions.length)}টি BCS সাল শনাক্ত · ${toBanglaDigits(archive.totalTaggedCount)}টি সালভিত্তিক প্রশ্ন · ${toBanglaDigits(archive.repeatQuestions.length)}টি রিপিট প্রশ্ন`
                  : `মোট ${toBanglaDigits(questions.length)}টি প্রশ্ন বিষয়ভিত্তিক আর্কাইভে সাজানো`}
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

      {/* Scrollable Main Area */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-5">
          {/* Top Mode Tabs & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => {
                  setViewMode('editions');
                  setSelectedEdition(null);
                  setVisibleLimit(40);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  viewMode === 'editions'
                    ? 'bg-emerald-deep text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                সালভিত্তিক ({toBanglaDigits(archive.editions.length)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('repeat');
                  setSelectedEdition(null);
                  setVisibleLimit(40);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  viewMode === 'repeat'
                    ? 'bg-emerald-deep text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                রিপিট প্রশ্ন ({toBanglaDigits(archive.repeatQuestions.length)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('subjects');
                  setSelectedEdition(null);
                  setVisibleLimit(40);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  viewMode === 'subjects'
                    ? 'bg-emerald-deep text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                বিষয়ভিত্তিক ({toBanglaDigits(questions.length)})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={activeQuestions.length === 0}
                onClick={() => handleLaunch('practice')}
                className="btn-primary h-9 px-3.5 text-xs font-bold disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                অনুশীলন
              </button>
              <button
                type="button"
                disabled={activeQuestions.length === 0}
                onClick={() => handleLaunch('exam')}
                className="btn-brass h-9 px-3.5 text-xs font-bold disabled:opacity-50"
              >
                <Timer className="h-3.5 w-3.5" />
                টাইমড টেস্ট
              </button>
              {onOpenPrintBooklet && (
                <button
                  type="button"
                  disabled={activeQuestions.length === 0}
                  onClick={handlePrint}
                  className="btn-secondary h-9 px-3.5 text-xs font-bold disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  PDF প্রিন্ট
                </button>
              )}
            </div>
          </div>

          {/* Info Note if bank has few or zero explicit edition tags */}
          {archive.totalTaggedCount === 0 && (
            <div className="rounded-2xl border border-brass-line bg-brass-tint px-4 py-3 text-xs text-ink leading-relaxed">
              বর্তমান প্রশ্নব্যাংকের প্রশ্নগুলোতে আলাদা করে BCS সাল ট্যাগ (যেমন: ৪৫তম বিসিএস) লেখা নেই। প্রশ্ন যোগ বা আপডেট করার সময় প্রশ্নের বিবরণ বা ব্যাখ্যায় <strong>“৪৫তম বিসিএস”</strong> উল্লেখ থাকলে এখানে ১০ম–৪৬+তম সালভিত্তিক আর্কাইভ ও রিপিট প্রশ্ন স্বয়ংক্রিয়ভাবে আলাদা হয়ে যাবে। এখন <strong>বিষয়ভিত্তিক</strong> ট্যাবে পুরো প্রশ্নব্যাংক থেকে অনুশীলন ও প্রিন্ট করতে পারবেন।
            </div>
          )}

          {/* Edition Selector Grid (when in editions mode) */}
          {viewMode === 'editions' && archive.editions.length > 0 && (
            <section className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">BCS সাল নির্বাচন করুন</h3>
                <div className="flex flex-wrap items-center gap-1">
                  {BCS_ERA_BUCKETS.map((bucket) => (
                    <button
                      key={bucket.id}
                      type="button"
                      onClick={() => {
                        setEraFilter(bucket.id);
                        setSelectedEdition(null);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-bold cursor-pointer transition-colors ${
                        eraFilter === bucket.id
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      {bucket.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEdition(null);
                    setVisibleLimit(40);
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selectedEdition === null
                      ? 'border-emerald-brand bg-emerald-tint/70 text-emerald-deep dark:text-ink'
                      : 'border-line bg-canvas/55 text-ink hover:border-emerald-brand/50'
                  }`}
                >
                  <p className="text-xs font-bold">সব সাল</p>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    {toBanglaDigits(archive.totalTaggedCount)}টি প্রশ্ন
                  </p>
                </button>
                {filteredEditions.map((ed) => {
                  const active = selectedEdition === ed.edition;
                  return (
                    <button
                      key={ed.edition}
                      type="button"
                      onClick={() => {
                        setSelectedEdition(active ? null : ed.edition);
                        setVisibleLimit(40);
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-brand bg-emerald-tint/70 text-emerald-deep dark:text-ink'
                          : 'border-line bg-canvas/55 text-ink hover:border-emerald-brand/50'
                      }`}
                    >
                      <p className="text-xs font-bold truncate">{ed.label}</p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {toBanglaDigits(ed.count)}টি প্রশ্ন
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Subject Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleLimit(40);
                }}
                placeholder="প্রশ্ন, টপিক বা ব্যাখ্যায় খুঁজুন…"
                className="w-full h-10 rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none focus:border-emerald-brand"
              />
            </div>

            <select
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                setVisibleLimit(40);
              }}
              aria-label="বিষয় ফিল্টার"
              className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink outline-none focus:border-emerald-brand sm:w-56"
            >
              <option value="all">সব বিষয়</option>
              {BCS_SYLLABUS_SUBJECTS.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.title}
                </option>
              ))}
            </select>
          </div>

          {/* Results Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted border-b border-line pb-2">
            <span className="font-semibold text-ink">{currentTitle}</span>
            <span className="tabular-nums">
              মোট {toBanglaDigits(activeQuestions.length)}টি প্রশ্ন
              {selectedEdition !== null && ' · এক ক্লিকে অনুশীলন বা PDF প্রিন্ট করুন'}
            </span>
          </div>

          {/* Questions List */}
          {visibleList.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2">
              <BookOpen className="h-7 w-7 text-ink-soft mx-auto" />
              <p className="text-sm font-bold text-ink">এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি</p>
              <p className="text-xs text-ink-muted">
                অন্য সাল, বিষয় বা সার্চ শব্দ ব্যবহার করে আবার চেষ্টা করুন।
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleList.map((item, idx) => {
                const { question: q, editions } = item;
                const expanded = Boolean(expandedIds[q.id]);
                const expText = cleanExplanationText(q.exp);
                return (
                  <article
                    key={q.id}
                    className="surface-card rounded-2xl p-4 space-y-2.5"
                  >
                    {/* Quiet unboxed metadata line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink-muted">
                      <span className="font-semibold text-emerald-brand">{q.cat || 'সাধারণ'}</span>
                      {editions.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-warn tabular-nums">
                            {editions.map(formatBcsEditionBn).join(', ')}
                          </span>
                        </>
                      )}
                      {editions.length >= 2 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-bad">
                            {toBanglaDigits(editions.length)} বার এসেছে
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-sm sm:text-[15px] font-bold text-ink leading-relaxed">
                      <span className="tabular-nums mr-1.5">{toBanglaDigits(idx + 1)}.</span>
                      <MathText text={q.q} cat={q.cat} />
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-[13px]">
                      {q.opts.map((opt, optIdx) => {
                        const isAns = expanded && optIdx === q.ans;
                        return (
                          <div
                            key={optIdx}
                            className={`rounded-xl border px-3 py-2 ${
                              isAns
                                ? 'border-ok-line bg-ok-bg text-ink font-semibold'
                                : 'border-line bg-canvas/55 text-ink-muted'
                            }`}
                          >
                            <span className="font-bold mr-1.5">{OPTION_LETTERS[optIdx] || optIdx + 1})</span>
                            <MathText text={opt} cat={q.cat} />
                            {isAns && <span className="ml-1 text-ok font-bold">✓</span>}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="text-xs font-bold text-emerald-brand hover:underline cursor-pointer"
                      >
                        {expanded ? 'উত্তর ও ব্যাখ্যা লুকান' : 'উত্তর ও ব্যাখ্যা দেখুন'}
                      </button>
                    </div>

                    {expanded && expText && (
                      <div className="rounded-xl border border-brass-line bg-brass-tint px-3 py-2.5 text-xs text-ink leading-relaxed">
                        <span className="font-bold text-warn mr-1">ব্যাখ্যা:</span>
                        <MathText text={expText} cat={q.cat} />
                      </div>
                    )}
                  </article>
                );
              })}

              {activeQuestions.length > visibleLimit && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 40)}
                    className="btn-secondary h-10 px-5 text-xs font-bold"
                  >
                    আরও দেখুন ({toBanglaDigits(activeQuestions.length - visibleLimit)}টি বাকি)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
