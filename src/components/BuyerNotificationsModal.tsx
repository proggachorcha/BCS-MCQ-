import React, { useEffect } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  ShoppingBag,
  X,
  XCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bangladesh';
import { formatRelativeTime } from '../lib/parser';
import type { StoreOrder } from '../lib/storeApi';

export function getBuyerOrderNotifKey(order: StoreOrder): string {
  return `${order.id}:${order.status}:${order.accessRevoked ? 'rev' : 'ok'}`;
}

export function isBuyerOrderUpdated(order: StoreOrder): boolean {
  return order.status === 'approved' || order.status === 'rejected';
}

interface BuyerNotificationsModalProps {
  open: boolean;
  orders: StoreOrder[];
  seenKeys: string[];
  onClose: () => void;
  onMarkAllSeen: () => void;
  onOpenStoreOrders: (tab: 'orders' | 'owned') => void;
}

export const BuyerNotificationsModal: React.FC<BuyerNotificationsModalProps> = ({
  open,
  orders,
  seenKeys,
  onClose,
  onMarkAllSeen,
  onOpenStoreOrders,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const seenSet = new Set(seenKeys);
  const unseenCount = orders.filter(
    (o) => isBuyerOrderUpdated(o) && !seenSet.has(getBuyerOrderNotifKey(o)),
  ).length;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#071610]/55 backdrop-blur-[3px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="buyer-notif-title"
    >
      <div className="animate-modal-enter relative flex max-h-[85vh] w-full max-w-[460px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_24px_60px_-16px_rgba(7,22,16,0.42)]">
        <div className="hero-surface relative shrink-0 px-5 pt-4 pb-3.5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute right-4 top-3.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/85 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3 pr-8">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brass text-[#11221c]">
              <Bell className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="buyer-notif-title" className="text-base font-extrabold leading-snug">
                অর্ডার আপডেট
              </h2>
              <p className="text-[11.5px] text-white/78">
                আপনার ডিজিটাল স্টোর কেনাকাটার সর্বশেষ অবস্থা
              </p>
            </div>
          </div>
        </div>

        {unseenCount > 0 && (
          <div className="flex items-center justify-between border-b border-line bg-canvas/70 px-5 py-2 text-xs">
            <span className="font-semibold text-ink-muted tabular-nums">
              {toBanglaDigits(unseenCount)}টি নতুন আপডেট
            </span>
            <button
              type="button"
              onClick={onMarkAllSeen}
              className="inline-flex items-center gap-1 font-bold text-emerald-deep dark:text-[#f0d07a] hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              সব দেখা হয়েছে
            </button>
          </div>
        )}

        <div className="overflow-y-auto px-5 py-4">
          {orders.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <ShoppingBag className="mx-auto h-7 w-7 text-ink-soft" />
              <p className="text-xs font-bold text-ink">কোনো অর্ডার আপডেট নেই</p>
              <p className="text-[11px] text-ink-soft">
                কোনো প্যাক অর্ডার করলে তার অনুমোদন/বাতিলের খবর এখানে পাবেন।
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line/80">
              {orders.map((order) => {
                const isUnseen =
                  isBuyerOrderUpdated(order) && !seenSet.has(getBuyerOrderNotifKey(order));
                const isApproved = order.status === 'approved' && !order.accessRevoked;
                const isRevoked = order.status === 'approved' && Boolean(order.accessRevoked);
                const isRejected = order.status === 'rejected';
                const targetTab = isApproved ? 'owned' : 'orders';
                const timeMs =
                  order.reviewedAt?.getTime() ||
                  order.updatedAt?.getTime() ||
                  order.createdAt?.getTime() ||
                  Date.now();
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => onOpenStoreOrders(targetTab)}
                    className={`flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-canvas/50 rounded-xl px-2 -mx-2 cursor-pointer ${
                      isUnseen ? 'bg-emerald-tint/35 dark:bg-emerald-deep/20' : ''
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isApproved
                          ? 'bg-ok-bg text-ok'
                          : isRejected || isRevoked
                            ? 'bg-bad-bg text-bad'
                            : 'bg-warn-bg text-warn'
                      }`}
                    >
                      {isApproved ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : isRejected || isRevoked ? (
                        <XCircle className="h-4 w-4" />
                      ) : (
                        <Clock className="h-4 w-4" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold ${
                            isApproved
                              ? 'text-ok'
                              : isRejected || isRevoked
                                ? 'text-bad'
                                : 'text-warn'
                          }`}
                        >
                          {isRevoked
                            ? 'অ্যাক্সেস স্থগিত'
                            : isApproved
                              ? 'আনলক সম্পন্ন'
                              : isRejected
                                ? 'অর্ডার বাতিল'
                                : 'যাচাই চলছে'}
                        </span>
                        <span className="text-[10.5px] text-ink-soft shrink-0">
                          {formatRelativeTime(timeMs)}
                        </span>
                      </div>
                      <p className="text-[13px] font-bold text-ink line-clamp-1">
                        {order.productTitle}
                      </p>
                      <p className="text-[11px] text-ink-muted line-clamp-2">
                        {isApproved
                          ? order.couponCode
                            ? `কুপন ${order.couponCode} দিয়ে আনলক হয়েছে — এখনই ব্যবহার করুন।`
                            : 'পেমেন্ট অনুমোদিত হয়েছে — এখনই পড়তে বা ডাউনলোড করতে পারবেন।'
                          : isRejected
                            ? order.adminNote || 'পেমেন্ট তথ্য মিলেনি। স্টোরে বিস্তারিত দেখুন।'
                            : isRevoked
                              ? 'এই প্যাকের অ্যাক্সেস সাময়িকভাবে বন্ধ আছে।'
                              : `৳${toBanglaDigits(order.amountBdt)} · যাচাই সম্পন্ন হলেই জানানো হবে।`}
                      </p>
                    </div>
                    <ArrowRight className="mt-2 h-3.5 w-3.5 shrink-0 text-ink-soft" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-line bg-canvas/60 px-5 py-3 flex justify-end">
          <button
            type="button"
            onClick={() => onOpenStoreOrders('orders')}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-emerald-deep px-4 text-xs font-bold text-[#f0d07a] hover:brightness-110 cursor-pointer"
          >
            আমার অর্ডার দেখুন
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
