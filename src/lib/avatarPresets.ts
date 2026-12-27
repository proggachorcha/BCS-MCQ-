/**
 * Client-side profile picture compressor & avatar styling helpers.
 * Compresses user photos to crisp 160x160 WebP/JPEG data URLs (~8–18 KB)
 * so Firestore storage stays tiny while avatars look sharp on Leaderboard & Profile.
 */

export const MAX_AVATAR_DATA_URL_LEN = 52000;

export function isSafeAvatarUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('https://') && url.length <= 1000) return true;
  if (
    (url.startsWith('data:image/webp;base64,') || url.startsWith('data:image/jpeg;base64,')) &&
    url.length <= MAX_AVATAR_DATA_URL_LEN
  ) {
    return true;
  }
  return false;
}

export async function compressProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি ছবির ফাইল (JPG, PNG বা WebP) নির্বাচন করুন।');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ছবিটি ১২ MB-এর কম সাইজের হতে হবে।');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
    el.src = rawDataUrl;
  });

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ব্রাউজার ইমেজ প্রসেসিং সাপোর্ট করে না।');

  // Center-crop square
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - side) / 2);
  const sy = Math.max(0, (img.height - side) / 2);
  ctx.fillStyle = '#f7f2e3';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  const attempts: [string, number][] = [
    ['image/webp', 0.82],
    ['image/webp', 0.68],
    ['image/jpeg', 0.8],
    ['image/jpeg', 0.62],
  ];

  for (const [mime, quality] of attempts) {
    const out = canvas.toDataURL(mime, quality);
    if (
      (out.startsWith('data:image/webp;base64,') || out.startsWith('data:image/jpeg;base64,')) &&
      out.length <= MAX_AVATAR_DATA_URL_LEN
    ) {
      return out;
    }
  }

  // Last resort smaller canvas
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = 112;
  smallCanvas.height = 112;
  const sctx = smallCanvas.getContext('2d');
  if (!sctx) throw new Error('ছবিটি ছোট করা যায়নি।');
  sctx.drawImage(canvas, 0, 0, 112, 112);
  const fallback = smallCanvas.toDataURL('image/jpeg', 0.65);
  if (fallback.length <= MAX_AVATAR_DATA_URL_LEN) {
    return fallback;
  }
  throw new Error('ছবিটি আরও ছোট করে আবার চেষ্টা করুন।');
}

const AVATAR_PALETTES = [
  'bg-emerald-100 text-emerald-900',
  'bg-amber-100 text-amber-900',
  'bg-sky-100 text-sky-900',
  'bg-rose-100 text-rose-900',
  'bg-violet-100 text-violet-900',
  'bg-teal-100 text-teal-900',
];

export function getAvatarToneClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}
