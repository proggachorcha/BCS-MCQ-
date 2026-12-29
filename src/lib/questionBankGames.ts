import type { Question } from '../types';
import { shuffleArray } from './parser';

export interface BankTfStatement {
  id: string;
  text: string;
  answer: boolean;
  note: string;
  category?: string;
  fromBank: boolean;
}

export interface BankMemoryPair {
  id: string;
  left: string;
  right: string;
}

export interface BankMemoryPack {
  id: string;
  label: string;
  desc: string;
  pairs: BankMemoryPair[];
  fromBank: boolean;
}

export interface BankTimelineEvent {
  id: string;
  year: number;
  label: string;
}

export interface BankTimelineRound {
  id: string;
  title: string;
  events: BankTimelineEvent[];
  fromBank: boolean;
}

export interface BankWordPuzzleItem {
  id: string;
  word: string;
  lang: 'en' | 'bn';
  category: string;
  clue: string;
  fact: string;
  distractors?: string[];
  fromBank: boolean;
}

function bnToEnDigits(str: string): string {
  return str.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').replace(/^[\s\-–—•*:]+|[\s\-–—]+$/g, '').trim();
}

function stripQuestionMarks(raw: string): string {
  return cleanText(raw).replace(/[?？]+$/g, '').trim();
}

function truncateSmart(text: string, maxLen: number): string {
  const cleaned = cleanText(text);
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= maxLen * 0.55 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.trim()}…`;
}

function getValidQuestionOptions(q: Question): {
  correct: string;
  wrongs: string[];
} | null {
  if (!q || !Array.isArray(q.opts) || q.opts.length < 2) return null;
  if (typeof q.ans !== 'number' || q.ans < 0 || q.ans >= q.opts.length) return null;
  const correct = cleanText(String(q.opts[q.ans] ?? ''));
  if (!correct) return null;

  const wrongSet = new Set<string>();
  const wrongs: string[] = [];
  for (let i = 0; i < q.opts.length; i++) {
    if (i === q.ans) continue;
    const candidate = cleanText(String(q.opts[i] ?? ''));
    if (!candidate) continue;
    const key = candidate.toLowerCase();
    if (key === correct.toLowerCase() || wrongSet.has(key)) continue;
    wrongSet.add(key);
    wrongs.push(candidate);
  }
  if (wrongs.length === 0) return null;
  return { correct, wrongs };
}

function isNegatedOrMultiOption(opt: string): boolean {
  return /^(সবগুলো|উপরের সব|কোনোটিই নয়|কোনটিই নয়|কোনোটিই না|উভয়ই|উভয়ই|all of the above|none of the above|both [a-d] and [a-d]|[কখগঘa-d]\s*ও\s*[কখগঘa-d])/i.test(
    opt.trim(),
  );
}

function buildStatementFromMcq(stemRaw: string, chosenOpt: string): string {
  const stem = stripQuestionMarks(stemRaw);
  const opt = cleanText(chosenOpt).replace(/[।.]+$/g, '');

  // Skip stems with awkward blank markers inside — handle cleanly with colon format
  if (/(_{2,}|\.{3,}|—{2,}|…|\(\s*\))/.test(stem)) {
    return `${stem} — সঠিক উত্তর: ${opt}।`;
  }

  // Common Bengali question endings -> natural declarative sentence
  const bnPatterns: Array<[RegExp, string]> = [
    [/\s+কত\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল|প্রতিষ্ঠিত\s+হয়|প্রতিষ্ঠিত\s+হয়|কার্যকর\s+হয়|কার্যকর\s+হয়|ঘটে|ঘটেছিল)?$/i, ''],
    [/\s+কোন\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল|প্রতিষ্ঠিত\s+হয়|প্রতিষ্ঠিত\s+হয়|কার্যকর\s+হয়|কার্যকর\s+হয়|ঘটে|ঘটেছিল)?$/i, ''],
    [/\s+কত\s*সালে$/i, ''],
    [/\s+কোন\s*সালে$/i, ''],
    [/\s+কে\s*$/, ''],
    [/\s+কি\s*$/, ''],
    [/\s+কী\s*$/, ''],
    [/\s+কত\s*$/, ''],
    [/\s+কতটি\s*$/, ''],
    [/\s+কতজন\s*$/, ''],
    [/\s+কোথায়\s+অবস্থিত$/i, ' অবস্থিত'],
    [/\s+কোথায়\s+অবস্থিত$/i, ' অবস্থিত'],
    [/\s+কোথায়$/i, ''],
    [/\s+কোথায়$/i, ''],
    [/\s+কোনটি$/i, ''],
    [/\s+কোন\s+দেশে$/i, ''],
  ];

  // Specific clean conversions
  if (/\s+কত\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল)?$/i.test(stem)) {
    const base = stem.replace(/\s+কত\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল)?$/i, '').trim();
    return `${base} — ${opt} সালে।`;
  }
  if (/\s+কোন\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল)?$/i.test(stem)) {
    const base = stem.replace(/\s+কোন\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল)?$/i, '').trim();
    return `${base} — ${opt}।`;
  }
  if (/\s+(?:কোথায়|কোথায়)\s+অবস্থিত$/i.test(stem)) {
    const base = stem.replace(/\s+(?:কোথায়|কোথায়)\s+অবস্থিত$/i, '').trim();
    return `${base} ${opt}-এ অবস্থিত।`;
  }
  if (/\s+কে$/i.test(stem) || /\s+(?:কী|কি)$/i.test(stem)) {
    const base = stem.replace(/\s+(?:কে|কী|কি)$/i, '').trim();
    if (base.length >= 6 && base.length <= 130) {
      return `${base}: ${opt}।`;
    }
  }

  for (const [rx, suffix] of bnPatterns) {
    if (rx.test(stem)) {
      const base = stem.replace(rx, '').trim();
      if (base.length >= 6 && base.length <= 130) {
        return `${base}${suffix}: ${opt}।`;
      }
    }
  }

  return `${stem} — সঠিক উত্তর: ${opt}।`;
}

export function buildTrueFalseDeck(
  questions: Question[],
  fallback: Array<{ text: string; answer: boolean; note: string }>,
  deckSize = 16,
): { deck: BankTfStatement[]; bankPoolSize: number; usingBank: boolean } {
  const usable: Question[] = [];
  const seenText = new Set<string>();

  for (const q of questions) {
    const stem = stripQuestionMarks(q.q || '');
    if (stem.length < 10 || stem.length > 155) continue;
    if (/^\s*নিচের\s+কোনটি|^\s*which\s+of\s+the\s+following/i.test(stem)) continue;
    const norm = stem.toLowerCase();
    if (seenText.has(norm)) continue;
    const opts = getValidQuestionOptions(q);
    if (!opts) continue;
    if (isNegatedOrMultiOption(opts.correct)) continue;
    const cleanWrongs = opts.wrongs.filter((w) => !isNegatedOrMultiOption(w));
    if (cleanWrongs.length === 0) continue;
    seenText.add(norm);
    usable.push(q);
  }

  if (usable.length < 6) {
    return {
      deck: shuffleArray(
        fallback.map((item, idx) => ({
          id: `tf-fb-${idx}`,
          text: item.text,
          answer: item.answer,
          note: item.note,
          fromBank: false,
        })),
      ),
      bankPoolSize: usable.length,
      usingBank: false,
    };
  }

  const picked = shuffleArray(usable).slice(0, Math.min(deckSize, usable.length));
  const halfTrue = Math.ceil(picked.length / 2);
  const deck: BankTfStatement[] = picked.map((q, idx) => {
    const opts = getValidQuestionOptions(q)!;
    const cleanWrongs = opts.wrongs.filter((w) => !isNegatedOrMultiOption(w));
    const isTrue = idx < halfTrue;
    const chosen = isTrue ? opts.correct : cleanWrongs[idx % cleanWrongs.length];
    const exp = cleanText(q.exp || '');
    const noteBase = `সঠিক উত্তর: ${opts.correct}`;
    const note = exp
      ? `${noteBase} · ${truncateSmart(exp, 150)}`
      : q.cat
        ? `${noteBase} (${q.cat})`
        : noteBase;

    return {
      id: `tf-bank-${q.id}-${idx}`,
      text: buildStatementFromMcq(q.q, chosen),
      answer: isTrue,
      note,
      category: q.cat || undefined,
      fromBank: true,
    };
  });

  return {
    deck: shuffleArray(deck),
    bankPoolSize: usable.length,
    usingBank: true,
  };
}

function extractShortPromptLabel(stemRaw: string): string | null {
  let s = stripQuestionMarks(stemRaw);
  // Skip meta/negative/long stems
  if (/(নিচের কোনটি|কোনটি নয়|কোনটি নয়|which of the following|is not|except|incorrect)/i.test(s)) {
    return null;
  }
  s = s
    .replace(/\s+(?:এর|র)\s+(?:রচয়িতা|রচয়িতা|লেখক|কবি|জনক|আবিষ্কারক|প্রতিষ্ঠাতা|স্থপতি|রাজধানী|মুদ্রা)\s+কে$/i, '')
    .replace(/\s+(?:রচয়িতা|রচয়িতা|লেখক|কবি|জনক|আবিষ্কারক|প্রতিষ্ঠাতা|স্থপতি)\s+কে$/i, '')
    .replace(/\s+(?:কত|কোন)\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল|প্রতিষ্ঠিত\s+হয়|প্রতিষ্ঠিত\s+হয়|কার্যকর\s+হয়|কার্যকর\s+হয়|শুরু\s+হয়|শুরু\s+হয়|ঘটে|ঘটেছিল)?$/i, '')
    .replace(/\s+(?:কোথায়|কোথায়)\s*(?:অবস্থিত)?$/i, '')
    .replace(/\s+(?:কে|কী|কি|কত|কতটি|কোনটি|কবে)$/i, '')
    .replace(/^(?:who\s+(?:wrote|invented|discovered|founded)|what\s+is\s+(?:the\s+)?(?:capital|currency|author|meaning)\s+of)\s+/i, '')
    .trim();
  if (s.length < 4 || s.length > 46) return null;
  return s;
}

function extractExactYear(raw: string): number | null {
  const en = bnToEnDigits(cleanText(raw));
  // Ignore ranges like 1971-1975 or 1952/1954
  if (/\b(?:1\d{3}|20\d{2})\s*[-–—/]\s*(?:1\d{3}|20\d{2})\b/.test(en)) return null;
  const m = en.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  if (!Number.isFinite(year) || year < 1000 || year > 2099) return null;
  return year;
}

export function buildMemoryPacks(
  questions: Question[],
  fallbackPacks: BankMemoryPack[],
): { packs: BankMemoryPack[]; bankPairsTotal: number } {
  const litPairs: BankMemoryPair[] = [];
  const yearPairs: BankMemoryPair[] = [];
  const mixPairs: BankMemoryPair[] = [];

  const addUnique = (list: BankMemoryPair[], pair: BankMemoryPair) => {
    const lKey = pair.left.toLowerCase();
    const rKey = pair.right.toLowerCase();
    if (lKey === rKey) return;
    if (list.some((p) => p.left.toLowerCase() === lKey || p.right.toLowerCase() === rKey)) return;
    list.push(pair);
  };

  for (const q of shuffleArray(questions)) {
    const opts = getValidQuestionOptions(q);
    if (!opts || isNegatedOrMultiOption(opts.correct)) continue;
    const right = cleanText(opts.correct);
    if (right.length < 2 || right.length > 28) continue;

    const left = extractShortPromptLabel(q.q || '');
    if (!left) continue;

    const pair: BankMemoryPair = {
      id: `mm-${q.id}`,
      left: truncateSmart(left, 38),
      right: truncateSmart(right, 26),
    };

    const hay = `${q.cat || ''} ${q.q || ''}`;
    if (/(রচয়িতা|রচয়িতা|লেখক|কবি|উপন্যাস|কাব্য|নাটক|প্রবন্ধ|সাহিত্য|জনক|আবিষ্কার|বিজ্ঞানী|author|poet|wrote|invent|discover)/i.test(hay)) {
      addUnique(litPairs, pair);
    }
    if (extractExactYear(right) !== null) {
      addUnique(yearPairs, pair);
    }
    addUnique(mixPairs, pair);
  }

  const dynamicPacks: BankMemoryPack[] = [];
  if (mixPairs.length >= 6) {
    dynamicPacks.push({
      id: 'bank-mix',
      label: 'প্রশ্নব্যাংক মিক্স',
      desc: 'আপনার প্রশ্নব্যাংক থেকে সরাসরি তৈরি জোড়া মেলানোর চ্যালেঞ্জ',
      pairs: mixPairs.slice(0, 6),
      fromBank: true,
    });
  }
  if (litPairs.length >= 6) {
    dynamicPacks.push({
      id: 'bank-lit',
      label: 'লেখক ও আবিষ্কার (ব্যাংক)',
      desc: 'প্রশ্নব্যাংকের সাহিত্য, বিজ্ঞানী ও ব্যক্তিত্বভিত্তিক জোড়া',
      pairs: litPairs.slice(0, 6),
      fromBank: true,
    });
  }
  if (yearPairs.length >= 6) {
    dynamicPacks.push({
      id: 'bank-years',
      label: 'সাল ও ঘটনা (ব্যাংক)',
      desc: 'প্রশ্নব্যাংক থেকে বাছাই করা সালভিত্তিক জোড়া',
      pairs: yearPairs.slice(0, 6),
      fromBank: true,
    });
  }

  const bankPairsTotal = mixPairs.length;
  // Always keep curated packs available after bank packs (or solo if bank has < 6 usable pairs)
  return {
    packs: dynamicPacks.length > 0 ? [...dynamicPacks, ...fallbackPacks] : fallbackPacks,
    bankPairsTotal,
  };
}

export function buildTimelineRounds(
  questions: Question[],
  fallbackRounds: BankTimelineRound[],
): { rounds: BankTimelineRound[]; bankEventsCount: number } {
  const byBucket: Record<'bd' | 'world' | 'other', BankTimelineEvent[]> = {
    bd: [],
    world: [],
    other: [],
  };
  const seenLabels = new Set<string>();

  for (const q of shuffleArray(questions)) {
    const opts = getValidQuestionOptions(q);
    if (!opts) continue;
    const year = extractExactYear(opts.correct);
    if (year === null) continue;
    const rawLabel = stripQuestionMarks(q.q || '')
      .replace(/\s*(?:কত|কোন)\s+সালে\s*(?:হয়|হয়|হয়েছিল|হয়েছিল|প্রতিষ্ঠিত\s+হয়|প্রতিষ্ঠিত\s+হয়|কার্যকর\s+হয়|কার্যকর\s+হয়|শুরু\s+হয়|শুরু\s+হয়|ঘটে|ঘটেছিল|জন্মগ্রহণ\s+করেন|মৃত্যুবরণ\s+করেন|স্বাধীনতা\s+লাভ\s+করে)?$/i, '')
      .replace(/\s*(?:কবে|কখন)\s*(?:হয়|হয়|হয়েছিল|হয়েছিল|ঘটে|ঘটেছিল)?$/i, '')
      .replace(/^(?:in\s+which\s+year|when\s+(?:was|did))\s+/i, '')
      .trim();

    if (rawLabel.length < 6 || rawLabel.length > 80) continue;
    if (/(নিচের কোনটি|কোনটি নয়|কোনটি নয়)/i.test(rawLabel)) continue;

    // Avoid leaking the answer year inside the event label
    const enLabel = bnToEnDigits(rawLabel);
    if (enLabel.includes(String(year))) continue;

    const lKey = rawLabel.toLowerCase();
    if (seenLabels.has(lKey)) continue;
    seenLabels.add(lKey);

    const event: BankTimelineEvent = {
      id: `tl-${q.id}`,
      year,
      label: truncateSmart(rawLabel, 68),
    };

    const hay = `${q.cat || ''} ${rawLabel}`;
    if (/(বাংলাদেশ|মুক্তিযুদ্ধ|ভাষা আন্দোলন|বাঙালি|বঙ্গ|বাংলা|ঢাকা|মুজিব|সংবিধান|পাল|সেন|পলাশী)/i.test(hay)) {
      byBucket.bd.push(event);
    } else if (/(আন্তর্জাতিক|বিশ্ব|জাতিসংঘ|যুদ্ধ|বিপ্লব|চুক্তি|ইউরোপ|আমেরিকা|চীন|ভারত|রাশিয়া|রাশিয়া|world|un|war)/i.test(hay)) {
      byBucket.world.push(event);
    } else {
      byBucket.other.push(event);
    }
  }

  const pickDistinctYears = (pool: BankTimelineEvent[], count = 5): BankTimelineEvent[] => {
    const usedYears = new Set<number>();
    const picked: BankTimelineEvent[] = [];
    for (const ev of shuffleArray(pool)) {
      if (usedYears.has(ev.year)) continue;
      usedYears.add(ev.year);
      picked.push(ev);
      if (picked.length >= count) break;
    }
    return picked;
  };

  const bankRounds: BankTimelineRound[] = [];
  const allEvents = [...byBucket.bd, ...byBucket.world, ...byBucket.other];

  const addBucketRounds = (
    pool: BankTimelineEvent[],
    prefix: string,
    title: string,
    maxRounds: number,
  ) => {
    let remaining = [...pool];
    for (let i = 0; i < maxRounds; i++) {
      const roundEvents = pickDistinctYears(remaining, 5);
      if (roundEvents.length < 5) break;
      const pickedIds = new Set(roundEvents.map((e) => e.id));
      remaining = remaining.filter((e) => !pickedIds.has(e.id));
      bankRounds.push({
        id: `${prefix}-${i + 1}`,
        title: maxRounds > 1 && i > 0 ? `${title} (${i + 1})` : title,
        events: roundEvents,
        fromBank: true,
      });
    }
  };

  addBucketRounds(byBucket.bd, 'bank-bd', 'বাংলাদেশ ও ইতিহাস (প্রশ্নব্যাংক)', 2);
  addBucketRounds(byBucket.world, 'bank-world', 'বিশ্ব ও আন্তর্জাতিক (প্রশ্নব্যাংক)', 2);
  if (bankRounds.length < 3) {
    addBucketRounds(allEvents, 'bank-mix', 'প্রশ্নব্যাংক সাল সাজানো', 3 - bankRounds.length);
  }

  return {
    rounds: bankRounds.length > 0 ? [...bankRounds, ...fallbackRounds] : fallbackRounds,
    bankEventsCount: allEvents.length,
  };
}

export function buildWordPuzzleBank(
  questions: Question[],
  fallbackWords: BankWordPuzzleItem[],
): {
  enDeck: BankWordPuzzleItem[];
  bnDeck: BankWordPuzzleItem[];
  bankEnCount: number;
  bankBnCount: number;
} {
  const bankEn: BankWordPuzzleItem[] = [];
  const bankBn: BankWordPuzzleItem[] = [];
  const seenWords = new Set<string>();

  for (const q of shuffleArray(questions)) {
    const opts = getValidQuestionOptions(q);
    if (!opts || isNegatedOrMultiOption(opts.correct)) continue;
    const clue = cleanText(q.q || '');
    if (clue.length < 8 || clue.length > 140) continue;

    const rawAns = cleanText(opts.correct).replace(/[।.,;:'"!?()[\]]+/g, '').trim();
    if (!rawAns || /\s/.test(rawAns)) continue;

    const exp = cleanText(q.exp || '');
    const fact = exp
      ? truncateSmart(exp, 140)
      : q.cat
        ? `বিষয়: ${q.cat}`
        : 'প্রশ্নব্যাংক থেকে বাছাই করা শব্দ';

    // English single-word answers (4–12 ASCII letters, no clue leak)
    if (/^[A-Za-z]{4,12}$/.test(rawAns)) {
      const upper = rawAns.toUpperCase();
      if (seenWords.has(`en:${upper}`)) continue;
      if (clue.toLowerCase().includes(rawAns.toLowerCase())) continue;
      seenWords.add(`en:${upper}`);
      bankEn.push({
        id: `wp-en-${q.id}`,
        word: upper,
        lang: 'en',
        category: q.cat || 'English',
        clue,
        fact,
        fromBank: true,
      });
      continue;
    }

    // Bengali single-word answers (no English/digits, 2–16 code units, not leaked in clue)
    if (/^[\u0980-\u09FF]{2,16}$/.test(rawAns) && !/[০-৯]/.test(rawAns)) {
      if (seenWords.has(`bn:${rawAns}`)) continue;
      if (clue.includes(rawAns)) continue;
      const distractors = opts.wrongs
        .map((w) => cleanText(w).replace(/[।.,;:'"!?()[\]]+/g, '').trim())
        .filter((w) => w && w !== rawAns && w.length <= 20)
        .slice(0, 3);
      seenWords.add(`bn:${rawAns}`);
      bankBn.push({
        id: `wp-bn-${q.id}`,
        word: rawAns,
        lang: 'bn',
        category: q.cat || 'বাংলা / সাধারণ জ্ঞান',
        clue,
        fact,
        distractors: distractors.length >= 2 ? distractors : undefined,
        fromBank: true,
      });
    }
  }

  const fbEn = fallbackWords.filter((w) => w.lang === 'en');
  const fbBn = fallbackWords.filter((w) => w.lang === 'bn');

  return {
    enDeck: bankEn.length > 0 ? [...bankEn, ...shuffleArray(fbEn)] : shuffleArray(fbEn),
    bnDeck: bankBn.length > 0 ? [...bankBn, ...shuffleArray(fbBn)] : shuffleArray(fbBn),
    bankEnCount: bankEn.length,
    bankBnCount: bankBn.length,
  };
}
