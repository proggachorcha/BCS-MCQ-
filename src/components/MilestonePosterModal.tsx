import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Share2, Star, X } from 'lucide-react';
import {
  renderMilestonePosterBlob,
  type MilestonePosterInput,
  type PosterTheme,
} from '../lib/milestonePosterCard';
import { toBanglaDigits } from '../lib/bangladesh';
import type { SocialSharePayload } from './SocialShareModal';

export interface MilestonePosterModalProps {
  open: boolean;
  data: Omit<MilestonePosterInput, 'theme'>;
  onClose: () => void;
  onShare: (payload: SocialSharePayload) => void;
  onToast?: (msg: string) => void;
}

export const MilestonePosterModal: React.FC<MilestonePosterModalProps> = ({
  open,
  data,
  onClose,
  onShare,
  onToast,
}) => {
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('emerald');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    blob: Blob;
    url: string;
    filename: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let createdUrl = '';
    setBusy(true);
    void renderMilestonePosterBlob({ ...data, theme: posterTheme })
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.url);
          return;
        }
        createdUrl = res.url;
        setPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return res;
        });
      })
      .catch(() => {
        if (active) onToast?.('মাইলস্টোন পোস্টার তৈরি করা যায়নি।');
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, posterTheme, data, onToast]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = () => {
    if (!preview) return;
    const a = document.createElement('a');
    a.href = preview.url;
    a.download = preview.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onToast?.('মাইলস্টোন পোস্টার ডাউনলোড হয়েছে!');
  };

  const handleOpenShare = () => {
    if (!preview) return;
    const shareUrl = URL.createObjectURL(preview.blob);
    onShare({
      title: 'প্রজ্ঞাচর্চা — বিসিএস প্রস্তুতি মাইলফলক',
      text: `প্রজ্ঞাচর্চায় আমার বিসিএস প্রস্তুতি স্কোর ${toBanglaDigits(data.readinessPct)}%, স্ট্রিক ${toBanglaDigits(data.streak)} দিন ও সঠিকতা ${toBanglaDigits(data.accuracy)}%!`,
      url: typeof window !== 'undefined' ? window.location.origin : '',
      imageBlob: preview.blob,
      imageFilename: preview.filename,
      imagePreviewUrl: shareUrl,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="রাজকীয় মাইলস্টোন পোস্টার"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-brass-line/50 bg-surface p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
              <Star className="h-4 w-4 text-brass fill-current" />
              <span>মাইলস্টোন পোস্টার কার্ড</span>
            </h3>
            <p className="text-[11.5px] text-ink-muted">
              সোশ্যাল মিডিয়ায় শেয়ার করার জন্য গোল্ড-এমেরাল্ড পোস্টার
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-canvas text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Poster Style Switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-canvas p-1">
          {(
            [
              { id: 'emerald', label: 'পান্না ও পিতল' },
              { id: 'midnight', label: 'রয়্যাল মিডনাইট' },
            ] as Array<{ id: PosterTheme; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPosterTheme(item.id)}
              className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                posterTheme === item.id
                  ? 'bg-emerald-deep text-white shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Live Poster Preview */}
        <div className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-canvas/80">
          {busy && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-surface/75 backdrop-blur-xs">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-brand" />
              <span className="text-xs font-semibold text-ink-muted">পোস্টার তৈরি হচ্ছে...</span>
            </div>
          )}
          {preview ? (
            <img
              src={preview.url}
              alt="বিসিএস প্রস্তুতি মাইলস্টোন পোস্টার"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!preview || busy}
            onClick={handleDownload}
            className="btn-secondary h-10 text-xs disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            ডাউনলোড PNG
          </button>
          <button
            type="button"
            disabled={!preview || busy}
            onClick={handleOpenShare}
            className="btn-primary h-10 text-xs disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            শেয়ার করুন
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
