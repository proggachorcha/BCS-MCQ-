import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  Bookmark,
  BookOpenCheck,
  Calculator,
  FileText,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import { fetchMathShortcuts, type MathFormulaItem } from '../lib/mathShortcutsApi';

const MATH_BOOKMARKS_STORAGE_KEY = 'prg_math_formula_bookmarks_v1';
const STUDY_NOTES_STORAGE_KEY = 'prg_study_notes_v1';
const OPTION_LETTERS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'];

export interface StudyNoteItem {
  id: string;
  title: string;
  subject: string;
  body: string;
  updatedAt: number;
}

function loadMathBookmarks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(MATH_BOOKMARKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, boolean> = {};
    Object.entries(parsed).forEach(([k, v]) => {
      if (typeof k === 'string' && v === true) clean[k] = true;
    });
    return clean;
  } catch {
    return {};
  }
}

function loadStudyNotes(): StudyNoteItem[] {
  try {
    const raw = localStorage.getItem(STUDY_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (n): n is StudyNoteItem =>
          Boolean(n) &&
          typeof n.id === 'string' &&
          typeof n.title === 'string' &&
          typeof n.body === 'string',
      )
      .map((n) => ({
        id: n.id,
        title: n.title,
        subject: typeof n.subject === 'string' ? n.subject : 'সাধারণ',
        body: n.body,
        updatedAt: typeof n.updatedAt === 'number' ? n.updatedAt : Date.now(),
      }));
  } catch {
    return [];
  }
}

