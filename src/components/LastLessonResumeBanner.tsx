import React, { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  LAST_LESSON_EVENT,
  clearLastCourseLesson,
  readLastCourseLesson,
  type LastCourseLesson,
} from '../lib/storeApi';

interface LastLessonResumeBannerProps {
  currentUserId?: string;
  onResume: (entry: LastCourseLesson) => void;
  className?: string;
}

export const LastLessonResumeBanner: React.FC<LastLessonResumeBannerProps> = ({
  currentUserId,
  onResume,
  className = '',
}) => {
  const [entry, setEntry] = useState<LastCourseLesson | null>(() =>
    readLastCourseLesson(currentUserId),
  );

  useEffect(() => {
    const sync = () => setEntry(readLastCourseLesson(currentUserId));
    sync();
    window.addEventListener(LAST_LESSON_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LAST_LESSON_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [currentUserId]);

  if (!entry) return null;

  return (
    <div
      className={`surface-card flex items-center justify-between gap-3 rounded-2xl border border-emerald-brand/30 bg-gradient-to-r from-emerald-tint/65 via-surface to-surface px-3.5 py-2.5 sm:px-4 dark:from-emerald-deep/35 dark:via-surface dark:to-surface ${className}`}
    >
      <button
        type="button"
        onClick={() => onResume(entry)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer group"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-deep text-[#f0d07a] shadow-xs transition-transform group-hover:scale-105">
          <Play className="h-4 w-4 fill-current ml-0.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold text-emerald-brand">
            যেখান থেকে শেষ করেছিলেন
            <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
            <span className="text-ink-soft tabular-nums">
              লেসন {toBanglaDigits(entry.lessonIndex + 1)}/{toBanglaDigits(entry.totalLessons)}
            </span>
          </p>
          <p className="truncate text-[13px] font-extrabold text-ink leading-snug">
            {entry.lessonTitle}
          </p>
          {entry.productTitle && (
            <p className="truncate text-[11px] font-medium text-ink-soft">
              {entry.productTitle}
            </p>
          )}
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onResume(entry)}
          className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-deep px-3 text-[11.5px] font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
        >
          চালিয়ে যান
        </button>
        <button
          type="button"
          onClick={() => {
            clearLastCourseLesson();
            setEntry(null);
          }}
          aria-label="রিজিউম কার্ড লুকান"
          title="লুকান"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-ink-soft hover:bg-canvas hover:text-ink transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
