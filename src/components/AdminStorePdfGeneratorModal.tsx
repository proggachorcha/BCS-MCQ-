import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FilePlus2,
  FileText,
  Globe,
  Loader2,
  PenTool,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  STORE_TOPIC_SUGGESTIONS,
  formatFileSizeLabel,
  generateAiStoreAutoFill,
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
  priceBdt?: number;
  originalPriceBdt?: number;
  durationDays?: number;
  autoPublish?: boolean;
}

interface AdminStorePdfGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  githubConfigured?: boolean;
  initialTitle?: string;
  initialTopic?: string;
  initialTab?: StudioTab;
  onApplyToStore: (payload: GeneratedStorePdfPayload) => Promise<void> | void;
  onToast: (msg: string) => void;
}

type StudioTab = 'auto' | 'ai' | 'custom';
type AutoPackageMode = 'big_bank' | 'recent_special';
type AutoStep = 'pick' | 'approve';

const THEME_LABELS: Record<StorePdfTheme, string> = {
  cream: 'ক্রিম বই',
  emerald: 'এমারেল্ড',
  classic: 'ক্লাসিক',
};

const BIG_BANK_COUNTS = [200, 300, 400, 500] as const;
const SPECIAL_COUNTS = [50, 100, 150] as const;

const RECENT_AI_SOURCE_RE =
  /ai|এআই|gemini|generated|রিসেন্ট|সাম্প্রতিক|আপডেট|স্পেশাল|special|recent|current|কারেন্ট|model|অ্যাডমিন/i;

