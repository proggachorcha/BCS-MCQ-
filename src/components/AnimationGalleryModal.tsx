import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Download,
  Eye,
  FileCode2,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import {
  ANIMATION_EMOJI_PRESETS,
  ANIMATION_TOPIC_SUGGESTIONS,
  GITHUB_ANIMATIONS_BASE_URL,
  MAX_ANIMATION_HTML_BYTES,
  buildProtectedSrcDoc,
  compressAnimationThumbnail,
  createAnimation,
  deleteAnimation,
  fetchAnimationPayload,
  fetchAnimationsList,
  getSmartAnimationEmoji,
  getUtf8Bytes,
  isNewAnimation,
  isValidThumbnailUrl,
  loadFavoriteAnimationIds,
  normalizeAnimationUrl,
  recordAnimationView,
  toggleFavoriteAnimationId,
  updateAnimation,
  type AnimationMetaItem,
  type AnimationSourceType,
} from '../lib/animationsApi';

interface AnimationGalleryModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
  isAdmin?: boolean;
}

type SortMode = 'newest' | 'popular' | 'favorites';
type EditorTab = 'form' | 'preview';

const FAVORITES_FILTER = '__fav__';

const STAGE_TONES = [
  {
    bg: 'bg-gradient-to-br from-[#d9f2e4] via-[#eaf7ef] to-[#ccecd9] dark:from-[#123326] dark:via-[#153126] dark:to-[#0f261d] border-emerald-brand/15',
    stroke: 'text-emerald-deep/12 dark:text-[#6fdba8]/15',
    accent: 'from-emerald-deep/85 to-emerald-brand/75',
  },
  {
    bg: 'bg-gradient-to-br from-[#fde9ef] via-[#fef2f5] to-[#f9dae4] dark:from-[#331b24] dark:via-[#2c1920] dark:to-[#24131a] border-[#e7b6c6]/45 dark:border-[#693547]/50',
    stroke: 'text-[#9e2a50]/12 dark:text-[#f0a3bc]/14',
    accent: 'from-[#9e2a50]/85 to-[#c2456e]/75',
  },
  {
    bg: 'bg-gradient-to-br from-[#fdf1d4] via-[#fcf7e9] to-[#f5e3b3] dark:from-[#312512] dark:via-[#2a2010] dark:to-[#21190c] border-brass-line/80',
    stroke: 'text-[#9a6a12]/14 dark:text-[#f0c766]/15',
    accent: 'from-[#9a6a12]/85 to-[#c48c21]/75',
  },
  {
    bg: 'bg-gradient-to-br from-[#e0eef9] via-[#edf5fc] to-[#d2e6f5] dark:from-[#142736] dark:via-[#122230] dark:to-[#0e1b26] border-[#b7d1e9]/55 dark:border-[#2c4a66]/55',
    stroke: 'text-[#1c5d99]/12 dark:text-[#7db8ef]/15',
    accent: 'from-[#1c5d99]/85 to-[#2c7bc4]/75',
  },
];

function getStageTone(topic: string) {
  let hash = 0;
  for (let i = 0; i < topic.length; i += 1) {
    hash = (hash * 31 + topic.charCodeAt(i)) | 0;
  }
  return STAGE_TONES[Math.abs(hash) % STAGE_TONES.length];
}

function getMotifKind(title: string, topic: string): 'math' | 'science' | 'geo' | 'ict' | 'lit' {
  const hay = `${title} ${topic}`.toLowerCase();
  if (/গণিত|পাটিগণিত|বীজগণিত|জ্যামিতি|গুণ|ভাগ|শর্টকাট|সূত্র|সংখ্যা|math/.test(hay)) return 'math';
  if (/বিজ্ঞান|রসায়ন|পদার্থ|জীব|কোষ|পরমাণু|science|physics|bio/.test(hay)) return 'science';
  if (/ভূগোল|মানচিত্র|পরিবেশ|নদী|পৃথিবী|আন্তর্জাতিক|বাংলাদেশ|geo/.test(hay)) return 'geo';
  if (/আইসিটি|কম্পিউটার|ইন্টারনেট|নেটওয়ার্ক|ict|code/.test(hay)) return 'ict';
  return 'lit';
}

function formatKbBangla(kb: number): string {
  const fixed = kb >= 10 ? Math.round(kb) : Math.round(kb * 10) / 10;
  return `${toBanglaDigits(fixed)} KB`;
}

