import { BCS_SYLLABUS_SUBJECTS, matchCategoryToSyllabusId, type SyllabusSubject } from './bcsFeatures';
import type { HistoryEntry, Question } from '../types';

export type ReadinessTier = 'strong' | 'moderate' | 'weak' | 'nodata';

export interface SubjectWeaknessRow {
  id: SyllabusSubject['id'];
  title: string;
  shortTitle: string;
  bcsMarks: number;
  attempted: number;
  correct: number;
  wrong: number;
  accuracy: number;
  estNegLoss: number;
  mistakeCount: number;
  bankCount: number;
  syllabusDone: number;
  syllabusTotal: number;
  syllabusPct: number;
  readinessScore: number;
  tier: ReadinessTier;
}

export interface ReadinessBreakdown {
  overallScore: number;
  accuracyScore: number;
  accuracyPct: number;
  syllabusScore: number;
  syllabusPct: number;
  volumeScore: number;
  totalAttempted: number;
  controlScore: number;
  totalNegLoss: number;
  subjects: SubjectWeaknessRow[];
  weakestSubjects: SubjectWeaknessRow[];
  strongestSubjects: SubjectWeaknessRow[];
  recommendedSubject: SubjectWeaknessRow | null;
}

const SHORT_LABELS: Record<SyllabusSubject['id'], string> = {
  bn: 'বাংলা',
  en: 'ইংরেজি',
  bd: 'বাংলাদেশ',
  intl: 'আন্তর্জাতিক',
  math_mental: 'গণিত ও মানসিক',
  sci_ict: 'বিজ্ঞান ও ICT',
  geo_ethics: 'ভূগোল ও নৈতিকতা',
};

