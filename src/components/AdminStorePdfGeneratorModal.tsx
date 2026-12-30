import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  Download,
  FilePlus2,
  FileText,
  Globe,
  Loader2,
  PenTool,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  STORE_TOPIC_SUGGESTIONS,
  formatFileSizeLabel,
  generateAiStoreEbook,
  triggerPdfBlobDownload,
  type StoreEbookPayload,
} from '../lib/storeApi';
import {
  buildStoreBankGuidePdfFile,
  buildStoreEbookPdfFile,
  type StorePdfTheme,
} from '../lib/storePdfGenerator';

export interface GeneratedStorePdfPayload {
  file: File;
  title: string;
  topic: string;
  description: string;
  highlights: string[];
  pageCount: number;
}

interface AdminStorePdfGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  githubConfigured?: boolean;
  initialTitle?: string;
  initialTopic?: string;
  onApplyToStore: (payload: GeneratedStorePdfPayload) => Promise<void> | void;
  onToast: (msg: string) => void;
}

type StudioTab = 'bank' | 'ai' | 'custom';

function parseCustomMarkdownToEbook(input: {
  title: string;
  subtitle: string;
  topic: string;
  rawBody: string;
}): StoreEbookPayload {
  const lines = input.rawBody.replace(/\r\n?/g, '\n').split('\n');
  const chapters: StoreEbookPayload['chapters'] = [];
  let current: StoreEbookPayload['chapters'][number] | null = null;

  const ensureChapter = () => {
    if (!current) {
      current = {
        heading: input.title || 'মূল আলোচনা',
        summaryPoints: [],
        keyFacts: [],
        shortcutTip: '',
      };
      chapters.push(current);
    }
    return current;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#{1,3}\s+/.test(line)) {
      const heading = line.replace(/^#{1,3}\s+/, '').trim();
      if (heading) {
        current = {
          heading,
          summaryPoints: [],
          keyFacts: [],
          shortcutTip: '',
        };
        chapters.push(current);
      }
      continue;
    }

    const ch = ensureChapter();

    const tipMatch = /^(?:!|শর্টকাট[:：]|টেকনিক[:：])\s*(.+)$/i.exec(line);
    if (tipMatch) {
      ch.shortcutTip = ch.shortcutTip
        ? `${ch.shortcutTip} ${tipMatch[1].trim()}`
        : tipMatch[1].trim();
      continue;
    }

    const kvMatch = /^([^:ঃ]{2,45})[:：]\s*(.{3,})$/.exec(line.replace(/^[-*•]\s+/, ''));
    if (kvMatch && line.includes(':') && !/^https?:/i.test(line)) {
      ch.keyFacts.push({
        label: kvMatch[1].trim(),
        detail: kvMatch[2].trim(),
      });
      continue;
    }

    ch.summaryPoints.push(line.replace(/^[-*•]\s+/, '').trim());
  }

  return {
    bookTitle: input.title.trim() || 'বিসিএস প্রিমিয়াম স্টাডি নোট',
    subtitle: input.subtitle.trim() || 'সংক্ষিপ্ত ও গুরুত্বপূর্ণ তথ্য সংকলন',
    topic: input.topic.trim() || 'সাধারণ প্রস্তুতি',
    description: `${input.title.trim() || 'বিসিএস প্রিমিয়াম নোট'} — পরীক্ষার শেষ মুহূর্তের দ্রুত রিভিশনের জন্য সাজানো গোছানো ডিজিটাল PDF নোট।`,
    highlights: chapters.slice(0, 4).map((c) => c.heading),
    chapters: chapters.filter(
      (c) => c.summaryPoints.length > 0 || c.keyFacts.length > 0 || Boolean(c.shortcutTip),
    ),
    mcqs: [],
  };
}

