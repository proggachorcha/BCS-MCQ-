import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Check,
  Copy,
  FileSpreadsheet,
  Lightbulb,
  Printer,
  Search,
  Star,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  CHEAT_SHEETS_DATA,
  CHEAT_SHEET_SUBJECTS,
  type CheatSheetItem,
  type CheatSheetSubject,
} from '../lib/cheatSheetsData';

const FAV_STORAGE_KEY = 'prg_cheat_sheets_fav_v1';

interface CheatSheetsModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

function loadSavedFavs(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

export const CheatSheetsModal: React.FC<CheatSheetsModalProps> = ({
  open,
  onClose,
  onToast,
}) => {
  useBackHandler(open, onClose, 'cheat-sheets');

  const [activeSubject, setActiveSubject] = useState<'all' | 'saved' | CheatSheetSubject>('all');
  const [query, setQuery] = useState('');
  const [favs, setFavs] = useState<Record<string, boolean>>(() => loadSavedFavs());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const savedCount = useMemo(
    () => CHEAT_SHEETS_DATA.filter((s) => favs[s.id]).length,
    [favs],
  );

  const filteredSheets = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    return CHEAT_SHEETS_DATA.filter((sheet) => {
      if (activeSubject === 'saved' && !favs[sheet.id]) return false;
      if (
        activeSubject !== 'all' &&
        activeSubject !== 'saved' &&
        sheet.subject !== activeSubject
      ) {
        return false;
      }
      if (!qLower) return true;
      if (
        sheet.title.toLowerCase().includes(qLower) ||
        sheet.subtitle.toLowerCase().includes(qLower) ||
        (sheet.tip && sheet.tip.toLowerCase().includes(qLower))
      ) {
        return true;
      }
      return sheet.rows.some((row) =>
        row.some((cell) => cell.toLowerCase().includes(qLower)),
      );
    });
  }, [activeSubject, favs, query]);

  if (!open) return null;

  const toggleFav = (id: string) => {
    setFavs((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const handleCopySheet = async (sheet: CheatSheetItem) => {
    const lines = [
      `【 ${sheet.title} 】`,
      sheet.columns.join(' | '),
      ...sheet.rows.map((r) => `• ${r.join(' — ')}`),
    ];
    if (sheet.tip) lines.push(`টিপস: ${sheet.tip}`);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(sheet.id);
      onToast('চিট-শিটটি কপি করা হয়েছে!');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === sheet.id ? null : prev));
      }, 1800);
    } catch {
      onToast('কপি করা যায়নি।');
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return createPortal(
    <div
      className="modal-sheet-backdrop z-[75] bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="ভিজ্যুয়াল কুইক চিট-শিট"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet-panel surface-card flex max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-36px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
        <div className="modal-sheet-handle shrink-0" />

        {/* Header */}
        <div className="hero-surface shrink-0 px-4 py-4 sm:px-6 text-white space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#f0d07a]">
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                <span>পরীক্ষার আগের শেষ মুহূর্তের রিভিশন</span>
              </p>
              <h3 className="mt-0.5 text-lg sm:text-xl font-extrabold leading-tight">
                কুইক ভিজ্যুয়াল চিট-শিট ও একনজরে ছক
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                title="প্রিন্ট বা PDF সেভ"
                aria-label="প্রিন্ট করুন"
                className="hidden sm:flex h-9 items-center gap-1.5 rounded-xl bg-white/12 px-3 text-xs font-bold text-white hover:bg-white/22 transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>প্রিন্ট</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 transition-colors cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* Search + Subject Filter Chips */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="অনুচ্ছেদ, নদী, সংস্থা, ছদ্মনাম বা সূত্র খুঁজুন (যেমন: ৭০, মালাক্কা, ভিটামিন)..."
              className="w-full h-10 rounded-xl border border-white/20 bg-black/25 pl-9 pr-9 text-xs sm:text-[13px] text-white placeholder:text-white/60 focus:border-[#f0d07a] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="খোঁজ মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/70 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setActiveSubject('all')}
              className={`h-8 shrink-0 rounded-xl px-3 text-[11.5px] font-bold transition-colors cursor-pointer ${
                activeSubject === 'all'
                  ? 'bg-[#f0d07a] text-[#11221c]'
                  : 'bg-white/12 text-white/85 hover:bg-white/20'
              }`}
            >
              সব ({toBanglaDigits(CHEAT_SHEETS_DATA.length)})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubject('saved')}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-3 text-[11.5px] font-bold transition-colors cursor-pointer ${
                activeSubject === 'saved'
                  ? 'bg-[#f0d07a] text-[#11221c]'
                  : 'bg-white/12 text-white/85 hover:bg-white/20'
              }`}
            >
              <Star className="h-3 w-3 fill-current" />
              <span>পছন্দ ({toBanglaDigits(savedCount)})</span>
            </button>
            {CHEAT_SHEET_SUBJECTS.map((subj) => (
              <button
                key={subj.id}
                type="button"
                onClick={() => setActiveSubject(subj.id)}
                className={`h-8 shrink-0 rounded-xl px-3 text-[11.5px] font-bold transition-colors cursor-pointer ${
                  activeSubject === subj.id
                    ? 'bg-[#f0d07a] text-[#11221c]'
                    : 'bg-white/12 text-white/85 hover:bg-white/20'
                }`}
              >
                {subj.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sheets Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-5 bg-canvas/35">
          {filteredSheets.length === 0 ? (
            <div className="surface-card rounded-2xl py-12 px-4 text-center space-y-2">
              <p className="text-sm font-bold text-ink">
                {activeSubject === 'saved'
                  ? 'এখনো কোনো চিট-শিট পছন্দের তালিকায় যোগ করা হয়নি।'
                  : 'খোঁজার সাথে মেলে এমন কোনো ছক পাওয়া যায়নি।'}
              </p>
              <p className="text-xs text-ink-soft">
                অন্য কোনো কীওয়ার্ড দিয়ে চেষ্টা করুন অথবা বুকমার্ক আইকনে ট্যাপ করে প্রিয় ছক সংরক্ষণ করুন।
              </p>
            </div>
          ) : (
            filteredSheets.map((sheet) => {
              const isFav = Boolean(favs[sheet.id]);
              const isCopied = copiedId === sheet.id;
              return (
                <article
                  key={sheet.id}
                  className="surface-card overflow-hidden rounded-2xl border border-line"
                >
                  {/* Sheet Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line bg-brass-tint/35 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm sm:text-[15px] font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                        {sheet.title}
                      </h4>
                      <p className="mt-0.5 text-[11.5px] font-medium text-ink-muted">
                        {sheet.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleFav(sheet.id)}
                        aria-pressed={isFav}
                        title={isFav ? 'পছন্দ থেকে সরান' : 'পছন্দে সংরক্ষণ করুন'}
                        className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          isFav
                            ? 'border-brass bg-brass-tint text-[#7c5308] dark:text-[#f0d07a]'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        <span>{isFav ? 'সংরক্ষিত' : 'সেভ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopySheet(sheet)}
                        title="পুরো ছক কপি করুন"
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-[11px] font-bold text-ink-muted hover:border-emerald-brand/50 hover:text-ink transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-ok" />
                            <span className="text-ok">কপি হয়েছে</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>কপি</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Responsive Clean Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-line bg-canvas/75 text-[11.5px] font-extrabold text-ink-muted">
                          {sheet.columns.map((col, idx) => (
                            <th
                              key={idx}
                              className="px-3.5 py-2.5 sm:px-4 whitespace-nowrap"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/80 text-[12.5px] sm:text-[13px] leading-snug">
                        {sheet.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx % 2 === 1 ? 'bg-canvas/35' : 'bg-surface'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`px-3.5 py-2.5 sm:px-4 align-top ${
                                  cIdx === 0
                                    ? 'font-bold text-emerald-deep dark:text-[#7de0b7] whitespace-nowrap sm:whitespace-normal'
                                    : 'text-ink'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {sheet.tip && (
                    <div className="flex items-start gap-2 border-t border-line bg-emerald-tint/35 px-4 py-2.5 text-[11.5px] font-medium text-emerald-deep dark:bg-emerald-deep/25 dark:text-[#bcecd4]">
                      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brass" />
                      <span>{sheet.tip}</span>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
