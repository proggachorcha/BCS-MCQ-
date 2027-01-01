import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  deleteProductReview,
  fetchProductReviews,
  getDiscountPercent,
  getRemainingAccessDays,
  getStoreProductTotalLessons,
  isPurchaseExpired,
  isValidHttpsUrl,
  upsertProductReview,
  type StoreProduct,
  type StoreReview,
  type StoreReviewStats,
  type UserPurchase,
} from '../lib/storeApi';
import { ProductPosterCover } from './DigitalStoreView';

interface StoreProductDetailsModalProps {
  product: StoreProduct;
  allProducts?: StoreProduct[];
  purchase?: UserPurchase | null;
  unlocked: boolean;
  isPending: boolean;
  storeEnabled: boolean;
  isAdmin: boolean;
  currentUserId?: string;
  currentUserName?: string;
  onClose: () => void;
  onBuy: () => void;
  onOpenCourse: (lessonId?: string) => void;
  onOpenPdf: () => void;
  onViewOrders: () => void;
  onOpenSamplePreview?: () => void;
  onReviewsUpdated?: (productId: string, stats: StoreReviewStats | null) => void;
  onToast?: (msg: string) => void;
}

function formatBdt(amount: number): string {
  if (amount <= 0) return 'ফ্রি';
  return `৳${toBanglaDigits(amount)}`;
}

