import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Download,
  Gamepad2,
  History,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  BCS_SYLLABUS_SUBJECTS,
  getQuestionsForSyllabus,
  type SyllabusSubject,
} from '../lib/bcsFeatures';
import { buildBcsArchiveIndex, formatBcsEditionBn } from '../lib/bcsArchive';
import {
  buildMemoryPacks,
  buildTimelineRounds,
  buildTrueFalseDeck,
  buildWordPuzzleBank,
} from '../lib/questionBankGames';
import { toBanglaDigits } from '../lib/bangladesh';
import type { Question } from '../types';

export interface AdminCoverageGapSectionProps {
  questions: Question[];
  onPrefillSingleAdd: (category: string, hintText?: string) => void;
  onPrefillBulkImport: (category: string) => void;
  onPrefillAiGenerate: (focus: string, category: string) => void;
  onToast: (msg: string) => void;
}

type GapViewTab = 'syllabus' | 'archive' | 'games';
type GapFilter = 'empty' | 'low' | 'all';

interface TopicGapRow {
  subjectId: SyllabusSubject['id'];
  subjectTitle: string;
  topicId: string;
  topicTitle: string;
  count: number;
}

const ARCHIVE_MIN_EDITION = 10;
const ARCHIVE_MAX_EDITION = 46;

