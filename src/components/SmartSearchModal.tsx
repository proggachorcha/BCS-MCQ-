import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Archive,
  BookOpen,
  Calculator,
  CalendarCheck2,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileDown,
  FileText,
  Film,
  Flame,
  Gamepad2,
  GraduationCap,
  Newspaper,
  Search,
  ShoppingBag,
  Sparkles,
  Timer,
  Trophy,
  X,
} from 'lucide-react';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import { fetchMathShortcuts, type MathFormulaItem } from '../lib/mathShortcutsApi';
import { fetchBlogPosts, type BlogPostMeta } from '../lib/blogApi';
import { fetchGamesList, type GameMetaItem } from '../lib/gamesApi';
import { fetchAnimationsList, type AnimationMetaItem } from '../lib/animationsApi';
import type { ArenaMode } from './StudyArenaModal';

type SearchFilterTab = 'all' | 'question' | 'subject' | 'math' | 'extra';

interface SearchResultItem {
  id: string;
  kind: 'action' | 'subject' | 'question' | 'math' | 'blog' | 'game' | 'animation';
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface SmartSearchModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  isAdmin: boolean;
  focusMode: boolean;
  onNavigateTab: (tab: 'lib' | 'exam' | 'contest' | 'anim' | 'games' | 'blog' | 'hist' | 'rank' | 'profile') => void;
  onSelectCategory: (cat: string) => void;
  onSelectQuestion: (q: Question) => void;
  onOpenGuide: () => void;
  onOpenRevisionBooklet: () => void;
  onOpenMistakeNotebook: () => void;
  onOpenSyllabus: () => void;
  onToggleFocusMode: () => void;
  onTogglePomodoro: () => void;
  onOpenArena?: (mode: ArenaMode) => void;
  onOpenOmr?: () => void;
  onOpenBcsArchive?: () => void;
  onOpenWeaknessRadar?: () => void;
  onOpenStudyPlanner?: () => void;
  onOpenAiTutor?: () => void;
  onOpenBcsSimulator?: () => void;
  onOpenCheatSheets?: () => void;
}

// Lightweight module-level cache so repeated Ctrl+K opens cost zero extra Firestore reads
let cachedFormulas: MathFormulaItem[] | null = null;
let cachedBlogs: BlogPostMeta[] | null = null;
let cachedGames: GameMetaItem[] | null = null;
let cachedAnimations: AnimationMetaItem[] | null = null;

function norm(str: string): string {
  return (str || '').toLowerCase().trim();
}

