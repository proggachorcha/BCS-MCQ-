import { BCS_SYLLABUS_SUBJECTS, type SyllabusSubject } from './bcsFeatures';
import { getBangladeshDateKey } from './bangladesh';
import type { SubjectWeaknessRow } from './weaknessAnalytics';

export const STUDY_PLANNER_STORAGE_KEY = 'prg_study_planner_v1';
const EXAM_COUNTDOWN_KEY = 'prg_exam_countdown_v1';

export interface PlannerTask {
  id: string;
  dayKey: string;
  subjectId?: SyllabusSubject['id'];
  title: string;
  targetQuestions?: number;
  done: boolean;
  isCustom?: boolean;
}

export interface DayPlanSlot {
  weekdayIdx: number; // 0 = Sun .. 6 = Sat
  dayNameBn: string;
  primarySubjectId: SyllabusSubject['id'];
  primaryLabel: string;
  secondarySubjectId: SyllabusSubject['id'];
  secondaryLabel: string;
  focusNote: string;
  targetQuestions: number;
}

export interface StudyPlannerState {
  dailyGoalQ: number;
  weeklyPlan: DayPlanSlot[];
  tasks: PlannerTask[];
  lastGeneratedAt: number;
}

const WEEKDAY_NAMES_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const SHORT_NAMES: Record<SyllabusSubject['id'], string> = {
  bn: 'বাংলা ভাষা ও সাহিত্য',
  en: 'ইংরেজি ভাষা ও সাহিত্য',
  bd: 'বাংলাদেশ বিষয়াবলি',
  intl: 'আন্তর্জাতিক বিষয়াবলি',
  math_mental: 'গণিত ও মানসিক দক্ষতা',
  sci_ict: 'বিজ্ঞান ও আইসিটি',
  geo_ethics: 'ভূগোল ও নৈতিকতা',
};

export function loadExamCountdownTarget(): { examName: string; targetDate: string; daysLeft: number } {
  const today = getBangladeshDateKey();
  let examName = 'পরবর্তী BCS প্রিলিমিনারি';
  let targetDate = '';
  try {
    const raw = localStorage.getItem(EXAM_COUNTDOWN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { examName?: string; targetDate?: string };
      if (parsed.examName?.trim()) examName = parsed.examName.trim();
      if (parsed.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.targetDate)) {
        targetDate = parsed.targetDate;
      }
    }
  } catch {
    // ignore
  }
  if (!targetDate) {
    const d = new Date();
    d.setDate(d.getDate() + 90);
    targetDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const [fy, fm, fd] = today.split('-').map(Number);
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const daysLeft = Math.max(0, Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000));
  return { examName, targetDate, daysLeft };
}

export function generateSmartWeeklyPlan(
  dailyGoalQ: number,
  weaknessRows: SubjectWeaknessRow[] = [],
  syllabusDone: Record<string, boolean> = {},
): DayPlanSlot[] {
  const cleanGoal = Math.max(10, Math.min(200, Math.round(dailyGoalQ) || 30));

  // Rank subjects prioritizing weak accuracy, unchecked syllabus topics, and BCS marks share
  const ranked = [...BCS_SYLLABUS_SUBJECTS].sort((a, b) => {
    const wa = weaknessRows.find((r) => r.id === a.id);
    const wb = weaknessRows.find((r) => r.id === b.id);
    const scoreA =
      (wa && wa.attempted >= 3 ? (100 - wa.accuracy) * 1.4 : 40) +
      (100 - (wa?.syllabusPct ?? 0)) * 0.4 +
      a.marks * 0.5;
    const scoreB =
      (wb && wb.attempted >= 3 ? (100 - wb.accuracy) * 1.4 : 40) +
      (100 - (wb?.syllabusPct ?? 0)) * 0.4 +
      b.marks * 0.5;
    return scoreB - scoreA;
  });

  // Order Sat -> Fri (Bangladesh study week)
  const weekdayOrder = [6, 0, 1, 2, 3, 4, 5];

  return weekdayOrder.map((weekdayIdx, i) => {
    const primary = ranked[i % ranked.length];
    const secondary = ranked[(i + 3) % ranked.length];
    const nextTopic = primary.topics.find((t) => !syllabusDone[t.id]);
    const isFriday = weekdayIdx === 5;
    const targetQ = isFriday ? Math.round(cleanGoal * 1.4) : cleanGoal;

    return {
      weekdayIdx,
      dayNameBn: WEEKDAY_NAMES_BN[weekdayIdx],
      primarySubjectId: primary.id,
      primaryLabel: SHORT_NAMES[primary.id],
      secondarySubjectId: secondary.id,
      secondaryLabel: SHORT_NAMES[secondary.id],
      focusNote: isFriday
        ? 'সাপ্তাহিক পূর্ণাঙ্গ রিভিশন ও মডেল টেস্ট দিন'
        : nextTopic
          ? `অধ্যায়: ${nextTopic.title}`
          : 'মডেল টেস্ট ও ভুল খাতা রিভিশন',
      targetQuestions: targetQ,
    };
  });
}

