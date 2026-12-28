import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  BCS_SYLLABUS_SUBJECTS,
  getBankOtherCategories,
  getQuestionsForSyllabus,
  getSyllabusCoveragePct,
  loadSyllabusDoneMap,
  matchCategoryToSyllabusId,
  saveSyllabusDoneMap,
} from '../lib/bcsFeatures';
import { toBanglaDigits } from '../lib/bangladesh';
import type { HistoryEntry, Question } from '../types';

interface SyllabusTrackerModalProps {
  open: boolean;
  onClose: () => void;
  history: HistoryEntry[];
  questions: Question[];
  doneMap?: Record<string, boolean>;
  onChangeDoneMap?: (next: Record<string, boolean>) => void;
  onStartTopicPractice?: (pickedQuestions: Question[], title: string) => void;
  onToast: (msg: string) => void;
}

export const SyllabusTrackerModal: React.FC<SyllabusTrackerModalProps> = ({
  open,
  onClose,
  history,
  questions,
  doneMap: controlledDoneMap,
  onChangeDoneMap,
  onStartTopicPractice,
  onToast,
}) => {
  const [localDoneMap, setLocalDoneMap] = useState<Record<string, boolean>>(() =>
    loadSyllabusDoneMap(),
  );
  const doneMap = controlledDoneMap ?? localDoneMap;
  const [expandedId, setExpandedId] = useState<string | null>('bn');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending'>('all');

  const coverage = useMemo(() => getSyllabusCoveragePct(doneMap), [doneMap]);

  // Aggregate practiced questions strictly per syllabus bucket from history
  const bucketPractice = useMemo(() => {
    const map: Record<string, { attempted: number; correct: number }> = {};
    BCS_SYLLABUS_SUBJECTS.forEach((s) => {
      map[s.id] = { attempted: 0, correct: 0 };
    });
    history.forEach((h) => {
      if (!h.cm) return;
      Object.entries(h.cm).forEach(([cat, pair]) => {
        if (!Array.isArray(pair) || pair.length < 2) return;
        const syllabusId = matchCategoryToSyllabusId(cat);
        if (syllabusId && map[syllabusId]) {
          map[syllabusId].correct += Number(pair[0]) || 0;
          map[syllabusId].attempted += Number(pair[1]) || 0;
        }
      });
    });
    return map;
  }, [history]);

  // Strictly pre-compute matched questions for each subject and each chapter
  const subjectData = useMemo(() => {
    return BCS_SYLLABUS_SUBJECTS.map((subj) => {
      const subjectQs = getQuestionsForSyllabus(questions, subj.id);
      const matchedTopicQuestionIds = new Set<string>();
      const topicPools: Record<string, Question[]> = {};

      subj.topics.forEach((topic) => {
        const tQs = getQuestionsForSyllabus(questions, subj.id, topic.id);
        topicPools[topic.id] = tQs;
        tQs.forEach((q) => matchedTopicQuestionIds.add(q.id));
      });

      const otherQs = subjectQs.filter((q) => !matchedTopicQuestionIds.has(q.id));
      return {
        subj,
        subjectQs,
        topicPools,
        otherQs,
      };
    });
  }, [questions]);

  const otherBankCategories = useMemo(
    () => getBankOtherCategories(questions),
    [questions],
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSubjectData = useMemo(() => {
    return subjectData
      .map((item) => {
        const subjMatches =
          !normalizedQuery ||
          item.subj.title.toLowerCase().includes(normalizedQuery);
        const visibleTopics = item.subj.topics.filter((topic) => {
          const isDone = Boolean(doneMap[topic.id]);
          if (statusFilter === 'pending' && isDone) return false;
          if (!normalizedQuery) return true;
          return (
            subjMatches || topic.title.toLowerCase().includes(normalizedQuery)
          );
        });
        if (visibleTopics.length === 0) return null;
        return {
          ...item,
          visibleTopics,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [subjectData, doneMap, statusFilter, normalizedQuery]);

  const filteredOtherCategories = useMemo(() => {
    if (statusFilter === 'pending' && !normalizedQuery) return otherBankCategories;
    if (!normalizedQuery) return otherBankCategories;
    return otherBankCategories.filter(({ cat }) =>
      cat.toLowerCase().includes(normalizedQuery),
    );
  }, [otherBankCategories, normalizedQuery, statusFilter]);

  if (!open) return null;

  const commitDoneMap = (next: Record<string, boolean>) => {
    if (onChangeDoneMap) {
      onChangeDoneMap(next);
    } else {
      saveSyllabusDoneMap(next);
      setLocalDoneMap(next);
    }
  };

  const toggleTopic = (topicId: string) => {
    const next = { ...doneMap, [topicId]: !doneMap[topicId] };
    if (!next[topicId]) delete next[topicId];
    commitDoneMap(next);
  };

  const handleReset = () => {
    commitDoneMap({});
    onToast('সিলেবাস চেকলিস্ট রিসেট হয়েছে');
  };

  const handleStudyReminder = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onToast('এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয়।');
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      onToast('নোটিফিকেশন অনুমতি দেওয়া হয়নি।');
      return;
    }
    try {
      new Notification('প্রজ্ঞাচর্চা স্টাডি রিমাইন্ডার ✓', {
        body: `সিলেবাস ${toBanglaDigits(coverage.pct)}% সম্পন্ন হয়েছে — আজ কমপক্ষে ১টি অধ্যায় শেষ করুন!`,
        icon: './icon-192.png',
      });
      onToast('দৈনিক পড়ার রিমাইন্ডার চালু হয়েছে!');
    } catch {
      onToast('রিমাইন্ডার সেট করা যায়নি।');
    }
  };

  const launchQuestions = (pool: Question[], title: string) => {
    if (!onStartTopicPractice) return;
    if (!pool.length) {
      onToast(`"${title}" অধ্যায়ের জন্য প্রশ্নব্যাংকে কোনো প্রশ্ন পাওয়া যায়নি।`);
      return;
    }
    onClose();
    onStartTopicPractice(pool, title);
  };

  const ringRadius = 22;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (Math.min(100, Math.max(0, coverage.pct)) / 100) * ringCirc;
  const pendingCount = Math.max(0, coverage.total - coverage.completed);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label="বিসিএস সিলেবাস ও স্টাডি ট্র্যাকার"
    >
      <div className="flex h-full w-full flex-col overflow-hidden">
        {/* Header */}
        <div className="hero-surface flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#f5d27b]">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold leading-tight">
                বিসিএস সিলেবাস ও স্টাডি ট্র্যাকার
              </h3>
              <p className="text-xs text-white/80 tabular-nums">
                সম্পন্ন: {toBanglaDigits(coverage.completed)}/{toBanglaDigits(coverage.total)} অধ্যায় ({toBanglaDigits(coverage.pct)}%)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleStudyReminder()}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-white/15 px-2.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
              title="রিমাইন্ডার"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">রিমাইন্ডার</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="রিসেট"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/20 cursor-pointer"
              title="রিসেট"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Overall Coverage Ring + Search & Filter Bar */}
        <div className="border-b border-line bg-surface px-4 sm:px-5 py-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Circular Progress Ring + Coverage Summary */}
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                <svg viewBox="0 0 54 54" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="27"
                    cy="27"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--color-surface-subtle)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="27"
                    cy="27"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--color-emerald-brand)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 320ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                  />
                </svg>
                <span className="absolute text-xs font-extrabold text-emerald-deep dark:text-[#7de0b7] tabular-nums">
                  {toBanglaDigits(coverage.pct)}%
                </span>
              </div>

              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-ink">সামগ্রিক সিলেবাস কভারেজ</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  সম্পন্ন {toBanglaDigits(coverage.completed)}টি · বাকি {toBanglaDigits(pendingCount)}টি অধ্যায়
                </p>
              </div>
            </div>

            {/* Filter Segmented Control + Search */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-line bg-canvas p-0.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    statusFilter === 'all'
                      ? 'bg-emerald-deep text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  সব ({toBanglaDigits(coverage.total)})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('pending')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    statusFilter === 'pending'
                      ? 'bg-emerald-deep text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  বাকি ({toBanglaDigits(pendingCount)})
                </button>
              </div>

              <div className="relative flex-1 min-w-[180px] sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="বিষয় বা অধ্যায় খুঁজুন…"
                  aria-label="সিলেবাস খুঁজুন"
                  className="h-9 w-full rounded-xl border border-line bg-canvas pl-8 pr-8 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-emerald-brand focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="সার্চ মুছুন"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-soft hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Subjects & Topics (Collapsible Accordions) */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-2.5">
          {filteredSubjectData.length === 0 && filteredOtherCategories.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-9 w-9 text-ok" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-ink">
                  {statusFilter === 'pending' && !normalizedQuery
                    ? 'অভিনন্দন! সব সিলেবাস অধ্যায় সম্পন্ন হয়েছে'
                    : 'এই খোঁজে কোনো অধ্যায় পাওয়া যায়নি'}
                </p>
                <p className="text-xs text-ink-muted">
                  সব অধ্যায় দেখতে ফিল্টার বা সার্চ রিসেট করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
                className="btn-secondary h-9 px-4 text-xs mx-auto"
              >
                সব অধ্যায় দেখুন
              </button>
            </div>
          ) : null}

          {filteredSubjectData.map(({ subj, subjectQs, topicPools, otherQs, visibleTopics }) => {
            const isOpen = Boolean(normalizedQuery) || expandedId === subj.id;
            const doneCount = subj.topics.filter((t) => doneMap[t.id]).length;
            const prac = bucketPractice[subj.id] || { attempted: 0, correct: 0 };
            const pracAcc =
              prac.attempted > 0 ? Math.round((prac.correct / prac.attempted) * 100) : 0;

            return (
              <div
                key={subj.id}
                className={`rounded-2xl border transition-colors ${
                  isOpen
                    ? 'border-emerald-brand/40 bg-surface shadow-xs'
                    : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === subj.id ? null : subj.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h4 className="text-sm font-bold text-ink leading-snug">
                        {subj.title}
                      </h4>
                      <span className="text-[11px] font-bold text-brass-ink dark:text-brass tabular-nums">
                        · মান {toBanglaDigits(subj.marks)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-ink-muted tabular-nums">
                      অধ্যায় {toBanglaDigits(doneCount)}/{toBanglaDigits(subj.topics.length)} · প্রশ্নব্যাংক {toBanglaDigits(subjectQs.length)}টি
                      {prac.attempted > 0
                        ? ` · চর্চা ${toBanglaDigits(prac.attempted)}টি (${toBanglaDigits(pracAcc)}%)`
                        : ''}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-emerald-deep dark:text-[#7de0b7]' : ''
                    }`}
                  />
                </button>

                {/* Accordion Body */}
                {isOpen && (
                  <div className="border-t border-line px-3.5 py-3 space-y-2 bg-canvas/40">
                    {/* Subject-level strict practice action */}
                    {onStartTopicPractice && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                        <span className="text-xs font-semibold text-ink-muted tabular-nums">
                          এই বিষয়ের মোট প্রশ্ন: {toBanglaDigits(subjectQs.length)}টি
                        </span>
                        <button
                          type="button"
                          disabled={subjectQs.length === 0}
                          onClick={() => launchQuestions(subjectQs, subj.title)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-brand px-3 text-xs font-bold text-white hover:bg-emerald-deep disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed shrink-0"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          সব অধ্যায় অনুশীলন
                        </button>
                      </div>
                    )}

                    {/* Chapters list */}
                    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                      {visibleTopics.map((topic) => {
                        const checked = Boolean(doneMap[topic.id]);
                        const topicQs = topicPools[topic.id] || [];

                        return (
                          <div
                            key={topic.id}
                            className={`flex items-center gap-2.5 px-3 py-2.5 transition-colors ${
                              checked ? 'bg-ok-bg/45' : ''
                            }`}
                          >
                            <label className="flex flex-1 min-w-0 items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleTopic(topic.id)}
                                className="mt-0.5 h-4 w-4 accent-emerald-brand shrink-0 cursor-pointer"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-xs font-semibold leading-snug ${
                                      checked ? 'text-ok line-through opacity-85' : 'text-ink'
                                    }`}
                                  >
                                    {topic.title}
                                  </span>
                                  {checked && (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                                  {topicQs.length > 0
                                    ? `${toBanglaDigits(topicQs.length)}টি প্রাসঙ্গিক প্রশ্ন`
                                    : 'প্রশ্নব্যাংকে এই অধ্যায়ের প্রশ্ন নেই'}
                                </p>
                              </div>
                            </label>

                            {onStartTopicPractice && topicQs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => launchQuestions(topicQs, topic.title)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-brand/30 bg-emerald-tint px-2.5 text-[11px] font-bold text-emerald-deep hover:bg-emerald-brand hover:text-white transition-colors shrink-0 cursor-pointer dark:text-[#7de0b7]"
                              >
                                অনুশীলন
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {/* Remaining questions in this exact subject not matching a specific sub-topic */}
                      {otherQs.length > 0 && !normalizedQuery && (
                        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-canvas/50">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink">
                              এই বিষয়ের অন্যান্য প্রশ্ন
                            </p>
                            <p className="text-[11px] text-ink-soft tabular-nums">
                              {toBanglaDigits(otherQs.length)}টি প্রশ্ন
                            </p>
                          </div>
                          {onStartTopicPractice && (
                            <button
                              type="button"
                              onClick={() =>
                                launchQuestions(otherQs, `${subj.title} (অন্যান্য)`)
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-bold text-ink hover:border-emerald-brand hover:text-emerald-deep transition-colors shrink-0 cursor-pointer"
                            >
                              অনুশীলন
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Non-BCS Core Categories in Question Bank */}
          {filteredOtherCategories.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface">
              <button
                type="button"
                onClick={() =>
                  setExpandedId(expandedId === '__other__' ? null : '__other__')
                }
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="h-4 w-4 shrink-0 text-emerald-deep dark:text-[#7de0b7]" />
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-ink">
                      প্রশ্নব্যাংকের অন্যান্য বিষয়সমূহ
                    </h4>
                    <p className="text-[11.5px] text-ink-muted tabular-nums">
                      {toBanglaDigits(filteredOtherCategories.length)}টি অতিরিক্ত ক্যাটাগরি
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200 ${
                    expandedId === '__other__' || Boolean(normalizedQuery)
                      ? 'rotate-180 text-emerald-deep dark:text-[#7de0b7]'
                      : ''
                  }`}
                />
              </button>

              {(expandedId === '__other__' || Boolean(normalizedQuery)) && (
                <div className="border-t border-line p-3 bg-canvas/40">
                  <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                    {filteredOtherCategories.map(({ cat, count }) => {
                      const catPool = questions.filter((q) => q.cat === cat);
                      return (
                        <div
                          key={cat}
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">
                              {cat}
                            </p>
                            <p className="text-[11px] text-ink-soft tabular-nums">
                              {toBanglaDigits(count)}টি প্রশ্ন
                            </p>
                          </div>
                          {onStartTopicPractice && (
                            <button
                              type="button"
                              onClick={() => launchQuestions(catPool, cat)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-brand/30 bg-emerald-tint px-2.5 text-[11px] font-bold text-emerald-deep hover:bg-emerald-brand hover:text-white transition-colors shrink-0 cursor-pointer dark:text-[#7de0b7]"
                            >
                              অনুশীলন
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
