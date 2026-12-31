import React from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Film,
  Lock,
  Play,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { useBackHandler } from '../lib/backNavigation';
import {
  getDiscountPercent,
  getRemainingAccessDays,
  getStoreProductTotalLessons,
  isPurchaseExpired,
  isValidHttpsUrl,
  type StoreProduct,
  type UserPurchase,
} from '../lib/storeApi';
import { ProductPosterCover } from './DigitalStoreView';

interface StoreProductDetailsModalProps {
  product: StoreProduct;
  purchase?: UserPurchase | null;
  unlocked: boolean;
  isPending: boolean;
  storeEnabled: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onBuy: () => void;
  onOpenCourse: (lessonId?: string) => void;
  onOpenPdf: () => void;
  onDownloadAutoPdf?: () => void;
  autoPdfBusy?: boolean;
  onViewOrders: () => void;
}

function formatBdt(amount: number): string {
  if (amount <= 0) return 'ফ্রি';
  return `৳${toBanglaDigits(amount)}`;
}

export const StoreProductDetailsModal: React.FC<StoreProductDetailsModalProps> = ({
  product,
  purchase,
  unlocked,
  isPending,
  storeEnabled,
  isAdmin,
  onClose,
  onBuy,
  onOpenCourse,
  onOpenPdf,
  onDownloadAutoPdf,
  autoPdfBusy = false,
  onViewOrders,
}) => {
  useBackHandler(true, onClose, 'store-product-details');

  const isCourse = product.type === 'animation_bundle';
  const totalLessons = getStoreProductTotalLessons(product);
  const curriculum = product.curriculum || [];
  const discountPct = getDiscountPercent(product.priceBdt, product.originalPriceBdt);
  const canPreview = Boolean(product.previewUrl && isValidHttpsUrl(product.previewUrl));
  const expired = Boolean(purchase && isPurchaseExpired(purchase));
  const remainingDays = unlocked && purchase ? getRemainingAccessDays(purchase) : null;
  const durationLabel =
    product.durationDays === 0
      ? 'আজীবন অ্যাক্সেস'
      : `${toBanglaDigits(product.durationDays ?? 365)} দিন মেয়াদ`;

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
              {isCourse ? (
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
            <p className="text-[11.5px] font-bold text-emerald-brand">
              {product.topic}
              <span className="mx-1.5 text-ink-soft" aria-hidden="true">·</span>
              <span className="text-ink-soft tabular-nums font-semibold">
                {isCourse
                  ? `${toBanglaDigits(totalLessons)}টি লেসন`
                  : product.pageCount > 0
                    ? `${toBanglaDigits(product.pageCount)} পৃষ্ঠা`
                    : 'PDF ফাইল'}
                {!isCourse && product.fileSizeLabel ? ` · ${product.fileSizeLabel}` : ''}
                {` · ${durationLabel}`}
              </span>
            </p>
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

          {/* PDF Info Box */}
          {!isCourse && (
            <div className="rounded-2xl border border-line bg-canvas/45 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-ink-muted">
                <FileText className="h-4 w-4 text-emerald-brand" />
                <span>অ্যাপের ভেতর থেকেই সরাসরি পড়া ও ডাউনলোড করা যাবে</span>
              </div>
              {canPreview && (
                <a
                  href={product.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-emerald-brand hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" />
                  নমুনা দেখুন
                </a>
              )}
            </div>
          )}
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
            {canPreview && isCourse && (
              <a
                href={product.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 text-xs font-bold text-ink hover:border-emerald-brand/50"
              >
                <Eye className="h-3.5 w-3.5 text-emerald-brand" />
                নমুনা
              </a>
            )}
            {unlocked ? (
              <div className="flex items-center gap-2">
                {isCourse && onDownloadAutoPdf && (
                  <button
                    type="button"
                    disabled={autoPdfBusy}
                    onClick={onDownloadAutoPdf}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-brand/40 bg-emerald-tint/60 px-3.5 text-xs font-extrabold text-emerald-deep dark:bg-emerald-deep/35 dark:text-[#f0d07a] hover:brightness-95 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{autoPdfBusy ? 'তৈরি হচ্ছে...' : 'গাইড PDF'}</span>
                  </button>
                )}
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
              </div>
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
