import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Eye,
  FileCode2,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  buildProtectedSrcDoc,
  compactAnimationHtml,
  getKb,
  getUtf8Bytes,
  isValidAnimationHttpsUrl,
} from '../lib/animationsApi';
import {
  deleteStoreLesson,
  fetchStoreLessons,
  formatStoreError,
  swapStoreLessonOrder,
  syncStoreProductCurriculum,
  upsertStoreLesson,
  type StoreCurriculumItem,
  type StoreLesson,
  type StoreProduct,
} from '../lib/storeApi';

const MAX_HTML_BYTES = 250 * 1024;

interface AdminStoreLessonsModalProps {
  product: StoreProduct;
  onClose: () => void;
  onToast: (msg: string) => void;
  onLessonCountChange: (productId: string, count: number, curriculum?: StoreCurriculumItem[]) => void;
}

export const AdminStoreLessonsModal: React.FC<AdminStoreLessonsModalProps> = ({
  product,
  onClose,
  onToast,
  onLessonCountChange,
}) => {
  const [lessons, setLessons] = useState<StoreLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [html, setHtml] = useState('');
  const [sizeKb, setSizeKb] = useState(0);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [formError, setFormError] = useState('');

  const [previewLesson, setPreviewLesson] = useState<StoreLesson | null>(null);

  const loadLessons = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchStoreLessons(product.id);
      setLessons(list);
      if (list.length > 0 && (!product.curriculum || product.curriculum.length !== list.length)) {
        void syncStoreProductCurriculum(product.id)
          .then(({ count, curriculum }) => onLessonCountChange(product.id, count, curriculum))
          .catch(() => {});
      }
    } catch (err) {
      onToast(formatStoreError(err, 'লেসন তালিকা লোড হয়নি।'));
    } finally {
      setLoading(false);
    }
  }, [onLessonCountChange, onToast, product.curriculum, product.id]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDuration('');
    setDescription('');
    setUrl('');
    setHtml('');
    setSizeKb(0);
    setShowPasteBox(false);
    setFormError('');
  };

  const handleFileUpload = async (file?: File) => {
    if (!file) return;
    setFormError('');
    try {
      const raw = await file.text();
      if (!raw.trim()) {
        setFormError('ফাইলটি খালি। সঠিক .html ফাইল নির্বাচন করুন।');
        return;
      }
      const compacted = compactAnimationHtml(raw);
      const bytes = getUtf8Bytes(compacted);
      if (bytes > MAX_HTML_BYTES || compacted.length > 260000) {
        setFormError(`ফাইলটি অনেক বড় (${getKb(compacted)} KB)। সর্বোচ্চ ২৫০ KB HTML আপলোড করুন অথবা HTTPS লিংক দিন।`);
        return;
      }
      setHtml(compacted);
      setSizeKb(getKb(compacted));
      setSourceType('upload');
      if (!title.trim()) {
        const cleanName = file.name.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ').trim();
        if (cleanName) setTitle(cleanName.slice(0, 120));
      }
      onToast(`HTML ফাইল প্রস্তুত (${getKb(compacted)} KB)`);
    } catch {
      setFormError('HTML ফাইলটি পড়া যায়নি।');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const finalHtml = sourceType === 'upload' ? compactAnimationHtml(html) : '';
    const finalSizeKb = sourceType === 'upload' ? getKb(finalHtml) : 0;

    if (!title.trim()) {
      setFormError('লেসনের নাম লিখুন।');
      return;
    }
    if (sourceType === 'upload' && !finalHtml.trim()) {
      setFormError('একটি .html ফাইল আপলোড করুন অথবা HTML কোড পেস্ট করুন।');
      return;
    }
    if (sourceType === 'upload' && finalHtml.length > 260000) {
      setFormError('HTML কোড অনেক বড় (সর্বোচ্চ ২৫০ KB)।');
      return;
    }
    if (sourceType === 'url' && !isValidAnimationHttpsUrl(url.trim())) {
      setFormError('সঠিক https:// লিংক দিন।');
      return;
    }

    setSaving(true);
    try {
      const existing = editingId ? lessons.find((l) => l.id === editingId) : undefined;
      const nextOrder = existing
        ? existing.sortOrder
        : (lessons.reduce((m, l) => Math.max(m, l.sortOrder), 0) || 0) + 10;

      const { count, curriculum } = await upsertStoreLesson({
        productId: product.id,
        lessonId: editingId || undefined,
        title,
        description,
        duration,
        sortOrder: nextOrder,
        sourceType,
        url,
        html: finalHtml,
        sizeKb: finalSizeKb,
      });
      onLessonCountChange(product.id, count, curriculum);
      onToast(editingId ? 'লেসন আপডেট হয়েছে!' : 'নতুন লেসন যুক্ত হয়েছে!');
      resetForm();
      await loadLessons();
    } catch (err) {
      setFormError(formatStoreError(err, 'লেসন সেভ করা যায়নি।'));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (lesson: StoreLesson) => {
    setEditingId(lesson.id);
    setSourceType(lesson.sourceType);
    setTitle(lesson.title);
    setDuration(lesson.duration);
    setDescription(lesson.description);
    setUrl(lesson.url);
    setHtml(lesson.html);
    setSizeKb(lesson.sizeKb);
    setShowPasteBox(lesson.sourceType === 'upload' && Boolean(lesson.html));
    setFormError('');
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const a = lessons[idx];
    const b = lessons[targetIdx];
    setBusyId(a.id);
    try {
      const curriculum = await swapStoreLessonOrder(product.id, a, b);
      onLessonCountChange(product.id, curriculum.length, curriculum);
      await loadLessons();
    } catch (err) {
      onToast(formatStoreError(err, 'ক্রম পরিবর্তন করা যায়নি।'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (lessonId: string) => {
    setBusyId(lessonId);
    try {
      const { count, curriculum } = await deleteStoreLesson(product.id, lessonId);
      setLessons((prev) => prev.filter((l) => l.id !== lessonId));
      onLessonCountChange(product.id, count, curriculum);
      setConfirmDeleteId(null);
      if (editingId === lessonId) resetForm();
      onToast('লেসন মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast(formatStoreError(err, 'লেসন মোছা যায়নি।'));
    } finally {
      setBusyId(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="surface-card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hero-surface flex items-center justify-between gap-3 px-5 py-4 text-white shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#f0d07a]">
              কোর্স HTML লেসন ম্যানেজার
            </p>
            <h3 className="text-base font-extrabold leading-snug truncate">
              {product.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white hover:bg-white/22 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Add / Edit Lesson Form */}
          <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl border border-line bg-canvas/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-ink">
                {editingId ? 'লেসন সম্পাদনা করুন' : 'নতুন HTML লেসন যোগ করুন'}
              </p>
              <div className="inline-flex rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setSourceType('upload')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    sourceType === 'upload' ? 'bg-emerald-deep text-white' : 'text-ink-muted'
                  }`}
                >
                  <FileCode2 className="h-3 w-3" />
                  HTML ফাইল
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('url')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    sourceType === 'url' ? 'bg-emerald-deep text-white' : 'text-ink-muted'
                  }`}
                >
                  <Link2 className="h-3 w-3" />
                  HTTPS লিংক
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_140px]">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="লেসনের নাম (যেমন: ক্লাস ১ — শতকরার শর্টকাট)"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-emerald-brand"
              />
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="সময় (যেমন: ৫ মিনিট)"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            </div>

            {sourceType === 'upload' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-emerald-brand/60 bg-emerald-tint/45 px-3.5 py-2 text-xs font-bold text-emerald-deep hover:bg-emerald-tint transition-colors cursor-pointer dark:text-[#f0d07a]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{html ? 'অন্য .html ফাইল দিন' : '.html ফাইল আপলোড করুন'}</span>
                    <input
                      type="file"
                      accept=".html,.htm,text/html"
                      className="sr-only"
                      onChange={(e) => {
                        void handleFileUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-2 text-[11.5px] font-bold text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    {showPasteBox ? 'কোড লুকান' : 'কোড পেস্ট করুন'}
                  </button>
                  {html && (
                    <span className="text-[11px] font-bold text-ok tabular-nums">
                      প্রস্তুত · {toBanglaDigits(sizeKb || getKb(html))} KB
                    </span>
                  )}
                </div>

                {showPasteBox && (
                  <textarea
                    rows={5}
                    value={html}
                    onChange={(e) => {
                      setHtml(e.target.value);
                      setSizeKb(getKb(e.target.value));
                    }}
                    placeholder="<!DOCTYPE html>..."
                    className="w-full rounded-xl border border-line bg-surface p-3 font-mono text-[11px] text-ink outline-none focus:border-emerald-brand"
                  />
                )}
                <p className="text-[11px] text-ink-soft">
                  এই ফাইলটি শুধু এই কোর্সের ক্রেতারাই দেখবেন — পাবলিক অ্যানিমেশন ট্যাবে যাবে না। (সর্বোচ্চ ২৫০ KB)
                </p>
              </div>
            ) : (
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.github.io/lesson-1.html"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
              />
            )}

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ছোট নোট / বিবরণ (ঐচ্ছিক)"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
            />

            {formError && (
              <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink-muted hover:text-ink cursor-pointer"
                >
                  বাতিল
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-deep px-4 py-2 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {editingId ? 'আপডেট করুন' : 'লেসন যোগ করুন'}
              </button>
            </div>
          </form>

          {/* Existing Lessons List */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold text-ink-muted">
              যুক্ত করা লেসনসমূহ ({toBanglaDigits(lessons.length)})
            </h4>

            {loading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-ink-soft">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-brand" />
                লোড হচ্ছে...
              </div>
            ) : lessons.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-6 text-center text-xs text-ink-soft">
                এখনো কোনো আলাদা HTML লেসন যোগ করা হয়নি। উপরে প্রথম লেসন আপলোড করুন।
              </div>
            ) : (
              <div className="rounded-2xl border border-line divide-y divide-line overflow-hidden bg-surface">
                {lessons.map((lesson, idx) => (
                  <div
                    key={lesson.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 hover:bg-canvas/40"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-tint text-xs font-extrabold text-emerald-deep tabular-nums dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                        {toBanglaDigits(idx + 1)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-ink truncate">{lesson.title}</p>
                        <p className="text-[11px] text-ink-soft">
                          {lesson.sourceType === 'url'
                            ? 'HTTPS লিংক'
                            : `HTML · ${toBanglaDigits(lesson.sizeKb)} KB`}
                          {lesson.duration ? ` · ${lesson.duration}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busyId === lesson.id}
                        onClick={() => void handleMove(idx, -1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-ink cursor-pointer disabled:opacity-30"
                        aria-label="উপরে নিন"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === lessons.length - 1 || busyId === lesson.id}
                        onClick={() => void handleMove(idx, 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-ink cursor-pointer disabled:opacity-30"
                        aria-label="নিচে নিন"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewLesson(lesson)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-emerald-brand cursor-pointer"
                        aria-label="প্রিভিউ"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(lesson)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-canvas hover:text-ink cursor-pointer"
                        aria-label="সম্পাদনা"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === lesson.id ? (
                        <button
                          type="button"
                          disabled={busyId === lesson.id}
                          onClick={() => void handleDelete(lesson.id)}
                          className="rounded-lg bg-bad px-2 py-1 text-[10.5px] font-bold text-white cursor-pointer"
                        >
                          নিশ্চিত মুছুন
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(lesson.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-bad-bg hover:text-bad cursor-pointer"
                          aria-label="মুছুন"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Lesson Preview Modal */}
      {previewLesson && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setPreviewLesson(null)}
        >
          <div
            className="surface-card flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-line shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hero-surface flex items-center justify-between px-4 py-3 text-white">
              <span className="text-xs font-extrabold truncate">প্রিভিউ: {previewLesson.title}</span>
              <button
                type="button"
                onClick={() => setPreviewLesson(null)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-[16/9] w-full bg-white">
              {previewLesson.sourceType === 'url' ? (
                <iframe
                  src={previewLesson.url}
                  title={previewLesson.title}
                  sandbox="allow-scripts"
                  className="h-full w-full border-0"
                />
              ) : (
                <iframe
                  srcDoc={buildProtectedSrcDoc(previewLesson.html)}
                  title={previewLesson.title}
                  sandbox="allow-scripts"
                  className="h-full w-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};