export function buildTodayTasksFromPlan(slot: DayPlanSlot, dayKey: string): PlannerTask[] {
  const baseQ = slot.targetQuestions;
  const pQ = Math.round(baseQ * 0.6);
  const sQ = Math.max(5, baseQ - pQ);
  return [
    {
      id: `auto-${dayKey}-p`,
      dayKey,
      subjectId: slot.primarySubjectId,
      title: `${slot.primaryLabel} থেকে ${pQ}টি MCQ অনুশীলন`,
      targetQuestions: pQ,
      done: false,
    },
    {
      id: `auto-${dayKey}-s`,
      dayKey,
      subjectId: slot.secondarySubjectId,
      title: `${slot.secondaryLabel} রিভিশন ও ${sQ}টি প্রশ্ন`,
      targetQuestions: sQ,
      done: false,
    },
    {
      id: `auto-${dayKey}-rev`,
      dayKey,
      title: 'ভুল খাতা ও বুকমার্ক প্রশ্ন ১৫ মিনিট রিভিশন',
      done: false,
    },
  ];
}

export function loadStudyPlannerState(
  weaknessRows: SubjectWeaknessRow[] = [],
  syllabusDone: Record<string, boolean> = {},
): StudyPlannerState {
  const today = getBangladeshDateKey();
  try {
    const raw = localStorage.getItem(STUDY_PLANNER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudyPlannerState>;
      if (parsed && Array.isArray(parsed.weeklyPlan) && parsed.weeklyPlan.length === 7) {
        const dailyGoalQ = Math.max(10, Math.min(200, Number(parsed.dailyGoalQ) || 30));
        const tasks = Array.isArray(parsed.tasks) ? parsed.tasks.filter((t) => t && t.title) : [];
        const hasTodayAuto = tasks.some((t) => t.dayKey === today && !t.isCustom);
        const todaySlot =
          parsed.weeklyPlan.find((s) => s.weekdayIdx === new Date().getDay()) ||
          parsed.weeklyPlan[0];
        const nextTasks = hasTodayAuto
          ? tasks
          : [...buildTodayTasksFromPlan(todaySlot, today), ...tasks.filter((t) => t.dayKey !== today)].slice(0, 60);
        return {
          dailyGoalQ,
          weeklyPlan: parsed.weeklyPlan,
          tasks: nextTasks,
          lastGeneratedAt: Number(parsed.lastGeneratedAt) || Date.now(),
        };
      }
    }
  } catch {
    // ignore
  }

  const dailyGoalQ = 30;
  const weeklyPlan = generateSmartWeeklyPlan(dailyGoalQ, weaknessRows, syllabusDone);
  const todaySlot = weeklyPlan.find((s) => s.weekdayIdx === new Date().getDay()) || weeklyPlan[0];
  const initial: StudyPlannerState = {
    dailyGoalQ,
    weeklyPlan,
    tasks: buildTodayTasksFromPlan(todaySlot, today),
    lastGeneratedAt: Date.now(),
  };
  saveStudyPlannerState(initial);
  return initial;
}

export function saveStudyPlannerState(state: StudyPlannerState): void {
  try {
    localStorage.setItem(STUDY_PLANNER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
