import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookOpenCheck,
  Calculator,
  Printer,
  X,
} from 'lucide-react';
import type { Question } from '../types';
import { toBanglaDigits } from '../lib/bangladesh';
import { fetchMathShortcuts, type MathFormulaItem } from '../lib/mathShortcutsApi';

const MATH_BOOKMARKS_STORAGE_KEY = 'prg_math_formula_bookmarks_v1';
const OPTION_LETTERS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'];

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

export interface PersonalRevisionBookletModalProps {
  open: boolean;
  onClose: () => void;
  userName: string;
  questions: Question[];
  bookmarkedIds: string[];
  mistakeIds: string[];
  onToast?: (msg: string) => void;
}

export const PersonalRevisionBookletModal: React.FC<PersonalRevisionBookletModalProps> = ({
  open,
  onClose,
  userName,
  questions,
  bookmarkedIds,
  mistakeIds,
  onToast,
}) => {
  const [includeBookmarks, setIncludeBookmarks] = useState(true);
  const [includeMistakes, setIncludeMistakes] = useState(true);
  const [includeFormulas, setIncludeFormulas] = useState(true);
  const [onlyBookmarkedFormulas, setOnlyBookmarkedFormulas] = useState(false);
  const [answerMode, setAnswerMode] = useState<'inline' | 'end'>('inline');

  const [formulas, setFormulas] = useState<MathFormulaItem[]>([]);
  const [formulasLoading, setFormulasLoading] = useState(false);
  const [mathBookmarks, setMathBookmarks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    setMathBookmarks(loadMathBookmarks());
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
  }, [open, onClose]);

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

  const visibleBookmarks = includeBookmarks ? bookmarkedQuestions : [];
  const visibleMistakes = includeMistakes ? mistakeQuestions : [];

  const totalItems =
    visibleBookmarks.length + visibleMistakes.length + selectedFormulas.length;

  // Numbered list for end-of-booklet answer key
  const answerKeyRows = useMemo(() => {
    if (answerMode !== 'end') return [];
    const rows: { num: number; section: string; ansLabel: string; q: Question }[] = [];
    let counter = 1;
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
  }, [answerMode, visibleBookmarks, visibleMistakes]);

  if (!open) return null;

  const todayStr = new Date().toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handlePrint = () => {
    if (totalItems === 0) {
      onToast?.('প্রিন্ট করার জন্য অন্তত একটি বিভাগ নির্বাচন করুন যাতে তথ্য রয়েছে।');
      return;
    }
    window.print();
  };

  let runningNum = 0;

  return createPortal(
    <div
      className="guide-print-root fixed inset-0 z-50 overflow-y-auto bg-[#1b1a17]/75 backdrop-blur-xs p-0 sm:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="পার্সোনাল রিভিশন বুকলেট"
    >
      {/* Top Toolbar (Hidden on Print) */}
      <div className="no-print sticky top-0 z-20 mx-auto mb-3 max-w-[210mm] rounded-none sm:rounded-2xl border-b sm:border border-[#d9ceb3] bg-[#fdfaf2]/97 p-3 sm:p-4 shadow-md backdrop-blur-md space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#143d2f] leading-snug">
              পার্সোনাল রিভিশন বুকলেট (A4 PDF / প্রিন্ট)
            </h2>
            <p className="text-xs text-[#5a5343] mt-0.5">
              আপনার বুকমার্ক, ভুল খাতা ও ম্যাথ শর্টকাট সূত্র একসাথে সাজিয়ে PDF সেভ বা প্রিন্ট করুন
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

        {/* Inclusion Checkboxes & Print Controls */}
        <div className="flex flex-wrap items-center gap-2">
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e5dbc2]">
          <div className="inline-flex items-center rounded-xl border border-[#d6cab0] bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAnswerMode('inline')}
              className={`rounded-lg px-2.5 py-1 cursor-pointer ${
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
              className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                answerMode === 'end'
                  ? 'bg-[#0b4634] text-white'
                  : 'text-[#4f493b] hover:bg-[#f4eee0]'
              }`}
            >
              উত্তর শেষে (প্র্যাকটিস)
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            disabled={totalItems === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0b4634] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#083527] disabled:opacity-45 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            PDF সেভ / প্রিন্ট করুন
          </button>
        </div>
      </div>

      {/* Printable A4 Paper Container */}
      <article className="guide-print-page guide-book-paper mx-auto max-w-[210mm] rounded-none sm:rounded-2xl border border-[#d6cab0] p-6 sm:p-10 shadow-2xl">
        {/* Running Header / Footer for Print */}
        <div className="guide-running-header hidden print:flex items-center justify-between border-b border-[#cfc4a8] pb-1 text-[9.5px] font-semibold text-[#5b5340]">
          <span>প্রজ্ঞাচর্চা — পার্সোনাল রিভিশন বুকলেট</span>
          <span>{userName || 'শিক্ষার্থী'}</span>
        </div>
        <div className="guide-running-footer hidden print:flex items-center justify-between border-t border-[#cfc4a8] pt-1 text-[9px] text-[#6d644f]">
          <span>BCS প্রস্তুতি · প্রজ্ঞাচর্চা</span>
          <span>প্রস্তুতির তারিখ: {todayStr}</span>
        </div>

        {/* Cover Page */}
        <section className="guide-cover rounded-2xl border-2 border-[#0b4634]/30 bg-white/40 p-8 sm:p-12 text-center space-y-5">
          <p className="inline-block rounded-full border border-[#0b4634]/25 bg-[#0b4634]/8 px-4 py-1 text-xs font-bold tracking-wide text-[#0b4634]">
            প্রজ্ঞাচর্চা · ব্যক্তিগত সংস্করণ
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#123d2f] leading-tight">
            পার্সোনাল রিভিশন বুকলেট
          </h1>
          <p className="max-w-md mx-auto text-sm text-[#4a4437]">
            আপনার সংরক্ষিত বুকমার্ক প্রশ্ন, ভুল খাতার গুরুত্বপূর্ণ প্রশ্ন এবং প্রয়োজনীয় ম্যাথ শর্টকাট সূত্র একত্রে সাজানো।
          </p>

          <div className="mx-auto grid max-w-md grid-cols-3 gap-2.5 pt-2">
            <div className="rounded-xl border border-[#cfc4a8] bg-white/70 p-3">
              <p className="text-xl font-extrabold text-[#0b4634] tabular-nums">
                {toBanglaDigits(visibleBookmarks.length)}
              </p>
              <p className="text-[11px] font-semibold text-[#58513f] mt-0.5">বুকমার্ক</p>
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
          </div>

          <div className="pt-4 text-xs font-medium text-[#5c5442] space-y-1">
            <p>শিক্ষার্থী: <span className="font-bold text-[#1f2421]">{userName || 'প্রজ্ঞাচর্চা সদস্য'}</span></p>
            <p>প্রস্তুতির তারিখ: {todayStr}</p>
            <p>ধরন: {answerMode === 'inline' ? 'উত্তর ও ব্যাখ্যাসহ' : 'প্র্যাকটিস শিট (উত্তর শেষে)'}</p>
          </div>
        </section>

        {totalItems === 0 && (
          <div className="my-10 rounded-2xl border border-dashed border-[#c9bda0] bg-white/50 p-10 text-center space-y-2">
            <p className="text-base font-bold text-[#2b271e]">বুকলেটে যুক্ত করার মতো কোনো আইটেম নেই</p>
            <p className="text-xs text-[#645c49]">
              প্রশ্নব্যাংকে প্রশ্ন বুকমার্ক করুন, পরীক্ষায় ভুল করা প্রশ্ন জমা রাখুন অথবা উপরের ম্যাথ সূত্র অপশনটি চালু করুন।
            </p>
          </div>
        )}

        {/* Section 1: Bookmarked Questions */}
        {visibleBookmarks.length > 0 && (
          <section className="guide-section pt-8">
            <div className="mb-4 border-b-2 border-[#0b4634]/40 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-[#0b4634]">
                ১. বুকমার্ক করা প্রশ্নসমূহ
              </h2>
              <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                মোট {toBanglaDigits(visibleBookmarks.length)}টি প্রশ্ন
              </span>
            </div>

            <div className="guide-columns space-y-4">
              {visibleBookmarks.map((q) => {
                runningNum += 1;
                const num = runningNum;
                return (
                  <div
                    key={`bm-${q.id}`}
                    className="guide-question mb-4 rounded-xl border border-[#d6cab0] bg-white/60 p-3 text-[12.5px] leading-relaxed"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold text-[#0b4634]">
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
                      <p className="mt-1.5 rounded-lg bg-[#0b4634]/6 px-2.5 py-1.5 text-[11px] text-[#2f3b35]">
                        <span className="font-bold text-[#0b4634]">ব্যাখ্যা: </span>
                        {q.exp}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 2: Mistake Notebook Questions */}
        {visibleMistakes.length > 0 && (
          <section className="guide-section pt-8">
            <div className="mb-4 border-b-2 border-[#9a2e2e]/40 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-[#7f1d1d]">
                {visibleBookmarks.length > 0 ? '২.' : '১.'} ভুল খাতার প্রশ্নসমূহ
              </h2>
              <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                মোট {toBanglaDigits(visibleMistakes.length)}টি প্রশ্ন
              </span>
            </div>

            <div className="guide-columns space-y-4">
              {visibleMistakes.map((q) => {
                runningNum += 1;
                const num = runningNum;
                return (
                  <div
                    key={`mk-${q.id}`}
                    className="guide-question mb-4 rounded-xl border border-[#dfcbc5] bg-white/60 p-3 text-[12.5px] leading-relaxed"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold text-[#9a2e2e]">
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
                      <p className="mt-1.5 rounded-lg bg-[#9a2e2e]/6 px-2.5 py-1.5 text-[11px] text-[#3f2c2c]">
                        <span className="font-bold text-[#7f1d1d]">ব্যাখ্যা: </span>
                        {q.exp}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 3: Math Shortcut Formulas */}
        {includeFormulas && (formulasLoading || selectedFormulas.length > 0) && (
          <section className="guide-section pt-8">
            <div className="mb-4 border-b-2 border-[#946818]/45 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-[#6b490c]">
                ম্যাথ শর্টকাট ও ফর্মুলা কার্ড
              </h2>
              <span className="text-xs font-bold text-[#5c5442] tabular-nums">
                {formulasLoading ? 'লোড হচ্ছে…' : `মোট ${toBanglaDigits(selectedFormulas.length)}টি সূত্র`}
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
