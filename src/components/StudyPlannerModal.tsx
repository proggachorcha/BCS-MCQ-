import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  Circle,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { getBangladeshDateKey, toBanglaDigits } from '../lib/bangladesh';
import { matchCategoryToSyllabusId, type SyllabusSubject } from '../lib/bcsFeatures';
import {
  buildTodayTasksFromPlan,
  generateSmartWeeklyPlan,
  loadExamCountdownTarget,
  loadStudyPlannerState,
  saveStudyPlannerState,
  type StudyPlannerState,
} from '../lib/studyPlanner';
import { computeWeaknessReadiness } from '../lib/weaknessAnalytics';
import type { HistoryEntry, Question } from '../types';

export interface StudyPlannerModalProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  history: HistoryEntry[];
  mistakeIds: string[];
  syllabusDone: Record<string, boolean>;
  todayQuestionCount: number;
  onStartSubjectPractice: (picked: Question[], title: string) => void;
  onToast: (msg: string) => void;
}

export const StudyPlannerModal: React.FC<StudyPlannerModalProps> = ({
  open,
  onClose,
  questions,
  history,
  mistakeIds,
  syllabusDone,
  todayQuestionCount,
  onStartSubjectPractice,
  onToast,
}) => {
  const weakness = useMemo(
    () =>
      computeWeaknessReadiness({
        questions,
        history,
        mistakeIds,
        syllabusDone,
      }),
    [questions, history, mistakeIds, syllabusDone],
  );

  const [state, setState] = useState<StudyPlannerState>(() =>
    loadStudyPlannerState(weakness.subjects, syllabusDone),
  );
  const [newTaskText, setNewTaskText] = useState('');
  const [activeTab, setActiveTab] = useState<'today' | 'week'>('today');

  const todayKey = getBangladeshDateKey();
  const todayWeekday = new Date().getDay();
  const examTarget = useMemo(() => loadExamCountdownTarget(), [open]);

  useEffect(() => {
    if (!open) return;
    setState(loadStudyPlannerState(weakness.subjects, syllabusDone));
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const updateState = (next: StudyPlannerState) => {
    setState(next);
    saveStudyPlannerState(next);
  };

  if (!open || typeof document === 'undefined') return null;

  const todaySlot =
    state.weeklyPlan.find((s) => s.weekdayIdx === todayWeekday) || state.weeklyPlan[0];
  const todayTasks = state.tasks.filter((t) => t.dayKey === todayKey);
  const doneTaskCount = todayTasks.filter((t) => t.done).length;
  const dailyPct = Math.min(
    100,
    Math.round((todayQuestionCount / Math.max(1, todaySlot?.targetQuestions || state.dailyGoalQ)) * 100),
  );

  const handleToggleTask = (taskId: string) => {
    updateState({
      ...state,
      tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
    });
  };

  const handleDeleteTask = (taskId: string) => {
    updateState({
      ...state,
      tasks: state.tasks.filter((t) => t.id !== taskId),
    });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    const task = {
      id: `custom-${Date.now()}`,
      dayKey: todayKey,
      title: text.slice(0, 120),
      done: false,
      isCustom: true,
    };
    updateState({
      ...state,
      tasks: [task, ...state.tasks].slice(0, 60),
    });
    setNewTaskText('');
  };

  const handleRegeneratePlan = (nextGoalQ = state.dailyGoalQ) => {
    const weeklyPlan = generateSmartWeeklyPlan(nextGoalQ, weakness.subjects, syllabusDone);
    const slot = weeklyPlan.find((s) => s.weekdayIdx === todayWeekday) || weeklyPlan[0];
    const keptCustom = state.tasks.filter((t) => t.dayKey === todayKey && t.isCustom);
    const otherDays = state.tasks.filter((t) => t.dayKey !== todayKey);
    updateState({
      dailyGoalQ: nextGoalQ,
      weeklyPlan,
      tasks: [...buildTodayTasksFromPlan(slot, todayKey), ...keptCustom, ...otherDays].slice(0, 60),
      lastGeneratedAt: Date.now(),
    });
    onToast('আপনার দুর্বল বিষয় ও সিলেবাস অনুযায়ী নতুন রুটিন তৈরি হয়েছে!');
  };

  const handleStartSubject = (subjectId: SyllabusSubject['id'], label: string, count = 15) => {
    const pool = questions.filter((q) => matchCategoryToSyllabusId(q.cat) === subjectId);
    if (!pool.length) {
      onToast('এই বিষয়ের প্রশ্ন প্রশ্নব্যাংকে পাওয়া যায়নি।');
      return;
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(count, pool.length));
    onStartSubjectPractice(shuffled, `স্টাডি প্ল্যান: ${label}`);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex h-[100dvh] w-full flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="স্টাডি প্ল্যানার ও ডেইলি টার্গেট"
    >
      <header className="hero-surface shrink-0 border-b border-white/15 px-3 py-3 sm:px-6 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/14 border border-white/20 text-[#f0d07a]">
              <CalendarCheck2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                স্টাডি প্ল্যানার ও ডেইলি টার্গেট
              </h2>
              <p className="text-[11.5px] text-white/80 truncate tabular-nums">
                {examTarget.examName} · বাকি {toBanglaDigits(examTarget.daysLeft)} দিন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/12 px-3 text-xs font-bold text-white hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">বন্ধ</span>
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-5">
          {/* Today Target & Goal Controls */}
          <section className="surface-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-ink-muted tabular-nums">
                  {todaySlot.dayNameBn} · দৈনিক লক্ষ্য {toBanglaDigits(todaySlot.targetQuestions)}টি প্রশ্ন
                </p>
                <h3 className="text-lg font-extrabold text-ink">
                  আজকের অগ্রগতি: {toBanglaDigits(todayQuestionCount)} / {toBanglaDigits(todaySlot.targetQuestions)} প্রশ্ন ({toBanglaDigits(dailyPct)}%)
                </h3>
                <p className="text-xs text-ink-muted">
                  টাস্ক সম্পন্ন: {toBanglaDigits(doneTaskCount)} / {toBanglaDigits(todayTasks.length)} · {todaySlot.focusNote}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleRegeneratePlan(state.dailyGoalQ)}
                className="btn-secondary h-9 px-3.5 text-xs font-bold shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                স্মার্ট রুটিন আপডেট
              </button>
            </div>

            <div className="h-2.5 w-full rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-brand transition-all duration-300"
                style={{ width: `${Math.max(dailyPct > 0 ? 4 : 0, dailyPct)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
              <span className="text-xs font-semibold text-ink-muted">দৈনিক প্রশ্ন লক্ষ্য:</span>
              <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
                {[20, 30, 50, 75, 100].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => handleRegeneratePlan(goal)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                      state.dailyGoalQ === goal
                        ? 'bg-emerald-deep text-white'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {toBanglaDigits(goal)}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Tabs: Today vs Weekly Plan */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'today' ? 'bg-emerald-deep text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              আজকের চেকলিস্ট ({toBanglaDigits(doneTaskCount)}/{toBanglaDigits(todayTasks.length)})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('week')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'week' ? 'bg-emerald-deep text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              সাপ্তাহিক রুটিন (৭ দিন)
            </button>
          </div>

          {activeTab === 'today' ? (
            <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
              <form onSubmit={handleAddTask} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  maxLength={120}
                  placeholder="নিজের কোনো টাস্ক যোগ করুন (যেমন: সংবিধান অনুচ্ছেদ ১–৪৭ পড়া)…"
                  className="flex-1 min-w-0 h-10 rounded-xl border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-emerald-brand"
                />
                <button
                  type="submit"
                  disabled={!newTaskText.trim()}
                  className="btn-primary h-10 px-4 text-xs font-bold disabled:opacity-45 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  যোগ
                </button>
              </form>

              <div className="divide-y divide-line">
                {todayTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task.id)}
                      className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer"
                    >
                      {task.done ? (
                        <CheckCircle2 className="h-5 w-5 text-ok shrink-0" />
                      ) : (
                        <Circle className="h-5 w-5 text-ink-soft shrink-0" />
                      )}
                      <span
                        className={`text-sm font-medium leading-snug ${
                          task.done ? 'line-through text-ink-soft' : 'text-ink'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.subjectId && !task.done && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStartSubject(
                              task.subjectId!,
                              task.title,
                              task.targetQuestions || 15,
                            )
                          }
                          className="btn-secondary h-8 px-2.5 text-xs font-bold"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          শুরু
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task.id)}
                        aria-label="মুছে ফেলুন"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-bad-bg hover:text-bad cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <section className="surface-card rounded-2xl p-4 sm:p-5 divide-y divide-line">
              {state.weeklyPlan.map((slot) => {
                const isToday = slot.weekdayIdx === todayWeekday;
                return (
                  <div
                    key={slot.weekdayIdx}
                    className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isToday ? 'bg-emerald-tint/35 -mx-4 px-4 sm:-mx-5 sm:px-5 rounded-xl' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-extrabold text-ink">{slot.dayNameBn}</span>
                        {isToday && (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-brand">
                            <Check className="h-3 w-3" />
                            আজ
                          </span>
                        )}
                        <span aria-hidden="true" className="text-ink-soft">·</span>
                        <span className="text-ink-muted tabular-nums">
                          {toBanglaDigits(slot.targetQuestions)}টি প্রশ্ন
                        </span>
                      </div>
                      <p className="text-sm font-bold text-ink">
                        {slot.primaryLabel} + {slot.secondaryLabel}
                      </p>
                      <p className="text-xs text-ink-muted">{slot.focusNote}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleStartSubject(
                          slot.primarySubjectId,
                          slot.primaryLabel,
                          Math.max(10, Math.round(slot.targetQuestions * 0.6)),
                        )
                      }
                      className="btn-secondary h-9 px-3.5 text-xs font-bold shrink-0 self-start sm:self-center"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      অনুশীলন
                    </button>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