export const AdminStorePdfGeneratorModal: React.FC<AdminStorePdfGeneratorModalProps> = ({
  open,
  onClose,
  questions,
  githubConfigured = false,
  initialTitle = '',
  initialTopic = '',
  onApplyToStore,
  onToast,
}) => {
  const [tab, setTab] = useState<StudioTab>('bank');
  const [theme, setTheme] = useState<StorePdfTheme>('cream');

  // Common cover info
  const [bookTitle, setBookTitle] = useState(
    initialTitle || '৪৭তম বিসিএস সুপার সাজেশন সংকলন',
  );
  const [subtitle, setSubtitle] = useState(
    'বাছাইকৃত প্রশ্ন, নির্ভুল সমাধান ও শর্টকাট নোট',
  );
  const [topic, setTopic] = useState(initialTopic || STORE_TOPIC_SUGGESTIONS[9]);

  // Tab 1: Question Bank -> PDF
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [keywordFilter, setKeywordFilter] = useState('');
  const [maxCount, setMaxCount] = useState<number>(100);
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [bankAnswerMode, setBankAnswerMode] = useState<'inline' | 'appendix' | 'questions_only'>('inline');
  const [includeExplanations, setIncludeExplanations] = useState(true);

  // Tab 2: AI -> E-Book PDF
  const [aiInstructions, setAiInstructions] = useState('');
  const [aiChapterCount, setAiChapterCount] = useState<number>(4);
  const [aiMcqCount, setAiMcqCount] = useState<number>(8);
  const [aiIncludeShortcuts, setAiIncludeShortcuts] = useState(true);
  const [aiUseSearch, setAiUseSearch] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiEbook, setAiEbook] = useState<StoreEbookPayload | null>(null);
  const [aiIncludeMcqsInPdf, setAiIncludeMcqsInPdf] = useState(true);
  const [aiMcqAnswerMode, setAiMcqAnswerMode] = useState<'inline' | 'appendix'>('inline');

  // Tab 3: Custom Notes -> PDF
  const [customBody, setCustomBody] = useState(
    [
      '# বাংলাদেশের সংবিধানের মৌলিক তথ্য',
      '- সংবিধান কার্যকর হয়: ১৬ ডিসেম্বর ১৯৭২',
      '- মূল অনুচ্ছেদ সংখ্যা: ১৫৩টি ও তফসিল ৭টি',
      'সংশোধনী: মোট ১৭ বার সংশোধিত হয়েছে',
      '! ক্রম মনে রাখার সূত্র: ৭২-এ রচিত, ১৬ ডিসেম্বরে কার্যকর।',
      '',
      '# আন্তর্জাতিক সংগঠন ও সদরদপ্তর',
      '- জাতিসংঘ প্রতিষ্ঠিত: ২৪ অক্টোবর ১৯৪৫ (সদরদপ্তর: নিউইয়র্ক)',
      '- OIC প্রতিষ্ঠিত: ১৯৬৯ সাল (সদরদপ্তর: জেদ্দা)',
      'UNESCO: প্যারিস, ফ্রান্স',
    ].join('\n'),
  );

  // Build state
  const [buildingAction, setBuildingAction] = useState<'download' | 'apply' | null>(null);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    questions.forEach((q) => {
      const cat = (q.cat || 'সাধারণ').trim();
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [questions]);

  const filteredBankQuestions = useMemo(() => {
    const kw = keywordFilter.trim().toLowerCase();
    const catSet = new Set(selectedCats);
    let list = questions.filter((q) => {
      if (catSet.size > 0 && !catSet.has((q.cat || 'সাধারণ').trim())) return false;
      if (kw) {
        const hay = `${q.q} ${q.exp || ''} ${q.cat || ''} ${q.opts.join(' ')}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    if (shuffleOrder) {
      list = [...list].sort(() => Math.random() - 0.5);
    }
    if (maxCount > 0 && list.length > maxCount) {
      list = list.slice(0, maxCount);
    }
    return list;
  }, [questions, selectedCats, keywordFilter, maxCount, shuffleOrder]);

  if (!open || typeof document === 'undefined') return null;

  const toggleCat = (catName: string) => {
    setSelectedCats((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName],
    );
  };

  const handleGenerateAiDraft = async () => {
    setErrorMsg('');
    if (!topic.trim() && !bookTitle.trim() && !aiInstructions.trim()) {
      setErrorMsg('AI দিয়ে নোট তৈরি করতে বিষয় বা নির্দেশনা লিখুন।');
      return;
    }
    setAiBusy(true);
    try {
      const generated = await generateAiStoreEbook({
        title: bookTitle.trim() || undefined,
        topic: topic.trim() || bookTitle.trim() || 'বিসিএস প্রস্তুতি',
        instructions: aiInstructions.trim() || undefined,
        chapterCount: aiChapterCount,
        mcqCount: aiMcqCount,
        includeShortcuts: aiIncludeShortcuts,
        useWebSearch: aiUseSearch,
      });
      setAiEbook(generated);
      if (generated.bookTitle) setBookTitle(generated.bookTitle);
      if (generated.subtitle) setSubtitle(generated.subtitle);
      if (generated.topic) setTopic(generated.topic);
      onToast('AI দিয়ে নোট ড্রাফট তৈরি হয়েছে! এখন এডিট বা PDF তৈরি করুন।');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI দিয়ে নোট তৈরি করা যায়নি।';
      setErrorMsg(msg);
      onToast(msg);
    } finally {
      setAiBusy(false);
    }
  };

  const generateCurrentPdfPayload = async (): Promise<GeneratedStorePdfPayload> => {
    const controller = new AbortController();
    abortRef.current = controller;

    const cleanTitle = bookTitle.trim() || 'প্রজ্ঞাচর্চা প্রিমিয়াম নোট';
    const cleanSubtitle = subtitle.trim();
    const cleanTopic = topic.trim() || 'বিসিএস প্রস্তুতি';

    if (tab === 'bank') {
      if (filteredBankQuestions.length === 0) {
        throw new Error('প্রশ্নব্যাংক থেকে অন্তত ১টি প্রশ্ন নির্বাচন করুন।');
      }
      const grouped = new Map<string, Question[]>();
      filteredBankQuestions.forEach((q) => {
        const key = (q.cat || 'সাধারণ').trim();
        const arr = grouped.get(key) || [];
        arr.push(q);
        grouped.set(key, arr);
      });
      const sections = Array.from(grouped.entries()).map(([name, items]) => ({ name, items }));
      const res = await buildStoreBankGuidePdfFile({
        bookTitle: cleanTitle,
        subtitle: cleanSubtitle,
        topic: cleanTopic,
        sections,
        answerMode: bankAnswerMode,
        includeExplanations,
        theme,
        signal: controller.signal,
        onProgress: (_p, statusText) => setProgressLabel(statusText),
      });

      const secNames = sections.map((s) => s.name).slice(0, 4);
      const modeDesc =
        bankAnswerMode === 'inline'
          ? 'ব্যাখ্যাসহ সমাধান'
          : bankAnswerMode === 'appendix'
            ? 'শেষে উত্তরমালা পরিশিষ্ট'
            : 'মডেল অনুশীলন সেট';

      return {
        file: res.file,
        title: cleanTitle,
        topic: cleanTopic,
        description: `${cleanTitle} — মোট ${toBanglaDigits(filteredBankQuestions.length)}টি বাছাইকৃত প্রশ্ন ও ${modeDesc} সংকলিত প্রিমিয়াম A4 PDF গাইড বই।`,
        highlights: [
          `মোট ${toBanglaDigits(filteredBankQuestions.length)}টি বাছাইকৃত প্রশ্ন (${toBanglaDigits(res.pageCount)} পৃষ্ঠা)`,
          secNames.length ? `বিষয়: ${secNames.join(', ')}` : `বিষয়: ${cleanTopic}`,
          includeExplanations ? 'প্রতিটি প্রশ্নের বিস্তারিত সমাধান ও ব্যাখ্যাসহ' : 'প্রিন্ট ও মোবাইল রিডিং উপযোগী A4 ফরম্যাট',
        ],
        pageCount: res.pageCount,
      };
    }

    if (tab === 'ai') {
      if (!aiEbook) {
        throw new Error('আগে "AI দিয়ে ড্রাফট তৈরি করুন" বাটনে ক্লিক করে নোট জেনারেট করুন।');
      }
      const syncedEbook: StoreEbookPayload = {
        ...aiEbook,
        bookTitle: cleanTitle,
        subtitle: cleanSubtitle,
        topic: cleanTopic,
      };
      const res = await buildStoreEbookPdfFile({
        ebook: syncedEbook,
        theme,
        includeMcqs: aiIncludeMcqsInPdf,
        answerMode: aiMcqAnswerMode,
        signal: controller.signal,
        onProgress: (_p, statusText) => setProgressLabel(statusText),
      });
      return {
        file: res.file,
        title: cleanTitle,
        topic: cleanTopic,
        description:
          syncedEbook.description ||
          `${cleanTitle} — ${toBanglaDigits(syncedEbook.chapters.length)}টি অধ্যায়ে সাজানো বিসিএস ও সরকারি চাকরির প্রিমিয়াম স্টাডি নোট।`,
        highlights:
          syncedEbook.highlights.length > 0
            ? syncedEbook.highlights
            : [
                `${toBanglaDigits(syncedEbook.chapters.length)}টি অধ্যায়ে সাজানো সম্পূর্ণ নোট`,
                syncedEbook.mcqs.length > 0 ? `${toBanglaDigits(syncedEbook.mcqs.length)}টি প্র্যাকটিস MCQ ও ব্যাখ্যা` : 'সহজবোধ্য বুলেট ও শর্টকাট ফরম্যাট',
                `মোট ${toBanglaDigits(res.pageCount)} পৃষ্ঠা প্রিমিয়াম PDF`,
              ],
        pageCount: res.pageCount,
      };
    }

    // Tab 3: Custom markdown/text -> PDF
    const customEbook = parseCustomMarkdownToEbook({
      title: cleanTitle,
      subtitle: cleanSubtitle,
      topic: cleanTopic,
      rawBody: customBody,
    });
    if (customEbook.chapters.length === 0) {
      throw new Error('PDF তৈরির জন্য নিচের বক্সে অন্তত কিছু নোট লিখুন।');
    }
    const res = await buildStoreEbookPdfFile({
      ebook: customEbook,
      theme,
      includeMcqs: false,
      signal: controller.signal,
      onProgress: (_p, statusText) => setProgressLabel(statusText),
    });
    return {
      file: res.file,
      title: cleanTitle,
      topic: cleanTopic,
      description: customEbook.description,
      highlights: [
        ...customEbook.highlights.slice(0, 3),
        `মোট ${toBanglaDigits(res.pageCount)} পৃষ্ঠা (প্রিন্ট ও মোবাইল উপযোগী)`,
      ],
      pageCount: res.pageCount,
    };
  };

  const handleBuildAction = async (mode: 'download' | 'apply') => {
    setErrorMsg('');
    setBuildingAction(mode);
    setProgressLabel('প্রস্তুত হচ্ছে...');
    try {
      const payload = await generateCurrentPdfPayload();
      if (mode === 'download') {
        triggerPdfBlobDownload(payload.file, payload.file.name);
        onToast(
          `PDF ডাউনলোড হয়েছে (${toBanglaDigits(payload.pageCount)} পৃষ্ঠা · ${formatFileSizeLabel(payload.file.size)})`,
        );
      } else {
        setProgressLabel(
          githubConfigured ? 'GitHub স্টোরেজে আপলোড হচ্ছে...' : 'স্টোর প্রোডাক্টে যুক্ত হচ্ছে...',
        );
        await onApplyToStore(payload);
      }
    } catch (err) {
      if ((err as Error)?.message !== 'cancelled') {
        const msg = err instanceof Error ? err.message : 'PDF তৈরি করা যায়নি।';
        setErrorMsg(msg);
        onToast(msg);
      }
    } finally {
      abortRef.current = null;
      setBuildingAction(null);
      setProgressLabel('');
    }
  };

  const handleClose = () => {
    if (buildingAction) {
      abortRef.current?.abort();
    }
    onClose();
  };

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-[#06150f]/70 p-2.5 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="স্টোর অটো PDF জেনারেটর"
    >
      <div className="animate-modal-enter flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
        {/* Header */}
        <div className="hero-surface flex items-center justify-between gap-3 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-[#f0d07a]">
              <FilePlus2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm sm:text-base font-extrabold text-white">
                স্টোর অটো PDF জেনারেটর
              </h3>
              <p className="truncate text-[11px] text-white/80">
                বিক্রির উপযোগী প্রিমিয়াম বাংলা A4 গাইড বই ও নোট PDF তৈরি করে সরাসরি স্টোরে দিন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Source Mode Switcher */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-line bg-canvas/70 p-1">
            {(
              [
                { id: 'bank', label: 'প্রশ্নব্যাংক বই', Icon: BookOpen },
                { id: 'ai', label: 'AI নোট ও ই-বুক', Icon: Sparkles },
                { id: 'custom', label: 'নিজের লেখা PDF', Icon: PenTool },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={Boolean(buildingAction)}
                onClick={() => {
                  setTab(id);
                  setErrorMsg('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11.5px] sm:text-xs font-bold transition-colors cursor-pointer ${
                  tab === id
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${tab === id ? 'text-[#f0d07a]' : ''}`} />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {/* Shared Cover & Branding Settings */}
          <div className="rounded-2xl border border-line bg-canvas/45 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] font-bold text-ink mb-1">
                  বই / PDF-এর শিরোনাম
                </label>
                <input
                  type="text"
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="যেমন: সংবিধান ও মুক্তিযুদ্ধ মাস্টার নোট"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold text-ink mb-1">
                  ক্যাটাগরি / ট্যাগ
                </label>
                <input
                  type="text"
                  list="store-pdf-topic-suggestions"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="যেমন: বাংলাদেশ বিষয়াবলি"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                />
                <datalist id="store-pdf-topic-suggestions">
                  {STORE_TOPIC_SUGGESTIONS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-7">
                <label className="block text-[11.5px] font-bold text-ink mb-1">
                  কভার সাবটাইটেল
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="বাছাইকৃত প্রশ্ন, ব্যাখ্যা ও শর্টকাট"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11.5px] font-bold text-ink mb-1">
                  বইয়ের পেপার থিম
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'cream', label: 'ক্রিম বই' },
                      { id: 'emerald', label: 'এমারেল্ড' },
                      { id: 'classic', label: 'ক্লাসিক' },
                    ] as const
                  ).map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setTheme(th.id)}
                      className={`rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                        theme === th.id
                          ? 'border-emerald-brand bg-emerald-tint text-emerald-deep'
                          : 'border-line bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* TAB 1: QUESTION BANK GUIDEBOOK */}
          {tab === 'bank' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-ink">
                  বিষয় নির্বাচন করুন ({selectedCats.length === 0 ? 'সব বিষয়' : `${toBanglaDigits(selectedCats.length)}টি নির্বাচিত`})
                </p>
                {selectedCats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedCats([])}
                    className="text-[11px] font-bold text-emerald-brand hover:underline cursor-pointer"
                  >
                    সব বিষয় নিন
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto rounded-2xl border border-line bg-canvas/40 p-2.5">
                {categoryStats.length === 0 ? (
                  <p className="text-xs text-ink-soft py-2 px-1">
                    প্রশ্নব্যাংকে কোনো প্রশ্ন পাওয়া যায়নি।
                  </p>
                ) : (
                  categoryStats.map((cat) => {
                    const active = selectedCats.includes(cat.name);
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => toggleCat(cat.name)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-brand bg-emerald-deep text-white'
                            : 'border-line bg-surface text-ink-muted hover:border-emerald-brand/50 hover:text-ink'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-[#f0d07a]" />}
                        <span>{cat.name}</span>
                        <span className="opacity-70 tabular-nums">({toBanglaDigits(cat.count)})</span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">
                    কীওয়ার্ড ফিল্টার (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={keywordFilter}
                    onChange={(e) => setKeywordFilter(e.target.value)}
                    placeholder="যেমন: সংবিধান, ৪৬তম..."
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">
                    সর্বোচ্চ প্রশ্ন সংখ্যা
                  </label>
                  <select
                    value={maxCount}
                    onChange={(e) => setMaxCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                  >
                    <option value={50}>৫০টি প্রশ্ন</option>
                    <option value={100}>১০০টি প্রশ্ন</option>
                    <option value={200}>২০০টি প্রশ্ন</option>
                    <option value={300}>৩০০টি প্রশ্ন</option>
                    <option value={500}>৫০০টি প্রশ্ন</option>
                    <option value={0}>সব নির্বাচিত প্রশ্ন</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">
                    উত্তর দেখানোর ধরন
                  </label>
                  <select
                    value={bankAnswerMode}
                    onChange={(e) =>
                      setBankAnswerMode(
                        e.target.value as 'inline' | 'appendix' | 'questions_only',
                      )
                    }
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                  >
                    <option value="inline">প্রশ্নের নিচেই উত্তর ও ব্যাখ্যা</option>
                    <option value="appendix">শেষে উত্তরমালা পরিশিষ্ট</option>
                    <option value="questions_only">শুধু প্রশ্নপত্র (অনুশীলন)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-brand/25 bg-emerald-tint/35 px-3.5 py-2.5 text-xs">
                <span className="font-bold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                  মোট নির্বাচিত: {toBanglaDigits(filteredBankQuestions.length)}টি প্রশ্ন
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {bankAnswerMode === 'inline' && (
                    <label className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeExplanations}
                        onChange={(e) => setIncludeExplanations(e.target.checked)}
                        className="accent-emerald-deep"
                      />
                      ব্যাখ্যা রাখুন
                    </label>
                  )}
                  <label className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shuffleOrder}
                      onChange={(e) => setShuffleOrder(e.target.checked)}
                      className="accent-emerald-deep"
                    />
                    এলোমেলো (Shuffle)
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AI E-BOOK GENERATOR */}
          {tab === 'ai' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-brass-line bg-brass-tint/30 p-3.5 space-y-3">
                <div>
                  <label className="block text-[11.5px] font-bold text-ink mb-1">
                    কোন টপিক / সিলেবাসের ওপর বই বানাতে চান? (বিস্তারিত নির্দেশনা)
                  </label>
                  <textarea
                    rows={3}
                    value={aiInstructions}
                    onChange={(e) => setAiInstructions(e.target.value)}
                    placeholder="যেমন: ৪৭তম বিসিএস প্রিলির জন্য বাংলাদেশের সংবিধানের মূল বৈশিষ্ট্য, মৌলিক অধিকার ও গুরুত্বপূর্ণ সংশোধনীসমূহ সহজ শর্টকাটসহ সাজিয়ে দাও।"
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-ink mb-1">অধ্যায়</label>
                    <select
                      value={aiChapterCount}
                      onChange={(e) => setAiChapterCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink"
                    >
                      {[2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {toBanglaDigits(n)}টি অধ্যায়
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-ink mb-1">প্র্যাকটিস MCQ</label>
                    <select
                      value={aiMcqCount}
                      onChange={(e) => setAiMcqCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink"
                    >
                      {[0, 5, 8, 10, 15].map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? 'MCQ ছাড়া' : `${toBanglaDigits(n)}টি MCQ`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiIncludeShortcuts}
                      onChange={(e) => setAiIncludeShortcuts(e.target.checked)}
                      className="accent-emerald-deep"
                    />
                    শর্টকাট টিপস
                  </label>
                  <label className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiUseSearch}
                      onChange={(e) => setAiUseSearch(e.target.checked)}
                      className="accent-emerald-deep"
                    />
                    <Globe className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                    ওয়েব সার্চ
                  </label>
                </div>

                <button
                  type="button"
                  disabled={aiBusy || Boolean(buildingAction)}
                  onClick={() => void handleGenerateAiDraft()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-deep py-2.5 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {aiBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI দিয়ে নোট তৈরি হচ্ছে...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      {aiEbook ? 'AI দিয়ে নতুন করে তৈরি করুন' : 'AI দিয়ে নোট ড্রাফট তৈরি করুন'}
                    </>
                  )}
                </button>
              </div>

              {aiEbook && (
                <div className="rounded-2xl border border-emerald-brand/30 bg-surface p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                      প্রস্তুত ড্রাফট ({toBanglaDigits(aiEbook.chapters.length)} অধ্যায় · {toBanglaDigits(aiEbook.mcqs.length)} MCQ)
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                      {aiEbook.mcqs.length > 0 && (
                        <>
                          <label className="inline-flex items-center gap-1 font-semibold text-ink cursor-pointer">
                            <input
                              type="checkbox"
                              checked={aiIncludeMcqsInPdf}
                              onChange={(e) => setAiIncludeMcqsInPdf(e.target.checked)}
                              className="accent-emerald-deep"
                            />
                            MCQ রাখুন
                          </label>
                          {aiIncludeMcqsInPdf && (
                            <select
                              value={aiMcqAnswerMode}
                              onChange={(e) =>
                                setAiMcqAnswerMode(e.target.value as 'inline' | 'appendix')
                              }
                              className="rounded-lg border border-line bg-canvas px-2 py-1 text-[11px] font-bold"
                            >
                              <option value="inline">নিচেই উত্তর</option>
                              <option value="appendix">শেষে উত্তরমালা</option>
                            </select>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
                    {aiEbook.chapters.map((ch, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-line bg-canvas/55 p-2.5 space-y-1.5"
                      >
                        <input
                          type="text"
                          value={ch.heading}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAiEbook((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    chapters: prev.chapters.map((item, i) =>
                                      i === idx ? { ...item, heading: val } : item,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          className="w-full rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-extrabold text-ink outline-none focus:border-emerald-brand"
                        />
                        <textarea
                          rows={Math.min(5, Math.max(2, ch.summaryPoints.length))}
                          value={ch.summaryPoints.join('\n')}
                          onChange={(e) => {
                            const lines = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            setAiEbook((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    chapters: prev.chapters.map((item, i) =>
                                      i === idx ? { ...item, summaryPoints: lines } : item,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] leading-relaxed text-ink-muted outline-none focus:border-emerald-brand"
                        />
                        {ch.shortcutTip && (
                          <input
                            type="text"
                            value={ch.shortcutTip}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAiEbook((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      chapters: prev.chapters.map((item, i) =>
                                        i === idx ? { ...item, shortcutTip: val } : item,
                                      ),
                                    }
                                  : prev,
                              );
                            }}
                            placeholder="শর্টকাট টিপস..."
                            className="w-full rounded-lg border border-brass-line bg-brass-tint/40 px-2.5 py-1 text-[11px] font-semibold text-ink outline-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CUSTOM TEXT TO E-BOOK PDF */}
          {tab === 'custom' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-ink">
                  আপনার নোট বা কনটেন্ট লিখুন / পেস্ট করুন
                </label>
                <span className="text-[11px] text-ink-soft">
                  # অধ্যায় · - পয়েন্ট · ! শর্টকাট
                </span>
              </div>
              <textarea
                rows={10}
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
                placeholder={'# অধ্যায় ১: ...\n- প্রথম তথ্য\nশিরোনাম: বিস্তারিত তথ্য\n! শর্টকাট: মনে রাখার কৌশল'}
                className="w-full rounded-2xl border border-line bg-canvas/50 px-3.5 py-3 text-xs leading-relaxed text-ink outline-none focus:border-emerald-brand font-sans"
              />
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-bad-line bg-bad-bg px-3.5 py-2 text-xs font-bold text-bad">
              {errorMsg}
            </p>
          )}

          {buildingAction && progressLabel && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-brand/30 bg-emerald-tint/40 px-3.5 py-2.5 text-xs font-bold text-emerald-deep">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>{progressLabel}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-line bg-canvas/60 px-4 py-3.5 sm:px-5">
          <button
            type="button"
            disabled={Boolean(buildingAction) || aiBusy}
            onClick={() => void handleBuildAction('download')}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-bold text-ink hover:border-emerald-brand/60 disabled:opacity-60 cursor-pointer"
          >
            {buildingAction === 'download' ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
            ) : (
              <Download className="h-4 w-4 text-emerald-brand" />
            )}
            PDF ডাউনলোড করে দেখুন
          </button>

          <button
            type="button"
            disabled={Boolean(buildingAction) || aiBusy}
            onClick={() => void handleBuildAction('apply')}
            className="btn-primary h-10 px-5 text-xs font-extrabold disabled:opacity-60"
          >
            {buildingAction === 'apply' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : githubConfigured ? (
              <Upload className="h-4 w-4" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            {githubConfigured
              ? 'PDF তৈরি করে স্টোরে আপলোড করুন'
              : 'PDF তৈরি করে প্রোডাক্টে যুক্ত করুন'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