function computeSmartLocalAutoFill(input: {
  mode: AutoPackageMode;
  mcqCount: number;
  subjects: string[];
  customHint: string;
}) {
  const { mode, mcqCount, subjects, customHint } = input;
  const primarySubject = subjects[0] || (mode === 'recent_special' ? 'সাম্প্রতিক ও AI স্পেশাল' : 'বিসিএস সমন্বিত');
  const defaultPrice =
    mcqCount >= 400 ? 179 : mcqCount >= 300 ? 149 : mcqCount >= 200 ? 119 : mcqCount >= 100 ? 79 : 49;
  const title =
    mode === 'recent_special'
      ? customHint
        ? `${customHint.slice(0, 38)} (${toBanglaDigits(mcqCount)} MCQ)`
        : `স্পেশাল সাম্প্রতিক ও AI সাজেশন (${toBanglaDigits(mcqCount)} MCQ)`
      : subjects.length === 1
        ? `${primarySubject} মেগা সাজেশন (${toBanglaDigits(mcqCount)} MCQ)`
        : `বিসিএস সুপার সাজেশন সংকলন (${toBanglaDigits(mcqCount)} MCQ)`;

  const subtitle =
    mode === 'recent_special'
      ? 'বাছাইকৃত গুরুত্বপূর্ণ ও সাম্প্রতিক প্রশ্নাবলি, ব্যাখ্যাসহ সমাধান'
      : 'প্রশ্নব্যাংক থেকে বাছাইকৃত পূর্ণাঙ্গ MCQ ও নির্ভুল ব্যাখ্যা';

  const topic =
    mode === 'recent_special'
      ? 'রিসেন্ট স্পেশাল'
      : subjects.length === 1
        ? primarySubject
        : 'পূর্ণাঙ্গ সাজেশন';

  const subjectText = subjects.length > 0 ? subjects.slice(0, 4).join(', ') : 'সব গুরুত্বপূর্ণ বিষয়';
  const description =
    mode === 'recent_special'
      ? `${title} — পরীক্ষায় আসার মতো গুরুত্বপূর্ণ ও সাম্প্রতিক ${toBanglaDigits(mcqCount)}টি বাছাইকৃত MCQ ও সমাধান সংকলিত প্রিমিয়াম A4 PDF নোট। শেষ মুহূর্তের দ্রুত ও নির্ভুল প্রস্তুতির জন্য আদর্শ।`
      : `${title} — ${subjectText} থেকে বাছাইকৃত মোট ${toBanglaDigits(mcqCount)}টি প্রশ্ন ও ব্যাখ্যাসহ সমাধান। মোবাইল ও প্রিন্ট ফ্রেন্ডলি পরিষ্কার A4 ফরম্যাটে সাজানো।`;

  const highlights = [
    `মোট ${toBanglaDigits(mcqCount)}টি যাচাইকৃত ও বাছাইকৃত MCQ`,
    subjects.length > 0 ? `বিষয়: ${subjectText}` : 'বিসিএস ও সরকারি চাকরির পূর্ণাঙ্গ সিলেবাস',
    'প্রতিটি প্রশ্নের নির্ভুল উত্তর ও সহজ ব্যাখ্যা',
    'মোবাইলে জুম করে পড়ার উপযোগী পরিষ্কার A4 PDF',
  ];

  return {
    title,
    subtitle,
    topic,
    description,
    highlights,
    priceBdt: defaultPrice,
    originalPriceBdt: defaultPrice * 2,
    durationDays: 365,
  };
}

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
  initialTab = 'auto',
  onApplyToStore,
  onToast,
}) => {
  const [tab, setTab] = useState<StudioTab>(initialTab);
  const [theme, setTheme] = useState<StorePdfTheme>('cream');

  // Auto-Fill & Approval Studio state
  const [autoMode, setAutoMode] = useState<AutoPackageMode>('big_bank');
  const [autoStep, setAutoStep] = useState<AutoStep>('pick');
  const [autoCount, setAutoCount] = useState<number>(200);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [showSubjects, setShowSubjects] = useState(false);
  const [autoHint, setAutoHint] = useState('');
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [bankAnswerMode, setBankAnswerMode] = useState<'inline' | 'appendix' | 'questions_only'>('inline');
  const [includeExplanations, setIncludeExplanations] = useState(true);
  const [autoFillBusy, setAutoFillBusy] = useState(false);
  const [autoFillNote, setAutoFillNote] = useState('');

  // Editable Approval / Cover Fields (auto-filled by AI)
  const [bookTitle, setBookTitle] = useState(initialTitle || '');
  const [subtitle, setSubtitle] = useState('বাছাইকৃত প্রশ্ন, নির্ভুল সমাধান ও শর্টকাট নোট');
  const [topic, setTopic] = useState(initialTopic || STORE_TOPIC_SUGGESTIONS[9]);
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [priceBdt, setPriceBdt] = useState('119');
  const [originalPriceBdt, setOriginalPriceBdt] = useState('249');
  const [durationDays, setDurationDays] = useState('365');
  const [showCoverOptions, setShowCoverOptions] = useState(false);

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
  const [showAiOptions, setShowAiOptions] = useState(false);
  const [showAiDraftEditor, setShowAiDraftEditor] = useState(false);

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

  // Smart question selection for both Big Bank (200-500) & Recent/AI Special (50-150)
  const autoSelection = useMemo(() => {
    const catSet = new Set(selectedCats);
    const basePool = questions.filter((q) =>
      catSet.size > 0 ? catSet.has((q.cat || 'সাধারণ').trim()) : true,
    );

    if (autoMode === 'recent_special') {
      const aiTagged: Question[] = [];
      const cloudAdded: Question[] = [];
      const others: Question[] = [];
      for (const q of basePool) {
        const metaText = `${q.submissionSource || ''} ${q.cat || ''}`.trim();
        if (q.auto || (metaText && RECENT_AI_SOURCE_RE.test(metaText))) {
          aiTagged.push(q);
        } else if (q.src === 'cloud' || q.src === 'submitted') {
          cloudAdded.push(q);
        } else {
          others.push(q);
        }
      }
      // Show newest-appended items first within each bucket
      const combined = [
        ...aiTagged.reverse(),
        ...cloudAdded.reverse(),
        ...others.reverse(),
      ];
      const chosen = combined.slice(0, autoCount);
      const aiCountUsed = chosen.filter((q) => {
        const metaText = `${q.submissionSource || ''} ${q.cat || ''}`.trim();
        return Boolean(q.auto) || RECENT_AI_SOURCE_RE.test(metaText) || q.src === 'cloud';
      }).length;
      return {
        items: chosen,
        totalAvailable: basePool.length,
        aiMatchedInPool: aiTagged.length + cloudAdded.length,
        aiCountUsed,
      };
    }

    let pool = [...basePool];
    if (shuffleOrder) {
      pool.sort(() => Math.random() - 0.5);
    }
    const chosen = pool.slice(0, autoCount);
    return {
      items: chosen,
      totalAvailable: basePool.length,
      aiMatchedInPool: 0,
      aiCountUsed: 0,
    };
  }, [questions, selectedCats, autoMode, autoCount, shuffleOrder]);

  if (!open || typeof document === 'undefined') return null;

  const toggleCat = (catName: string) => {
    setSelectedCats((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName],
    );
  };

  const switchAutoMode = (mode: AutoPackageMode) => {
    setAutoMode(mode);
    setAutoCount(mode === 'big_bank' ? 200 : 50);
    setErrorMsg('');
    setAutoFillNote('');
  };

  const handlePrepareAutoFill = async () => {
    setErrorMsg('');
    setAutoFillNote('');
    if (autoSelection.items.length === 0) {
      setErrorMsg('নির্বাচিত বিষয়ে কোনো প্রশ্ন পাওয়া যায়নি। অন্য বিষয় বাছুন বা ফিল্টার রিসেট করুন।');
      return;
    }

    const usedSubjects = Array.from(
      new Set(autoSelection.items.map((q) => (q.cat || 'সাধারণ').trim()).filter(Boolean)),
    );
    const sampleQuestions = autoSelection.items
      .slice(0, 6)
      .map((q) => (q.q || '').trim())
      .filter(Boolean);

    setAutoFillBusy(true);
    try {
      const filled = await generateAiStoreAutoFill({
        mode: autoMode,
        mcqCount: autoSelection.items.length,
        subjects: usedSubjects,
        sampleQuestions,
        customHint: autoHint.trim() || undefined,
      });
      setBookTitle(filled.title);
      setSubtitle(filled.subtitle);
      setTopic(filled.topic);
      setDescription(filled.description);
      setHighlightsText(filled.highlights.join('\n'));
      setPriceBdt(String(filled.priceBdt));
      setOriginalPriceBdt(String(filled.originalPriceBdt));
      setDurationDays(String(filled.durationDays));
      setAutoFillNote('AI সব তথ্য সাজিয়ে দিয়েছে — নিচে দেখে পছন্দমতো বদলান বা সরাসরি অ্যাপ্রুভ করুন।');
      setAutoStep('approve');
    } catch (err) {
      // Seamless smart local fallback so the admin is never blocked (e.g., on Worker host 404)
      const fallback = computeSmartLocalAutoFill({
        mode: autoMode,
        mcqCount: autoSelection.items.length,
        subjects: usedSubjects,
        customHint: autoHint.trim(),
      });
      setBookTitle(fallback.title);
      setSubtitle(fallback.subtitle);
      setTopic(fallback.topic);
      setDescription(fallback.description);
      setHighlightsText(fallback.highlights.join('\n'));
      setPriceBdt(String(fallback.priceBdt));
      setOriginalPriceBdt(String(fallback.originalPriceBdt));
      setDurationDays(String(fallback.durationDays));
      const isMissingRoute = err instanceof Error && err.message === 'AUTOFILL_ROUTE_MISSING';
      setAutoFillNote(
        isMissingRoute
          ? 'এই সার্ভারে AI রুট নেই, তাই স্মার্ট অটো-ফিল দিয়ে সব সাজানো হয়েছে। দেখে সরাসরি অ্যাপ্রুভ করুন।'
          : 'AI এখন ব্যস্ত থাকায় স্মার্ট অটো-ফিল দিয়ে সব সাজানো হয়েছে। চাইলে তথ্য বদলে অ্যাপ্রুভ করুন।',
      );
      setAutoStep('approve');
    } finally {
      setAutoFillBusy(false);
    }
  };

  const handleGenerateAiDraft = async () => {
    setErrorMsg('');
    if (!topic.trim() && !bookTitle.trim() && !aiInstructions.trim()) {
      setErrorMsg('কী বিষয়ে নোট চান তা সংক্ষেপে লিখুন।');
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
      setShowAiDraftEditor(false);
      if (generated.bookTitle) setBookTitle(generated.bookTitle);
      if (generated.subtitle) setSubtitle(generated.subtitle);
      if (generated.topic) setTopic(generated.topic);
      onToast('AI নোট তৈরি হয়েছে! এখন সরাসরি স্টোরে দিন বা ডাউনলোড করুন।');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI দিয়ে নোট তৈরি করা যায়নি।';
      setErrorMsg(msg);
      onToast(msg);
    } finally {
      setAiBusy(false);
    }
  };

  const generateCurrentPdfPayload = async (
    autoPublish: boolean,
  ): Promise<GeneratedStorePdfPayload> => {
    const controller = new AbortController();
    abortRef.current = controller;

    const cleanTitle = bookTitle.trim() || 'প্রজ্ঞাচর্চা প্রিমিয়াম নোট';
    const cleanSubtitle = subtitle.trim();
    const cleanTopic = topic.trim() || 'বিসিএস প্রস্তুতি';
    const parsedPrice = Math.max(0, Math.round(Number(priceBdt) || 0));
    const parsedOriginal = Math.max(0, Math.round(Number(originalPriceBdt) || 0));
    const parsedDuration = Math.max(0, Math.min(3650, Math.round(Number(durationDays) || 365)));

    if (tab === 'auto') {
      if (autoSelection.items.length === 0) {
        throw new Error('অন্তত ১টি প্রশ্ন নির্বাচন করুন।');
      }
      const grouped = new Map<string, Question[]>();
      autoSelection.items.forEach((q) => {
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

      const customHighlights = highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const secNames = sections.map((s) => s.name).slice(0, 4);

      return {
        file: res.file,
        title: cleanTitle,
        topic: cleanTopic,
        description:
          description.trim() ||
          `${cleanTitle} — মোট ${toBanglaDigits(autoSelection.items.length)}টি বাছাইকৃত প্রশ্ন ও ব্যাখ্যাসহ সমাধান সংকলিত প্রিমিয়াম A4 PDF গাইড বই।`,
        highlights:
          customHighlights.length > 0
            ? customHighlights
            : [
                `মোট ${toBanglaDigits(autoSelection.items.length)}টি বাছাইকৃত প্রশ্ন (${toBanglaDigits(res.pageCount)} পৃষ্ঠা)`,
                secNames.length ? `বিষয়: ${secNames.join(', ')}` : `বিষয়: ${cleanTopic}`,
                includeExplanations
                  ? 'প্রতিটি প্রশ্নের বিস্তারিত সমাধান ও ব্যাখ্যাসহ'
                  : 'প্রিন্ট ও মোবাইল রিডিং উপযোগী A4 ফরম্যাট',
              ],
        pageCount: res.pageCount,
        priceBdt: parsedPrice,
        originalPriceBdt: parsedOriginal,
        durationDays: parsedDuration,
        autoPublish,
      };
    }

    if (tab === 'ai') {
      let activeEbook = aiEbook;
      if (!activeEbook) {
        if (!topic.trim() && !bookTitle.trim() && !aiInstructions.trim()) {
          throw new Error('কী বিষয়ে নোট চান তা সংক্ষেপে লিখুন।');
        }
        setProgressLabel('AI দিয়ে নোট লেখা হচ্ছে...');
        activeEbook = await generateAiStoreEbook({
          title: cleanTitle || undefined,
          topic: cleanTopic,
          instructions: aiInstructions.trim() || undefined,
          chapterCount: aiChapterCount,
          mcqCount: aiMcqCount,
          includeShortcuts: aiIncludeShortcuts,
          useWebSearch: aiUseSearch,
        });
        setAiEbook(activeEbook);
        if (activeEbook.bookTitle) setBookTitle(activeEbook.bookTitle);
        if (activeEbook.subtitle) setSubtitle(activeEbook.subtitle);
        if (activeEbook.topic) setTopic(activeEbook.topic);
      }
      const syncedEbook: StoreEbookPayload = {
        ...activeEbook,
        bookTitle: activeEbook.bookTitle || cleanTitle,
        subtitle: activeEbook.subtitle || cleanSubtitle,
        topic: activeEbook.topic || cleanTopic,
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
                syncedEbook.mcqs.length > 0
                  ? `${toBanglaDigits(syncedEbook.mcqs.length)}টি প্র্যাকটিস MCQ ও ব্যাখ্যা`
                  : 'সহজবোধ্য বুলেট ও শর্টকাট ফরম্যাট',
                `মোট ${toBanglaDigits(res.pageCount)} পৃষ্ঠা প্রিমিয়াম PDF`,
              ],
        pageCount: res.pageCount,
      };
    }

    const customEbook = parseCustomMarkdownToEbook({
      title: cleanTitle,
      subtitle: cleanSubtitle,
      topic: cleanTopic,
      rawBody: customBody,
    });
    if (customEbook.chapters.length === 0) {
      throw new Error('নিচের বক্সে অন্তত কিছু নোট লিখুন।');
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

  const handleBuildAction = async (mode: 'download' | 'apply', autoPublish = false) => {
    setErrorMsg('');
    setBuildingAction(mode);
    setProgressLabel('উচ্চমানের PDF তৈরি হচ্ছে...');
    try {
      const payload = await generateCurrentPdfPayload(autoPublish);
      if (mode === 'download') {
        triggerPdfBlobDownload(payload.file, payload.file.name);
        onToast(
          `PDF ডাউনলোড হয়েছে (${toBanglaDigits(payload.pageCount)} পৃষ্ঠা · ${formatFileSizeLabel(payload.file.size)})`,
        );
      } else {
        setProgressLabel(
          autoPublish && githubConfigured
            ? 'আপলোড ও পাবলিশ হচ্ছে...'
            : githubConfigured
              ? 'স্টোরে আপলোড হচ্ছে...'
              : 'স্টোর প্রোডাক্টে যুক্ত হচ্ছে...',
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

  const countOptions = autoMode === 'big_bank' ? BIG_BANK_COUNTS : SPECIAL_COUNTS;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-[#06150f]/70 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="অটো PDF ও পাবলিশ স্টুডিও"
      onClick={handleClose}
    >
      <div
        className="animate-modal-enter flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div className="hero-surface flex items-center justify-between gap-3 px-5 py-3.5 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-[#f0d07a]">
              <FilePlus2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm sm:text-base font-extrabold text-white">
                {tab === 'auto' && autoStep === 'approve'
                  ? 'রিভিউ ও অ্যাপ্রুভাল'
                  : 'অটো PDF তৈরি ও পাবলিশ'}
              </h3>
              <p className="truncate text-[11px] text-white/75">
                {tab === 'auto' && autoStep === 'approve'
                  ? 'সব তথ্য অটো-ফিল করা হয়েছে — দেখে অ্যাপ্রুভ করলেই পাবলিশ'
                  : 'AI সব সাজিয়ে দেবে, আপনার অ্যাপ্রুভালেই পাবলিশ'}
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Compact Mode Switcher */}
          {!(tab === 'auto' && autoStep === 'approve') && (
            <div className="grid grid-cols-3 gap-1 rounded-2xl border border-line bg-canvas/70 p-1">
              {(
                [
                  { id: 'auto', label: 'অটো প্যাকেজ', Icon: Zap },
                  { id: 'ai', label: 'AI নোট', Icon: Sparkles },
                  { id: 'custom', label: 'নিজের লেখা', Icon: PenTool },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={Boolean(buildingAction) || autoFillBusy}
                  onClick={() => {
                    setTab(id);
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors cursor-pointer ${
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
          )}

          {/* TAB 1A: AUTO PACKAGE — STEP 1 (PICK) */}
          {tab === 'auto' && autoStep === 'pick' && (
            <div className="space-y-3.5">
              {/* 2 Big Clear Mode Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => switchAutoMode('big_bank')}
                  className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                    autoMode === 'big_bank'
                      ? 'border-emerald-brand bg-emerald-tint/55 shadow-xs dark:bg-emerald-deep/35'
                      : 'border-line bg-canvas/40 hover:border-emerald-brand/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                      <BookOpen className="h-3.5 w-3.5" />
                      বড় প্রশ্নব্যাংক PDF
                    </span>
                    {autoMode === 'big_bank' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-brand shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    ২০০ / ৩০০ / ৪০০ / ৫০০ MCQ — নির্ভুল ও দ্রুত তৈরি
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => switchAutoMode('recent_special')}
                  className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                    autoMode === 'recent_special'
                      ? 'border-brass bg-brass-tint/55 shadow-xs dark:bg-brass-tint/20'
                      : 'border-line bg-canvas/40 hover:border-brass-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
                      <Sparkles className="h-3.5 w-3.5 text-[#b58420]" />
                      রিসেন্ট / স্পেশাল
                    </span>
                    {autoMode === 'recent_special' && (
                      <CheckCircle2 className="h-4 w-4 text-[#b58420] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    ৫০ / ১০০ / ১৫০ MCQ — AI যুক্ত ও সাম্প্রতিক প্রশ্ন
                  </p>
                </button>
              </div>

              {/* MCQ Count Pills */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-ink">কতটি MCQ থাকবে?</p>
                  <span className="text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                    পাওয়া গেছে: {toBanglaDigits(autoSelection.items.length)}টি
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {countOptions.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setAutoCount(n)}
                      className={`rounded-xl border py-2.5 text-xs font-extrabold tabular-nums transition-colors cursor-pointer ${
                        autoCount === n
                          ? 'border-emerald-brand bg-emerald-deep text-[#f0d07a]'
                          : 'border-line bg-surface text-ink hover:border-emerald-brand/50'
                      }`}
                    >
                      {toBanglaDigits(n)}
                    </button>
                  ))}
                </div>

                {autoMode === 'recent_special' && (
                  <p className="text-[11px] text-ink-soft leading-relaxed">
                    {autoSelection.aiMatchedInPool > 0
                      ? `AI/সাম্প্রতিক ট্যাগযুক্ত ${toBanglaDigits(autoSelection.aiCountUsed)}টি সহ সর্বশেষ যুক্ত প্রশ্নগুলো থেকে নেওয়া হবে।`
                      : 'ব্যাংকে সর্বশেষ যুক্ত প্রশ্নগুলো (নতুন থেকে পুরাতন) দিয়ে স্পেশাল সেট সাজানো হবে।'}
                  </p>
                )}
              </div>

              {/* Optional Focus Hint */}
              <div>
                <label className="block text-xs font-bold text-ink mb-1">
                  বিশেষ ফোকাস (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={autoHint}
                  onChange={(e) => setAutoHint(e.target.value)}
                  placeholder={
                    autoMode === 'recent_special'
                      ? 'যেমন: ৪৭তম বিসিএস রিসেন্ট আপডেট'
                      : 'যেমন: বাংলাদেশ ও মুক্তিযুদ্ধ ফাইনাল রিভিশন'
                  }
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
                />
              </div>

              {/* Collapsible Subject Filter & Options */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowSubjects((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-line/80 bg-canvas/45 px-3 py-2 text-[11.5px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                    বিষয় ও উত্তর অপশন:{' '}
                    <strong className="text-ink">
                      {selectedCats.length === 0
                        ? 'সব বিষয়'
                        : `${toBanglaDigits(selectedCats.length)}টি বিষয়`}
                    </strong>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${showSubjects ? 'rotate-180' : ''}`}
                  />
                </button>

                {showSubjects && (
                  <div className="rounded-2xl border border-line bg-canvas/40 p-3 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {categoryStats.map((cat) => {
                        const active = selectedCats.includes(cat.name);
                        return (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() => toggleCat(cat.name)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              active
                                ? 'border-emerald-brand bg-emerald-deep text-white'
                                : 'border-line bg-surface text-ink-muted hover:text-ink'
                            }`}
                          >
                            {active && <Check className="h-3 w-3 text-[#f0d07a]" />}
                            <span>{cat.name}</span>
                            <span className="opacity-70 tabular-nums">({toBanglaDigits(cat.count)})</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <select
                        value={bankAnswerMode}
                        onChange={(e) =>
                          setBankAnswerMode(
                            e.target.value as 'inline' | 'appendix' | 'questions_only',
                          )
                        }
                        className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink"
                      >
                        <option value="inline">প্রশ্নের নিচেই উত্তর</option>
                        <option value="appendix">শেষে উত্তরমালা</option>
                        <option value="questions_only">শুধু প্রশ্নপত্র</option>
                      </select>

                      <select
                        value={theme}
                        onChange={(e) => setTheme(e.target.value as StorePdfTheme)}
                        className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink"
                      >
                        <option value="cream">থিম: ক্রিম বই</option>
                        <option value="emerald">থিম: এমারেল্ড</option>
                        <option value="classic">থিম: ক্লাসিক</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      {bankAnswerMode === 'inline' && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeExplanations}
                            onChange={(e) => setIncludeExplanations(e.target.checked)}
                            className="accent-emerald-deep"
                          />
                          ব্যাখ্যাসহ সমাধান
                        </label>
                      )}
                      {autoMode === 'big_bank' && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={shuffleOrder}
                            onChange={(e) => setShuffleOrder(e.target.checked)}
                            className="accent-emerald-deep"
                          />
                          এলোমেলো ক্রম
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 1B: AUTO PACKAGE — STEP 2 (REVIEW & APPROVE) */}
          {tab === 'auto' && autoStep === 'approve' && (
            <div className="space-y-3">
              {/* Mini Store Preview Card */}
              <div className="rounded-2xl border border-emerald-brand/35 bg-gradient-to-br from-emerald-deep to-[#0c3526] p-4 text-white space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                  <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[#f0d07a]">
                    {topic || 'পূর্ণাঙ্গ সাজেশন'}
                  </span>
                  <span className="tabular-nums text-white/85">
                    {toBanglaDigits(autoSelection.items.length)} MCQ · {THEME_LABELS[theme]}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-extrabold leading-snug">
                  {bookTitle || 'বিসিএস সুপার সাজেশন সংকলন'}
                </p>
                <p className="text-[11px] text-white/75 line-clamp-2">{subtitle}</p>
                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-lg font-extrabold text-[#f0d07a] tabular-nums">
                    ৳{toBanglaDigits(Number(priceBdt) || 0)}
                  </span>
                  {Number(originalPriceBdt) > Number(priceBdt) && (
                    <span className="text-xs text-white/60 line-through tabular-nums">
                      ৳{toBanglaDigits(Number(originalPriceBdt) || 0)}
                    </span>
                  )}
                  <span className="ml-auto text-[10.5px] text-white/75">
                    মেয়াদ: {Number(durationDays) === 0 ? 'আজীবন' : `${toBanglaDigits(Number(durationDays) || 365)} দিন`}
                  </span>
                </div>
              </div>

              {autoFillNote && (
                <p className="rounded-xl border border-emerald-brand/25 bg-emerald-tint/35 px-3 py-2 text-[11px] font-semibold text-emerald-deep dark:text-[#f0d07a]">
                  {autoFillNote}
                </p>
              )}

              {/* Quick Editable Fields */}
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">বই / PDF-এর নাম</label>
                  <input
                    type="text"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-ink mb-1">দাম (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={priceBdt}
                      onChange={(e) => setPriceBdt(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-bold text-ink outline-none focus:border-emerald-brand tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-ink mb-1">আগের দাম</label>
                    <input
                      type="number"
                      min={0}
                      value={originalPriceBdt}
                      onChange={(e) => setOriginalPriceBdt(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-ink mb-1">মেয়াদ (দিন)</label>
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      value={durationDays}
                      onChange={(e) => setDurationDays(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">সংক্ষিপ্ত বিবরণ</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowCoverOptions((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-line/80 bg-canvas/45 px-3 py-2 text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <span>আরও বদলাতে চাইলে (ট্যাগ, সাবটাইটেল, হাইলাইটস)</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showCoverOptions ? 'rotate-180' : ''}`}
                  />
                </button>

                {showCoverOptions && (
                  <div className="rounded-2xl border border-line bg-canvas/40 p-3 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-bold text-ink mb-1">ট্যাগ / ক্যাটাগরি</label>
                        <input
                          type="text"
                          list="store-pdf-topic-suggestions"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink"
                        />
                        <datalist id="store-pdf-topic-suggestions">
                          {STORE_TOPIC_SUGGESTIONS.map((t) => (
                            <option key={t} value={t} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-ink mb-1">কভার সাবটাইটেল</label>
                        <input
                          type="text"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-ink mb-1">
                        হাইলাইটস (প্রতি লাইনে একটি)
                      </label>
                      <textarea
                        rows={3}
                        value={highlightsText}
                        onChange={(e) => setHighlightsText(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: AI NOTE */}
          {tab === 'ai' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-ink mb-1">
                  PDF / বইয়ের নাম
                </label>
                <input
                  type="text"
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="যেমন: সংবিধান ও মুক্তিযুদ্ধ মাস্টার নোট"
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-bold text-ink outline-none focus:border-emerald-brand"
                />
              </div>

              <div className="rounded-2xl border border-brass-line bg-brass-tint/30 p-3 space-y-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">
                    কী বিষয়ে নোট বানাতে চান?
                  </label>
                  <textarea
                    rows={3}
                    value={aiInstructions}
                    onChange={(e) => setAiInstructions(e.target.value)}
                    placeholder="যেমন: ৪৭তম বিসিএস প্রিলির জন্য বাংলাদেশের সংবিধান, মৌলিক অধিকার ও সংশোধনীসমূহ সহজ শর্টকাটসহ সাজিয়ে দাও।"
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowAiOptions((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-1 py-0.5 text-[11px] font-bold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <span>
                    সেটিংস: {toBanglaDigits(aiChapterCount)} অধ্যায় ·{' '}
                    {aiMcqCount === 0 ? 'MCQ ছাড়া' : `${toBanglaDigits(aiMcqCount)} MCQ`}
                    {aiUseSearch ? ' · ওয়েব সার্চ' : ''}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showAiOptions ? 'rotate-180' : ''}`}
                  />
                </button>

                {showAiOptions && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-[10.5px] font-bold text-ink mb-1">অধ্যায়</label>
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
                      <label className="block text-[10.5px] font-bold text-ink mb-1">প্র্যাকটিস MCQ</label>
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
                      <Globe className="h-3 w-3 text-emerald-brand shrink-0" />
                      ওয়েব সার্চ
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  disabled={aiBusy || Boolean(buildingAction)}
                  onClick={() => void handleGenerateAiDraft()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-deep py-2.5 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {aiBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI নোট তৈরি হচ্ছে...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      {aiEbook ? 'নতুন করে তৈরি করুন' : 'AI দিয়ে ড্রাফট বানান'}
                    </>
                  )}
                </button>
              </div>

              {aiEbook && (
                <div className="rounded-2xl border border-emerald-brand/30 bg-emerald-tint/25 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                      ড্রাফট প্রস্তুত ({toBanglaDigits(aiEbook.chapters.length)} অধ্যায় ·{' '}
                      {toBanglaDigits(aiEbook.mcqs.length)} MCQ)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAiDraftEditor((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-brand/35 bg-surface px-2.5 py-1 text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a] cursor-pointer"
                    >
                      {showAiDraftEditor ? 'লুকান' : 'এডিট করুন'}
                    </button>
                  </div>

                  {showAiDraftEditor && (
                    <div className="space-y-2.5 pt-1">
                      {aiEbook.mcqs.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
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
                              className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold"
                            >
                              <option value="inline">নিচেই উত্তর</option>
                              <option value="appendix">শেষে উত্তরমালা</option>
                            </select>
                          )}
                        </div>
                      )}

                      <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                        {aiEbook.chapters.map((ch, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-line bg-surface p-2.5 space-y-1.5"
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
                              className="w-full rounded-lg border border-line bg-canvas/40 px-2.5 py-1 text-xs font-extrabold text-ink outline-none focus:border-emerald-brand"
                            />
                            <textarea
                              rows={Math.min(4, Math.max(2, ch.summaryPoints.length))}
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
                              className="w-full rounded-lg border border-line bg-canvas/40 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-ink-muted outline-none focus:border-emerald-brand"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CUSTOM TEXT */}
          {tab === 'custom' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-extrabold text-ink mb-1">
                  PDF / বইয়ের নাম
                </label>
                <input
                  type="text"
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="যেমন: সংবিধান সংক্ষিপ্ত নোট"
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-bold text-ink outline-none focus:border-emerald-brand"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-ink">
                    আপনার নোট পেস্ট করুন
                  </label>
                  <span className="text-[11px] text-ink-soft">
                    # অধ্যায় · - পয়েন্ট · ! শর্টকাট
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  placeholder={'# অধ্যায় ১: ...\n- প্রথম তথ্য\nশিরোনাম: বিস্তারিত তথ্য\n! শর্টকাট: মনে রাখার কৌশল'}
                  className="w-full rounded-2xl border border-line bg-canvas/50 px-3.5 py-3 text-xs leading-relaxed text-ink outline-none focus:border-emerald-brand font-sans"
                />
              </div>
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

        {/* Clean Context-Aware Footer */}
        {tab === 'auto' && autoStep === 'pick' ? (
          <div className="border-t border-line bg-canvas/60 px-4 py-3.5 sm:px-5 shrink-0">
            <button
              type="button"
              disabled={autoFillBusy || autoSelection.items.length === 0}
              onClick={() => void handlePrepareAutoFill()}
              className="btn-primary w-full h-11 px-4 text-xs sm:text-sm font-extrabold disabled:opacity-60"
            >
              {autoFillBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI সব তথ্য সাজিয়ে দিচ্ছে...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-[#f0d07a]" />
                  AI দিয়ে সব অটো-ফিল করুন ({toBanglaDigits(autoSelection.items.length)} MCQ)
                </>
              )}
            </button>
          </div>
        ) : tab === 'auto' && autoStep === 'approve' ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-line bg-canvas/60 px-4 py-3.5 sm:px-5 shrink-0">
            <button
              type="button"
              disabled={Boolean(buildingAction)}
              onClick={() => setAutoStep('pick')}
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink hover:border-emerald-brand/60 disabled:opacity-60 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              পিছনে
            </button>

            <button
              type="button"
              disabled={Boolean(buildingAction)}
              onClick={() => void handleBuildAction('download', false)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink hover:border-emerald-brand/60 disabled:opacity-60 cursor-pointer"
            >
              {buildingAction === 'download' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-brand" />
              ) : (
                <Download className="h-3.5 w-3.5 text-emerald-brand" />
              )}
              ডাউনলোড
            </button>

            <button
              type="button"
              disabled={Boolean(buildingAction)}
              onClick={() => void handleBuildAction('apply', true)}
              className="btn-primary flex-1 h-10 px-4 text-xs font-extrabold disabled:opacity-60"
            >
              {buildingAction === 'apply' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#f0d07a]" />
              )}
              {githubConfigured ? 'অ্যাপ্রুভ ও পাবলিশ করুন' : 'অ্যাপ্রুভ ও প্রোডাক্টে নিন'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-line bg-canvas/60 px-4 py-3.5 sm:px-5 shrink-0">
            <button
              type="button"
              disabled={Boolean(buildingAction) || aiBusy}
              onClick={() => void handleBuildAction('download', false)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-bold text-ink hover:border-emerald-brand/60 disabled:opacity-60 cursor-pointer"
            >
              {buildingAction === 'download' ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
              ) : (
                <Download className="h-4 w-4 text-emerald-brand" />
              )}
              আগে ডাউনলোড করে দেখুন
            </button>

            <button
              type="button"
              disabled={Boolean(buildingAction) || aiBusy}
              onClick={() => void handleBuildAction('apply', false)}
              className="btn-primary h-10 px-4 text-xs font-extrabold disabled:opacity-60"
            >
              {buildingAction === 'apply' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : githubConfigured ? (
                <Upload className="h-4 w-4" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              {githubConfigured ? 'তৈরি করে স্টোরে দিন' : 'তৈরি করে প্রোডাক্টে দিন'}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
