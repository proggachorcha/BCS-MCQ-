import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bookmark,
  Calculator,
  Check,
  Copy,
  Lightbulb,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  MATH_TOPIC_SUGGESTIONS,
  createMathShortcut,
  deleteMathShortcut,
  fetchMathShortcuts,
  seedDefaultMathShortcuts,
  updateMathShortcut,
  type MathFormulaItem,
} from '../lib/mathShortcutsApi';

const BOOKMARKS_STORAGE_KEY = 'prg_math_formula_bookmarks_v1';

interface MathShortcutModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
  isAdmin?: boolean;
}

function loadSavedBookmarks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, boolean> = {};
    Object.entries(parsed).forEach(([k, v]) => {
      if (typeof k === 'string' && v === true) clean[k] = true;
    });
    return clean;
  } catch {
    return {};
  }
}

function saveBookmarks(next: Record<string, boolean>): void {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

const CORE_FILTER_IDS = ['পাটিগণিত', 'বীজগণিত', 'জ্যামিতি'];

function getTopicFilterKey(topic: string): string {
  const trimmed = topic.trim();
  const parenIdx = trimmed.indexOf('(');
  if (parenIdx > 0) return trimmed.slice(0, parenIdx).trim();
  return trimmed;
}

export const MathShortcutModal: React.FC<MathShortcutModalProps> = ({
  open,
  onClose,
  onToast,
  isAdmin = false,
}) => {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>(() =>
    loadSavedBookmarks(),
  );
  const [formulas, setFormulas] = useState<MathFormulaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin editor state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [shortcut, setShortcut] = useState('');
  const [example, setExample] = useState('');
  const [explanation, setExplanation] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const loadFormulas = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await fetchMathShortcuts();
      setFormulas(items);
      setHasLoaded(true);
    } catch {
      setLoadError('সূত্রগুলো লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!hasLoaded) {
      void loadFormulas();
    }
  }, [open, hasLoaded, loadFormulas]);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
        onToast('বুকমার্ক সরানো হয়েছে');
      } else {
        next[id] = true;
        onToast('বুকমার্ক সংরক্ষিত হয়েছে — "বুকমার্কড" ট্যাবে পাবেন');
      }
      saveBookmarks(next);
      return next;
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setTopic('');
    setTitle('');
    setShortcut('');
    setExample('');
    setExplanation('');
    setFormError('');
    setFormOpen(false);
  };

  const openAddForm = () => {
    setEditingId(null);
    setTopic(
      activeTab !== 'all' && activeTab !== 'bookmark' ? activeTab : 'পাটিগণিত (শতকরা ও লাভ-ক্ষতি)',
    );
    setTitle('');
    setShortcut('');
    setExample('');
    setExplanation('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (item: MathFormulaItem) => {
    setEditingId(item.id);
    setTopic(item.topic);
    setTitle(item.title);
    setShortcut(item.shortcut);
    setExample(item.example);
    setExplanation(item.explanation);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    const cleanTitle = title.trim();
    const cleanShortcut = shortcut.trim();
    const cleanExample = example.trim();
    const cleanExplanation = explanation.trim();

    if (!cleanTopic) {
      setFormError('টপিক বা বিষয় লিখুন।');
      return;
    }
    if (!cleanTitle) {
      setFormError('শিরোনাম লিখুন।');
      return;
    }
    if (!cleanShortcut) {
      setFormError('শর্টকাট সূত্রটি লিখুন।');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (editingId) {
        const updated = await updateMathShortcut(editingId, {
          topic: cleanTopic,
          title: cleanTitle,
          shortcut: cleanShortcut,
          example: cleanExample,
          explanation: cleanExplanation,
        });
        setFormulas((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? { ...item, ...updated, createdAtMs: item.createdAtMs }
              : item,
          ),
        );
        onToast('সূত্রটি সফলভাবে আপডেট হয়েছে।');
      } else {
        const created = await createMathShortcut({
          topic: cleanTopic,
          title: cleanTitle,
          shortcut: cleanShortcut,
          example: cleanExample,
          explanation: cleanExplanation,
        });
        setFormulas((prev) => [...prev, created]);
        onToast('নতুন সূত্র যোগ করা হয়েছে।');
      }
      resetForm();
    } catch {
      setFormError('সংরক্ষণ করা যায়নি। আপনি অ্যাডমিন হিসেবে লগইন আছেন কি না যাচাই করুন।');
    } finally {
      setSaving(false);
    }
  };

  const performDelete = async (item: MathFormulaItem) => {
    setDeletingId(item.id);
    setPendingDeleteId(null);
    try {
      await deleteMathShortcut(item.id);
      setFormulas((prev) => prev.filter((f) => f.id !== item.id));
      setBookmarkedIds((prev) => {
        if (!prev[item.id]) return prev;
        const next = { ...prev };
        delete next[item.id];
        saveBookmarks(next);
        return next;
      });
      if (editingId === item.id) {
        resetForm();
      }
      onToast('সূত্রটি মুছে ফেলা হয়েছে।');
    } catch {
      onToast('সূত্রটি মোছা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setDeletingId(null);
    }
  };

  const requestDelete = (item: MathFormulaItem) => {
    setPendingDeleteId((prev) => (prev === item.id ? null : item.id));
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const created = await seedDefaultMathShortcuts();
      setFormulas(created);
      onToast('ডিফল্ট ৬টি সূত্র যোগ করা হয়েছে। এখন ইচ্ছেমতো এডিট বা ডিলিট করতে পারবেন।');
    } catch {
      onToast('ডিফল্ট সূত্র যোগ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSeeding(false);
    }
  };

  const bookmarkedCount = useMemo(
    () => formulas.filter((item) => Boolean(bookmarkedIds[item.id])).length,
    [formulas, bookmarkedIds],
  );

  const filterTabs = useMemo(() => {
    const extraTopics = new Set<string>();
    formulas.forEach((item) => {
      const key = getTopicFilterKey(item.topic);
      if (!key) return;
      const matchesCore = CORE_FILTER_IDS.some((core) => item.topic.includes(core));
      if (!matchesCore) extraTopics.add(key);
    });

    const tabs: Array<{ id: string; label: string; count?: number; isBookmark?: boolean }> = [
      { id: 'all', label: 'সকল শর্টকাট', count: formulas.length },
      ...CORE_FILTER_IDS.map((id) => ({ id, label: id })),
      ...Array.from(extraTopics).map((topicKey) => ({ id: topicKey, label: topicKey })),
      {
        id: 'bookmark',
        label: 'বুকমার্কড',
        count: bookmarkedCount,
        isBookmark: true,
      },
    ];
    return tabs;
  }, [formulas, bookmarkedCount]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      formulas.filter((item) => {
        if (activeTab === 'bookmark' && !bookmarkedIds[item.id]) return false;
        if (activeTab !== 'all' && activeTab !== 'bookmark' && !item.topic.includes(activeTab)) {
          return false;
        }
        if (!normalizedQuery) return true;
        const hay = `${item.topic} ${item.title} ${item.shortcut} ${item.example} ${item.explanation}`.toLowerCase();
        return hay.includes(normalizedQuery);
      }),
    [formulas, activeTab, bookmarkedIds, normalizedQuery],
  );

  const handleCopyShortcut = async (item: MathFormulaItem) => {
    const text = [
      item.title,
      `সূত্র: ${item.shortcut}`,
      item.example ? `উদাহরণ: ${item.example}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      onToast('সূত্রটি কপি করা হয়েছে');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === item.id ? null : cur));
      }, 1800);
    } catch {
      onToast('কপি করা যায়নি');
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-canvas overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="ম্যাথ শর্টকাট জোন ও ফর্মুলা কার্ড"
    >
      {/* Full-Screen Header */}
      <div className="shrink-0 border-b-2 border-brass bg-emerald-deep px-3.5 sm:px-6 py-3.5 text-white shadow-sm">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="ফিরে যান"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22 cursor-pointer transition"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brass text-[#11221c]">
              <Calculator className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                ম্যাথ শর্টকাট জোন ও ফর্মুলা কার্ড
              </h3>
              <p className="text-[11px] sm:text-xs text-white/80 truncate">
                বিসিএস ও চাকরির পরীক্ষার জন্য গুরুত্বপূর্ণ গাণিতিক শর্টকাট
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={openAddForm}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-brass px-3 text-xs font-bold text-[#11221c] transition hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden min-[400px]:inline">নতুন সূত্র</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadFormulas()}
              disabled={loading}
              aria-label="রিফ্রেশ করুন"
              title="রিফ্রেশ করুন"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white disabled:opacity-50 cursor-pointer transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white cursor-pointer transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs + Instant Search */}
      <div className="shrink-0 border-b border-line bg-surface/90 px-3.5 sm:px-6 py-2.5">
        <div className="mx-auto flex w-full max-w-5xl flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="গণিত শর্টকাট বিষয় ফিল্টার"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overflow-y-hidden sm:flex-wrap sm:overflow-visible"
          >
            {filterTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-deep bg-emerald-deep text-white shadow-xs'
                      : 'border-line/85 bg-surface text-ink-soft hover:border-emerald-brand/45 hover:text-ink'
                  }`}
                >
                  {tab.isBookmark && (
                    <Bookmark
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#f5d27b] fill-current' : 'text-brass'
                      }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`tabular-nums text-[11px] font-medium ${
                        active ? 'text-white/85' : 'text-ink-muted'
                      }`}
                    >
                      ({toBanglaDigits(tab.count)})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="সূত্র বা টপিক খুঁজুন…"
              aria-label="ম্যাথ শর্টকাট খুঁজুন"
              className="h-9 w-full rounded-xl border border-line bg-canvas pl-8 pr-8 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-emerald-brand focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="সার্চ মুছুন"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-soft hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full-Screen Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-4">
          {/* Admin Add / Edit Form */}
          {isAdmin && formOpen && (
            <form
              onSubmit={(e) => void handleSave(e)}
              className="rounded-2xl border border-emerald-brand/40 bg-emerald-tint/20 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-emerald-deep">
                  {editingId ? 'সূত্র এডিট করুন' : 'নতুন শর্টকাট সূত্র যোগ করুন'}
                </h4>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  বাতিল
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    টপিক / বিষয়
                  </label>
                  <input
                    type="text"
                    list="math-shortcut-topic-list"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    maxLength={120}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                  <datalist id="math-shortcut-topic-list">
                    {MATH_TOPIC_SUGGESTIONS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    শিরোনাম
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    শর্টকাট সূত্র
                  </label>
                  <textarea
                    rows={2}
                    value={shortcut}
                    onChange={(e) => setShortcut(e.target.value)}
                    maxLength={1000}
                    className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    উদাহরণ (ঐচ্ছিক)
                  </label>
                  <textarea
                    rows={2}
                    value={example}
                    onChange={(e) => setExample(e.target.value)}
                    maxLength={1000}
                    className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">
                    ব্যাখ্যা / সমাধান (ঐচ্ছিক)
                  </label>
                  <textarea
                    rows={3}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    maxLength={2000}
                    className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-emerald-brand focus:outline-none"
                  />
                </div>
              </div>

              {formError && (
                <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="btn-secondary h-9 px-4 text-xs"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary h-9 px-5 text-xs"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          )}

          {/* Load Error */}
          {loadError && (
            <div className="rounded-2xl border border-bad-line bg-bad-bg p-4 text-center text-sm text-bad space-y-2.5">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadFormulas()}
                className="btn-secondary h-9 px-4 text-xs"
              >
                আবার চেষ্টা করুন
              </button>
            </div>
          )}

          {/* Loading State (Shimmer Skeletons) */}
          {loading && !hasLoaded && !loadError ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl border border-line bg-surface p-5 space-y-3"
                >
                  <div className="h-3.5 w-28 rounded-md skeleton-shimmer" />
                  <div className="h-5 w-3/4 rounded-lg skeleton-shimmer" />
                  <div className="h-14 w-full rounded-xl skeleton-shimmer" />
                  <div className="h-4 w-5/6 rounded-md skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : !loadError && filtered.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-8 text-center space-y-3">
              <Calculator className="mx-auto h-9 w-9 text-ink-soft" />
              {activeTab === 'bookmark' ? (
                <>
                  <p className="text-sm font-bold text-ink">
                    এখনো কোনো সূত্র বুকমার্ক করা হয়নি।
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    যেকোনো সূত্রের কার্ডের ডানপাশে থাকা <strong>বুকমার্ক</strong> বাটনে চাপ দিলে সেটি স্থায়ীভাবে এই ট্যাবে সংরক্ষিত থাকবে।
                  </p>
                </>
              ) : formulas.length === 0 ? (
                <>
                  <p className="text-sm font-bold text-ink">
                    এখনো কোনো ম্যাথ শর্টকাট সূত্র যোগ করা হয়নি।
                  </p>
                  {isAdmin && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={openAddForm}
                        className="btn-primary h-9 px-4 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        নতুন সূত্র যোগ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSeedDefaults()}
                        disabled={seeding}
                        className="btn-secondary h-9 px-4 text-xs"
                      >
                        {seeding ? 'যোগ হচ্ছে...' : 'ডিফল্ট ৬টি সূত্র যোগ করুন'}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-sm font-bold text-ink">
                    {normalizedQuery
                      ? `“${searchQuery.trim()}” লিখে কোনো শর্টকাট পাওয়া যায়নি।`
                      : 'এই ক্যাটাগরিতে কোনো শর্টকাট পাওয়া যায়নি।'}
                  </p>
                  {(normalizedQuery || activeTab !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveTab('all');
                      }}
                      className="btn-secondary h-9 px-4 text-xs mx-auto"
                    >
                      সব শর্টকাট দেখুন
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {filtered.map((item) => {
                const isBookmarked = Boolean(bookmarkedIds[item.id]);
                const isConfirmingInline = pendingDeleteId === item.id;
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 shadow-xs transition hover:border-emerald-brand/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-bold text-emerald-brand dark:text-[#7de0b7] truncate">
                          {item.topic}
                        </p>
                        <h4 className="mt-1 text-base font-bold text-ink break-words">
                          {item.title}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyShortcut(item)}
                          aria-label="সূত্র কপি করুন"
                          title="সূত্র কপি করুন"
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                            isCopied
                              ? 'border-ok-line bg-ok-bg text-ok'
                              : 'border-line bg-canvas text-ink-soft hover:text-ink'
                          }`}
                        >
                          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span className="hidden min-[420px]:inline">
                            {isCopied ? 'কপিড' : 'কপি'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(item.id)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                            isBookmarked
                              ? 'border-brass bg-brass-tint text-warn shadow-xs'
                              : 'border-line bg-canvas text-ink-soft hover:text-ink'
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 shrink-0 ${isBookmarked ? 'fill-current' : ''}`} />
                          <span>{isBookmarked ? 'বুকমার্কড' : 'বুকমার্ক'}</span>
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              aria-label="সূত্র এডিট করুন"
                              title="এডিট করুন"
                              className="rounded-lg border border-line bg-canvas p-1.5 text-ink-soft transition hover:border-emerald-brand hover:text-emerald-deep cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(item)}
                              disabled={deletingId === item.id}
                              aria-label="সূত্র মুছে ফেলুন"
                              title="ডিলিট করুন"
                              className="rounded-lg border border-line bg-canvas p-1.5 text-ink-soft transition hover:border-bad hover:text-bad disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isAdmin && isConfirmingInline && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs">
                        <span className="font-semibold text-bad">সূত্রটি স্থায়ীভাবে মুছে ফেলবেন?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="rounded-lg border border-line bg-surface px-2.5 py-1 font-bold text-ink cursor-pointer"
                          >
                            বাতিল
                          </button>
                          <button
                            type="button"
                            onClick={() => void performDelete(item)}
                            disabled={deletingId === item.id}
                            className="rounded-lg bg-bad px-2.5 py-1 font-bold text-white cursor-pointer"
                          >
                            মুছুন
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2 rounded-xl border border-emerald-brand/30 bg-emerald-tint/30 p-3 text-xs sm:text-sm font-semibold text-emerald-deep dark:text-[#7de0b7] whitespace-pre-wrap break-words">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
                      <span>শর্টকাট ট্রিকস: {item.shortcut}</span>
                    </div>

                    {(item.example || item.explanation) && (
                      <div className="text-xs sm:text-[13px] text-ink space-y-1.5 whitespace-pre-wrap break-words">
                        {item.example && (
                          <p>
                            <strong>উদাহরণ:</strong> {item.example}
                          </p>
                        )}
                        {item.explanation && (
                          <p className="text-ink-muted">
                            <strong>ব্যাখ্যা:</strong> {item.explanation}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