export const SmartSearchModal: React.FC<SmartSearchModalProps> = ({
  open,
  onClose,
  questions,
  isAdmin,
  focusMode,
  onNavigateTab,
  onSelectCategory,
  onSelectQuestion,
  onOpenGuide,
  onOpenRevisionBooklet,
  onOpenMistakeNotebook,
  onOpenSyllabus,
  onToggleFocusMode,
  onTogglePomodoro,
  onOpenArena,
  onOpenOmr,
  onOpenBcsArchive,
  onOpenWeaknessRadar,
  onOpenStudyPlanner,
  onOpenAiTutor,
  onOpenBcsSimulator,
  onOpenCheatSheets,
}) => {
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<SearchFilterTab>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [formulas, setFormulas] = useState<MathFormulaItem[]>(cachedFormulas || []);
  const [blogs, setBlogs] = useState<BlogPostMeta[]>(cachedBlogs || []);
  const [games, setGames] = useState<GameMetaItem[]>(cachedGames || []);
  const [animations, setAnimations] = useState<AnimationMetaItem[]>(cachedAnimations || []);
  const [extrasLoading, setExtrasLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setFilterTab('all');
    setActiveIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);

    // Lazy-load secondary collections once on first open
    const needsLoad =
      cachedFormulas === null ||
      cachedBlogs === null ||
      cachedGames === null ||
      cachedAnimations === null;

    if (needsLoad) {
      setExtrasLoading(true);
      void Promise.allSettled([
        cachedFormulas ? Promise.resolve(cachedFormulas) : fetchMathShortcuts(),
        cachedBlogs ? Promise.resolve(cachedBlogs) : fetchBlogPosts(false),
        cachedGames ? Promise.resolve(cachedGames) : fetchGamesList(isAdmin),
        cachedAnimations ? Promise.resolve(cachedAnimations) : fetchAnimationsList(),
      ]).then(([fRes, bRes, gRes, aRes]) => {
        if (fRes.status === 'fulfilled') {
          cachedFormulas = fRes.value;
          setFormulas(fRes.value);
        }
        if (bRes.status === 'fulfilled') {
          cachedBlogs = bRes.value;
          setBlogs(bRes.value);
        }
        if (gRes.status === 'fulfilled') {
          cachedGames = gRes.value;
          setGames(gRes.value);
        }
        if (aRes.status === 'fulfilled') {
          cachedAnimations = aRes.value;
          setAnimations(aRes.value);
        }
        setExtrasLoading(false);
      });
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [open, isAdmin]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of questions) {
      const cat = (q.cat || 'সাধারণ').trim();
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [questions]);

  const quickActions = useMemo<SearchResultItem[]>(
    () => [
      ...(onOpenAiTutor
        ? [
            {
              id: 'act-ai-tutor',
              kind: 'action' as const,
              title: 'প্রজ্ঞাচর্চা AI টিউটর (লাইভ চ্যাট)',
              subtitle: 'যেকোনো BCS প্রশ্ন, গণিত সমাধান ও শর্টকাটের জন্য চ্যাট করুন',
              badge: 'AI টিউটর',
              icon: <Sparkles className="h-4 w-4 text-emerald-brand" />,
              onSelect: () => {
                onClose();
                onOpenAiTutor();
              },
            },
          ]
        : []),
      {
        id: 'act-booklet',
        kind: 'action',
        title: 'পার্সোনাল রিভিশন বুকলেট (PDF/প্রিন্ট)',
        subtitle: 'বুকমার্ক, ভুল প্রশ্ন ও ম্যাথ শর্টকাট মিলিয়ে A4 PDF',
        badge: 'টুল',
        icon: <FileText className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onOpenRevisionBooklet();
        },
      },
      {
        id: 'act-focus',
        kind: 'action',
        title: focusMode ? 'ফোকাস রিডিং মোড বন্ধ করুন' : 'ফোকাস রিডিং মোড চালু করুন',
        subtitle: 'সাইডবার লুকিয়ে নিরিবিলি পড়ার অভিজ্ঞতা',
        badge: 'মোড',
        icon: <BookOpen className="h-4 w-4 text-brass" />,
        onSelect: () => {
          onClose();
          onToggleFocusMode();
        },
      },
      {
        id: 'act-pomo',
        kind: 'action',
        title: 'পমোডোরো স্টাডি টাইমার',
        subtitle: '২৫/৫ মিনিট ফোকাস সেশন ও বিরতি টাইমার',
        badge: 'টাইমার',
        icon: <Timer className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onTogglePomodoro();
        },
      },
      {
        id: 'act-mistake',
        kind: 'action',
        title: 'ভুল খাতা ও স্মার্ট রিভিশন',
        subtitle: 'ভুল করা প্রশ্নগুলো পুনরায় অনুশীলন করুন',
        badge: 'রিভিশন',
        icon: <Flame className="h-4 w-4 text-bad" />,
        onSelect: () => {
          onClose();
          onOpenMistakeNotebook();
        },
      },
      {
        id: 'act-guide',
        kind: 'action',
        title: 'PDF গাইডবই তৈরি করুন',
        subtitle: 'সম্পূর্ণ প্রশ্নব্যাংক থেকে A4 গাইড প্রিন্ট',
        badge: 'প্রিন্ট',
        icon: <FileDown className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onOpenGuide();
        },
      },
      {
        id: 'act-syllabus',
        kind: 'action',
        title: 'বিসিএস সিলেবাস ট্র্যাকার',
        subtitle: 'অধ্যায়ভিত্তিক প্রস্তুতি চেকলিস্ট',
        badge: 'সিলেবাস',
        icon: <ClipboardCheck className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onOpenSyllabus();
        },
      },
      {
        id: 'act-exam',
        kind: 'action',
        title: 'নতুন পরীক্ষা / মডেল টেস্ট',
        subtitle: 'সময় ও নেগেটিভ মার্ক সেট করে পরীক্ষা দিন',
        badge: 'পেজ',
        icon: <GraduationCap className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onNavigateTab('exam');
        },
      },
      ...(onOpenBcsSimulator
        ? [
            {
              id: 'act-bcs-simulator',
              kind: 'action' as const,
              title: '২০০ মার্ক প্রিলি সিমুলেটর ও কাস্টম পরীক্ষা',
              subtitle: 'আসল PSC মানবণ্টন (২০০ প্রশ্ন) অথবা বিষয়-বণ্টনে কাস্টম টেস্ট',
              badge: 'সিমুলেটর',
              icon: <GraduationCap className="h-4 w-4 text-brass" />,
              onSelect: () => {
                onClose();
                onOpenBcsSimulator();
              },
            },
          ]
        : []),
      ...(onOpenCheatSheets
        ? [
            {
              id: 'act-cheat-sheets',
              kind: 'action' as const,
              title: 'কুইক ভিজ্যুয়াল চিট-শিট ও একনজরে ছক',
              subtitle: 'সংবিধান, নদ-নদী, আন্তর্জাতিক সংস্থা, ব্যাকরণ ও গণিতের সূত্র',
              badge: 'চিট-শিট',
              icon: <BookOpen className="h-4 w-4 text-emerald-brand" />,
              onSelect: () => {
                onClose();
                onOpenCheatSheets();
              },
            },
          ]
        : []),
      ...(onOpenOmr
        ? [
            {
              id: 'act-omr',
              kind: 'action' as const,
              title: 'BCS OMR শিট প্র্যাকটিস মোড (ফুল-পেজ)',
              subtitle: 'আসল OMR বৃত্ত ভরাট, সেট কোড ও বলপেন লকসহ পরীক্ষা',
              badge: 'OMR',
              icon: <FileCheck2 className="h-4 w-4 text-emerald-brand" />,
              onSelect: () => {
                onClose();
                onOpenOmr();
              },
            },
          ]
        : []),
      ...(onOpenBcsArchive
        ? [
            {
              id: 'act-bcs-archive',
              kind: 'action' as const,
              title: 'BCS বিগত সালের আর্কাইভ',
              subtitle: 'সালভিত্তিক প্রশ্ন, রিপিট প্রশ্ন ও বিষয়ভিত্তিক প্র্যাকটিস/PDF',
              badge: 'আর্কাইভ',
              icon: <Archive className="h-4 w-4 text-emerald-brand" />,
              onSelect: () => {
                onClose();
                onOpenBcsArchive();
              },
            },
          ]
        : []),
      ...(onOpenWeaknessRadar
        ? [
            {
              id: 'act-weakness-radar',
              kind: 'action' as const,
              title: 'স্মার্ট উইকনেস রাডার ও রেডিনেস স্কোর',
              subtitle: 'বিষয়ভিত্তিক দুর্বলতা বিশ্লেষণ ও ১০ প্রশ্নের বুস্ট অনুশীলন',
              badge: 'বিশ্লেষণ',
              icon: <Activity className="h-4 w-4 text-brass" />,
              onSelect: () => {
                onClose();
                onOpenWeaknessRadar();
              },
            },
          ]
        : []),
      ...(onOpenStudyPlanner
        ? [
            {
              id: 'act-study-planner',
              kind: 'action' as const,
              title: 'স্টাডি প্ল্যানার ও ডেইলি টার্গেট',
              subtitle: 'দৈনিক চেকলিস্ট ও দুর্বল বিষয়ভিত্তিক ৭ দিনের রুটিন',
              badge: 'প্ল্যানার',
              icon: <CalendarCheck2 className="h-4 w-4 text-emerald-brand" />,
              onSelect: () => {
                onClose();
                onOpenStudyPlanner();
              },
            },
          ]
        : []),
      {
        id: 'act-xp-shop',
        kind: 'action',
        title: 'XP রিওয়ার্ডস শপ (ফ্রেম ও টাইটেল)',
        subtitle: 'অর্জিত XP দিয়ে প্রোফাইল ফ্রেম ও বিশেষ টাইটেল আনলক করুন',
        badge: 'শপ',
        icon: <ShoppingBag className="h-4 w-4 text-brass" />,
        onSelect: () => {
          onClose();
          onNavigateTab('profile');
        },
      },
      {
        id: 'act-contest',
        kind: 'action',
        title: 'লাইভ কনটেস্ট ও মেধা তালিকা',
        subtitle: 'চলমান ও আসন্ন বিসিএস প্রতিযোগিতা',
        badge: 'পেজ',
        icon: <Trophy className="h-4 w-4 text-brass" />,
        onSelect: () => {
          onClose();
          onNavigateTab('contest');
        },
      },
      {
        id: 'act-anim',
        kind: 'action',
        title: 'অ্যানিমেশন গ্যালারি',
        subtitle: 'ভিজ্যুয়াল ও ইন্টারেক্টিভ পাঠ',
        badge: 'পেজ',
        icon: <Film className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onNavigateTab('anim');
        },
      },
      {
        id: 'act-games',
        kind: 'action',
        title: 'গেম ঘর',
        subtitle: 'মজার কুইজ ও শিক্ষামূলক গেম',
        badge: 'পেজ',
        icon: <Gamepad2 className="h-4 w-4 text-brass" />,
        onSelect: () => {
          onClose();
          onNavigateTab('games');
        },
      },
      {
        id: 'act-blog',
        kind: 'action',
        title: 'ব্লগ ও স্টাডি টিপস',
        subtitle: 'প্রস্তুতির কৌশল ও দিকনির্দেশনা',
        badge: 'পেজ',
        icon: <Newspaper className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onNavigateTab('blog');
        },
      },
      ...(onOpenArena
        ? ([
            { id: 'act-spin', title: 'ডেইলি স্পিন ও সারপ্রাইজ চ্যালেঞ্জ', subtitle: 'দিনে ১ বার চাকা ঘুরিয়ে কুইজ ও বোনাস XP', mode: 'spin' },
            { id: 'act-sprint', title: 'র‍্যাপিড স্প্রিন্ট (৬০ সেকেন্ড)', subtitle: 'ম্যাথ ও ইংরেজির দ্রুত কুইজ চ্যালেঞ্জ', mode: 'sprint' },
            { id: 'act-word', title: 'হ্যাংম্যান ও শূন্যস্থান পূরণ কুইজ', subtitle: 'বাংলা সাহিত্য ও ইংরেজি ভোকাবুলারি ধাঁধা', mode: 'word' },
            { id: 'act-memory', title: 'মেমোরি ম্যাচ কার্ড', subtitle: 'সাল-ঘটনা ও লেখক-রচনার জোড়া মেলানো', mode: 'memory' },
            { id: 'act-timeline', title: 'টাইমলাইন সাজানো (Chronological Sort)', subtitle: 'ঐতিহাসিক ঘটনা সাল অনুযায়ী সাজান', mode: 'timeline' },
            { id: 'act-tf', title: 'সত্য/মিথ্যা বজ্রপাত (Lightning True/False)', subtitle: '৫ সেকেন্ডে সত্য বা মিথ্যা ট্যাপ করে স্ট্রিক বানান', mode: 'tf' },
            { id: 'act-ghost', title: 'নিজের সাথে ডুয়েল (Ghost Mode)', subtitle: 'আগের পরীক্ষার রেকর্ডের সাথে লাইভ রেস', mode: 'ghost' },
            { id: 'act-swipe', title: 'ভুল-সঠিক সোয়াইপ রিভিশন', subtitle: 'বুকমার্ক ও ভুল খাতা ডানে-বামে সোয়াইপ করুন', mode: 'swipe' },
          ] as { id: string; title: string; subtitle: string; mode: ArenaMode }[]).map((item) => ({
            id: item.id,
            kind: 'action' as const,
            title: item.title,
            subtitle: item.subtitle,
            badge: 'মিনি-গেম',
            icon: <Sparkles className="h-4 w-4 text-brass" />,
            onSelect: () => {
              onClose();
              onOpenArena(item.mode);
            },
          }))
        : []),
    ],
    [
      focusMode,
      onClose,
      onNavigateTab,
      onOpenArena,
      onOpenAiTutor,
      onOpenBcsArchive,
      onOpenBcsSimulator,
      onOpenCheatSheets,
      onOpenGuide,
      onOpenMistakeNotebook,
      onOpenOmr,
      onOpenRevisionBooklet,
      onOpenStudyPlanner,
      onOpenSyllabus,
      onOpenWeaknessRadar,
      onToggleFocusMode,
      onTogglePomodoro,
    ],
  );

  const results = useMemo<SearchResultItem[]>(() => {
    const q = norm(query);
    const out: SearchResultItem[] = [];

    // Empty query: show useful quick actions + top subjects
    if (!q) {
      if (filterTab === 'all') {
        out.push(...quickActions.slice(0, 8));
        categories.slice(0, 5).forEach((cat) => {
          out.push({
            id: `cat-${cat.name}`,
            kind: 'subject',
            title: cat.name,
            subtitle: `${toBanglaDigits(cat.count)}টি প্রশ্ন রয়েছে`,
            badge: 'বিষয়',
            icon: <Sparkles className="h-4 w-4 text-brass" />,
            onSelect: () => {
              onClose();
              onSelectCategory(cat.name);
            },
          });
        });
        return out;
      }
      if (filterTab === 'subject') {
        return categories.map((cat) => ({
          id: `cat-${cat.name}`,
          kind: 'subject',
          title: cat.name,
          subtitle: `${toBanglaDigits(cat.count)}টি প্রশ্ন রয়েছে`,
          badge: 'বিষয়',
          icon: <Sparkles className="h-4 w-4 text-brass" />,
          onSelect: () => {
            onClose();
            onSelectCategory(cat.name);
          },
        }));
      }
      if (filterTab === 'math') {
        return formulas.slice(0, 15).map((f) => ({
          id: `math-${f.id}`,
          kind: 'math',
          title: f.title,
          subtitle: `${f.topic} · ${f.shortcut.slice(0, 70)}`,
          badge: 'ম্যাথ',
          icon: <Calculator className="h-4 w-4 text-emerald-brand" />,
          onSelect: () => {
            onClose();
            onOpenRevisionBooklet();
          },
        }));
      }
      if (filterTab === 'extra') {
        blogs.slice(0, 5).forEach((b) => {
          out.push({
            id: `blog-${b.id}`,
            kind: 'blog',
            title: b.title,
            subtitle: b.category,
            badge: 'ব্লগ',
            icon: <Newspaper className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onNavigateTab('blog');
            },
          });
        });
        games.slice(0, 5).forEach((g) => {
          out.push({
            id: `game-${g.id}`,
            kind: 'game',
            title: g.title,
            subtitle: g.category,
            badge: 'গেম',
            icon: <Gamepad2 className="h-4 w-4 text-brass" />,
            onSelect: () => {
              onClose();
              onNavigateTab('games');
            },
          });
        });
        animations.slice(0, 5).forEach((a) => {
          out.push({
            id: `anim-${a.id}`,
            kind: 'animation',
            title: a.title,
            subtitle: a.topic,
            badge: 'অ্যানিমেশন',
            icon: <Film className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onNavigateTab('anim');
            },
          });
        });
        return out;
      }
      return questions.slice(0, 15).map((item) => ({
        id: `q-${item.id}`,
        kind: 'question',
        title: item.q,
        subtitle: item.cat,
        badge: 'প্রশ্ন',
        icon: <BookOpen className="h-4 w-4 text-emerald-brand" />,
        onSelect: () => {
          onClose();
          onSelectQuestion(item);
        },
      }));
    }

    // Active query search
    if (filterTab === 'all') {
      quickActions
        .filter((a) => norm(`${a.title} ${a.subtitle}`).includes(q))
        .slice(0, 4)
        .forEach((a) => out.push(a));
    }

    if (filterTab === 'all' || filterTab === 'subject') {
      categories
        .filter((cat) => norm(cat.name).includes(q))
        .slice(0, filterTab === 'subject' ? 20 : 5)
        .forEach((cat) => {
          out.push({
            id: `cat-${cat.name}`,
            kind: 'subject',
            title: cat.name,
            subtitle: `${toBanglaDigits(cat.count)}টি প্রশ্ন রয়েছে`,
            badge: 'বিষয়',
            icon: <Sparkles className="h-4 w-4 text-brass" />,
            onSelect: () => {
              onClose();
              onSelectCategory(cat.name);
            },
          });
        });
    }

    if (filterTab === 'all' || filterTab === 'question') {
      let qCount = 0;
      const limit = filterTab === 'question' ? 25 : 10;
      for (const item of questions) {
        if (qCount >= limit) break;
        const haystack = norm(
          `${item.q} ${item.cat} ${(item.opts || []).join(' ')} ${item.exp || ''}`,
        );
        if (haystack.includes(q)) {
          qCount++;
          out.push({
            id: `q-${item.id}`,
            kind: 'question',
            title: item.q,
            subtitle: `${item.cat}${item.exp ? ` · ${item.exp.slice(0, 56)}` : ''}`,
            badge: 'প্রশ্ন',
            icon: <BookOpen className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onSelectQuestion(item);
            },
          });
        }
      }
    }

    if (filterTab === 'all' || filterTab === 'math') {
      formulas
        .filter((f) => norm(`${f.title} ${f.topic} ${f.shortcut} ${f.example}`).includes(q))
        .slice(0, filterTab === 'math' ? 20 : 5)
        .forEach((f) => {
          out.push({
            id: `math-${f.id}`,
            kind: 'math',
            title: f.title,
            subtitle: `${f.topic} · ${f.shortcut.slice(0, 70)}`,
            badge: 'ম্যাথ',
            icon: <Calculator className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onOpenRevisionBooklet();
            },
          });
        });
    }

    if (filterTab === 'all' || filterTab === 'extra') {
      blogs
        .filter((b) => norm(`${b.title} ${b.category} ${b.excerpt}`).includes(q))
        .slice(0, 5)
        .forEach((b) => {
          out.push({
            id: `blog-${b.id}`,
            kind: 'blog',
            title: b.title,
            subtitle: b.category,
            badge: 'ব্লগ',
            icon: <Newspaper className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onNavigateTab('blog');
            },
          });
        });
      games
        .filter((g) => norm(`${g.title} ${g.category}`).includes(q))
        .slice(0, 5)
        .forEach((g) => {
          out.push({
            id: `game-${g.id}`,
            kind: 'game',
            title: g.title,
            subtitle: g.category,
            badge: 'গেম',
            icon: <Gamepad2 className="h-4 w-4 text-brass" />,
            onSelect: () => {
              onClose();
              onNavigateTab('games');
            },
          });
        });
      animations
        .filter((a) => norm(`${a.title} ${a.topic} ${a.description}`).includes(q))
        .slice(0, 5)
        .forEach((a) => {
          out.push({
            id: `anim-${a.id}`,
            kind: 'animation',
            title: a.title,
            subtitle: a.topic,
            badge: 'অ্যানিমেশন',
            icon: <Film className="h-4 w-4 text-emerald-brand" />,
            onSelect: () => {
              onClose();
              onNavigateTab('anim');
            },
          });
        });
    }

    return out;
  }, [
    query,
    filterTab,
    quickActions,
    categories,
    questions,
    formulas,
    blogs,
    games,
    animations,
    onClose,
    onNavigateTab,
    onOpenRevisionBooklet,
    onSelectCategory,
    onSelectQuestion,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, filterTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0,
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, onClose]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!open) return null;

  const tabs: Array<{ id: SearchFilterTab; label: string }> = [
    { id: 'all', label: 'সব' },
    { id: 'question', label: 'প্রশ্ন' },
    { id: 'subject', label: 'বিষয়' },
    { id: 'math', label: 'ম্যাথ সূত্র' },
    { id: 'extra', label: 'ব্লগ/গেম/ভিডিও' },
  ];

  return createPortal(
    <div
      className="no-print modal-sheet-backdrop z-[90] bg-black/55 sm:!items-start sm:!pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="ইউনিভার্সাল স্মার্ট সার্চ"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet-panel flex w-full max-w-2xl max-h-[82dvh] flex-col overflow-hidden rounded-3xl border border-brass-line/80 bg-surface shadow-2xl">
        <div className="modal-sheet-handle shrink-0" />
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-line px-4 sm:px-5 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-emerald-brand" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="যেকোনো প্রশ্ন, বিষয়, ম্যাথ শর্টকাট, ব্লগ, গেম বা অ্যানিমেশন খুঁজুন..."
            className="min-w-0 flex-1 bg-transparent text-sm sm:text-[15px] font-medium text-ink placeholder:text-ink-soft outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="সার্চ মুছুন"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-subtle hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex items-center rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-bold text-ink-muted hover:text-ink cursor-pointer"
          >
            ESC
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="sm:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-line/70 bg-canvas/55 px-4 py-2">
          {tabs.map((t) => {
            const active = filterTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-emerald-deep bg-emerald-deep text-white'
                    : 'border-line bg-surface text-ink-muted hover:border-emerald-brand/50 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
          {extrasLoading && (
            <span className="ml-auto shrink-0 text-[11px] text-ink-soft">আরও তথ্য আসছে…</span>
          )}
        </div>

        {/* Results List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 sm:p-2.5 space-y-1">
          {results.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-1.5">
              <p className="text-sm font-bold text-ink">কোনো ফলাফল পাওয়া যায়নি</p>
              <p className="text-xs text-ink-muted">
                অন্য বানান বা ছোট শব্দ লিখে খুঁজুন, অথবা উপরের ফিল্টার বদলান।
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-idx={idx}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-tint/85 text-emerald-deep dark:bg-emerald-brand/20 dark:text-ink'
                      : 'hover:bg-canvas text-ink'
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface shadow-xs">
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold leading-snug">
                      {item.title}
                    </p>
                    <p className="truncate text-[11.5px] text-ink-muted mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-line bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink-soft">
                    {item.badge}
                  </span>
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? 'text-emerald-brand' : 'text-ink-soft/60'
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="hidden sm:flex items-center justify-between gap-2 border-t border-line/70 bg-canvas/50 px-5 py-2 text-[11px] text-ink-soft">
          <span>↑↓ নির্বাচন · Enter খুলুন · ESC বন্ধ করুন</span>
          <span className="tabular-nums">
            মোট {toBanglaDigits(questions.length)}টি প্রশ্ন সূচীকৃত
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