export function computeWeaknessReadiness(params: {
  questions: Question[];
  history: HistoryEntry[];
  mistakeIds: string[];
  syllabusDone: Record<string, boolean>;
}): ReadinessBreakdown {
  const { questions, history, mistakeIds, syllabusDone } = params;
  const mistakeSet = new Set(mistakeIds);

  const statsMap = new Map<
    SyllabusSubject['id'],
    { attempted: number; correct: number; wrong: number; estNegLoss: number; mistakeCount: number; bankCount: number }
  >();

  for (const subj of BCS_SYLLABUS_SUBJECTS) {
    statsMap.set(subj.id, {
      attempted: 0,
      correct: 0,
      wrong: 0,
      estNegLoss: 0,
      mistakeCount: 0,
      bankCount: 0,
    });
  }

  for (const q of questions) {
    const sid = matchCategoryToSyllabusId(q.cat);
    if (!sid) continue;
    const row = statsMap.get(sid);
    if (!row) continue;
    row.bankCount += 1;
    if (mistakeSet.has(q.id)) row.mistakeCount += 1;
  }

  let totalAttempted = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalNegLoss = 0;

  for (const h of history) {
    const neg = Math.max(0, Number(h.neg) || 0);
    totalCorrect += Math.max(0, Number(h.c) || 0);
    totalWrong += Math.max(0, Number(h.w) || 0);
    totalAttempted += Math.max(0, Number(h.c) || 0) + Math.max(0, Number(h.w) || 0);
    totalNegLoss += Math.max(0, Number(h.w) || 0) * neg;

    if (h.cm && typeof h.cm === 'object') {
      for (const [catName, pair] of Object.entries(h.cm)) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const sid = matchCategoryToSyllabusId(catName);
        if (!sid) continue;
        const row = statsMap.get(sid);
        if (!row) continue;
        const sc = Math.max(0, Number(pair[0]) || 0);
        const st = Math.max(0, Number(pair[1]) || 0);
        const sw = Math.max(0, st - sc);
        row.correct += sc;
        row.attempted += st;
        row.wrong += sw;
        row.estNegLoss += sw * neg;
      }
    }
  }

  let totalTopics = 0;
  let totalTopicsDone = 0;

  const subjects: SubjectWeaknessRow[] = BCS_SYLLABUS_SUBJECTS.map((subj) => {
    const st = statsMap.get(subj.id)!;
    const syllabusTotal = subj.topics.length;
    const syllabusDoneCount = subj.topics.filter((t) => Boolean(syllabusDone[t.id])).length;
    totalTopics += syllabusTotal;
    totalTopicsDone += syllabusDoneCount;
    const syllabusPct = syllabusTotal > 0 ? Math.round((syllabusDoneCount / syllabusTotal) * 100) : 0;
    const accuracy = st.attempted > 0 ? Math.round((st.correct / st.attempted) * 100) : 0;

    let tier: ReadinessTier = 'nodata';
    if (st.attempted >= 3) {
      if (accuracy >= 75) tier = 'strong';
      else if (accuracy >= 55) tier = 'moderate';
      else tier = 'weak';
    }

    const subjAccPart = st.attempted > 0 ? accuracy * 0.55 : 0;
    const subjSylPart = syllabusPct * 0.3;
    const subjVolPart = Math.min(1, st.attempted / 30) * 15;
    const readinessScore = Math.min(100, Math.round(subjAccPart + subjSylPart + subjVolPart));

    return {
      id: subj.id,
      title: subj.title,
      shortTitle: SHORT_LABELS[subj.id],
      bcsMarks: subj.marks,
      attempted: st.attempted,
      correct: st.correct,
      wrong: st.wrong,
      accuracy,
      estNegLoss: st.estNegLoss,
      mistakeCount: st.mistakeCount,
      bankCount: st.bankCount,
      syllabusDone: syllabusDoneCount,
      syllabusTotal,
      syllabusPct,
      readinessScore,
      tier,
    };
  });

  const accuracyPct = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const syllabusPct = totalTopics > 0 ? Math.round((totalTopicsDone / totalTopics) * 100) : 0;
  const wrongRate = totalAttempted > 0 ? totalWrong / totalAttempted : 0;

  // Transparent 4-part weighted readiness formula (max 100)
  const accuracyScore = Math.round(accuracyPct * 0.45);
  const syllabusScore = Math.round(syllabusPct * 0.25);
  const volumeScore = Math.round(Math.min(1, totalAttempted / 300) * 15);
  const controlScore = totalAttempted > 0 ? Math.round(Math.max(0, 1 - wrongRate) * 15) : 0;
  const overallScore = Math.min(100, accuracyScore + syllabusScore + volumeScore + controlScore);

  const tested = subjects.filter((s) => s.attempted >= 3);
  const weakestSubjects = [...tested]
    .sort((a, b) => a.accuracy - b.accuracy || b.bcsMarks - a.bcsMarks || b.mistakeCount - a.mistakeCount)
    .slice(0, 3);
  const strongestSubjects = [...tested]
    .sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted)
    .slice(0, 3);

  const recommendedSubject =
    weakestSubjects[0] ||
    [...subjects].sort((a, b) => a.syllabusPct - b.syllabusPct || b.bcsMarks - a.bcsMarks)[0] ||
    null;

  return {
    overallScore,
    accuracyScore,
    accuracyPct,
    syllabusScore,
    syllabusPct,
    volumeScore,
    totalAttempted,
    controlScore,
    totalNegLoss,
    subjects,
    weakestSubjects,
    strongestSubjects,
    recommendedSubject,
  };
}

export function getBoostQuestionsForSubject(
  allQuestions: Question[],
  subjectId: SyllabusSubject['id'],
  mistakeIds: string[],
  limit = 10,
): Question[] {
  const mistakeSet = new Set(mistakeIds);
  const subjPool = allQuestions.filter((q) => matchCategoryToSyllabusId(q.cat) === subjectId);
  if (!subjPool.length) return [];

  const mistakeFirst = subjPool.filter((q) => mistakeSet.has(q.id));
  const rest = subjPool.filter((q) => !mistakeSet.has(q.id));

  // Deterministic lightweight shuffle of non-mistake pool so repeated clicks feel fresh
  const shuffledRest = [...rest].sort(() => Math.random() - 0.5);
  return [...mistakeFirst, ...shuffledRest].slice(0, Math.min(limit, subjPool.length));
}