function slugifyFilename(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${ascii || `animation-${Date.now()}`}.html`;
}

const StageMotif: React.FC<{ kind: ReturnType<typeof getMotifKind>; className: string }> = ({
  kind,
  className,
}) => {
  if (kind === 'math') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      >
        <g stroke="currentColor" strokeWidth="1" fill="none">
          <line x1="0" y1="40" x2="320" y2="40" strokeDasharray="4 6" />
          <line x1="0" y1="100" x2="320" y2="100" strokeDasharray="4 6" />
          <line x1="0" y1="160" x2="320" y2="160" strokeDasharray="4 6" />
          <line x1="80" y1="0" x2="80" y2="200" strokeDasharray="4 6" />
          <line x1="160" y1="0" x2="160" y2="200" strokeDasharray="4 6" />
          <line x1="240" y1="0" x2="240" y2="200" strokeDasharray="4 6" />
          <path d="M20 155 Q 95 45, 165 110 T 300 40" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="24,132 58,92 64,138" strokeWidth="1.8" />
          <circle cx="268" cy="54" r="24" strokeWidth="1.8" />
        </g>
        <g fill="currentColor" opacity="0.85" fontFamily="serif" fontWeight="700">
          <text x="26" y="48" fontSize="22">×</text>
          <text x="262" y="148" fontSize="20">÷</text>
          <text x="218" y="34" fontSize="16">π</text>
          <text x="108" y="166" fontSize="18">+</text>
        </g>
      </svg>
    );
  }
  if (kind === 'science') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      >
        <g stroke="currentColor" strokeWidth="1.6" fill="none">
          <ellipse cx="160" cy="100" rx="105" ry="38" transform="rotate(-18 160 100)" />
          <ellipse cx="160" cy="100" rx="105" ry="38" transform="rotate(18 160 100)" />
          <ellipse cx="160" cy="100" rx="68" ry="68" strokeDasharray="5 7" />
          <circle cx="52" cy="48" r="14" />
          <circle cx="272" cy="144" r="18" />
        </g>
        <g fill="currentColor">
          <circle cx="62" cy="128" r="5" />
          <circle cx="256" cy="72" r="5" />
          <circle cx="118" cy="42" r="4" />
        </g>
      </svg>
    );
  }
  if (kind === 'geo') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      >
        <g stroke="currentColor" strokeWidth="1.5" fill="none">
          <circle cx="160" cy="100" r="82" />
          <ellipse cx="160" cy="100" rx="44" ry="82" />
          <line x1="78" y1="100" x2="242" y2="100" />
          <path d="M88 64 Q 160 82 232 64" />
          <path d="M88 136 Q 160 118 232 136" />
          <circle cx="44" cy="40" r="6" />
          <circle cx="276" cy="158" r="8" />
        </g>
      </svg>
    );
  }
  if (kind === 'ict') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 320 200"
        preserveAspectRatio="xMidYMid slice"
        className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      >
        <g stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round">
          <path d="M18 52 H76 L96 72 H120" />
          <path d="M20 148 H66 L86 128 H114" />
          <path d="M302 52 H244 L224 72 H200" />
          <path d="M302 148 H254 L234 128 H206" />
          <rect x="118" y="60" width="84" height="80" rx="14" strokeDasharray="6 4" />
        </g>
        <g fill="currentColor">
          <circle cx="18" cy="52" r="4" />
          <circle cx="20" cy="148" r="4" />
          <circle cx="302" cy="52" r="4" />
          <circle cx="302" cy="148" r="4" />
        </g>
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <g stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round">
        <path d="M24 140 Q 90 110, 160 132 T 296 112" />
        <path d="M24 162 Q 95 135, 160 155 T 296 138" opacity="0.7" />
        <circle cx="62" cy="48" r="24" strokeDasharray="4 6" />
        <circle cx="262" cy="54" r="18" />
        <path d="M238 164 L274 128" opacity="0.55" />
      </g>
    </svg>
  );
};

interface VisualStageProps {
  title: string;
  topic: string;
  thumbnailUrl?: string;
  emoji?: string;
  duration?: string;
  isNew?: boolean;
  compact?: boolean;
}

const AnimationVisualStage: React.FC<VisualStageProps> = ({
  title,
  topic,
  thumbnailUrl,
  emoji,
  duration,
  isNew = false,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumbnailUrl]);

  const cleanThumb = (thumbnailUrl || '').trim();
  const hasPhoto = Boolean(cleanThumb && isValidThumbnailUrl(cleanThumb) && !imgFailed);
  const tone = getStageTone(topic || title || 'general');
  const motif = getMotifKind(title, topic);
  const resolvedEmoji = getSmartAnimationEmoji(title, topic, emoji);
  const cleanDuration = (duration || '').trim();

  return (
    <div
      className={`relative aspect-[16/10] w-full overflow-hidden border-b ${
        hasPhoto ? 'border-line/70 bg-[#0d1f18]' : tone.bg
      }`}
    >
      {hasPhoto ? (
        <>
          <img
            src={cleanThumb}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
          {/* Subtle measured scrim for crisp Play button & duration legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent"
          />
          {/* Centered cinema play button on photo thumbnails */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span
              className={`flex items-center justify-center rounded-full border border-white/65 bg-black/45 text-white backdrop-blur-[4px] shadow-md transition-all duration-200 group-hover:scale-110 group-hover:bg-emerald-deep group-hover:border-white/85 ${
                compact ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10'
              }`}
            >
              <Play
                className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} fill-current ml-0.5`}
                aria-hidden="true"
              />
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Topic-matched illustrated background motif */}
          <StageMotif kind={motif} className={tone.stroke} />

          {/* Curved horizon floor sheen matching Game Room */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-7 left-[-10%] right-[-10%] h-12 rounded-t-[100%] bg-white/35 dark:bg-white/[0.05]"
          />

          {/* Clean floating central icon (no boxy square wrapper, matching Game Room) */}
          <div className="relative z-10 flex h-full w-full items-center justify-center">
            <span
              className={`${
                compact ? 'text-[34px]' : 'text-[42px] sm:text-[48px]'
              } leading-none select-none drop-shadow-[0_4px_10px_rgba(4,48,30,0.14)] transition-transform duration-200 group-hover:scale-110`}
              aria-hidden="true"
            >
              {resolvedEmoji}
            </span>
          </div>

          {/* Crisp bottom-right play button cue matching Game Room */}
          <span
            className={`pointer-events-none absolute bottom-2 right-2 z-10 flex items-center justify-center rounded-full bg-surface/95 text-emerald-deep border border-line/80 shadow-xs transition-all duration-200 group-hover:scale-105 group-hover:bg-emerald-deep group-hover:text-white group-hover:border-emerald-deep ${
              compact ? 'h-6 w-6' : 'h-7 w-7 sm:h-8 sm:w-8'
            }`}
          >
            <Play
              className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3 sm:h-3.5 sm:w-3.5'} fill-current ml-0.5`}
              aria-hidden="true"
            />
          </span>
        </>
      )}

      {/* Top-left "নতুন" badge for recent lessons */}
      {isNew && (
        <span className="absolute top-2 left-2 z-10 rounded-md bg-emerald-deep px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
          নতুন
        </span>
      )}

      {/* Bottom-left duration badge ONLY when explicitly provided (keeps thumbnail crisp & standard) */}
      {cleanDuration && (
        <span
          className={`pointer-events-none absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-[3px] tabular-nums ${
            hasPhoto
              ? 'bg-black/65 text-white'
              : 'bg-surface/90 text-emerald-deep dark:text-ink border border-line/70'
          }`}
        >
          <span>{cleanDuration}</span>
        </span>
      )}

      {/* Subtle video progress hairline accent on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-transparent"
      >
        <div
          className={`h-full w-0 bg-gradient-to-r ${tone.accent} transition-all duration-300 group-hover:w-full`}
        />
      </div>
    </div>
  );
};

export const AnimationGalleryModal: React.FC<AnimationGalleryModalProps> = ({
  open,
  onClose,
  onToast,
  isAdmin = false,
}) => {
  const [items, setItems] = useState<AnimationMetaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters, search, sort & favorites
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteAnimationIds());

  // Video-style player state
  const [playingItem, setPlayingItem] = useState<AnimationMetaItem | null>(null);
  const [playingHtml, setPlayingHtml] = useState<string>('');
  const [loadingPayload, setLoadingPayload] = useState(false);
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  // Admin editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('form');
  const [editingItem, setEditingItem] = useState<AnimationMetaItem | null>(null);
  const [sourceType, setSourceType] = useState<AnimationSourceType>('url');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [thumbnailMode, setThumbnailMode] = useState<'upload' | 'url'>('upload');
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [thumbnailSizeKb, setThumbnailSizeKb] = useState<number | null>(null);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);
  const [emojiInput, setEmojiInput] = useState('');
  const [durationInput, setDurationInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [htmlInput, setHtmlInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [existingPreviewHtml, setExistingPreviewHtml] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editorDeleteConfirming, setEditorDeleteConfirming] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchAnimationsList();
      setItems(list);
      setHasLoaded(true);
    } catch {
      setLoadError('অ্যানিমেশন তালিকা লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!hasLoaded) {
      void loadList();
    }
  }, [open, hasLoaded, loadList]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!editorOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [editorOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        if (editorOpen) {
          if (!saving) setEditorOpen(false);
        } else if (playingItem) {
          setPlayingItem(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, editorOpen, saving, playingItem, onClose]);

  const exitFullscreenIfActive = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  };

  const handleCloseAll = () => {
    void exitFullscreenIfActive();
    setPlayingItem(null);
    setPlayingHtml('');
    setPayloadError(null);
    onClose();
  };

  const handleBackToGallery = () => {
    void exitFullscreenIfActive();
    setPlayingItem(null);
    setPlayingHtml('');
    setPayloadError(null);
  };

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const favoriteItemsCount = useMemo(
    () => items.filter((item) => favoriteIdSet.has(item.id)).length,
    [items, favoriteIdSet],
  );

  const handleToggleFavorite = useCallback(
    (item: AnimationMetaItem) => {
      const { next, isFav } = toggleFavoriteAnimationId(favoriteIds, item.id);
      setFavoriteIds(next);
      onToast(
        isFav
          ? `“${item.title}” প্রিয় তালিকায় যোগ হয়েছে ★`
          : `“${item.title}” প্রিয় তালিকা থেকে সরানো হয়েছে।`,
      );
    },
    [favoriteIds, onToast],
  );

  const handleOpenPlayer = async (item: AnimationMetaItem) => {
    setPlayingItem(item);
    setPlayingHtml('');
    setPayloadError(null);
    setReplayKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void recordAnimationView(item.id).then((counted) => {
      if (!counted) return;
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, viewCount: it.viewCount + 1 } : it,
        ),
      );
      setPlayingItem((prev) =>
        prev && prev.id === item.id
          ? { ...prev, viewCount: prev.viewCount + 1 }
          : prev,
      );
    });

    if (item.sourceType === 'url') {
      return;
    }

    setLoadingPayload(true);
    try {
      const rawHtml = await fetchAnimationPayload(item.id);
      setPlayingHtml(buildProtectedSrcDoc(rawHtml));
    } catch (err) {
      setPayloadError(
        err instanceof Error && err.message
          ? err.message
          : 'অ্যানিমেশনটি লোড করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setLoadingPayload(false);
    }
  };

  const handleToggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      }
    } catch {
      onToast('এই ব্রাউজারে ফুলস্ক্রিন চালু করা যায়নি।');
    }
  };

  const openAddForm = () => {
    setEditingItem(null);
    setSourceType('url');
    setTitle('');
    setTopic(
      activeTopic !== 'all' && activeTopic !== FAVORITES_FILTER
        ? activeTopic
        : 'গণিত শর্টকাট',
    );
    setDescription('');
    setThumbnailUrl('');
    setThumbnailMode('upload');
    setThumbnailSizeKb(null);
    setEmojiInput('');
    setDurationInput('');
    setUrlInput('');
    setHtmlInput('');
    setUploadedFileName('');
    setExistingPreviewHtml('');
    setFormError('');
    setEditorDeleteConfirming(false);
    setEditorTab('form');
    setEditorOpen(true);
  };

  const openEditForm = (item: AnimationMetaItem) => {
    setEditingItem(item);
    setSourceType(item.sourceType);
    setTitle(item.title);
    setTopic(item.topic);
    setDescription(item.description);
    const thumb = item.thumbnailUrl || '';
    setThumbnailUrl(thumb);
    setThumbnailMode(thumb.startsWith('https://') ? 'url' : 'upload');
    setThumbnailSizeKb(
      thumb.startsWith('data:image/')
        ? Math.max(1, Math.round(((thumb.length - thumb.indexOf(',') - 1) * 3) / 4 / 1024))
        : null,
    );
    setEmojiInput(item.emoji || '');
    setDurationInput(item.duration || '');
    setUrlInput(item.url);
    setHtmlInput('');
    setUploadedFileName('');
    setExistingPreviewHtml('');
    setFormError('');
    setEditorDeleteConfirming(false);
    setEditorTab('form');
    setEditorOpen(true);
  };

  const handleThumbnailFilePick = async (file: File) => {
    setThumbnailUploading(true);
    setFormError('');
    try {
      const { dataUrl, sizeKb } = await compressAnimationThumbnail(file);
      setThumbnailUrl(dataUrl);
      setThumbnailSizeKb(sizeKb);
      onToast(`কভার ছবি প্রস্তুত হয়েছে (${toBanglaDigits(sizeKb)} KB)`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ছবিটি আপলোড করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setThumbnailUploading(false);
    }
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditorDeleteConfirming(false);
  };

  const handleFilePick = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.html') && !lower.endsWith('.htm')) {
      setFormError('শুধুমাত্র .html বা .htm ফাইল আপলোড করুন।');
      return;
    }
    try {
      const text = await file.text();
      const bytes = getUtf8Bytes(text);
      setUploadedFileName(file.name);
      setHtmlInput(text);
      if (bytes > MAX_ANIMATION_HTML_BYTES) {
        setFormError(
          `ফাইলটির সাইজ ${Math.round(bytes / 1024)} KB (সর্বোচ্চ ২৫০ KB)। বড় ফাইলের জন্য "GitHub Pages লিংক" মোড ব্যবহার করুন।`,
        );
      } else {
        setFormError('');
      }
      if (!title.trim()) {
        const cleanTitle = file.name
          .replace(/\.(html|htm)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        if (cleanTitle) setTitle(cleanTitle);
      }
    } catch {
      setFormError('ফাইলটি পড়া যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const normalizedPreviewUrl = useMemo(
    () => normalizeAnimationUrl(urlInput),
    [urlInput],
  );

  const openPreviewTab = useCallback(async () => {
    if (sourceType === 'url') {
      if (!normalizedPreviewUrl.startsWith('https://')) {
        setFormError('প্রিভিউ দেখার আগে একটি সঠিক https:// লিংক অথবা ফাইলের নাম দিন।');
        return;
      }
      setFormError('');
      setEditorTab('preview');
      return;
    }
    if (htmlInput.trim()) {
      setFormError('');
      setEditorTab('preview');
      return;
    }
    if (editingItem && editingItem.sourceType === 'upload') {
      setFormError('');
      setEditorTab('preview');
      if (!existingPreviewHtml) {
        setPreviewLoading(true);
        try {
          const loaded = await fetchAnimationPayload(editingItem.id);
          setExistingPreviewHtml(loaded);
        } catch {
          setFormError('পুরনো HTML প্রিভিউ লোড করা যায়নি।');
        } finally {
          setPreviewLoading(false);
        }
      }
      return;
    }
    setFormError('প্রিভিউ দেখার আগে একটি .html ফাইল আপলোড করুন।');
  }, [sourceType, normalizedPreviewUrl, htmlInput, editingItem, existingPreviewHtml]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title,
        topic,
        description,
        thumbnailUrl,
        emoji: emojiInput,
        duration: durationInput,
        sourceType,
        url: urlInput,
        html: htmlInput,
      };
      if (editingItem) {
        const updated = await updateAnimation(editingItem, payload);
        setItems((prev) => prev.map((it) => (it.id === editingItem.id ? updated : it)));
        if (playingItem?.id === editingItem.id) {
          setPlayingItem(updated);
        }
        onToast('অ্যানিমেশনটি আপডেট হয়েছে।');
      } else {
        const created = await createAnimation(payload);
        setItems((prev) => [created, ...prev]);
        onToast('নতুন অ্যানিমেশন যোগ করা হয়েছে।');
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'সংরক্ষণ করা যায়নি। আপনি অ্যাডমিন হিসেবে লগইন আছেন কি না যাচাই করুন।',
      );
      setEditorTab('form');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (item: AnimationMetaItem) => {
    setBusyId(item.id);
    try {
      await deleteAnimation(item);
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      if (playingItem?.id === item.id) {
        handleBackToGallery();
      }
      setEditorOpen(false);
      setEditorDeleteConfirming(false);
      onToast('অ্যানিমেশনটি মুছে ফেলা হয়েছে।');
    } catch {
      onToast('অ্যানিমেশনটি মোছা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadHtml = useCallback(
    async (item: AnimationMetaItem) => {
      setBusyId(item.id);
      try {
        onToast('অ্যানিমেশনের HTML ফাইল প্রস্তুত হচ্ছে...');
        let html = '';
        if (item.sourceType === 'upload') {
          html = await fetchAnimationPayload(item.id);
        } else if (item.url) {
          const targetUrl = normalizeAnimationUrl(item.url);
          const res = await fetch(targetUrl);
          if (!res.ok) throw new Error(`HTML লোড করা যায়নি (HTTP ${res.status})`);
          html = await res.text();
        }
        if (!html || !html.trim()) {
          throw new Error('কোনো HTML কোড পাওয়া যায়নি।');
        }
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = slugifyFilename(item.title);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        onToast(`“${item.title}” এর HTML ডাউনলোড হয়েছে!`);
      } catch (err) {
        onToast(
          err instanceof Error ? err.message : 'HTML ডাউনলোড করতে সমস্যা হয়েছে।',
        );
      } finally {
        setBusyId(null);
      }
    },
    [onToast],
  );

  const topics = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const t = item.topic.trim();
      if (!t) continue;
      map.set(t, (map.get(t) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'bn'));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (activeTopic === FAVORITES_FILTER) {
        if (!favoriteIdSet.has(item.id)) return false;
      } else if (activeTopic !== 'all' && item.topic.trim() !== activeTopic) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'favorites') {
      return [...list].sort((a, b) => {
        const aFav = favoriteIdSet.has(a.id) ? 1 : 0;
        const bFav = favoriteIdSet.has(b.id) ? 1 : 0;
        if (aFav !== bFav) return bFav - aFav;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
    }
    if (sortMode === 'popular') {
      return [...list].sort(
        (a, b) => b.viewCount - a.viewCount || (b.createdAtMs || 0) - (a.createdAtMs || 0),
      );
    }
    return [...list].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [items, activeTopic, searchQuery, sortMode, favoriteIdSet]);

  const htmlBytes = useMemo(
    () => (htmlInput ? getUtf8Bytes(htmlInput) : 0),
    [htmlInput],
  );

  const activePreviewHtml = htmlInput.trim() ? htmlInput : existingPreviewHtml;

  if (!open) return null;

  return (
    <div
      ref={playerContainerRef}
      onContextMenu={(e) => e.preventDefault()}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[70] flex h-screen w-screen flex-col bg-[#0b1612]'
          : 'animate-soft-enter mx-auto w-full max-w-5xl space-y-4 pb-8'
      }
    >
      {/* VIDEO-STYLE PLAYER MODE */}
      {playingItem ? (
        <>
          <div
            className={`animate-soft-enter flex items-center justify-between gap-2 shrink-0 border-b-2 border-brass bg-emerald-deep px-3.5 sm:px-5 py-3 text-white ${
              isFullscreen ? 'rounded-none' : 'rounded-2xl shadow-sm'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBackToGallery}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">গ্যালারি</span>
              </button>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold truncate flex items-center gap-1.5">
                  <span aria-hidden="true">
                    {getSmartAnimationEmoji(
                      playingItem.title,
                      playingItem.topic,
                      playingItem.emoji,
                    )}
                  </span>
                  <span className="truncate">{playingItem.title}</span>
                </h2>
                <p className="flex items-center gap-1.5 text-[11px] text-white/75 truncate tabular-nums">
                  <span className="truncate">{playingItem.topic}</span>
                  {playingItem.duration?.trim() && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{playingItem.duration.trim()}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <Eye className="h-3 w-3" />
                    {toBanglaDigits(playingItem.viewCount)} ভিউ
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleFavorite(playingItem)}
                aria-label="প্রিয় তালিকায় রাখুন"
                className={`rounded-full p-2 transition cursor-pointer ${
                  favoriteIdSet.has(playingItem.id)
                    ? 'bg-brass/25 text-[#f7d881]'
                    : 'text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Star
                  className={`h-4 w-4 ${favoriteIdSet.has(playingItem.id) ? 'fill-current' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setReplayKey((k) => k + 1)}
                title="পুনরায় দেখুন"
                aria-label="পুনরায় দেখুন"
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">রিপ্লে</span>
              </button>
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                title={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন'}
                aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন'}
                className="rounded-full p-2 text-white/85 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className={isFullscreen ? 'flex flex-1 flex-col min-h-0' : 'space-y-3'}>
            <div
              className={`relative bg-[#0b1612] overflow-hidden select-none ${
                isFullscreen
                  ? 'flex-1 w-full'
                  : 'h-[68vh] min-h-[420px] max-h-[760px] w-full rounded-2xl border border-brass-line shadow-sm'
              }`}
              onContextMenu={(e) => e.preventDefault()}
            >
              {loadingPayload ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-sm font-semibold text-white/85">
                  <Loader2 className="h-6 w-6 animate-spin text-[#f0d07a]" />
                  <span>অ্যানিমেশন লোড হচ্ছে...</span>
                </div>
              ) : payloadError ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-sm font-semibold text-bad bg-bad-bg px-4 py-2.5 rounded-xl border border-bad-line">
                    {payloadError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleOpenPlayer(playingItem)}
                    className="btn-secondary h-9 px-4 text-xs"
                  >
                    আবার চেষ্টা করুন
                  </button>
                </div>
              ) : playingItem.sourceType === 'url' ? (
                <iframe
                  key={`${playingItem.id}-${replayKey}`}
                  title={playingItem.title}
                  src={playingItem.url}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="h-full w-full border-0 bg-white"
                />
              ) : (
                <iframe
                  key={`${playingItem.id}-${replayKey}`}
                  title={playingItem.title}
                  srcDoc={playingHtml}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="h-full w-full border-0 bg-white"
                />
              )}

              {/* Subtle Corner Watermark */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute bottom-3 right-3 rounded-lg bg-[#061811]/35 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white/65 backdrop-blur-[1px]"
              >
                প্রজ্ঞাচর্চা
              </div>
            </div>

            {!isFullscreen && playingItem.description && (
              <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-relaxed text-ink-soft">
                {playingItem.description}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Cohesive Header & Filter Card (matching Game Room design) */}
          <section className="editorial-banner relative overflow-hidden rounded-3xl p-4 sm:p-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-brass/10 dark:bg-brass/12"
            />

            <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseAll}
                  className="editorial-back-btn mt-0.5"
                  aria-label="প্রশ্নব্যাংকে ফিরুন"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-[22px] font-bold text-emerald-deep dark:text-ink leading-tight flex items-center gap-2">
                      <Film className="h-5 w-5 text-emerald-brand shrink-0" />
                      <span>অ্যানিমেশন ক্লাস</span>
                    </h1>
                    {hasLoaded && (
                      <span className="text-xs font-semibold text-ink-muted tabular-nums">
                        · {toBanglaDigits(items.length)}টি লেসন
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs sm:text-[13px] text-ink-muted leading-snug">
                    সহজে বোঝার জন্য ছবি ও ভিডিও-ধাঁচের ইন্টারেক্টিভ ভিজ্যুয়াল লেসন
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadList()}
                  disabled={loading}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface/95 px-3.5 text-xs font-bold text-ink shadow-xs hover:border-emerald-brand/50 hover:bg-surface transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  title="তালিকা রিফ্রেশ করুন"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>রিফ্রেশ</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openAddForm}
                    className="hero-surface inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4 text-[#f0d07a]" />
                    <span>নতুন অ্যানিমেশন</span>
                  </button>
                )}
              </div>
            </div>

            {/* Search, Sort & Topic Filter Strip */}
            <div className="relative z-10 mt-4 pt-4 border-t border-brass-line/70 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brass" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="অ্যানিমেশনের নাম বা বিষয় লিখুন..."
                    className="editorial-field w-full h-10 rounded-xl pl-10 pr-9 text-sm placeholder:text-ink-muted/75"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                      aria-label="খোঁজ মুছুন"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="relative shrink-0">
                  <Layers className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brass" />
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="সাজানোর ধরন"
                    className="editorial-field h-10 w-full sm:w-auto rounded-xl pl-9 pr-4 text-xs sm:text-sm font-semibold"
                  >
                    <option value="newest">সর্বশেষ যুক্ত</option>
                    <option value="popular">সবচেয়ে বেশি দেখা</option>
                    <option value="favorites">প্রিয় লেসন আগে</option>
                  </select>
                </div>
              </div>

              {/* Horizontal Topic & Favorites Filter Strip */}
              {items.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setActiveTopic('all')}
                    className={`shrink-0 h-8 px-3.5 rounded-full border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activeTopic === 'all'
                        ? 'border-emerald-deep hero-surface text-white'
                        : 'border-brass-line/70 bg-surface/90 text-ink hover:border-emerald-brand/50'
                    }`}
                  >
                    সব ({toBanglaDigits(items.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTopic(FAVORITES_FILTER)}
                    className={`shrink-0 inline-flex items-center gap-1 h-8 px-3.5 rounded-full border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activeTopic === FAVORITES_FILTER
                        ? 'border-brass bg-brass text-white shadow-xs'
                        : favoriteItemsCount > 0
                          ? 'border-brass-line bg-brass-tint text-brass hover:border-brass'
                          : 'border-brass-line/80 bg-brass-tint/70 text-ink hover:border-brass hover:text-brass'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        activeTopic === FAVORITES_FILTER || favoriteItemsCount > 0
                          ? 'fill-current'
                          : ''
                      }`}
                    />
                    <span>প্রিয় ({toBanglaDigits(favoriteItemsCount)})</span>
                  </button>
                  {topics.map(([t, count]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveTopic(t)}
                      className={`shrink-0 h-8 px-3.5 rounded-full border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        activeTopic === t
                          ? 'border-emerald-deep hero-surface text-white'
                          : 'border-brass-line/70 bg-brass-tint/55 text-ink hover:border-emerald-brand/50 hover:bg-surface'
                      }`}
                    >
                      {t} ({toBanglaDigits(count)})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Error State */}
          {loadError && (
            <section className="surface-card rounded-2xl border border-bad/40 bg-bad-bg/40 p-5 text-center space-y-3">
              <p className="text-sm font-medium text-bad">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadList()}
                className="btn-secondary h-9 px-4 text-xs mx-auto"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>আবার চেষ্টা করুন</span>
              </button>
            </section>
          )}

          {/* Loading Skeleton */}
          {loading && !hasLoaded && !loadError && (
            <section
              aria-busy="true"
              aria-label="অ্যানিমেশন লোড হচ্ছে"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5"
            >
              {Array.from({ length: 8 }).map((_, idx) => {
                const staggerClass = `card-stagger-${(idx % 6) + 1}`;
                return (
                  <div
                    key={idx}
                    className={`surface-card animate-card-pop ${staggerClass} rounded-2xl border border-line bg-surface overflow-hidden`}
                  >
                    <div className="aspect-[16/10] w-full skeleton-shimmer" />
                    <div className="p-2.5 sm:p-3 space-y-2">
                      <div className="h-3.5 w-3/4 rounded-md skeleton-shimmer" />
                      <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Empty State */}
          {hasLoaded && !loadError && filteredItems.length === 0 && (
            <section className="surface-card rounded-2xl border border-dashed border-line bg-surface px-5 py-12 text-center">
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border text-2xl ${
                  activeTopic === FAVORITES_FILTER && items.length > 0
                    ? 'bg-brass-tint border-brass-line text-brass'
                    : 'bg-emerald-tint border-emerald-brand/25'
                }`}
              >
                {activeTopic === FAVORITES_FILTER && items.length > 0 ? (
                  <Star className="h-7 w-7" />
                ) : (
                  '🎬'
                )}
              </div>
              {items.length === 0 ? (
                <>
                  <h2 className="mt-4 text-base font-bold text-ink">
                    এখনো কোনো অ্যানিমেশন যোগ করা হয়নি
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
                    {isAdmin
                      ? 'উপরের “নতুন অ্যানিমেশন” বাটনে ক্লিক করে আপনার প্রথম ভিজ্যুয়াল লেসনটি প্রকাশ করুন।'
                      : 'খুব শীঘ্রই এখানে আকর্ষণীয় ভিজ্যুয়াল লেসন যুক্ত করা হবে।'}
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={openAddForm}
                      className="btn-primary mt-5 h-10 px-5 text-sm mx-auto"
                    >
                      <Plus className="h-4 w-4" />
                      <span>প্রথম অ্যানিমেশন যোগ করুন</span>
                    </button>
                  )}
                </>
              ) : activeTopic === FAVORITES_FILTER && !searchQuery.trim() ? (
                <>
                  <h2 className="mt-4 text-base font-bold text-ink">
                    এখনো কোনো প্রিয় লেসন যোগ করা হয়নি
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
                    যেকোনো কার্ডের উপরের স্টার (★) আইকনে ট্যাপ করে এখানে সংরক্ষণ করুন।
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTopic('all')}
                    className="btn-primary mt-4 h-9 px-4 text-xs mx-auto"
                  >
                    সব লেসন দেখুন
                  </button>
                </>
              ) : (
                <>
                  <h2 className="mt-4 text-base font-bold text-ink">
                    মিলিয়ে কোনো অ্যানিমেশন পাওয়া যায়নি
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-ink-muted">
                    অন্য নাম লিখে খুঁজুন অথবা ফিল্টার রিসেট করুন।
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTopic('all');
                    }}
                    className="btn-secondary mt-4 h-9 px-4 text-xs mx-auto"
                  >
                    ফিল্টার রিসেট করুন
                  </button>
                </>
              )}
            </section>
          )}

          {/* Compact Standard Video & Picture Card Grid (matching Game Room 2/3/4 layout) */}
          {filteredItems.length > 0 && (
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {filteredItems.map((item, idx) => {
                const isFav = favoriteIdSet.has(item.id);
                const showNew = isNewAnimation(item.createdAtMs);
                const isBusy = busyId === item.id;
                const staggerClass = `card-stagger-${(idx % 6) + 1}`;

                return (
                  <article
                    key={item.id}
                    className={`group relative surface-card animate-card-pop ${staggerClass} card-interactive flex flex-col overflow-hidden rounded-2xl border border-line bg-surface hover:border-emerald-brand/55 hover:shadow-[var(--shadow-card-hover)]`}
                  >
                    {/* Favorite Star Toggle (outside launch button for valid semantics) */}
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(item)}
                      aria-pressed={isFav}
                      aria-label={isFav ? 'প্রিয় তালিকা থেকে সরান' : 'প্রিয় তালিকায় যোগ করুন'}
                      title={isFav ? 'প্রিয় তালিকা থেকে সরান' : 'প্রিয় তালিকায় রাখুন'}
                      className={`absolute top-2 right-2 z-20 flex h-7 w-7 items-center justify-center rounded-full border shadow-xs transition-all cursor-pointer ${
                        isFav
                          ? 'border-brass/70 bg-brass-tint text-brass'
                          : 'border-line/80 bg-surface/92 text-ink-muted backdrop-blur-[2px] hover:border-brass/60 hover:text-brass'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    {/* Tappable Video-Style Card */}
                    <button
                      type="button"
                      onClick={() => void handleOpenPlayer(item)}
                      className="flex flex-1 flex-col text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-brand"
                    >
                      <AnimationVisualStage
                        title={item.title}
                        topic={item.topic}
                        thumbnailUrl={item.thumbnailUrl}
                        emoji={item.emoji}
                        duration={item.duration}
                        isNew={showNew}
                      />

                      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1">
                        <div className="space-y-0.5">
                          <h3 className="text-[13px] sm:text-[14px] font-bold text-ink leading-snug line-clamp-2">
                            {item.title}
                          </h3>
                          {item.description && (
                            <p className="hidden sm:block text-[11px] text-ink-muted leading-snug line-clamp-1">
                              {item.description}
                            </p>
                          )}
                        </div>
                        <p className="inline-flex items-center gap-1 pt-0.5 text-[10.5px] sm:text-[11.5px] text-ink-muted leading-snug tabular-nums min-w-0">
                          <BookOpen
                            className="h-3 w-3 text-emerald-brand shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {item.topic} · {toBanglaDigits(item.viewCount)} ভিউ
                          </span>
                        </p>
                      </div>
                    </button>

                    {/* Admin-only Compact Management Bar (delete tucked inside Edit modal) */}
                    {isAdmin && (
                      <div className="border-t border-line/80 bg-surface-subtle/40 px-2 py-1 flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-muted tabular-nums truncate">
                          {item.sourceType === 'url' ? (
                            <>
                              <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span>GitHub</span>
                            </>
                          ) : (
                            <>
                              <FileCode2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span>{formatKbBangla(item.sizeKb)}</span>
                            </>
                          )}
                        </span>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDownloadHtml(item)}
                            title="HTML ব্যাকআপ ডাউনলোড"
                            aria-label="HTML ডাউনলোড করুন"
                            className="h-6.5 w-6.5 flex items-center justify-center rounded-md text-ink-muted hover:text-brass hover:bg-surface disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditForm(item)}
                            title="এডিট, ছবি ও সেটিংস"
                            aria-label="এডিট করুন"
                            className="h-6.5 w-6.5 flex items-center justify-center rounded-md text-ink-muted hover:text-emerald-brand hover:bg-surface disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {/* ADMIN EDITOR / PREVIEW FULL-SCREEN OVERLAY */}
      {isAdmin && editorOpen && createPortal(
        <div
          className="animate-sheet-enter fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col bg-surface overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'অ্যানিমেশন এডিট করুন' : 'নতুন অ্যানিমেশন যোগ করুন'}
        >
          {/* Full-Screen Header */}
          <div className="shrink-0 border-b-2 border-brass bg-emerald-deep px-3.5 sm:px-6 py-3 text-white shadow-sm">
            <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={saving}
                  aria-label="ফিরে যান"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22 disabled:opacity-50 cursor-pointer transition"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold truncate">
                    {editingItem ? 'অ্যানিমেশন এডিট করুন' : 'নতুন অ্যানিমেশন যোগ করুন'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-white/75 truncate">
                    কভার ছবি, আইকন ও সময় যোগ করলে কার্ডটি ভিডিও-ধাঁচে দেখাবে
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                disabled={saving}
                aria-label="বন্ধ করুন"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white disabled:opacity-50 cursor-pointer transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Editor Mode Tabs */}
          <div className="shrink-0 border-b border-line bg-surface-subtle/50 px-3.5 sm:px-6 py-2">
            <div className="mx-auto flex w-full max-w-4xl items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditorTab('form')}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                  editorTab === 'form'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink hover:bg-surface'
                }`}
              >
                তথ্য ও ফাইল
              </button>
              <button
                type="button"
                onClick={() => void openPreviewTab()}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                  editorTab === 'preview'
                    ? 'bg-emerald-deep text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink hover:bg-surface'
                }`}
              >
                লাইভ প্রিভিউ
              </button>
            </div>
          </div>

          {/* Full-Screen Body */}
          {editorTab === 'preview' ? (
            <div className="flex-1 overflow-hidden bg-[#0b1612] p-2 sm:p-4">
              {previewLoading ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-white/80">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>প্রিভিউ লোড হচ্ছে...</span>
                </div>
              ) : sourceType === 'url' ? (
                <iframe
                  title="অ্যানিমেশন প্রিভিউ"
                  src={normalizedPreviewUrl}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-xl border-0 bg-white"
                />
              ) : (
                <iframe
                  title="অ্যানিমেশন প্রিভিউ"
                  srcDoc={buildProtectedSrcDoc(activePreviewHtml)}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-xl border-0 bg-white"
                />
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSave(e)}
              className="flex flex-1 flex-col overflow-hidden bg-canvas/30"
            >
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
                <div className="mx-auto w-full max-w-4xl space-y-4">
                  {/* Live Card Thumbnail Preview + Device Upload / URL Switch */}
                  <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-3.5 items-start rounded-2xl border border-line/80 bg-surface p-3.5 shadow-xs">
                    <div className="group overflow-hidden rounded-xl border border-line bg-surface shadow-xs max-w-[220px] sm:max-w-none mx-auto sm:mx-0 w-full">
                      <AnimationVisualStage
                        title={title || 'নতুন লেসন'}
                        topic={topic || 'সাধারণ'}
                        thumbnailUrl={thumbnailUrl}
                        emoji={emojiInput}
                        duration={durationInput}
                        compact
                      />
                    </div>
                    <div className="space-y-2.5 min-w-0">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-xs font-bold text-ink">
                            <ImageIcon className="h-3.5 w-3.5 text-emerald-brand" />
                            কভার ছবি (ঐচ্ছিক)
                          </label>
                          <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[10.5px] font-bold">
                            <button
                              type="button"
                              onClick={() => setThumbnailMode('upload')}
                              className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                                thumbnailMode === 'upload'
                                  ? 'bg-emerald-deep text-white'
                                  : 'text-ink-muted hover:text-ink'
                              }`}
                            >
                              ডিভাইস থেকে
                            </button>
                            <button
                              type="button"
                              onClick={() => setThumbnailMode('url')}
                              className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                                thumbnailMode === 'url'
                                  ? 'bg-emerald-deep text-white'
                                  : 'text-ink-muted hover:text-ink'
                              }`}
                            >
                              লিংক
                            </button>
                          </div>
                        </div>

                        {thumbnailMode === 'upload' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={thumbnailUploading}
                              onClick={() => thumbFileInputRef.current?.click()}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-brand/50 bg-surface px-3 text-xs font-bold text-emerald-deep hover:bg-emerald-tint/40 disabled:opacity-50 cursor-pointer transition"
                            >
                              {thumbnailUploading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {thumbnailUploading
                                  ? 'প্রস্তুত হচ্ছে...'
                                  : thumbnailUrl
                                    ? 'অন্য ছবি বদলান'
                                    : 'ছবি বাছাই করুন'}
                              </span>
                            </button>
                            <input
                              ref={thumbFileInputRef}
                              type="file"
                              accept="image/*"
                              hidden
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleThumbnailFilePick(file);
                                  e.target.value = '';
                                }
                              }}
                            />
                            {thumbnailUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setThumbnailUrl('');
                                  setThumbnailSizeKb(null);
                                }}
                                className="inline-flex h-9 items-center gap-1 rounded-xl border border-bad-line bg-bad-bg px-2.5 text-xs font-semibold text-bad hover:opacity-90 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>সরান</span>
                              </button>
                            )}
                            {thumbnailSizeKb !== null && (
                              <span className="text-[11px] font-semibold text-emerald-deep tabular-nums">
                                {toBanglaDigits(thumbnailSizeKb)} KB
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              value={thumbnailUrl.startsWith('data:') ? '' : thumbnailUrl}
                              onChange={(e) => {
                                setThumbnailUrl(e.target.value);
                                setThumbnailSizeKb(null);
                              }}
                              placeholder="https://example.com/poster.jpg"
                              maxLength={1000}
                              className="editorial-field flex-1 h-9 rounded-xl px-3 text-xs font-mono"
                            />
                            {thumbnailUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setThumbnailUrl('');
                                  setThumbnailSizeKb(null);
                                }}
                                aria-label="ছবি সরান"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:text-bad cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <label className="mb-1 block text-xs font-bold text-ink">
                            সময় / লেবেল (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            value={durationInput}
                            onChange={(e) => setDurationInput(e.target.value)}
                            placeholder="যেমন: ২:৩০"
                            maxLength={30}
                            className="editorial-field w-full h-9 rounded-xl px-3 text-xs"
                          />
                        </div>
                        <div className="w-16">
                          <label className="mb-1 block text-xs font-bold text-ink">
                            আইকন
                          </label>
                          <input
                            type="text"
                            value={emojiInput}
                            onChange={(e) => setEmojiInput(e.target.value)}
                            placeholder={getSmartAnimationEmoji(title, topic)}
                            maxLength={16}
                            className="editorial-field w-full h-9 rounded-xl px-2 text-center text-base"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Emoji Preset Picker */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold text-ink-muted">
                      দ্রুত আইকন বাছাই করুন:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ANIMATION_EMOJI_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setEmojiInput(preset)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border text-base transition cursor-pointer ${
                            emojiInput === preset
                              ? 'border-emerald-deep bg-emerald-tint scale-105'
                              : 'border-line bg-surface hover:border-emerald-brand/50'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      {emojiInput && (
                        <button
                          type="button"
                          onClick={() => setEmojiInput('')}
                          className="h-8 px-2.5 rounded-lg border border-line bg-canvas text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                        >
                          অটো
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title, Topic & Description */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-ink">
                        শিরোনাম
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        maxLength={160}
                        className="editorial-field w-full h-10 rounded-xl px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-ink">
                        টপিক / বিষয়
                      </label>
                      <input
                        type="text"
                        list="animation-topic-list"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        maxLength={100}
                        className="editorial-field w-full h-10 rounded-xl px-3 text-sm"
                      />
                      <datalist id="animation-topic-list">
                        {ANIMATION_TOPIC_SUGGESTIONS.map((item) => (
                          <option key={item} value={item} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-ink">
                      সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={500}
                      className="editorial-field w-full resize-y rounded-xl px-3 py-2 text-sm"
                    />
                  </div>

                  {/* Source Mode Switch */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSourceType('url');
                          setFormError('');
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          sourceType === 'url'
                            ? 'border-emerald-deep bg-emerald-deep text-white'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        GitHub Pages লিংক
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSourceType('upload');
                          setFormError('');
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          sourceType === 'upload'
                            ? 'border-emerald-deep bg-emerald-deep text-white'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        .html ফাইল আপলোড
                      </button>
                    </div>

                    {sourceType === 'url' ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <label className="text-xs font-bold text-ink">
                            HTTPS লিংক বা ফাইলের নাম
                          </label>
                          <button
                            type="button"
                            onClick={() => setUrlInput(GITHUB_ANIMATIONS_BASE_URL)}
                            className="text-[11px] font-bold text-emerald-deep hover:underline cursor-pointer"
                          >
                            প্রজ্ঞাচর্চা GitHub বেস বসান
                          </button>
                        </div>
                        <input
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          maxLength={1000}
                          className="editorial-field w-full rounded-xl px-3 py-2 font-mono text-xs"
                        />
                        {urlInput.trim() && !urlInput.trim().startsWith('https://') && (
                          <p className="text-[11px] text-ink-muted break-all">
                            পূর্ণ লিংক: {normalizedPreviewUrl}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingFile(true);
                          }}
                          onDragLeave={() => setIsDraggingFile(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingFile(false);
                            const f = e.dataTransfer.files?.[0];
                            if (f) void handleFilePick(f);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-3.5 text-center cursor-pointer transition ${
                            isDraggingFile
                              ? 'border-emerald-brand bg-emerald-tint/40'
                              : 'border-line hover:border-emerald-brand/50 bg-canvas/50'
                          }`}
                        >
                          <Upload className="h-4 w-4 text-emerald-brand" />
                          <span className="text-xs font-bold text-ink">
                            .html ফাইল বাছাই করুন বা এখানে ছাড়ুন (সর্বোচ্চ ২৫০ KB)
                          </span>
                          {(uploadedFileName || htmlInput) && (
                            <span className="text-[11px] font-semibold text-emerald-deep tabular-nums">
                              {uploadedFileName ? `${uploadedFileName} · ` : ''}
                              সাইজ: {toBanglaDigits((htmlBytes / 1024).toFixed(1))} KB
                            </span>
                          )}
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".html,.htm,text/html"
                            hidden
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleFilePick(file);
                                e.target.value = '';
                              }
                            }}
                          />
                        </div>
                        <textarea
                          rows={3}
                          value={htmlInput}
                          onChange={(e) => setHtmlInput(e.target.value)}
                          placeholder="অথবা সরাসরি HTML কোড এখানে পেস্ট করুন..."
                          className="editorial-field w-full resize-y rounded-xl px-3 py-2 font-mono text-[11.5px]"
                        />
                        {editingItem?.sourceType === 'upload' && !htmlInput && (
                          <p className="text-[11px] text-ink-muted">
                            নতুন HTML না দিলে আগের ফাইলটিই অপরিবর্তিত থাকবে।
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {formError && (
                    <p className="rounded-xl border border-bad-line bg-bad-bg px-3 py-2 text-xs font-semibold text-bad">
                      {formError}
                    </p>
                  )}

                  {/* Safe Hidden Delete Zone (only in edit mode, matching Game Room) */}
                  {editingItem && (
                    <div className="border-t border-line pt-3">
                      {!editorDeleteConfirming ? (
                        <button
                          type="button"
                          onClick={() => setEditorDeleteConfirming(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-bad/85 hover:text-bad cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>এই অ্যানিমেশনটি ডিলিট করুন</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bad-line bg-bad-bg px-3 py-2.5 text-xs">
                          <span className="font-semibold text-bad">
                            নিশ্চিত? এটি স্থায়ীভাবে মুছে যাবে।
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditorDeleteConfirming(false)}
                              className="rounded-lg border border-line bg-surface px-2.5 py-1 font-bold text-ink cursor-pointer"
                            >
                              বাতিল
                            </button>
                            <button
                              type="button"
                              disabled={busyId === editingItem.id}
                              onClick={() => void handleConfirmDelete(editingItem)}
                              className="rounded-lg bg-bad px-3 py-1 font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                              {busyId === editingItem.id ? 'মুছছে...' : 'স্থায়ীভাবে মুছুন'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Full-Screen Footer */}
              <div className="shrink-0 border-t border-line bg-surface px-4 sm:px-6 py-3 shadow-[0_-4px_14px_-6px_rgba(0,0,0,0.08)]">
                <div className="mx-auto flex w-full max-w-4xl items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeEditor}
                    disabled={saving}
                    className="btn-secondary h-10 px-5 text-xs sm:text-sm"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary h-10 px-6 text-xs sm:text-sm"
                  >
                    {saving ? 'সংরক্ষণ হচ্ছে...' : editingItem ? 'আপডেট করুন' : 'প্রকাশ করুন'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
};
