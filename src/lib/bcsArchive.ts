import { matchCategoryToSyllabusId } from './bcsFeatures';
import { toBanglaDigits } from './bangladesh';
import type { Question } from '../types';

export interface BcsEditionSummary {
  edition: number;
  label: string;
  count: number;
  subjectCounts: Record<string, number>;
}

export interface TaggedBcsQuestion {
  question: Question;
  editions: number[];
  syllabusId: string;
}

export interface BcsArchiveIndex {
  taggedQuestions: TaggedBcsQuestion[];
  editions: BcsEditionSummary[];
  repeatQuestions: TaggedBcsQuestion[];
  totalTaggedCount: number;
  untaggedCount: number;
}

function bnToEnDigits(str: string): string {
  return str.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

const BN_EDITION_REGEX = /([০-৯0-9]{1,2})\s*(?:তম|ম|য়|য়|র্থ|ষ্ঠ)?\s*(?:বিসিএস|BCS|বি\.সি\.এস\.?)/gi;
const EN_EDITION_REGEX = /\b([1-4]?[0-9])(?:st|nd|rd|th)?\s*BCS\b/gi;
const BCS_YEAR_REVERSE_REGEX = /(?:বিসিএস|BCS|বি\.সি\.এস\.?)\s*[:\-–—]?\s*([০-৯0-9]{1,2})\s*(?:তম|ম|য়|য়|র্থ|ষ্ঠ|th|st|nd|rd)?/gi;

const MIN_BCS_EDITION = 10;
const MAX_BCS_EDITION = 50;

export function extractBcsEditions(q: Question): number[] {
  const haystack = [q.q, q.cat, q.exp, q.submissionSource]
    .filter((x): x is string => typeof x === 'string' && x.length > 0)
    .join(' ');
  if (!haystack) return [];

  const found = new Set<number>();

  const scan = (regex: RegExp) => {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(haystack)) !== null) {
      const num = parseInt(bnToEnDigits(m[1]), 10);
      if (Number.isFinite(num) && num >= MIN_BCS_EDITION && num <= MAX_BCS_EDITION) {
        found.add(num);
      }
    }
  };

  scan(BN_EDITION_REGEX);
  scan(EN_EDITION_REGEX);
  scan(BCS_YEAR_REVERSE_REGEX);

  return Array.from(found).sort((a, b) => b - a);
}

export function formatBcsEditionBn(edition: number): string {
  const suffix =
    edition === 1 || edition === 5 || edition === 7 || edition === 8 || edition === 9 || edition === 10
      ? 'ম'
      : edition === 2 || edition === 3
        ? 'য়'
        : edition === 4
          ? 'র্থ'
          : edition === 6
            ? 'ষ্ঠ'
            : 'তম';
  return `${toBanglaDigits(edition)}${suffix} BCS`;
}

export const BCS_ERA_BUCKETS = [
  { id: 'all', label: 'সব সাল', min: 10, max: 50 },
  { id: '41_50', label: '৪১–৪৬+তম', min: 41, max: 50 },
  { id: '31_40', label: '৩১–৪০তম', min: 31, max: 40 },
  { id: '21_30', label: '২১–৩০তম', min: 21, max: 30 },
  { id: '10_20', label: '১০–২০তম', min: 10, max: 20 },
] as const;

export type BcsEraId = (typeof BCS_ERA_BUCKETS)[number]['id'];

export function buildBcsArchiveIndex(questions: Question[]): BcsArchiveIndex {
  const editionMap = new Map<number, { count: number; subjectCounts: Record<string, number> }>();
  const taggedQuestions: TaggedBcsQuestion[] = [];
  let untaggedCount = 0;

  for (const q of questions) {
    const editions = extractBcsEditions(q);
    if (!editions.length) {
      untaggedCount += 1;
      continue;
    }
    const syllabusId = matchCategoryToSyllabusId(q.cat) || 'other';
    const item: TaggedBcsQuestion = { question: q, editions, syllabusId };
    taggedQuestions.push(item);

    for (const ed of editions) {
      const prev = editionMap.get(ed) || { count: 0, subjectCounts: {} };
      prev.count += 1;
      prev.subjectCounts[syllabusId] = (prev.subjectCounts[syllabusId] || 0) + 1;
      editionMap.set(ed, prev);
    }
  }

  const editions: BcsEditionSummary[] = Array.from(editionMap.entries())
    .map(([edition, data]) => ({
      edition,
      label: formatBcsEditionBn(edition),
      count: data.count,
      subjectCounts: data.subjectCounts,
    }))
    .sort((a, b) => b.edition - a.edition);

  const repeatQuestions = taggedQuestions
    .filter((item) => item.editions.length >= 2)
    .sort((a, b) => b.editions.length - a.editions.length || b.editions[0] - a.editions[0]);

  return {
    taggedQuestions,
    editions,
    repeatQuestions,
    totalTaggedCount: taggedQuestions.length,
    untaggedCount,
  };
}
