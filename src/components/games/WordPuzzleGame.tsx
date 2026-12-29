import React, { useMemo, useState } from 'react';
import { HelpCircle, Heart, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { toBanglaDigits } from '../../lib/bangladesh';
import { shuffleArray } from '../../lib/parser';
import {
  buildWordPuzzleBank,
  type BankWordPuzzleItem,
} from '../../lib/questionBankGames';
import type { Question } from '../../types';

type WordPuzzleItem = Omit<BankWordPuzzleItem, 'fromBank'>;

const WORD_BANK: WordPuzzleItem[] = [
  // English Vocabulary & BCS Favorites
  {
    id: 'en-1',
    word: 'EPHEMERAL',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Lasting for a very short time (ক্ষণস্থায়ী)',
    fact: 'Synonym: transient, fleeting. Antonym: permanent.',
  },
  {
    id: 'en-2',
    word: 'UBIQUITOUS',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Present or found everywhere at once (সর্বব্যাপী)',
    fact: 'Origin: Latin "ubique" meaning everywhere.',
  },
  {
    id: 'en-3',
    word: 'CANDID',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Truthful and straightforward; frank (অকপট)',
    fact: 'Synonym: frank, sincere, honest.',
  },
  {
    id: 'en-4',
    word: 'PRAGMATIC',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Dealing with things sensibly and practically (বাস্তববাদী)',
    fact: 'Often tested in BCS synonyms/antonyms.',
  },
  {
    id: 'en-5',
    word: 'AMBIGUOUS',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Open to more than one interpretation; unclear (দ্ব্যর্থক)',
    fact: 'Synonym: vague, obscure. Antonym: explicit.',
  },
  {
    id: 'en-6',
    word: 'RESILIENT',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Able to recover quickly from difficulties (স্থিতিস্থাপক)',
    fact: 'Often refers to both people and systems bouncing back.',
  },
  {
    id: 'en-7',
    word: 'ELOQUENT',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Fluent or persuasive in speaking or writing (বাগ্মী)',
    fact: 'Noun form: eloquence.',
  },
  {
    id: 'en-8',
    word: 'MITIGATE',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Make less severe, serious, or painful (প্রশমিত করা)',
    fact: 'Synonym: alleviate, ease, reduce.',
  },
  {
    id: 'en-9',
    word: 'SOVEREIGN',
    lang: 'en',
    category: 'English Spelling',
    clue: 'A supreme ruler or independent state (সার্বভৌম)',
    fact: 'Key BCS spelling: S-O-V-E-R-E-I-G-N.',
  },
  {
    id: 'en-10',
    word: 'BUREAUCRACY',
    lang: 'en',
    category: 'English Spelling',
    clue: 'System of government by officials (আমলাতন্ত্র)',
    fact: 'Key BCS spelling: B-U-R-E-A-U-C-R-A-C-Y.',
  },
  {
    id: 'en-11',
    word: 'TENACIOUS',
    lang: 'en',
    category: 'English Vocab',
    clue: 'Holding firmly; persistent and determined (দৃঢ়প্রতিজ্ঞ)',
    fact: 'Synonym: persistent, steadfast.',
  },
  {
    id: 'en-12',
    word: 'OBSOLETE',
    lang: 'en',
    category: 'English Vocab',
    clue: 'No longer produced or used; out of date (অপ্রচলিত)',
    fact: 'Antonym: modern, current, contemporary.',
  },
  // Bangla Literature & Important Terms (answered via English transliteration OR fill-in-the-blank choices!)
  {
    id: 'bn-1',
    word: 'গীতাঞ্জলি',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: 'রবীন্দ্রনাথ ঠাকুরের নোবেলজয়ী কাব্যগ্রন্থ (১৯১০)',
    fact: '১৯১৩ সালে ইংরেজি অনুবাদ "Song Offerings"-এর জন্য নোবেল পুরস্কার পান।',
  },
  {
    id: 'bn-2',
    word: 'অগ্নিবীণা',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: 'কাজী নজরুল ইসলামের প্রথম কাব্যগ্রন্থ (১৯২২)',
    fact: 'বিখ্যাত "বিদ্রোহী" কবিতাটি এই কাব্যগ্রন্থের অন্তর্গত।',
  },
  {
    id: 'bn-3',
    word: 'মেঘনাদবধ',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: 'মাইকেল মধুসূদন দত্ত রচিত বাংলা সাহিত্যের প্রথম সার্থক মহাকাব্য',
    fact: '১৮৬১ সালে প্রকাশিত; অমিত্রাক্ষর ছন্দে রচিত।',
  },
  {
    id: 'bn-4',
    word: 'কবর',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: 'ভাষা আন্দোলনভিত্তিক মুনীর চৌধুরীর বিখ্যাত নাটক',
    fact: '১৯৫৩ সালে ঢাকা কেন্দ্রীয় কারাগারে রচিত।',
  },
  {
    id: 'bn-5',
    word: 'পদ্মা',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: '"___ নদীর মাঝি" — মানিক বন্দ্যোপাধ্যায়ের কালজয়ী উপন্যাস',
    fact: '১৯৩৬ সালে প্রকাশিত; প্রধান চরিত্র কুবের ও কপিলা।',
  },
  {
    id: 'bn-6',
    word: 'সংশপ্তক',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: 'শহীদুল্লা কায়সার রচিত বিখ্যাত উপন্যাস',
    fact: 'গ্রামীণ সমাজ ও মানুষের সংগ্রামের গল্প এতে ফুটে উঠেছে।',
  },
  {
    id: 'bn-7',
    word: 'আগুনের',
    lang: 'bn',
    category: 'মুক্তিযুদ্ধ সাহিত্য',
    clue: '"___ পরশমণি" — হুমায়ূন আহমেদের মুক্তিযুদ্ধভিত্তিক উপন্যাস',
    fact: '১৯৮৬ সালে প্রকাশিত এবং পরবর্তীতে চলচ্চিত্রে রূপায়িত।',
  },
  {
    id: 'bn-8',
    word: 'চিলেকোঠার',
    lang: 'bn',
    category: 'বাংলা সাহিত্য',
    clue: '"___ সেপাই" — আখতারুজ্জামান ইলিয়াসের উপন্যাস',
    fact: '১৯৬৯ সালের গণ-অভ্যুত্থানের পটভূমিতে রচিত।',
  },
];

const EN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const BEST_KEY = 'prg_word_puzzle_best_v1';
const MAX_TRIES = 6;

function readBest(): number {
  try {
    return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(val: number): void {
  try {
    if (val > readBest()) {
      localStorage.setItem(BEST_KEY, String(val));
    }
  } catch {
    // ignore
  }
}

export interface WordPuzzleGameProps {
  questions?: Question[];
}

export const WordPuzzleGame: React.FC<WordPuzzleGameProps> = ({ questions = [] }) => {
  const [mode, setMode] = useState<'en' | 'bn'>('en');
  const [deckIdx, setDeckIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest());

  // English Hangman state
  const [guessed, setGuessed] = useState<string[]>([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [hintShown, setHintShown] = useState(false);

  // Bangla Fill-in-the-blank state
  const [bnInput, setBnInput] = useState('');
  const [bnStatus, setBnStatus] = useState<'idle' | 'won' | 'lost'>('idle');

  const fallbackWithFlag = useMemo<BankWordPuzzleItem[]>(
    () => WORD_BANK.map((w) => ({ ...w, fromBank: false })),
    [],
  );

  const built = useMemo(
    () => buildWordPuzzleBank(questions, fallbackWithFlag),
    [questions, fallbackWithFlag],
  );

  const enDeck = built.enDeck;
  const bnDeck = built.bnDeck;

  const activeList = mode === 'en' ? enDeck : bnDeck;
  const current = activeList[deckIdx % activeList.length];

  const isEnWon =
    mode === 'en' &&
    current.word.split('').every((ch) => guessed.includes(ch));
  const isEnLost = mode === 'en' && wrongCount >= MAX_TRIES;
  const status: 'playing' | 'won' | 'lost' =
    mode === 'en'
      ? isEnWon
        ? 'won'
        : isEnLost
          ? 'lost'
          : 'playing'
      : bnStatus === 'idle'
        ? 'playing'
        : bnStatus;

  const resetRound = (nextIdx = deckIdx, nextMode = mode) => {
    setMode(nextMode);
    setDeckIdx(nextIdx);
    setGuessed([]);
    setWrongCount(0);
    setHintShown(false);
    setBnInput('');
    setBnStatus('idle');
  };

  const addScore = (pts: number) => {
    setScore((prev) => {
      const next = prev + pts;
      if (next > best) {
        setBest(next);
        saveBest(next);
      }
      return next;
    });
  };

  const guessLetter = (letter: string) => {
    if (mode !== 'en' || status !== 'playing' || guessed.includes(letter)) return;
    const nextGuessed = [...guessed, letter];
    setGuessed(nextGuessed);
    if (!current.word.includes(letter)) {
      setWrongCount((w) => w + 1);
    } else if (current.word.split('').every((ch) => nextGuessed.includes(ch))) {
      addScore(hintShown ? 10 : 15);
    }
  };

  const revealHint = () => {
    if (hintShown || status !== 'playing') return;
    setHintShown(true);
    if (mode === 'en') {
      const hidden = current.word.split('').find((ch) => !guessed.includes(ch));
      if (hidden) {
        const nextGuessed = [...guessed, hidden];
        setGuessed(nextGuessed);
        if (current.word.split('').every((ch) => nextGuessed.includes(ch))) {
          addScore(10);
        }
      }
    }
  };

  const handleBnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'playing') return;
    const clean = bnInput.trim().replace(/\s+/g, '');
    const target = current.word.trim().replace(/\s+/g, '');
    if (!clean) return;
    if (clean === target) {
      setBnStatus('won');
      addScore(hintShown ? 10 : 15);
    } else {
      setWrongCount((w) => {
        const next = w + 1;
        if (next >= 3) {
          setBnStatus('lost');
        }
        return next;
      });
    }
  };

  const bnChoices = useMemo(() => {
    if (mode !== 'bn') return [];
    if (current.distractors && current.distractors.length >= 2) {
      return shuffleArray([current.word, ...current.distractors.slice(0, 3)]);
    }
    const others = bnDeck
      .filter((w) => w.id !== current.id)
      .map((w) => w.word);
    return shuffleArray([current.word, ...shuffleArray(others).slice(0, 3)]);
  }, [mode, current, bnDeck]);

  const maxLives = mode === 'en' ? MAX_TRIES : 3;
  const livesLeft = Math.max(0, maxLives - wrongCount);

  return (
    <div className="space-y-4">
      {/* Mode Switch + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-line bg-canvas p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => resetRound(0, 'en')}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${
              mode === 'en' ? 'bg-emerald-deep text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            English Hangman
          </button>
          <button
            type="button"
            onClick={() => resetRound(0, 'bn')}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${
              mode === 'bn' ? 'bg-emerald-deep text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            বাংলা শূন্যস্থান পূরণ
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
          <span className="inline-flex items-center gap-1 text-bad">
            <Heart className="h-3.5 w-3.5 fill-current" />
            {toBanglaDigits(livesLeft)}/{toBanglaDigits(maxLives)}
          </span>
          <span className="text-emerald-deep">স্কোর: {toBanglaDigits(score)}</span>
          <span className="inline-flex items-center gap-1 text-brass">
            <Trophy className="h-3.5 w-3.5" />
            {toBanglaDigits(best)}
          </span>
        </div>
      </div>

      {/* Puzzle Card */}
      <div className="surface-card rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg border border-ok-line bg-emerald-tint px-2.5 py-1 text-[11px] font-bold text-emerald-deep">
            {current.category} · {current.fromBank ? 'প্রশ্নব্যাংক' : 'নমুনা'}
          </span>
          <button
            type="button"
            disabled={hintShown || status !== 'playing'}
            onClick={revealHint}
            className="inline-flex items-center gap-1 rounded-lg border border-warn-line bg-warn-bg px-2.5 py-1 text-[11px] font-bold text-warn disabled:opacity-45 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {hintShown ? 'হিন্ট দেওয়া হয়েছে' : 'হিন্ট নিন'}
          </button>
        </div>

        <div className="text-center space-y-2">
          <p className="text-xs font-semibold text-ink-soft">ক্লু / সংকেত</p>
          <h3 className="text-base sm:text-lg font-bold text-ink leading-relaxed">
            {current.clue}
          </h3>
          {mode === 'bn' && hintShown && status === 'playing' && (
            <p className="text-xs font-semibold text-warn">
              প্রথম অক্ষর: “{current.word[0]}” · মোট {toBanglaDigits(current.word.length)}টি বর্ণ
            </p>
          )}
        </div>

        {mode === 'en' ? (
          <>
            {/* Letter Slots */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {current.word.split('').map((ch, i) => {
                const show = guessed.includes(ch) || status !== 'playing';
                return (
                  <span
                    key={`${current.id}-${i}`}
                    className={`flex h-10 w-8 sm:h-12 sm:w-10 items-center justify-center rounded-xl border-2 text-base sm:text-xl font-extrabold uppercase ${
                      show
                        ? status === 'lost' && !guessed.includes(ch)
                          ? 'border-bad bg-bad-bg text-bad'
                          : 'border-ok-line bg-emerald-tint text-emerald-deep'
                        : 'border-line-strong bg-canvas text-transparent'
                    }`}
                  >
                    {show ? ch : '_'}
                  </span>
                );
              })}
            </div>

            {/* Virtual Alphabet Keyboard */}
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {EN_LETTERS.map((letter) => {
                const used = guessed.includes(letter);
                const hit = used && current.word.includes(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={used || status !== 'playing'}
                    onClick={() => guessLetter(letter)}
                    className={`h-9 w-8 sm:h-9 sm:w-9 rounded-lg border text-xs font-extrabold transition-colors cursor-pointer ${
                      hit
                        ? 'border-ok-line bg-emerald-deep text-white'
                        : used
                          ? 'border-line bg-canvas/40 text-ink-soft/45 line-through'
                          : 'border-line bg-surface text-ink hover:border-emerald-brand hover:bg-emerald-tint/40'
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {/* Quick-tap Bengali word choices */}
            <div className="grid grid-cols-2 gap-2.5 max-w-md mx-auto">
              {bnChoices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={() => {
                    if (choice === current.word) {
                      setBnInput(choice);
                      setBnStatus('won');
                      addScore(hintShown ? 10 : 15);
                    } else {
                      setWrongCount((w) => {
                        const next = w + 1;
                        if (next >= 3) setBnStatus('lost');
                        return next;
                      });
                    }
                  }}
                  className="rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm font-bold text-ink hover:border-emerald-brand hover:bg-emerald-tint/40 disabled:opacity-50 cursor-pointer"
                >
                  {choice}
                </button>
              ))}
            </div>

            {/* Or type directly */}
            <form onSubmit={handleBnSubmit} className="flex items-center gap-2 max-w-md mx-auto">
              <input
                type="text"
                disabled={status !== 'playing'}
                value={bnInput}
                onChange={(e) => setBnInput(e.target.value)}
                placeholder="অথবা নিজেই বাংলা শব্দটি লিখুন…"
                className="flex-1 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-emerald-brand disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={status !== 'playing'}
                className="btn-primary h-10 px-4 text-xs shrink-0"
              >
                চেক করুন
              </button>
            </form>
          </div>
        )}

        {/* Outcome Banner */}
        {status !== 'playing' && (
          <div
            className={`rounded-xl border p-4 text-center space-y-2 ${
              status === 'won'
                ? 'border-ok-line bg-emerald-tint/60'
                : 'border-bad/30 bg-bad-bg'
            }`}
          >
            <p
              className={`inline-flex items-center gap-1.5 text-sm font-extrabold ${
                status === 'won' ? 'text-emerald-deep' : 'text-bad'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {status === 'won'
                ? 'দারুণ! সঠিক শব্দটি বের করেছেন!'
                : `সঠিক উত্তর: ${current.word}`}
            </p>
            <p className="text-xs text-ink-muted">{current.fact}</p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => resetRound(deckIdx + 1, mode)}
                className="btn-primary h-9 px-5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                পরের শব্দ
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