export const AdminCoverageGapSection: React.FC<AdminCoverageGapSectionProps> = ({
  questions,
  onPrefillSingleAdd,
  onPrefillBulkImport,
  onPrefillAiGenerate,
  onToast,
}) => {
  const [open, setOpen] = useState(false);
  const [viewTab, setViewTab] = useState<GapViewTab>('syllabus');
  const [filter, setFilter] = useState<GapFilter>('empty');

  const analysis = useMemo(() => {
    const topicRows: TopicGapRow[] = [];
    for (const subject of BCS_SYLLABUS_SUBJECTS) {
      for (const topic of subject.topics) {
        const count = getQuestionsForSyllabus(questions, subject.id, topic.id).length;
        topicRows.push({
          subjectId: subject.id,
          subjectTitle: subject.title,
          topicId: topic.id,
          topicTitle: topic.title,
          count,
        });
      }
    }

    const emptyTopics = topicRows.filter((r) => r.count === 0).length;
    const lowTopics = topicRows.filter((r) => r.count > 0 && r.count < 5).length;

    const archive = buildBcsArchiveIndex(questions);
    const editionCounts = new Map<number, number>();
    archive.editions.forEach((ed) => editionCounts.set(ed.edition, ed.count));

    const editions: Array<{ edition: number; label: string; count: number }> = [];
    for (let ed = ARCHIVE_MAX_EDITION; ed >= ARCHIVE_MIN_EDITION; ed--) {
      editions.push({
        edition: ed,
        label: formatBcsEditionBn(ed),
        count: editionCounts.get(ed) || 0,
      });
    }
    const emptyEditions = editions.filter((e) => e.count === 0).length;

    const tfStats = buildTrueFalseDeck(questions, [], 16);
    const memStats = buildMemoryPacks(questions, []);
    const tlStats = buildTimelineRounds(questions, []);
    const wpStats = buildWordPuzzleBank(questions, []);

    return {
      topicRows,
      totalTopics: topicRows.length,
      emptyTopics,
      lowTopics,
      editions,
      emptyEditions,
      taggedCount: archive.totalTaggedCount,
      untaggedCount: archive.untaggedCount,
      games: {
        tfPool: tfStats.bankPoolSize,
        tfReady: tfStats.usingBank,
        memPairs: memStats.bankPairsTotal,
        memReady: memStats.bankPairsTotal >= 6,
        tlEvents: tlStats.bankEventsCount,
        tlReady: tlStats.bankEventsCount >= 5,
        wpEn: wpStats.bankEnCount,
        wpBn: wpStats.bankBnCount,
      },
    };
  }, [questions]);

  const filteredTopics = useMemo(() => {
    const base =
      filter === 'empty'
        ? analysis.topicRows.filter((r) => r.count === 0)
        : filter === 'low'
          ? analysis.topicRows.filter((r) => r.count < 5)
          : analysis.topicRows;
    return [...base].sort((a, b) => a.count - b.count);
  }, [analysis.topicRows, filter]);

  const downloadGapTemplate = (categoryLabel: string, topicHint: string) => {
    const template = [
      {
        cat: categoryLabel,
        q: `[এখানে প্রশ্ন লিখুন — বিষয়: ${topicHint}]`,
        opts: ['অপশন ক', 'অপশন খ', 'অপশন গ', 'অপশন ঘ'],
        ans: 0,
        exp: 'সংক্ষিপ্ত ব্যাখ্যা ও উৎস (যেমন: ৪৫তম বিসিএস বা পাঠ্যবই) এখানে লিখুন।',
      },
      {
        cat: categoryLabel,
        q: `[দ্বিতীয় প্রশ্ন — বিষয়: ${topicHint}]`,
        opts: ['অপশন ক', 'অপশন খ', 'অপশন গ', 'অপশন ঘ'],
        ans: 1,
        exp: 'সংক্ষিপ্ত ব্যাখ্যা লিখুন।',
      },
    ];
    try {
      const blob = new Blob([JSON.stringify(template, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bcs-gap-template.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast(`"${topicHint}" এর জন্য JSON টেমপ্লেট ডাউনলোড হয়েছে।`);
    } catch {
      onToast('টেমপ্লেট ডাউনলোড করা যায়নি।');
    }
  };

  const totalAlerts = analysis.emptyTopics + (analysis.emptyEditions > 0 ? 1 : 0);

  return (
    <section
      data-admin-section="coverage"
      className="surface-card rounded-2xl overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left hover:bg-canvas/50 transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-bg text-warn border border-warn-line">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] sm:text-base font-bold text-ink leading-snug">
                ফাঁকা অপশন ও প্রশ্নব্যাংক কভারেজ
              </h3>
              {analysis.emptyTopics > 0 ? (
                <span className="rounded-md border border-warn-line bg-warn-bg px-2 py-0.5 text-[10.5px] font-extrabold text-warn tabular-nums">
                  {toBanglaDigits(analysis.emptyTopics)}টি অধ্যায় ফাঁকা
                </span>
              ) : (
                <span className="rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-[10.5px] font-extrabold text-ok">
                  সব অধ্যায়ে প্রশ্ন আছে
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-muted leading-relaxed">
              মোট {toBanglaDigits(questions.length)}টি প্রশ্ন · ফাঁকা BCS সাল:{' '}
              {toBanglaDigits(analysis.emptyEditions)}টি · আনট্যাগড:{' '}
              {toBanglaDigits(analysis.untaggedCount)}টি
              {totalAlerts > 0 ? ' — ক্লিক করে সরাসরি প্রশ্ন যোগ বা AI তৈরি করুন।' : ''}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4.5 w-4.5 shrink-0 text-ink-muted" />
        ) : (
          <ChevronDown className="h-4.5 w-4.5 shrink-0 text-ink-muted" />
        )}
      </button>

      {open && (
        <div className="border-t border-line p-5 sm:p-6 space-y-5">
          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-line bg-canvas/60 px-3 py-2.5">
              <p className="text-[10.5px] font-bold text-ink-soft">মোট প্রশ্নব্যাংক</p>
              <p className="text-lg font-extrabold text-ink tabular-nums">
                {toBanglaDigits(questions.length)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-canvas/60 px-3 py-2.5">
              <p className="text-[10.5px] font-bold text-ink-soft">ফাঁকা / কম অধ্যায়</p>
              <p className="text-lg font-extrabold text-warn tabular-nums">
                {toBanglaDigits(analysis.emptyTopics)}{' '}
                <span className="text-xs font-bold text-ink-muted">
                  / {toBanglaDigits(analysis.lowTopics)} কম
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-line bg-canvas/60 px-3 py-2.5">
              <p className="text-[10.5px] font-bold text-ink-soft">BCS ট্যাগযুক্ত প্রশ্ন</p>
              <p className="text-lg font-extrabold text-emerald-deep tabular-nums">
                {toBanglaDigits(analysis.taggedCount)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-canvas/60 px-3 py-2.5">
              <p className="text-[10.5px] font-bold text-ink-soft">ফাঁকা BCS সাল</p>
              <p className="text-lg font-extrabold text-ink tabular-nums">
                {toBanglaDigits(analysis.emptyEditions)}
                <span className="text-xs font-semibold text-ink-muted">
                  {' '}
                  / {toBanglaDigits(analysis.editions.length)}
                </span>
              </p>
            </div>
          </div>

          {/* Inner Tab Switch */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-3">
            <button
              type="button"
              onClick={() => setViewTab('syllabus')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                viewTab === 'syllabus'
                  ? 'border-ok-line bg-emerald-deep text-white'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              সিলেবাস অধ্যায়
            </button>
            <button
              type="button"
              onClick={() => setViewTab('archive')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                viewTab === 'archive'
                  ? 'border-ok-line bg-emerald-deep text-white'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              BCS আর্কাইভ (১০–৪৬)
            </button>
            <button
              type="button"
              onClick={() => setViewTab('games')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                viewTab === 'games'
                  ? 'border-ok-line bg-emerald-deep text-white'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              মিনি-গেম প্রস্তুতি
            </button>
          </div>

          {/* Tab 1: Syllabus Topic Gaps */}
          {viewTab === 'syllabus' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-[11px] font-bold">
                  {(
                    [
                      ['empty', `ফাঁকা (${toBanglaDigits(analysis.emptyTopics)})`],
                      ['low', `কম / ফাঁকা (${toBanglaDigits(analysis.emptyTopics + analysis.lowTopics)})`],
                      ['all', `সব (${toBanglaDigits(analysis.totalTopics)})`],
                    ] as Array<[GapFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                        filter === id
                          ? 'bg-emerald-deep text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTopics.length === 0 ? (
                <div className="rounded-xl border border-ok-line bg-ok-bg/60 p-4 text-center text-xs font-bold text-ok">
                  এই ফিল্টারে কোনো ফাঁকা অধ্যায় নেই! দারুণ কভারেজ।
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                  {filteredTopics.map((row) => (
                    <div
                      key={row.topicId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-line bg-canvas/55 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                              row.count === 0
                                ? 'bg-bad-bg text-bad border border-bad-line'
                                : row.count < 5
                                  ? 'bg-warn-bg text-warn border border-warn-line'
                                  : 'bg-ok-bg text-ok border border-ok-line'
                            }`}
                          >
                            {toBanglaDigits(row.count)}টি
                          </span>
                          <span className="text-[11px] font-semibold text-ink-soft truncate">
                            {row.subjectTitle}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-bold text-ink leading-snug">
                          {row.topicTitle}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPrefillSingleAdd(row.subjectTitle, row.topicTitle)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold text-ink hover:border-emerald-brand cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          একক যোগ
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrefillBulkImport(row.subjectTitle)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold text-ink hover:border-emerald-brand cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          বাল্ক
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadGapTemplate(row.subjectTitle, row.topicTitle)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold text-ink-muted hover:text-ink cursor-pointer"
                          title="JSON টেমপ্লেট ডাউনলোড"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onPrefillAiGenerate(
                              `${row.subjectTitle} — ${row.topicTitle} (BCS মানের MCQ)`,
                              row.subjectTitle,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-ok-line bg-emerald-tint px-2 py-1 text-[11px] font-bold text-emerald-deep hover:brightness-95 cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" />
                          AI
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: BCS Archive Edition Coverage */}
          {viewTab === 'archive' && (
            <div className="space-y-3">
              <p className="text-xs text-ink-muted leading-relaxed">
                প্রশ্ন বা ব্যাখ্যার ভেতরে <span className="font-bold text-ink">৪৫তম বিসিএস</span> বা{' '}
                <span className="font-bold text-ink">40th BCS</span> ধরনের ট্যাগ থাকলে তা স্বয়ংক্রিয়ভাবে BCS আর্কাইভে যোগ হয়। ফাঁকা সালটিতে ক্লিক করে প্রশ্ন যোগ বা AI তৈরি করুন।
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-72 overflow-y-auto pr-1">
                {analysis.editions.map((ed) => {
                  const empty = ed.count === 0;
                  const low = ed.count > 0 && ed.count < 10;
                  return (
                    <button
                      key={ed.edition}
                      type="button"
                      onClick={() =>
                        onPrefillBulkImport(`${toBanglaDigits(ed.edition)}তম বিসিএস`)
                      }
                      className={`rounded-xl border p-2 text-center transition-colors cursor-pointer ${
                        empty
                          ? 'border-bad-line bg-bad-bg/60 text-bad hover:bg-bad-bg'
                          : low
                            ? 'border-warn-line bg-warn-bg/60 text-warn hover:bg-warn-bg'
                            : 'border-ok-line bg-ok-bg/60 text-ok hover:bg-ok-bg'
                      }`}
                      title="ক্লিক করে এই BCS সালের জন্য বাল্ক আপলোড খুলুন"
                    >
                      <p className="text-[11px] font-extrabold leading-tight">
                        {ed.label}
                      </p>
                      <p className="text-[10.5px] font-bold mt-0.5 tabular-nums opacity-85">
                        {toBanglaDigits(ed.count)}টি
                      </p>
                    </button>
                  );
                })}
              </div>
              {analysis.untaggedCount > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-warn-line bg-warn-bg/50 px-3.5 py-2.5 text-[11.5px] text-warn">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    আপনার প্রশ্নব্যাংকের{' '}
                    <strong className="tabular-nums">
                      {toBanglaDigits(analysis.untaggedCount)}টি
                    </strong>{' '}
                    প্রশ্নে কোনো BCS সালের ট্যাগ নেই, তাই সেগুলো BCS আর্কাইভ ফিল্টারে দেখাচ্ছে না।
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Mini-Game Readiness */}
          {viewTab === 'games' && (
            <div className="space-y-3">
              <p className="text-xs text-ink-muted leading-relaxed">
                মিনি-গেমগুলো এখন সরাসরি আপনার মূল প্রশ্নব্যাংক থেকে প্রশ্ন তৈরি করে। কোনো গেমে পর্যাপ্ত প্রশ্ন না থাকলে শুধু তখনই নমুনা সেট ব্যাকআপ হিসেবে চলে।
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    title: 'ট্রু/ফলস বজ্রপাত',
                    count: analysis.games.tfPool,
                    need: 6,
                    ready: analysis.games.tfReady,
                    hint: 'সংক্ষিপ্ত ৪-অপশনের যেকোনো MCQ থেকে অটো তৈরি হয়।',
                  },
                  {
                    title: 'মেমোরি ম্যাচ',
                    count: analysis.games.memPairs,
                    need: 6,
                    ready: analysis.games.memReady,
                    hint: 'সংক্ষিপ্ত প্রশ্ন ও এক-দুই শব্দের উত্তর থাকলে সবচেয়ে ভালো জোড়া হয়।',
                  },
                  {
                    title: 'টাইমলাইন সাজানো',
                    count: analysis.games.tlEvents,
                    need: 5,
                    ready: analysis.games.tlReady,
                    hint: 'যেসব প্রশ্নের সঠিক উত্তরে ৪ সংখ্যার সাল (যেমন ১৯৫২, ১৯৭১) আছে সেগুলো নেয়।',
                  },
                  {
                    title: 'ওয়ার্ড পাজল (EN / BN)',
                    count: analysis.games.wpEn + analysis.games.wpBn,
                    need: 4,
                    ready: analysis.games.wpEn + analysis.games.wpBn >= 4,
                    hint: `ইংরেজি এক-শব্দ উত্তর: ${toBanglaDigits(analysis.games.wpEn)}টি · বাংলা এক-শব্দ উত্তর: ${toBanglaDigits(analysis.games.wpBn)}টি।`,
                  },
                ].map((g) => (
                  <div
                    key={g.title}
                    className={`rounded-xl border p-3.5 space-y-1 ${
                      g.ready
                        ? 'border-ok-line bg-ok-bg/50'
                        : 'border-warn-line bg-warn-bg/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ink">{g.title}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          g.ready
                            ? 'bg-emerald-deep text-white'
                            : 'bg-warn text-white'
                        }`}
                      >
                        {g.ready
                          ? `চালু (${toBanglaDigits(g.count)}টি)`
                          : `প্রয়োজন ${toBanglaDigits(g.need)}+ (আছে ${toBanglaDigits(g.count)})`}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted leading-snug">{g.hint}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