export const StoreProductDetailsModal: React.FC<StoreProductDetailsModalProps> = ({
  product,
  allProducts = [],
  purchase,
  unlocked,
  isPending,
  storeEnabled,
  isAdmin,
  currentUserId,
  currentUserName,
  onClose,
  onBuy,
  onOpenCourse,
  onOpenPdf,
  onViewOrders,
  onOpenSamplePreview,
  onReviewsUpdated,
  onToast,
}) => {
  useBackHandler(true, onClose, 'store-product-details');

  const isCombo = product.type === 'combo_pass';
  const isCourse = product.type === 'animation_bundle';
  const totalLessons = getStoreProductTotalLessons(product);
  const curriculum = product.curriculum || [];
  const discountPct = getDiscountPercent(product.priceBdt, product.originalPriceBdt);
  const canExternalPreview = Boolean(
    product.previewUrl && isValidHttpsUrl(product.previewUrl),
  );
  const expired = Boolean(purchase && isPurchaseExpired(purchase));
  const remainingDays = unlocked && purchase ? getRemainingAccessDays(purchase) : null;
  const durationLabel =
    product.durationDays === 0
      ? 'আজীবন অ্যাক্সেস'
      : `${toBanglaDigits(product.durationDays ?? 365)} দিন মেয়াদ`;

  const comboIncludedItems = useMemo(
    () =>
      isCombo
        ? allProducts.filter(
            (p) => p.id !== product.id && p.type !== 'combo_pass' && p.status === 'published',
          )
        : [],
    [allProducts, isCombo, product.id],
  );

  // ---------- Verified Buyer Reviews State ----------
  const [reviews, setReviews] = useState<StoreReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const list = await fetchProductReviews(product.id);
      setReviews(list);
      if (currentUserId) {
        const mine = list.find((r) => r.uid === currentUserId);
        if (mine) {
          setRatingInput(mine.rating);
          setCommentInput(mine.comment);
        }
      }
      if (list.length > 0) {
        const sum = list.reduce((acc, r) => acc + r.rating, 0);
        onReviewsUpdated?.(product.id, {
          avg: Math.round((sum / list.length) * 10) / 10,
          count: list.length,
        });
      } else {
        onReviewsUpdated?.(product.id, null);
      }
    } catch {
      setReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  }, [currentUserId, onReviewsUpdated, product.id]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const myReview = useMemo(
    () => (currentUserId ? reviews.find((r) => r.uid === currentUserId) || null : null),
    [currentUserId, reviews],
  );

  const avgRating = useMemo(() => {
    if (!reviews.length) return 0;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / reviews.length) * 10) / 10;
  }, [reviews]);

  const canWriteReview = Boolean(
    currentUserId && (unlocked || isAdmin || product.priceBdt <= 0),
  );

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !canWriteReview) return;
    setSavingReview(true);
    try {
      await upsertProductReview({
        productId: product.id,
        authorName: currentUserName || 'প্রজ্ঞাচর্চা শিক্ষার্থী',
        rating: ratingInput,
        comment: commentInput,
      });
      onToast?.(myReview ? 'আপনার রিভিউ আপডেট হয়েছে' : 'ধন্যবাদ! আপনার রিভিউ যুক্ত হয়েছে');
      setReviewFormOpen(false);
      await loadReviews();
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'রিভিউ সংরক্ষণ করা যায়নি');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async (targetUid: string) => {
    setSavingReview(true);
    try {
      await deleteProductReview(product.id, targetUid);
      onToast?.('রিভিউ মুছে ফেলা হয়েছে');
      setCommentInput('');
      setRatingInput(5);
      setReviewFormOpen(false);
      await loadReviews();
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'রিভিউ মোছা যায়নি');
    } finally {
      setSavingReview(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[122] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      <div
        className="surface-card flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-line shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Cover Preview */}
        <div className="relative shrink-0">
          <ProductPosterCover product={product} compact />
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-black/55 text-white backdrop-blur-xs hover:bg-black/75 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg bg-black/55 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-xs">
              {isCombo ? (
                <>
                  <Crown className="h-3 w-3 text-[#f0d07a]" /> অল-ইন-ওয়ান কমবো পাস
                </>
              ) : isCourse ? (
                <>
                  <Film className="h-3 w-3 text-[#f0d07a]" /> কোর্স প্যাক
                </>
              ) : (
                <>
                  <FileText className="h-3 w-3 text-[#f0d07a]" /> PDF নোট
                </>
              )}
            </span>
            {unlocked ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep/90 px-2.5 py-1 text-[10.5px] font-bold text-[#f0d07a]">
                <Unlock className="h-3 w-3" />
                {product.priceBdt <= 0 ? 'ফ্রি' : 'আনলকড'}
              </span>
            ) : expired ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#b91c1c] px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                <Clock className="h-3 w-3" /> মেয়াদ শেষ
              </span>
            ) : discountPct > 0 ? (
              <span className="rounded-lg bg-[#b91c1c] px-2 py-0.5 text-[10.5px] font-extrabold text-white">
                -{toBanglaDigits(discountPct)}%
              </span>
            ) : product.featured ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#f0d07a] px-2 py-0.5 text-[10.5px] font-extrabold text-[#11221c]">
                <Sparkles className="h-3 w-3" /> জনপ্রিয়
              </span>
            ) : null}
          </div>
        </div>

        {/* Scrollable Details */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] font-bold text-emerald-brand">
                {product.topic}
                <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
                <span className="text-ink-soft tabular-nums font-semibold">
                  {isCombo
                    ? `${toBanglaDigits(comboIncludedItems.length)}টি প্যাক আনলক`
                    : isCourse
                      ? `${toBanglaDigits(totalLessons)}টি লেসন`
                      : product.pageCount > 0
                        ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
                        : 'PDF ফাইল'}
                  {!isCourse && !isCombo && product.fileSizeLabel ? ` · ${product.fileSizeLabel}` : ''}
                  {` · ${durationLabel}`}
                </span>
              </p>

              {reviews.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-brass-tint/70 border border-brass-line px-2 py-0.5 text-[11px] font-extrabold text-[#6b4d12] dark:text-[#f0d07a] tabular-nums">
                  <Star className="h-3 w-3 fill-current" />
                  {toBanglaDigits(avgRating)} ({toBanglaDigits(reviews.length)})
                </span>
              )}
            </div>

            <h3 className="mt-1 text-lg sm:text-xl font-extrabold text-ink leading-snug">
              {product.title}
            </h3>

            {unlocked && remainingDays !== null && purchase?.expiresAt && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-tint/60 px-2.5 py-1 text-[11px] font-bold text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                <Clock className="h-3.5 w-3.5" />
                বাকি {toBanglaDigits(remainingDays)} দিন ({purchase.expiresAt.toLocaleDateString('bn-BD')} পর্যন্ত)
              </p>
            )}
            {expired && !unlocked && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-bad-line bg-bad-bg px-2.5 py-1 text-[11px] font-bold text-bad">
                <Clock className="h-3.5 w-3.5" />
                পূর্বের অ্যাক্সেসের মেয়াদ শেষ হয়েছে — পুনরায় আনলক করুন
              </p>
            )}
            {product.description && (
              <p className="mt-2 text-[13px] leading-relaxed text-ink-muted whitespace-pre-wrap">
                {product.description}
              </p>
            )}
          </div>

          {/* Free 2-Page Sample Preview Callout */}
          {onOpenSamplePreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-brand/35 bg-emerald-tint/40 px-3.5 py-2.5 dark:bg-emerald-deep/25">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="h-4 w-4 shrink-0 text-emerald-brand" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-emerald-deep dark:text-[#f0d07a]">
                    কেনার আগে ফ্রি ২ পৃষ্ঠার প্রিভিউ পড়ুন
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    সূচিপত্র, কভার ও নমুনা প্রশ্ন-উত্তর দেখে সিদ্ধান্ত নিন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSamplePreview}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-deep px-3 py-1.5 text-[11.5px] font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                ফ্রি প্রিভিউ
              </button>
            </div>
          )}

          {/* Highlights */}
          {product.highlights.length > 0 && (
            <div className="rounded-2xl border border-line bg-canvas/45 p-3.5 space-y-2">
              <p className="text-xs font-extrabold text-ink">কী কী থাকছে</p>
              <ul className="space-y-1.5">
                {product.highlights.map((hl, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-ink-muted leading-snug">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Combo Pass Included Catalog */}
          {isCombo && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5 text-[#c3922e]" />
                  কমবো পাসে যেসব PDF ও কোর্স আনলক হবে ({toBanglaDigits(comboIncludedItems.length)}টি)
                </h4>
              </div>
              {comboIncludedItems.length > 0 ? (
                <div className="overflow-hidden rounded-2xl border border-line divide-y divide-line/80 bg-surface">
                  {comboIncludedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.type === 'animation_bundle' ? (
                          <Film className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#c3922e]" />
                        )}
                        <span className="font-bold text-ink truncate">{item.title}</span>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold text-ink-soft tabular-nums">
                        {unlocked ? 'আনলকড ✓' : formatBdt(item.priceBdt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-canvas/35 px-4 py-3 text-xs text-ink-soft">
                  স্টোরের সব বর্তমান ও ভবিষ্যৎ প্রিমিয়াম PDF নোট, HTML কোর্স এবং অ্যানিমেশন প্যাক একসাথে আনলক থাকবে।
                </div>
              )}
            </div>
          )}

          {/* Course Curriculum Preview */}
          {isCourse && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-ink">
                  কোর্স কারিকুলাম ({toBanglaDigits(Math.max(curriculum.length, totalLessons))}টি লেসন)
                </h4>
                {!unlocked && curriculum.length > 0 && (
                  <span className="text-[11px] font-semibold text-ink-soft inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" /> কিনলে সব আনলক
                  </span>
                )}
              </div>

              {curriculum.length > 0 ? (
                <div className="overflow-hidden rounded-2xl border border-line divide-y divide-line/80 bg-surface">
                  {curriculum.map((lesson, idx) => (
                    <button
                      key={lesson.id || idx}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && onOpenCourse(lesson.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        unlocked
                          ? 'hover:bg-canvas/70 cursor-pointer'
                          : 'cursor-default bg-canvas/20'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tabular-nums ${
                          unlocked
                            ? 'bg-emerald-tint text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]'
                            : 'bg-canvas text-ink-soft border border-line'
                        }`}
                      >
                        {unlocked ? (
                          <Play className="h-2.5 w-2.5 fill-current" />
                        ) : (
                          toBanglaDigits(idx + 1)
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-bold text-ink leading-snug truncate">
                          {lesson.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] text-ink-soft">
                        {lesson.duration && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {lesson.duration}
                          </span>
                        )}
                        {!unlocked && <Lock className="h-3.5 w-3.5 text-brass/80" />}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-canvas/35 px-4 py-4 text-center text-xs text-ink-soft">
                  {totalLessons > 0
                    ? `এই কোর্সে ${toBanglaDigits(totalLessons)}টি লেসন আছে। আনলক করলে সরাসরি অ্যাপের প্লেয়ারে দেখতে পাবেন।`
                    : 'এই কোর্সের লেসন তালিকা শীঘ্রই যুক্ত হবে।'}
                </div>
              )}
            </div>
          )}

          {/* External Preview Info */}
          {canExternalPreview && (
            <div className="rounded-2xl border border-line bg-canvas/45 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink-muted">অতিরিক্ত নমুনা লিংক</span>
              <a
                href={product.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-brand hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                বহিঃস্থ নমুনা দেখুন
              </a>
            </div>
          )}

          {/* Verified Buyer Reviews Section */}
          <div className="rounded-2xl border border-line bg-canvas/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-[#c3922e] dark:text-[#f0d07a] fill-current" />
                <h4 className="text-xs sm:text-sm font-extrabold text-ink">
                  ক্রেতাদের রেটিং ও রিভিউ
                </h4>
                {reviews.length > 0 && (
                  <span className="text-[11px] font-bold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                    ★ {toBanglaDigits(avgRating)} ({toBanglaDigits(reviews.length)})
                  </span>
                )}
              </div>

              {canWriteReview && !reviewFormOpen && (
                <button
                  type="button"
                  onClick={() => setReviewFormOpen(true)}
                  className="rounded-lg bg-emerald-deep px-2.5 py-1 text-[11px] font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer"
                >
                  {myReview ? 'রিভিউ সম্পাদনা' : '★ রিভিউ লিখুন'}
                </button>
              )}
            </div>

            {reviewFormOpen && canWriteReview && (
              <form
                onSubmit={(e) => void handleSaveReview(e)}
                className="rounded-xl border border-emerald-brand/35 bg-surface p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">আপনার রেটিং দিন:</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingInput(star)}
                        aria-label={`${star} স্টার`}
                        className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= ratingInput
                              ? 'text-[#d99b1e] dark:text-[#f0d07a] fill-current'
                              : 'text-line-strong'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="এই নোট বা কোর্সটি কেমন লেগেছে লিখুন (ঐচ্ছিক)..."
                  className="w-full rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs text-ink outline-none focus:border-emerald-brand"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {myReview ? (
                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={() => void handleDeleteReview(myReview.uid)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-bad hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" /> মুছুন
                    </button>
                  ) : (
                    <span className="text-[10.5px] text-emerald-brand font-semibold inline-flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3" /> ভেরিফাইড ক্রেতা ব্যাজ যুক্ত হবে
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={() => setReviewFormOpen(false)}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-bold text-ink-muted cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={savingReview}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep px-3 py-1 text-[11px] font-extrabold text-[#f0d07a] hover:brightness-110 cursor-pointer disabled:opacity-60"
                    >
                      {savingReview && <Loader2 className="h-3 w-3 animate-spin" />}
                      জমা দিন
                    </button>
                  </div>
                </div>
              </form>
            )}

            {reviewsLoading ? (
              <div className="flex items-center justify-center py-4 text-xs text-ink-soft gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-brand" />
                রিভিউ লোড হচ্ছে...
              </div>
            ) : reviews.length === 0 ? (
              <p className="text-[11.5px] text-ink-soft">
                এখনো কোনো রিভিউ দেওয়া হয়নি।{' '}
                {canWriteReview
                  ? 'আপনিই প্রথম রিভিউ দিন!'
                  : 'শুধু ভেরিফাইড ক্রেতারাই এখানে রেটিং ও রিভিউ দিতে পারেন।'}
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {reviews.map((rev) => (
                  <article
                    key={rev.uid}
                    className="rounded-xl border border-line/80 bg-surface p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-extrabold text-ink truncate">
                          {rev.authorName}
                        </span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-tint px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-deep dark:bg-emerald-deep/40 dark:text-[#f0d07a]">
                            <ShieldCheck className="h-2.5 w-2.5" /> ভেরিফাইড
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="flex items-center gap-0.5 text-[#d99b1e] dark:text-[#f0d07a]">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-3 w-3 ${i < rev.rating ? 'fill-current' : 'opacity-25'}`}
                            />
                          ))}
                        </span>
                        {isAdmin && rev.uid !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev.uid)}
                            className="ml-1 text-ink-soft hover:text-bad cursor-pointer"
                            aria-label="রিভিউ মুছুন"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="text-xs leading-relaxed text-ink-muted">{rev.comment}</p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 sm:px-5 shrink-0">
          <div>
            <p className="text-[10.5px] font-semibold text-ink-soft">মূল্য</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-extrabold text-emerald-deep dark:text-[#f0d07a] tabular-nums">
                {formatBdt(product.priceBdt)}
              </span>
              {product.originalPriceBdt > product.priceBdt && product.priceBdt > 0 && (
                <span className="text-xs text-ink-soft line-through tabular-nums">
                  {formatBdt(product.originalPriceBdt)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenSamplePreview && (
              <button
                type="button"
                onClick={onOpenSamplePreview}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink hover:border-emerald-brand/50 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 text-emerald-brand" />
                প্রিভিউ
              </button>
            )}
            {isCombo && unlocked ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-deep px-4 text-xs font-extrabold text-[#f0d07a] hover:brightness-110 transition-all cursor-pointer"
              >
                <Crown className="h-3.5 w-3.5" />
                সব আনলকড · দেখুন
              </button>
            ) : unlocked ? (
              <button
                type="button"
                onClick={() => (isCourse ? onOpenCourse() : onOpenPdf())}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-deep px-5 text-xs font-extrabold text-white hover:brightness-110 transition-all cursor-pointer"
              >
                {isCourse ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-[#f0d07a] fill-current" />
                    কোর্স চালু করুন
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 text-[#f0d07a]" />
                    PDF ডাউনলোড
                  </>
                )}
              </button>
            ) : isPending ? (
              <button
                type="button"
                onClick={onViewOrders}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-warn-line bg-warn-bg px-4 text-xs font-bold text-warn cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" />
                যাচাই চলছে
              </button>
            ) : (
              <button
                type="button"
                disabled={!storeEnabled && !isAdmin}
                onClick={onBuy}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-deep px-5 text-xs font-extrabold text-white hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5 text-[#f0d07a]" />
                {expired ? 'পুনরায় আনলক করুন' : 'এখনই নিন'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
