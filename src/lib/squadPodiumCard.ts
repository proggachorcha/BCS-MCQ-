import {
  ensureAppFontsLoaded,
  formatDhakaDate,
  PUBLIC_SITE_URL,
  toBanglaDigits,
  triggerBlobDownload,
} from './bangladesh';
import { sanitizePublicDisplayName } from './gamification';
import { drawProggachorchaSeal } from './printAssets';
import type { SquadPlayer, SquadRoom } from './squadQuizApi';
import { getShopTitleMeta } from './xpShop';

export interface RenderedSquadPodiumCard {
  blob: Blob;
  previewUrl: string;
  filename: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export async function renderSquadPodiumCardAsset(
  room: SquadRoom,
  players: SquadPlayer[],
): Promise<RenderedSquadPodiumCard> {
  await ensureAppFontsLoaded(true);

  const sorted = [...players].sort(
    (a, b) => b.score - a.score || b.correctCount - a.correctCount,
  );
  const top3 = sorted.slice(0, 3);
  const rest = sorted.slice(3, 10);

  const SCALE = 2;
  const W = 1200;
  const H = 1200;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('পোডিয়াম কার্ড তৈরি করা যায়নি।');
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Ivory background + ambient glow
  ctx.fillStyle = '#fbf7ec';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 340, 740);
  glow.addColorStop(0, 'rgba(214, 173, 78, 0.16)');
  glow.addColorStop(0.55, 'rgba(6, 78, 59, 0.05)');
  glow.addColorStop(1, 'rgba(251, 247, 236, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer double border
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 30);
  ctx.stroke();

