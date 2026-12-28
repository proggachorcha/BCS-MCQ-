import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ShoppingBag, X } from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { getShopFrameMeta, type UserRewardsState } from '../lib/xpShop';
import { TitleBadge } from './FramedAvatar';
import { XpShopSection } from './XpShopSection';

interface XpShopModalProps {
  open: boolean;
  onClose: () => void;
  totalEarnedXp: number;
  rewardsState: UserRewardsState;
  displayName: string;
  uid?: string;
  avatarUrl?: string;
  onSaveRewards: (next: UserRewardsState) => Promise<void>;
  onToast?: (msg: string) => void;
}

export const XpShopModal: React.FC<XpShopModalProps> = ({
  open,
  onClose,
  totalEarnedXp,
  rewardsState,
  displayName,
  uid,
  avatarUrl,
  onSaveRewards,
  onToast,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const availableXp = Math.max(0, totalEarnedXp - rewardsState.spentXp);
  const activeFrame = getShopFrameMeta(rewardsState.equippedFrame);

  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex h-[100dvh] w-full max-w-full flex-col bg-canvas text-ink overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="XP রিওয়ার্ডস শপ"
    >
      {/* Full-Width Top Header */}
      <header className="hero-surface shrink-0 border-b border-white/15 px-3 py-2.5 sm:px-6 sm:py-3.5 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="প্রোফাইলে ফিরুন"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/12 border border-white/20 text-white hover:bg-white/22 transition cursor-pointer"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>
            <span className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/14 border border-white/20 text-[#f0d07a]">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  XP রিওয়ার্ডস শপ
                </h2>
                <TitleBadge titleId={rewardsState.equippedTitle} compact />
              </div>
              <p className="text-[11px] text-white/80 truncate tabular-nums">
                ব্যবহারযোগ্য: {toBanglaDigits(availableXp.toLocaleString('en-US'))} XP · সক্রিয় ফ্রেম: {activeFrame.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Full-Page Scrollable Shop Stage */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl pb-8">
          <XpShopSection
            totalEarnedXp={totalEarnedXp}
            rewardsState={rewardsState}
            displayName={displayName}
            uid={uid}
            avatarUrl={avatarUrl}
            onSaveRewards={onSaveRewards}
            onToast={onToast}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
};
