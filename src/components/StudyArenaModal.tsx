import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bolt,
  Gift,
  Grid2x2,
  History,
  Layers,
  SpellCheck,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import type { HistoryEntry, Question } from '../types';
import { RapidSprintGame } from './games/RapidSprintGame';
import { WordPuzzleGame } from './games/WordPuzzleGame';
import { MemoryMatchGame } from './games/MemoryMatchGame';
import { DailySpinGame } from './games/DailySpinGame';
import { GhostDuelGame } from './games/GhostDuelGame';
import { SwipeRevisionDeck } from './games/SwipeRevisionDeck';
import { TimelineSortGame } from './games/TimelineSortGame';
import { TrueFalseGame } from './games/TrueFalseGame';

export type ArenaMode = 'spin' | 'sprint' | 'word' | 'memory' | 'timeline' | 'tf' | 'ghost' | 'swipe';

export const ARENA_ITEMS: {
  id: ArenaMode;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    id: 'spin',
    label: 'ডেইলি স্পিন',
    shortLabel: 'স্পিন',
    desc: 'দিনে ১ বার চাকা ঘুরিয়ে সারপ্রাইজ কুইজ ও বোনাস XP',
  },
  {
    id: 'sprint',
    label: 'র‍্যাপিড স্প্রিন্ট',
    shortLabel: 'স্প্রিন্ট',
    desc: '৬০ সেকেন্ডে যত বেশি সম্ভব সঠিক উত্তর',
  },
  {
    id: 'word',
    label: 'হ্যাংম্যান ও শূন্যস্থান',
    shortLabel: 'শব্দ ধাঁধা',
    desc: 'বাংলা সাহিত্য ও ইংরেজি ভোকাবুলারি ধাঁধা',
  },
  {
    id: 'memory',
    label: 'মেমোরি ম্যাচ',
    shortLabel: 'মেমোরি',
    desc: 'সাল-ঘটনা ও লেখক-রচনার জোড়া মেলান',
  },
  {
    id: 'timeline',
    label: 'টাইমলাইন সাজানো',
    shortLabel: 'টাইমলাইন',
    desc: 'ঐতিহাসিক ঘটনা সাল অনুযায়ী সাজান',
  },
  {
    id: 'tf',
    label: 'সত্য/মিথ্যা বজ্রপাত',
    shortLabel: 'সত্য/মিথ্যা',
    desc: '৫ সেকেন্ডে সত্য-মিথ্যা উত্তর দিয়ে স্ট্রিক বানান',
  },
  {
    id: 'ghost',
    label: 'Ghost ডুয়েল',
    shortLabel: 'ডুয়েল',
    desc: 'নিজের পুরোনো রেকর্ডের সাথে লাইভ প্রতিযোগিতা',
  },
  {
    id: 'swipe',
    label: 'সোয়াইপ রিভিশন',
    shortLabel: 'সোয়াইপ',
    desc: 'ডানে-বামে সোয়াইপ করে দ্রুত রিভিশন',
  },
];

const ICONS: Record<ArenaMode, React.FC<{ className?: string }>> = {
  spin: Gift,
  sprint: Zap,
  word: SpellCheck,
  memory: Grid2x2,
  timeline: History,
  tf: Bolt,
  ghost: Swords,
  swipe: Layers,
};

export interface StudyArenaModalProps {
  open: boolean;
  initialMode?: ArenaMode;
  onClose: () => void;
  questions: Question[];
  history: HistoryEntry[];
  bookmarkedIds: string[];
  mistakeIds: string[];
  onToast?: (msg: string) => void;
  onSaveSession?: (entry: HistoryEntry) => void;
}

export const StudyArenaModal: React.FC<StudyArenaModalProps> = ({
  open,
  initialMode = 'spin',
  onClose,
  questions,
  history,
  bookmarkedIds,
  mistakeIds,
  onToast,
  onSaveSession,
}) => {
  const [mode, setMode] = useState<ArenaMode>(initialMode);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, initialMode, onClose]);

  if (!open) return null;

  const activeMeta = ARENA_ITEMS.find((item) => item.id === mode) || ARENA_ITEMS[0];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label="প্রজ্ঞা অ্যারেনা ও মজার রিভিশন"
    >
      {/* Top Bar */}
      <header className="shrink-0 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-ink truncate">
              মজার অনুশীলন ও মিনি-গেম জোন
            </h2>
            <p className="text-[11.5px] text-ink-muted truncate">{activeMeta.desc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink-muted hover:text-ink hover:border-line-strong cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mx-auto max-w-5xl px-4 pb-2.5 sm:px-6">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ARENA_ITEMS.map((item) => {
              const Icon = ICONS[item.id];
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-ok-line bg-emerald-deep text-[#f0d07a]'
                      : 'border-line bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Playable Stage */}
      <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-4xl">
          {mode === 'spin' && <DailySpinGame questions={questions} onToast={onToast} onSaveSession={onSaveSession} />}
          {mode === 'sprint' && <RapidSprintGame questions={questions} onToast={onToast} onSaveSession={onSaveSession} />}
          {mode === 'word' && <WordPuzzleGame questions={questions} />}
          {mode === 'memory' && <MemoryMatchGame questions={questions} />}
          {mode === 'timeline' && <TimelineSortGame questions={questions} />}
          {mode === 'tf' && <TrueFalseGame questions={questions} />}
          {mode === 'ghost' && (
            <GhostDuelGame questions={questions} history={history} onToast={onToast} />
          )}
          {mode === 'swipe' && (
            <SwipeRevisionDeck
              questions={questions}
              bookmarkedIds={bookmarkedIds}
              mistakeIds={mistakeIds}
            />
          )}
        </div>
      </main>
    </div>,
    document.body,
  );
};