  ctx.strokeStyle = '#cfa242';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 34, 34, W - 68, H - 68, 22);
  ctx.stroke();

  const padX = 58;
  const contentW = W - padX * 2;

  // Header Banner
  const hdrY = 56;
  const hdrH = 192;
  const hdrGrad = ctx.createLinearGradient(padX, hdrY, padX + contentW, hdrY + hdrH);
  hdrGrad.addColorStop(0, '#043326');
  hdrGrad.addColorStop(0.55, '#075840');
  hdrGrad.addColorStop(1, '#043d2d');
  ctx.fillStyle = hdrGrad;
  drawRoundedRect(ctx, padX, hdrY, contentW, hdrH, 24);
  ctx.fill();

  ctx.strokeStyle = 'rgba(235, 198, 110, 0.4)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, padX + 10, hdrY + 10, contentW - 20, hdrH - 20, 18);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3d078';
  ctx.font = '700 15px "Cinzel", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PROGGACHORCHA  ·  SQUAD QUIZ PODIUM', padX + 32, hdrY + 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px "Noto Serif Bengali", "Hind Siliguri", sans-serif';
  ctx.fillText(fitText(ctx, room.label || 'স্কোয়াড কুইজ চ্যালেঞ্জ', contentW - 280), padX + 32, hdrY + 94);

  ctx.fillStyle = 'rgba(247, 232, 187, 0.94)';
  ctx.font = '600 19px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText(
    `${room.subjectCat}  •  ${toBanglaDigits(room.questionCount)}টি প্রশ্ন  •  ${toBanglaDigits(sorted.length)} জন খেলোয়াড়`,
    padX + 32,
    hdrY + 144,
  );

  // Room Code Badge on Right of Header
  const codeBoxW = 190;
  const codeBoxH = 114;
  const codeBoxX = padX + contentW - codeBoxW - 28;
  const codeBoxY = hdrY + (hdrH - codeBoxH) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  drawRoundedRect(ctx, codeBoxX, codeBoxY, codeBoxW, codeBoxH, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(243, 208, 120, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3d078';
  ctx.font = '700 13px "Hind Siliguri", sans-serif';
  ctx.fillText('রুম কোড', codeBoxX + codeBoxW / 2, codeBoxY + 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "IBM Plex Mono", "Plus Jakarta Sans", monospace';
  ctx.fillText(room.code, codeBoxX + codeBoxW / 2, codeBoxY + 74);

  // Podium Stage (Top 3)
  const stageY = hdrY + hdrH + 26;
  const stageH = 420;
  ctx.fillStyle = '#f2faef';
  drawRoundedRect(ctx, padX, stageY, contentW, stageH, 26);
  ctx.fill();
  ctx.strokeStyle = '#c5e2cf';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Order for visual podium: 2nd (left), 1st (center), 3rd (right)
  const slots: Array<{ player?: SquadPlayer; rank: 1 | 2 | 3; x: number; pillarH: number }> = [
    { player: top3[1], rank: 2, x: padX + 46, pillarH: 175 },
    { player: top3[0], rank: 1, x: padX + 382, pillarH: 235 },
    { player: top3[2], rank: 3, x: padX + 718, pillarH: 145 },
  ];
  const pillarW = 320;
  const baseLineY = stageY + stageH - 26;

  slots.forEach(({ player, rank, x, pillarH }) => {
    if (!player) return;
    const cx = x + pillarW / 2;
    const pillarY = baseLineY - pillarH;

    const palette =
      rank === 1
        ? {
            gradTop: '#f8d264',
            gradBot: '#c68a14',
            border: '#b57b0c',
            circle: '#fff6d1',
            text: '#452b00',
            medal: '১ম স্থান',
          }
        : rank === 2
          ? {
              gradTop: '#dce6f1',
              gradBot: '#8fa5bd',
              border: '#6d849e',
              circle: '#f4f8fc',
              text: '#1e2e40',
              medal: '২য় স্থান',
            }
          : {
              gradTop: '#efc095',
              gradBot: '#b86a2f',
              border: '#934f1c',
              circle: '#fdf2e8',
              text: '#3d1e07',
              medal: '৩য় স্থান',
            };

    // Winner Name + Title + Avatar Circle above pillar
    const safeName = sanitizePublicDisplayName(player.displayName, 'শিক্ষার্থী');
    const titleMeta = getShopTitleMeta(player.equippedTitle);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#064e3b';
    ctx.font = '800 24px "Noto Serif Bengali", "Hind Siliguri", sans-serif';
    ctx.fillText(fitText(ctx, safeName, pillarW - 16), cx, pillarY - 68);

    if (titleMeta) {
      ctx.fillStyle = '#925e0e';
      ctx.font = '700 15px "Hind Siliguri", sans-serif';
      ctx.fillText(`✦ ${titleMeta.label}`, cx, pillarY - 40);
    } else if (player.username) {
      ctx.fillStyle = '#05694b';
      ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`@${player.username}`, cx, pillarY - 40);
    }

    // Pillar Block
    const pGrad = ctx.createLinearGradient(x, pillarY, x, baseLineY);
    pGrad.addColorStop(0, palette.gradTop);
    pGrad.addColorStop(1, palette.gradBot);
    ctx.fillStyle = pGrad;
    drawRoundedRect(ctx, x, pillarY, pillarW, pillarH, 20);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = palette.text;
    ctx.font = '800 28px "Noto Sans Bengali", sans-serif';
    ctx.fillText(palette.medal, cx, pillarY + 38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
    ctx.fillText(`${toBanglaDigits(player.score)} পয়েন্ট`, cx, pillarY + 86);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 17px "Hind Siliguri", sans-serif';
    ctx.fillText(
      `সঠিক: ${toBanglaDigits(player.correctCount)}/${toBanglaDigits(room.questionCount)}`,
      cx,
      pillarY + 124,
    );
  });

  // Runner-ups list (Ranks 4..10)
  const listY = stageY + stageH + 22;
  const listH = 340;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, padX, listY, contentW, listH, 22);
  ctx.fill();
  ctx.strokeStyle = '#e4dac2';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#064e3b';
  ctx.font = '700 20px "Noto Serif Bengali", "Hind Siliguri", sans-serif';
  ctx.fillText('স্কোয়াড ফলাফল ও অবস্থান', padX + 28, listY + 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6b7280';
  ctx.font = '600 15px "Hind Siliguri", sans-serif';
  ctx.fillText(formatDhakaDate(Date.now()), padX + contentW - 28, listY + 36);

  if (rest.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 19px "Hind Siliguri", sans-serif';
    ctx.fillText(
      'বন্ধুদের সাথে রুম কোড শেয়ার করে পরবর্তী স্কোয়াড কুইজ চ্যালেঞ্জ খেলুন!',
      W / 2,
      listY + listH / 2 + 12,
    );
  } else {
    const cols = rest.length > 4 ? 2 : 1;
    const colW = cols === 2 ? (contentW - 80) / 2 : contentW - 56;
    rest.forEach((p, idx) => {
      const rank = idx + 4;
      const col = cols === 2 ? Math.floor(idx / 4) : 0;
      const row = cols === 2 ? idx % 4 : idx;
      const rx = padX + 28 + col * (colW + 24);
      const ry = listY + 72 + row * 60;

      ctx.fillStyle = '#f8f5ec';
      drawRoundedRect(ctx, rx, ry, colW, 50, 12);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#064e3b';
      ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`#${toBanglaDigits(rank)}`, rx + 16, ry + 26);

      ctx.fillStyle = '#1f2937';
      ctx.font = '700 18px "Hind Siliguri", sans-serif';
      ctx.fillText(
        fitText(ctx, sanitizePublicDisplayName(p.displayName, 'শিক্ষার্থী'), colW - 190),
        rx + 60,
        ry + 26,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#925e0e';
      ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
      ctx.fillText(`${toBanglaDigits(p.score)} পয়েন্ট`, rx + colW - 16, ry + 26);
    });
  }

  // Footer with Official Seal & Credit ("Nafi")
  const footerTop = H - 134;
  ctx.strokeStyle = '#dfd4ba';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerTop);
  ctx.lineTo(W - padX, footerTop);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#064e3b';
  ctx.font = '700 19px "Noto Serif Bengali", "Hind Siliguri", sans-serif';
  ctx.fillText('প্রজ্ঞাচর্চা · লাইভ স্কোয়াড কুইজ রুম', padX, footerTop + 30);

  ctx.fillStyle = '#6b7280';
  ctx.font = '600 14px "IBM Plex Mono", "Plus Jakarta Sans", monospace';
  ctx.fillText(PUBLIC_SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), padX, footerTop + 56);

  drawProggachorchaSeal(ctx, W - padX - 285, footerTop + 42, 34, '#064e3b');

  const sigX = W - padX - 110;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = '400 44px "Great Vibes", "Brush Script MT", cursive';
  ctx.fillText('Nafi', sigX, footerTop + 26);

  ctx.strokeStyle = '#cfa242';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sigX - 96, footerTop + 44);
  ctx.lineTo(sigX + 96, footerTop + 44);
  ctx.stroke();

  ctx.fillStyle = '#064e3b';
  ctx.font = '700 13.5px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
  ctx.fillText('প্রধান সমন্বয়ক · প্রজ্ঞাচর্চা', sigX, footerTop + 62);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('পোডিয়াম PNG তৈরি করা যায়নি।'));
      },
      'image/png',
      1,
    );
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `Proggachorcha-Squad-${room.code}-${stamp}.png`;
  const previewUrl = URL.createObjectURL(blob);
  return { blob, previewUrl, filename };
}

export function downloadSquadPodiumCardBlob(blob: Blob, filename: string): void {
  triggerBlobDownload(blob, filename);
}
