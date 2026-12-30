import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Loader2,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  buildProtectedSrcDoc,
  fetchAnimationPayload,
  fetchAnimationsList,
  isValidAnimationHttpsUrl,
} from '../lib/animationsApi';
import {
  fetchStoreLessons,
  saveLastCourseLesson,
  type StoreLesson,
  type StoreProduct,
} from '../lib/storeApi';

interface PlayableItem {
  id: string;
  kind: 'lesson' | 'legacy_anim';
  title: string;
  description: string;
  duration: string;
  sourceType: 'upload' | 'url';
  url: string;
  html: string;
}

interface StoreCoursePlayerModalProps {
  product: StoreProduct;
  currentUserId?: string;
  initialLessonId?: string;
  onClose: () => void;
}

export const StoreCoursePlayerModal: React.FC<StoreCoursePlayerModalProps> = ({
  product,
  currentUserId,
  initialLessonId,
  onClose,
}) => {
  const [items, setItems] = useState<PlayableItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [legacyHtmlMap, setLegacyHtmlMap] = useState<Record<string, string>>({});
  const [loadingLegacy, setLoadingLegacy] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  useBackHandler(true, onClose, 'store-course-player');

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const lessonDocs: StoreLesson[] = await fetchStoreLessons(product.id).catch(() => []);
      const combined: PlayableItem[] = lessonDocs.map((l) => ({
        id: l.id,
        kind: 'lesson',
        title: l.title,
        description: l.description,
        duration: l.duration,
        sourceType: l.sourceType,
        url: l.url,
        html: l.html,
      }));

      // Backward compatibility: if older courses linked animationIds, play them right here inside Digital Store
      if (product.animationIds.length > 0) {
        const allAnims = await fetchAnimationsList().catch(() => []);
        const byId = new Map(allAnims.map((a) => [a.id, a]));
        for (const animId of product.animationIds) {
          const anim = byId.get(animId);
          if (!anim) continue;
          combined.push({
            id: anim.id,
            kind: 'legacy_anim',
            title: anim.title,
            description: anim.description || '',
            duration: anim.duration || '',
            sourceType: anim.sourceType,
            url: anim.url || '',
            html: '',
          });
        }
      }

      setItems(combined);
      const resumeIdx = initialLessonId
        ? combined.findIndex((item) => item.id === initialLessonId)
        : -1;
      setActiveIndex(resumeIdx >= 0 ? resumeIdx : 0);
      if (combined.length === 0) {
        setError('এই কোর্সে এখনো কোনো HTML লেসন যুক্ত করা হয়নি।');
      }
    } catch {
      setError('কোর্সের লেসন লোড করা যায়নি। আপনার অ্যাক্সেস চালু আছে কিনা যাচাই করুন।');
    } finally {
      setLoading(false);
    }
  }, [initialLessonId, product.animationIds, product.id]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const activeItem = items[activeIndex] || null;

  useEffect(() => {
    if (!activeItem || items.length === 0) return;
    saveLastCourseLesson({
      uid: currentUserId,
      productId: product.id,
      productTitle: product.title,
      lessonId: activeItem.id,
      lessonTitle: activeItem.title,
      lessonIndex: activeIndex,
      totalLessons: items.length,
      duration: activeItem.duration || '',
    });
  }, [activeIndex, activeItem, currentUserId, items.length, product.id, product.title]);

  useEffect(() => {
    if (!activeItem || activeItem.kind !== 'legacy_anim' || activeItem.sourceType !== 'upload') {
      return;
    }
    if (legacyHtmlMap[activeItem.id]) return;
    let cancelled = false;
    setLoadingLegacy(true);
    void fetchAnimationPayload(activeItem.id)
      .then((html) => {
        if (!cancelled) {
          setLegacyHtmlMap((prev) => ({ ...prev, [activeItem.id]: html }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('এই লেসনটির ফাইল লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLegacy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeItem, legacyHtmlMap]);

  const activeHtml = useMemo(() => {
    if (!activeItem || activeItem.sourceType !== 'upload') return '';
    return activeItem.kind === 'lesson' ? activeItem.html : legacyHtmlMap[activeItem.id] || '';
  }, [activeItem, legacyHtmlMap]);

  const activeSrcDoc = useMemo(
    () => (activeHtml ? buildProtectedSrcDoc(activeHtml) : ''),
    [activeHtml],
  );

  const hasValidUrl = Boolean(
    activeItem && activeItem.sourceType === 'url' && isValidAnimationHttpsUrl(activeItem.url),
  );

  const canPrev = activeIndex > 0;
  const canNext = activeIndex < items.length - 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex flex-col bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      {/* Clean Course Header */}
      <header className="hero-surface flex items-center justify-between gap-3 px-4 py-3 sm:px-6 text-white shrink-0 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/20 transition-colors cursor-pointer"
            aria-label="স্টোরে ফিরে যান"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#f0d07a] truncate">
              ডিজিটাল স্টোর কোর্স
              {items.length > 0 ? ` · ${toBanglaDigits(items.length)}টি লেসন` : ''}
            </p>
            <h2 className="text-sm sm:text-base font-extrabold leading-tight truncate">
              {product.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeItem && (
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/18 transition-colors cursor-pointer"
              title="আবার চালু করুন"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">রিপ্লে</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/20 transition-colors cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 text-sm font-semibold text-ink-soft">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-brand" />
          <span>কোর্স লোড হচ্ছে...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <Film className="h-10 w-10 text-brass/80" />
          <p className="text-sm font-bold text-ink">{error || 'এখনো কোনো লেসন যুক্ত হয়নি।'}</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-deep px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            স্টোরে ফিরে যান
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Player Column */}
          <div className="flex flex-1 flex-col min-w-0 lg:overflow-y-auto p-3 sm:p-5 gap-3">
            <div className="surface-card overflow-hidden rounded-3xl border border-line bg-black shadow-soft">
              <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] max-h-[68vh] bg-[#0b1512]">
                {loadingLegacy ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-white/80">
                    <Loader2 className="h-6 w-6 animate-spin text-[#f0d07a]" />
                    লেসন লোড হচ্ছে...
                  </div>
                ) : hasValidUrl && activeItem ? (
                  <iframe
                    key={`${activeItem.id}-${replayKey}`}
                    src={activeItem.url}
                    title={activeItem.title}
                    sandbox="allow-scripts"
                    className="h-full w-full border-0 bg-white"
                  />
                ) : activeSrcDoc && activeItem ? (
                  <iframe
                    key={`${activeItem.id}-${replayKey}`}
                    srcDoc={activeSrcDoc}
                    title={activeItem.title}
                    sandbox="allow-scripts"
                    className="h-full w-full border-0 bg-white"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-white/75 p-4 text-center">
                    {error || 'এই লেসনটি এখন দেখানো যাচ্ছে না।'}
                  </div>
                )}
              </div>
            </div>

            {activeItem && (
              <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-emerald-brand">
                    <span>লেসন {toBanglaDigits(activeIndex + 1)}/{toBanglaDigits(items.length)}</span>
                    {activeItem.duration && (
                      <span className="inline-flex items-center gap-1 text-ink-soft font-semibold">
                        <Clock className="h-3 w-3" />
                        {activeItem.duration}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0.5 text-base font-extrabold text-ink leading-snug">
                    {activeItem.title}
                  </h3>
                  {activeItem.description && (
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      {activeItem.description}
                    </p>
                  )}
                </div>

                {items.length > 1 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!canPrev}
                      onClick={() => {
                        setError('');
                        setActiveIndex((i) => Math.max(0, i - 1));
                        setReplayKey((k) => k + 1);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink hover:bg-canvas cursor-pointer disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      আগের
                    </button>
                    <button
                      type="button"
                      disabled={!canNext}
                      onClick={() => {
                        setError('');
                        setActiveIndex((i) => Math.min(items.length - 1, i + 1));
                        setReplayKey((k) => k + 1);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-deep px-3.5 text-xs font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-40"
                    >
                      পরের
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lessons Sidebar */}
          <aside className="w-full lg:w-80 xl:w-96 shrink-0 border-t lg:border-t-0 lg:border-l border-line bg-surface lg:overflow-y-auto p-3 sm:p-4 space-y-2">
            <h3 className="px-1 text-xs font-extrabold text-ink-muted">
              কোর্সের লেসন তালিকা ({toBanglaDigits(items.length)})
            </h3>
            <div className="space-y-1.5">
              {items.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setError('');
                      setActiveIndex(idx);
                      setReplayKey((k) => k + 1);
                    }}
                    className={`w-full flex items-start gap-3 rounded-2xl p-3 text-left transition-all cursor-pointer border ${
                      active
                        ? 'border-emerald-brand bg-emerald-deep text-white shadow-xs'
                        : 'border-transparent bg-canvas/60 text-ink hover:border-line hover:bg-canvas'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold tabular-nums ${
                        active
                          ? 'bg-[#f0d07a] text-[#11221c]'
                          : 'bg-surface text-emerald-deep dark:text-[#f0d07a] border border-line'
                      }`}
                    >
                      {active ? <Play className="h-3 w-3 fill-current" /> : toBanglaDigits(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold leading-snug line-clamp-2">
                        {item.title}
                      </p>
                      {item.duration && (
                        <p
                          className={`mt-0.5 text-[11px] font-medium ${
                            active ? 'text-white/75' : 'text-ink-soft'
                          }`}
                        >
                          {item.duration}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>,
    document.body,
  );
};