function saveStudyNotes(notes: StudyNoteItem[]): void {
  try {
    localStorage.setItem(STUDY_NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

export interface PersonalRevisionBookletModalProps {
  open: boolean;
  onClose: () => void;
  userName: string;
  questions: Question[];
  bookmarkedIds: string[];
  mistakeIds: string[];
  initialCustomQuestions?: Question[];
  initialCustomTitle?: string;
  onToast?: (msg: string) => void;
}

const DEFAULT_TITLE = 'পার্সোনাল রিভিশন বুকলেট';
const PACK_COUNTS = [10, 20, 30, 50] as const;

export const PersonalRevisionBookletModal: React.FC<PersonalRevisionBookletModalProps> = ({
  open,
  onClose,
  userName,
  questions,
  bookmarkedIds,
  mistakeIds,
  initialCustomQuestions,
  initialCustomTitle,
  onToast,
}) => {
  const [toolbarTab, setToolbarTab] = useState<'build' | 'notes'>('build');

  // Content toggles
  const [includeBookmarks, setIncludeBookmarks] = useState(true);
  const [includeMistakes, setIncludeMistakes] = useState(true);
  const [includeFormulas, setIncludeFormulas] = useState(true);
  const [onlyBookmarkedFormulas, setOnlyBookmarkedFormulas] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [includeCustomPack, setIncludeCustomPack] = useState(false);

  // Subject/Count pack selector (used when no archive pack is preloaded, or user overrides)
  const [packSubject, setPackSubject] = useState<string>('all');
  const [packCount, setPackCount] = useState<number>(20);

  // Customization
  const [customTitle, setCustomTitle] = useState(DEFAULT_TITLE);
  const [hideBranding, setHideBranding] = useState(false);
  const [answerMode, setAnswerMode] = useState<'inline' | 'end' | 'none'>('inline');
  const [includeOmrStrip, setIncludeOmrStrip] = useState(true);

  // Async formulas & bookmarks
  const [formulas, setFormulas] = useState<MathFormulaItem[]>([]);
  const [formulasLoading, setFormulasLoading] = useState(false);
  const [mathBookmarks, setMathBookmarks] = useState<Record<string, boolean>>({});

  // Personal Note Maker state
  const [notes, setNotes] = useState<StudyNoteItem[]>([]);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('বাংলা');
  const [noteBody, setNoteBody] = useState('');

  const hasInitialArchivePack = Boolean(
    initialCustomQuestions && initialCustomQuestions.length > 0,
  );

  // Available subjects derived from question bank
  const subjects = useMemo(() => {
    const counts = new Map<string, number>();
    questions.forEach((q) => {
      const cat = (q.cat || 'সাধারণ').trim();
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [questions]);

  // Reset & hydrate when opened
  useEffect(() => {
    if (!open) return;
    setMathBookmarks(loadMathBookmarks());
    setNotes(loadStudyNotes());
    setToolbarTab('build');

    if (initialCustomQuestions && initialCustomQuestions.length > 0) {
      setIncludeCustomPack(true);
      setIncludeBookmarks(false);
      setIncludeMistakes(false);
      setIncludeFormulas(false);
      setIncludeNotes(false);
      setCustomTitle(initialCustomTitle?.trim() || 'BCS আর্কাইভ প্রশ্ন সেট');
    } else {
      setIncludeCustomPack(false);
      setIncludeBookmarks(true);
      setIncludeMistakes(true);
      setIncludeFormulas(true);
      setIncludeNotes(true);
      setCustomTitle(DEFAULT_TITLE);
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    setFormulasLoading(true);
    fetchMathShortcuts()
      .then((list) => setFormulas(list))
      .catch(() => setFormulas([]))
      .finally(() => setFormulasLoading(false));

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, initialCustomQuestions, initialCustomTitle]);

  const handleSaveNote = () => {
    const cleanTitle = noteTitle.trim();
    const cleanBody = noteBody.trim();
    if (!cleanTitle || !cleanBody) {
      onToast?.('নোটের শিরোনাম ও মূল লেখা দুটিই দিন।');
      return;
    }
    const now = Date.now();
    let next: StudyNoteItem[];
    if (editingNoteId) {
      next = notes.map((n) =>
        n.id === editingNoteId
          ? {
              ...n,
              title: cleanTitle,
              subject: noteSubject.trim() || 'সাধারণ',
              body: cleanBody,
              updatedAt: now,
            }
          : n,
      );
      onToast?.('নোট হালনাগাদ করা হয়েছে।');
    } else {
      const created: StudyNoteItem = {
        id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        subject: noteSubject.trim() || 'সাধারণ',
        body: cleanBody,
        updatedAt: now,
      };
      next = [created, ...notes];
      setIncludeNotes(true);
      onToast?.('নোট সংরক্ষিত হয়েছে — বুকলেটে যুক্ত করা যাবে।');
    }
    setNotes(next);
    saveStudyNotes(next);
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteBody('');
  };

  const handleEditNote = (note: StudyNoteItem) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteSubject(note.subject);
    setNoteBody(note.body);
    setToolbarTab('notes');
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    saveStudyNotes(next);
    if (editingNoteId === id) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteBody('');
    }
    onToast?.('নোট মুছে ফেলা হয়েছে।');
  };

  // Custom question pack (either archive-passed or picked by subject+count)
  const customPackQuestions = useMemo(() => {
    if (!open || !includeCustomPack) return [];
    if (initialCustomQuestions && initialCustomQuestions.length > 0) {
      return initialCustomQuestions;
    }
    const filtered =
      packSubject === 'all'
        ? questions
        : questions.filter((q) => (q.cat || 'সাধারণ').trim() === packSubject);
    return filtered.slice(0, packCount);
  }, [open, includeCustomPack, initialCustomQuestions, packSubject, packCount, questions]);

  const bookmarkedQuestions = useMemo(() => {
    if (!open || !bookmarkedIds.length) return [];
    const byId = new Map(questions.map((q) => [q.id, q]));
    const out: Question[] = [];
    const seen = new Set<string>();
    bookmarkedIds.forEach((id) => {
      const q = byId.get(id);
      if (q && !seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    });
    return out;
  }, [open, questions, bookmarkedIds]);

  const mistakeQuestions = useMemo(() => {
    if (!open || !mistakeIds.length) return [];
    const byId = new Map(questions.map((q) => [q.id, q]));
    const bmSet = new Set(includeBookmarks ? bookmarkedIds : []);
    const out: Question[] = [];
    const seen = new Set<string>();
    mistakeIds.forEach((id) => {
      const q = byId.get(id);
      if (q && !seen.has(q.id) && !(includeBookmarks && bmSet.has(q.id))) {
        seen.add(q.id);
        out.push(q);
      }
    });
    return out;
  }, [open, questions, mistakeIds, includeBookmarks, bookmarkedIds]);

  const bookmarkedFormulaCount = useMemo(
    () => formulas.filter((f) => Boolean(mathBookmarks[f.id])).length,
    [formulas, mathBookmarks],
  );

  const selectedFormulas = useMemo(() => {
    if (!includeFormulas) return [];
    if (onlyBookmarkedFormulas) {
      return formulas.filter((f) => Boolean(mathBookmarks[f.id]));
    }
    return formulas;
  }, [includeFormulas, onlyBookmarkedFormulas, formulas, mathBookmarks]);

  const visibleCustomPack = includeCustomPack ? customPackQuestions : [];
  const visibleBookmarks = includeBookmarks ? bookmarkedQuestions : [];
  const visibleMistakes = includeMistakes ? mistakeQuestions : [];
  const visibleNotes = includeNotes ? notes : [];

  const totalQuestionCount =
    visibleCustomPack.length + visibleBookmarks.length + visibleMistakes.length;

  const totalItems =
    totalQuestionCount + selectedFormulas.length + visibleNotes.length;

  // Numbered list for end-of-booklet answer key
  const answerKeyRows = useMemo(() => {
    if (answerMode !== 'end') return [];
    const rows: { num: number; section: string; ansLabel: string; q: Question }[] = [];
    let counter = 1;
    visibleCustomPack.forEach((q) => {
      rows.push({
        num: counter++,
        section: 'প্রশ্ন সেট',
        ansLabel: OPTION_LETTERS[q.ans] || String(q.ans + 1),
        q,
      });
    });
    visibleBookmarks.forEach((q) => {
      rows.push({
        num: counter++,
        section: 'বুকমার্ক',
        ansLabel: OPTION_LETTERS[q.ans] || String(q.ans + 1),
        q,
      });
    });
    visibleMistakes.forEach((q) => {
      rows.push({
        num: counter++,
        section: 'ভুল খাতা',
        ansLabel: OPTION_LETTERS[q.ans] || String(q.ans + 1),
        q,
      });
    });
    return rows;
  }, [answerMode, visibleCustomPack, visibleBookmarks, visibleMistakes]);

  if (!open) return null;

  const todayStr = new Date().toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const displayTitle = customTitle.trim() || DEFAULT_TITLE;

  const handlePrint = () => {
    if (totalItems === 0) {
      onToast?.('প্রিন্ট করার জন্য অন্তত একটি বিভাগ নির্বাচন করুন যাতে তথ্য রয়েছে।');
      return;
    }
    window.print();
  };

  let runningNum = 0;
  let sectionNo = 0;

  const answerModeLabel =
    answerMode === 'inline'
      ? 'উত্তর ও ব্যাখ্যাসহ'
      : answerMode === 'end'
        ? 'প্র্যাকটিস শিট (উত্তর শেষে)'
        : includeOmrStrip
          ? 'প্রশ্নপত্র ও OMR উত্তর শিট'
          : 'শুধু প্রশ্নপত্র (পরীক্ষার জন্য)';

  const renderQuestionCard = (
    keyPrefix: string,
    q: Question,
    accentBorder: string,
    accentText: string,
    expBg: string,
  ) => {
    runningNum += 1;
    const num = runningNum;
    return (
      <div
        key={`${keyPrefix}-${q.id}`}
        className={`guide-question mb-3.5 rounded-xl border ${accentBorder} bg-white/65 p-3 text-[12.5px] leading-relaxed`}
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className={`text-[10.5px] font-bold ${accentText}`}>
            {q.cat || 'সাধারণ'}
          </span>
        </div>
        <p className="font-bold text-[#1c1917] mb-1.5">
          {toBanglaDigits(num)}. {q.q}
        </p>
        <ul className="grid grid-cols-1 gap-0.5 pl-1 text-[12px] text-[#353127]">
          {q.opts.map((opt, idx) => {
            const isAns = answerMode === 'inline' && idx === q.ans;
            return (
              <li
                key={idx}
                className={isAns ? 'font-bold text-[#0b4634]' : ''}
              >
                {OPTION_LETTERS[idx] || idx + 1}) {opt}
                {isAns ? ' ✓' : ''}
              </li>
            );
          })}
        </ul>
        {answerMode === 'inline' && q.exp && (
          <p className={`mt-1.5 rounded-lg ${expBg} px-2.5 py-1.5 text-[11px] text-[#2f3b35]`}>
            <span className={`font-bold ${accentText}`}>ব্যাখ্যা: </span>
            {q.exp}
          </p>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      className="guide-print-root fixed inset-0 z-50 overflow-y-auto bg-[#1b1a17]/75 backdrop-blur-xs p-0 sm:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="প্রিন্টেবল বুকলেট ও নোট মেকার"
    >
      {/* Top Toolbar (Hidden on Print) */}
      <div className="no-print sticky top-0 z-20 mx-auto mb-3 max-w-[210mm] rounded-none sm:rounded-2xl border-b sm:border border-[#d9ceb3] bg-[#fdfaf2]/97 p-3 sm:p-4 shadow-md backdrop-blur-md space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#143d2f] leading-snug">
              প্রিন্টেবল বুকলেট ও নোট মেকার
            </h2>
            <p className="text-xs text-[#5a5343] mt-0.5">
              প্রশ্ন সেট, বুকমার্ক, ভুল খাতা, ম্যাথ সূত্র ও ব্যক্তিগত নোট একসাথে সাজিয়ে A4 PDF বা প্রিন্ট করুন
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#d6cab0] bg-white text-[#3d392e] hover:bg-[#f2ebd9] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Switcher: Booklet Builder vs Personal Note Maker */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[#d6cab0] bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setToolbarTab('build')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 cursor-pointer whitespace-nowrap ${
                toolbarTab === 'build'
                  ? 'bg-[#0b4634] text-white'
                  : 'text-[#4f493b] hover:bg-[#f4eee0]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              বুকলেট সেটিংস
            </button>
            <button
              type="button"
              onClick={() => setToolbarTab('notes')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 cursor-pointer whitespace-nowrap ${
                toolbarTab === 'notes'
                  ? 'bg-[#0b4634] text-white'
                  : 'text-[#4f493b] hover:bg-[#f4eee0]'
              }`}
            >
              <NotebookPen className="h-3.5 w-3.5" />
              <span>নোট মেকার ({toBanglaDigits(notes.length)})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            disabled={totalItems === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0b4634] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#083527] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            PDF সেভ / প্রিন্ট
          </button>
        </div>

        {toolbarTab === 'build' ? (
          <div className="space-y-2.5 pt-2 border-t border-[#e5dbc2]">
            {/* Custom Title & Branding Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="বুকলেটের শিরোনাম লিখুন…"
                maxLength={70}
                className="flex-1 min-w-0 rounded-xl border border-[#d6cab0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2421] placeholder:text-[#8b8372] focus:border-[#0b4634] focus:outline-none"
              />
              <label className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3d392e] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={hideBranding}
                  onChange={(e) => setHideBranding(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                ক্লিন হেডার (ব্র্যান্ড ছাড়া)
              </label>
            </div>

            {/* Inclusion Checkboxes */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCustomPack}
                  onChange={(e) => setIncludeCustomPack(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                <Archive className="h-3.5 w-3.5 text-[#0b4634]" />
                <span>
                  {hasInitialArchivePack
                    ? `আর্কাইভ সেট (${toBanglaDigits(initialCustomQuestions?.length || 0)})`
                    : `বিষয়ভিত্তিক সেট (${toBanglaDigits(customPackQuestions.length)})`}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBookmarks}
                  onChange={(e) => setIncludeBookmarks(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                <Bookmark className="h-3.5 w-3.5 text-[#0b4634]" />
                <span>বুকমার্ক ({toBanglaDigits(bookmarkedQuestions.length)})</span>
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeMistakes}
                  onChange={(e) => setIncludeMistakes(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                <BookOpenCheck className="h-3.5 w-3.5 text-[#9a2e2e]" />
                <span>ভুল খাতা ({toBanglaDigits(mistakeQuestions.length)})</span>
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFormulas}
                  onChange={(e) => setIncludeFormulas(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                <Calculator className="h-3.5 w-3.5 text-[#946818]" />
                <span>ম্যাথ সূত্র ({toBanglaDigits(formulas.length)})</span>
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6cab0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="accent-[#0b4634]"
                />
                <NotebookPen className="h-3.5 w-3.5 text-[#0b4634]" />
                <span>আমার নোট ({toBanglaDigits(notes.length)})</span>
              </label>

              {includeFormulas && (
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3d7b8] bg-[#f8f2e2] px-2.5 py-1.5 text-xs font-semibold text-[#5a4a24] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyBookmarkedFormulas}
                    onChange={(e) => setOnlyBookmarkedFormulas(e.target.checked)}
                    className="accent-[#0b4634]"
                  />
                  <span>শুধু বুকমার্ক সূত্র ({toBanglaDigits(bookmarkedFormulaCount)})</span>
                </label>
              )}
            </div>

            {/* Subject & Count Picker when using custom question pack */}
            {includeCustomPack && !hasInitialArchivePack && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e2d8be] bg-[#f9f4e7] p-2">
                <select
                  value={packSubject}
                  onChange={(e) => setPackSubject(e.target.value)}
                  className="rounded-lg border border-[#d6cab0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1f2421]"
                >
                  <option value="all">সব বিষয় ({toBanglaDigits(questions.length)})</option>
                  {subjects.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({toBanglaDigits(s.count)})
                    </option>
                  ))}
                </select>
                <div className="inline-flex items-center gap-1">
                  {PACK_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setPackCount(cnt)}
                      className={`rounded-lg px-2 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                        packCount === cnt
                          ? 'bg-[#0b4634] text-white'
                          : 'bg-white border border-[#d6cab0] text-[#4f493b]'
                      }`}
                    >
                      {toBanglaDigits(cnt)}
                    </button>
                  ))}
                  <span className="text-[11px] font-medium text-[#5a5343] pl-1">টি প্রশ্ন</span>
                </div>
              </div>
            )}

            {/* Answer Display Mode (3 modes) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e5dbc2]">
              <div className="inline-flex flex-wrap items-center rounded-xl border border-[#d6cab0] bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAnswerMode('inline')}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer whitespace-nowrap ${
                    answerMode === 'inline'
                      ? 'bg-[#0b4634] text-white'
                      : 'text-[#4f493b] hover:bg-[#f4eee0]'
                  }`}
                >
                  উত্তর ও ব্যাখ্যাসহ
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerMode('end')}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer whitespace-nowrap ${
                    answerMode === 'end'
                      ? 'bg-[#0b4634] text-white'
                      : 'text-[#4f493b] hover:bg-[#f4eee0]'
                  }`}
                >
                  উত্তর শেষে
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerMode('none')}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer whitespace-nowrap ${
                    answerMode === 'none'
                      ? 'bg-[#0b4634] text-white'
                      : 'text-[#4f493b] hover:bg-[#f4eee0]'
                  }`}
                >
                  শুধু প্রশ্ন / OMR
                </button>
              </div>

              {answerMode === 'none' && totalQuestionCount > 0 && (
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f2421] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeOmrStrip}
                    onChange={(e) => setIncludeOmrStrip(e.target.checked)}
                    className="accent-[#0b4634]"
                  />
                  প্রিন্টেবল OMR উত্তর শিট যুক্ত করুন
                </label>
              )}
            </div>
          </div>
        ) : (
          /* Personal Note Maker Panel */
          <div className="space-y-3 pt-2 border-t border-[#e5dbc2]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="নোটের শিরোনাম (যেমন: চর্যাপদ সারসংক্ষেপ)"
                maxLength={80}
                className="sm:col-span-2 rounded-xl border border-[#d6cab0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2421] placeholder:text-[#8b8372] focus:border-[#0b4634] focus:outline-none"
              />
              <input
                type="text"
                value={noteSubject}
                onChange={(e) => setNoteSubject(e.target.value)}
                placeholder="বিষয় (যেমন: বাংলা)"
                maxLength={32}
                className="rounded-xl border border-[#d6cab0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2421] placeholder:text-[#8b8372] focus:border-[#0b4634] focus:outline-none"
              />
            </div>
            <textarea
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              rows={3}
              placeholder="আপনার ব্যক্তিগত নোট, শর্টকাট, তারিখ বা মনে রাখার সূত্র লিখুন…"
              className="w-full rounded-xl border border-[#d6cab0] bg-white px-3 py-2 text-xs text-[#1f2421] placeholder:text-[#8b8372] focus:border-[#0b4634] focus:outline-none leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#645c49]">
                সংরক্ষিত নোট এই ডিভাইসে থাকে এবং প্রিন্ট/PDF বুকলেটে স্বয়ংক্রিয়ভাবে যুক্ত হয়।
              </p>
              <div className="flex items-center gap-2">
                {editingNoteId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(null);
                      setNoteTitle('');
                      setNoteBody('');
                    }}
                    className="rounded-lg border border-[#d6cab0] bg-white px-3 py-1.5 text-xs font-semibold text-[#4f493b] hover:bg-[#f4eee0] cursor-pointer"
                  >
                    বাতিল
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0b4634] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#083527] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {editingNoteId ? 'আপডেট করুন' : 'নোট সংরক্ষণ করুন'}
                </button>
              </div>
            </div>

            {notes.length > 0 && (
              <div className="max-h-40 overflow-y-auto divide-y divide-[#e5dbc2] rounded-xl border border-[#dfd5bd] bg-white/80">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#1f2421]">
                        {n.title}{' '}
                        <span className="font-medium text-[#6e6552]">· {n.subject}</span>
                      </p>
                      <p className="line-clamp-1 text-[11px] text-[#5c5442] mt-0.5">
                        {n.body}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditNote(n)}
                        aria-label="সম্পাদনা"
                        className="rounded-lg p-1.5 text-[#0b4634] hover:bg-[#0b4634]/10 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="মুছে ফেলুন"
                        className="rounded-lg p-1.5 text-[#9a2e2e] hover:bg-[#9a2e2e]/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Printable A4 Paper Container */}
      <article className="guide-print-page guide-book-paper mx-auto max-w-[210mm] rounded-none sm:rounded-2xl border border-[#d6cab0] p-6 sm:p-10 shadow-2xl">
        {/* Running Header / Footer for Print */}
        <div className="guide-running-header hidden print:flex items-center justify-between border-b border-[#cfc4a8] pb-1 text-[9.5px] font-semibold text-[#5b5340]">
          <span>{hideBranding ? displayTitle : `প্রজ্ঞাচর্চা — ${displayTitle}`}</span>
          <span>{userName || 'শিক্ষার্থী'}</span>
        </div>
        <div className="guide-running-footer hidden print:flex items-center justify-between border-t border-[#cfc4a8] pt-1 text-[9px] text-[#6d644f]">
          <span>{hideBranding ? displayTitle : 'BCS প্রস্তুতি · প্রজ্ঞাচর্চা'}</span>
          <span>প্রস্তুতির তারিখ: {todayStr}</span>
        </div>

        {/* Cover Page */}
        <section className="guide-cover rounded-2xl border-2 border-[#0b4634]/30 bg-white/40 p-8 sm:p-12 text-center space-y-5">
          {!hideBranding && (
            <p className="text-xs font-bold tracking-wide text-[#0b4634]">
              প্রজ্ঞাচর্চা · ব্যক্তিগত রিভিশন ও প্রিন্ট সংস্করণ
            </p>
          )}
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#123d2f] leading-tight">
            {displayTitle}
          </h1>
          <p className="max-w-md mx-auto text-sm text-[#4a4437]">
            প্রশ্ন সেট, সংরক্ষিত বুকমার্ক, ভুল খাতা, ম্যাথ শর্টকাট সূত্র এবং ব্যক্তিগত নোট একত্রে সাজানো।
          </p>

          <div className="mx-auto grid max-w-lg grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
            <div className="rounded-xl border border-[#cfc4a8] bg-white/70 p-3">
              <p className="text-xl font-extrabold text-[#0b4634] tabular-nums">
                {toBanglaDigits(totalQuestionCount)}
              </p>
              <p className="text-[11px] font-semibold text-[#58513f] mt-0.5">মোট প্রশ্ন</p>
            </div>
            <div className="rounded-xl border border-[#cfc4a8] bg-white/70 p-3">
              <p className="text-xl font-extrabold text-[#9a2e2e] tabular-nums">
                {toBanglaDigits(visibleMistakes.length)}
              </p>
              <p className="text-[11px] font-semibold text-[#58513f] mt-0.5">ভুল খাতা</p>
            </div>
            <div className="rounded-xl border border-[#cfc4a8] bg-white/70 p-3">
              <p className="text-xl font-extrabold text-[#946818] tabular-nums">
                {toBanglaDigits(selectedFormulas.length)}
              </p>
              <p className="text-[11px] font-semibold text-[#58513f] mt-0.5">ম্যাথ সূত্র</p>
            </div>
            <div className="rounded-xl border border-[#cfc4a8] bg-white/70 p-3">
              <p className="text-xl font-extrabold text-[#123d2f] tabular-nums">
                {toBanglaDigits(visibleNotes.length)}
              </p>
              <p className="text-[11px] font-semibold text-[#58513f] mt-0.5">নিজের নোট</p>
            </div>
          </div>

          <div className="pt-4 text-xs font-medium text-[#5c5442] space-y-1">
            <p>
              শিক্ষার্থী:{' '}
              <span className="font-bold text-[#1f2421]">
                {userName || 'প্রজ্ঞাচর্চা সদস্য'}
              </span>
            </p>
            <p>প্রস্তুতির তারিখ: {todayStr}</p>
            <p>ধরন: {answerModeLabel}</p>
          </div>
        </section>

        {totalItems === 0 && (
          <div className="my-10 rounded-2xl border border-dashed border-[#c9bda0] bg-white/50 p-10 text-center space-y-2">
            <p className="text-base font-bold text-[#2b271e]">
              বুকলেটে যুক্ত করার মতো কোনো আইটেম নেই
            </p>
            <p className="text-xs text-[#645c49]">
              বিষয়ভিত্তিক প্রশ্ন সেট চালু করুন, নোট মেকারে নোট লিখুন অথবা বুকমার্ক / ম্যাথ সূত্র অপশনটি বেছে নিন।
            </p>
          </div>
        )}

        {/* Section: Custom / Archive Question Pack */}
        {visibleCustomPack.length > 0 && (() => {
          sectionNo += 1;
          const sNo = sectionNo;
          return (
            <section className="guide-section pt-8">
              <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#0b4634]">
                  {toBanglaDigits(sNo)}.{' '}
                  {hasInitialArchivePack
                    ? initialCustomTitle || 'আর্কাইভ প্রশ্ন সেট'
                    : `বিষয়ভিত্তিক অনুশীলন সেট${packSubject !== 'all' ? ` (${packSubject})` : ''}`}
                </h2>
                <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                  মোট {toBanglaDigits(visibleCustomPack.length)}টি প্রশ্ন
                </span>
              </div>
              <div className="guide-columns space-y-3">
                {visibleCustomPack.map((q) =>
                  renderQuestionCard(
                    'cp',
                    q,
                    'border-[#d6cab0]',
                    'text-[#0b4634]',
                    'bg-[#0b4634]/6',
                  ),
                )}
              </div>
            </section>
          );
        })()}

        {/* Section: Bookmarked Questions */}
        {visibleBookmarks.length > 0 && (() => {
          sectionNo += 1;
          const sNo = sectionNo;
          return (
            <section className="guide-section pt-8">
              <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#0b4634]">
                  {toBanglaDigits(sNo)}. বুকমার্ক করা প্রশ্নসমূহ
                </h2>
                <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                  মোট {toBanglaDigits(visibleBookmarks.length)}টি প্রশ্ন
                </span>
              </div>
              <div className="guide-columns space-y-3">
                {visibleBookmarks.map((q) =>
                  renderQuestionCard(
                    'bm',
                    q,
                    'border-[#d6cab0]',
                    'text-[#0b4634]',
                    'bg-[#0b4634]/6',
                  ),
                )}
              </div>
            </section>
          );
        })()}

        {/* Section: Mistake Notebook Questions */}
        {visibleMistakes.length > 0 && (() => {
          sectionNo += 1;
          const sNo = sectionNo;
          return (
            <section className="guide-section pt-8">
              <div className="mb-4 border-b-2 border-[#9a2e2e]/40 pb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#7f1d1d]">
                  {toBanglaDigits(sNo)}. ভুল খাতার প্রশ্নসমূহ
                </h2>
                <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                  মোট {toBanglaDigits(visibleMistakes.length)}টি প্রশ্ন
                </span>
              </div>
              <div className="guide-columns space-y-3">
                {visibleMistakes.map((q) =>
                  renderQuestionCard(
                    'mk',
                    q,
                    'border-[#dfcbc5]',
                    'text-[#9a2e2e]',
                    'bg-[#9a2e2e]/6',
                  ),
                )}
              </div>
            </section>
          );
        })()}

        {/* Section: Personal Notes */}
        {visibleNotes.length > 0 && (() => {
          sectionNo += 1;
          const sNo = sectionNo;
          return (
            <section className="guide-section pt-8">
              <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#123d2f]">
                  {toBanglaDigits(sNo)}. ব্যক্তিগত নোট ও সারসংক্ষেপ
                </h2>
                <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                  মোট {toBanglaDigits(visibleNotes.length)}টি নোট
                </span>
              </div>
              <div className="space-y-3">
                {visibleNotes.map((n, idx) => (
                  <div
                    key={n.id}
                    className="guide-question rounded-xl border border-[#cfc4a8] bg-white/75 p-4 text-[12.5px] leading-relaxed"
                  >
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <h3 className="text-[13.5px] font-bold text-[#123d2f]">
                        {toBanglaDigits(idx + 1)}. {n.title}
                      </h3>
                      <span className="text-[10.5px] font-semibold text-[#6b490c]">
                        {n.subject}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-[#2f2b22]">{n.body}</p>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* Section: Math Shortcut Formulas */}
        {includeFormulas && (formulasLoading || selectedFormulas.length > 0) && (() => {
          sectionNo += 1;
          const sNo = sectionNo;
          return (
            <section className="guide-section pt-8">
              <div className="mb-4 border-b-2 border-[#946818]/45 pb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#6b490c]">
                  {toBanglaDigits(sNo)}. ম্যাথ শর্টকাট ও ফর্মুলা কার্ড
                </h2>
                <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                  {formulasLoading
                    ? 'লোড হচ্ছে…'
                    : `মোট ${toBanglaDigits(selectedFormulas.length)}টি সূত্র`}
                </span>
              </div>

              {formulasLoading ? (
                <p className="text-xs text-[#615946]">ম্যাথ সূত্র লোড হচ্ছে…</p>
              ) : (
                <div className="guide-columns space-y-3">
                  {selectedFormulas.map((item, idx) => (
                    <div
                      key={item.id}
                      className="guide-question mb-3 rounded-xl border border-[#dfd2b0] bg-white/70 p-3 text-[12px] leading-relaxed"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#946818]">
                        {item.topic}
                      </p>
                      <h3 className="text-[13px] font-bold text-[#1c1917] mt-0.5">
                        {toBanglaDigits(idx + 1)}. {item.title}
                      </h3>
                      <div className="mt-1.5 rounded-lg bg-[#0b4634]/8 px-2.5 py-1.5 font-semibold text-[#0b4634]">
                        সূত্র: {item.shortcut}
                      </div>
                      {item.example && (
                        <p className="mt-1.5 text-[11.5px] text-[#3a3529]">
                          <span className="font-bold">উদাহরণ: </span>
                          {item.example}
                        </p>
                      )}
                      {item.explanation && (
                        <p className="mt-1 text-[11px] text-[#554e3e]">
                          <span className="font-bold">সমাধান: </span>
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {/* Printable OMR Answer Sheet (when answerMode === 'none') */}
        {answerMode === 'none' && includeOmrStrip && totalQuestionCount > 0 && (
          <section className="guide-section pt-8">
            <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-[#0b4634]">
                OMR উত্তরপত্র (প্রিন্ট ও অনুশীলনের জন্য)
              </h2>
              <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                মোট {toBanglaDigits(totalQuestionCount)}টি প্রশ্ন
              </span>
            </div>
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-[#cfc4a8] bg-white/75 p-3 text-xs text-[#3b3527]">
              <p>পরীক্ষার্থীর নাম: ________________</p>
              <p>তারিখ: ________________</p>
              <p>প্রাপ্ত নম্বর: ________ / {toBanglaDigits(totalQuestionCount)}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 rounded-xl border border-[#cfc4a8] bg-white/80 p-3">
              {Array.from({ length: totalQuestionCount }, (_, i) => (
                <div
                  key={`omr-${i + 1}`}
                  className="flex items-center gap-1.5 py-0.5 text-[11px]"
                >
                  <span className="w-6 text-right font-bold text-[#2b271e] tabular-nums">
                    {toBanglaDigits(i + 1)}.
                  </span>
                  <div className="flex items-center gap-1">
                    {['ক', 'খ', 'গ', 'ঘ'].map((letter) => (
                      <span
                        key={letter}
                        className="flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#5b5340] text-[9px] font-semibold text-[#5b5340]"
                      >
                        {letter}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Optional End-of-Booklet Answer Key */}
        {answerMode === 'end' && answerKeyRows.length > 0 && (
          <section className="guide-section pt-8">
            <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2">
              <h2 className="text-xl font-extrabold text-[#0b4634]">
                উত্তরমালা ও সংক্ষিপ্ত ব্যাখ্যা
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
              {answerKeyRows.map((row) => (
                <div
                  key={`ak-${row.num}`}
                  className="guide-question flex items-center justify-between rounded-lg border border-[#d6cab0] bg-white/70 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-bold text-[#3b3527] tabular-nums">
                    {toBanglaDigits(row.num)}.
                  </span>
                  <span className="font-extrabold text-[#0b4634]">
                    {row.ansLabel}
                  </span>
                </div>
              ))}
            </div>

            <div className="guide-columns space-y-2">
              {answerKeyRows
                .filter((row) => Boolean(row.q.exp))
                .map((row) => (
                  <p
                    key={`exp-${row.num}`}
                    className="guide-question mb-2 rounded-lg border border-[#e3d9c1] bg-white/55 px-2.5 py-1.5 text-[11px] text-[#353127] leading-relaxed"
                  >
                    <span className="font-bold text-[#0b4634] tabular-nums">
                      {toBanglaDigits(row.num)} ({row.ansLabel}):{' '}
                    </span>
                    {row.q.exp}
                  </p>
                ))}
            </div>
          </section>
        )}
      </article>
    </div>,
    document.body,
  );
};
