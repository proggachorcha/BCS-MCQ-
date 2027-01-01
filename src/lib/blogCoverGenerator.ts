import type { CompressedImageResult } from './blogApi';

const MAX_DATA_URL_CHARS = 215000;
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 675;

interface CoverPalette {
  bgCenter: string;
  bgMid: string;
  bgEdge: string;
  accent: string;
  accentSoft: string;
  badgeText: string;
  motif: 'guide' | 'current' | 'math' | 'lang' | 'science' | 'notice' | 'general';
}

function getCategoryPalette(category: string): CoverPalette {
  const cat = String(category || '').trim();
  if (/সাম্প্রতিক|current/i.test(cat)) {
    return {
      bgCenter: '#0f5748',
      bgMid: '#07352c',
      bgEdge: '#041f1a',
      accent: '#f0d07a',
      accentSoft: 'rgba(240, 208, 122, 0.16)',
      badgeText: '#11221c',
      motif: 'current',
    };
  }
  if (/গণিত|math|মানসিক/i.test(cat)) {
    return {
      bgCenter: '#114d43',
      bgMid: '#082f2a',
      bgEdge: '#041b18',
      accent: '#e8c468',
      accentSoft: 'rgba(232, 196, 104, 0.15)',
      badgeText: '#11221c',
      motif: 'math',
    };
  }
  if (/ইংরেজি|বাংলা|grammar|ব্যাকরণ|সাহিত্য/i.test(cat)) {
    return {
      bgCenter: '#0d4e39',
      bgMid: '#073124',
      bgEdge: '#041d15',
      accent: '#f3d485',
      accentSoft: 'rgba(243, 212, 133, 0.16)',
      badgeText: '#11221c',
      motif: 'lang',
    };
  }
  if (/বিজ্ঞান|আইসিটি|কম্পিউটার|science|ict/i.test(cat)) {
    return {
      bgCenter: '#0c4f4a',
      bgMid: '#062f2f',
      bgEdge: '#031c1c',
      accent: '#f0d07a',
      accentSoft: 'rgba(240, 208, 122, 0.15)',
      badgeText: '#11221c',
      motif: 'science',
    };
  }
  if (/নোটিশ|পরীক্ষা|সার্কুলার|notice/i.test(cat)) {
    return {
      bgCenter: '#144c36',
      bgMid: '#092f21',
      bgEdge: '#041c13',
      accent: '#f5d478',
      accentSoft: 'rgba(245, 212, 120, 0.18)',
      badgeText: '#11221c',
      motif: 'notice',
    };
  }
  if (/গাইড|guide|বিসিএস/i.test(cat)) {
    return {
      bgCenter: '#0c523d',
      bgMid: '#073426',
      bgEdge: '#041e16',
      accent: '#f0d07a',
      accentSoft: 'rgba(240, 208, 122, 0.16)',
      badgeText: '#11221c',
      motif: 'guide',
    };
  }
  return {
    bgCenter: '#0c4f3d',
    bgMid: '#073226',
    bgEdge: '#041d16',
    accent: '#e8c468',
    accentSoft: 'rgba(232, 196, 104, 0.16)',
    badgeText: '#11221c',
    motif: 'general',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawOpenBookMotif(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Soft golden aura behind book
  const glow = ctx.createRadialGradient(0, -10, 10, 0, -10, 160);
  glow.addColorStop(0, 'rgba(240, 208, 122, 0.25)');
  glow.addColorStop(1, 'rgba(240, 208, 122, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -10, 160, 0, Math.PI * 2);
  ctx.fill();

  // Outer brass cover
  drawRoundedRect(ctx, -124, -68, 248, 152, 16);
  ctx.fillStyle = '#c89b3c';
  ctx.fill();

  // Spine divider shadow
  ctx.fillStyle = '#8b6920';
  ctx.fillRect(-10, -68, 20, 152);

  // Left cream page
  ctx.beginPath();
  ctx.moveTo(-6, -54);
  ctx.quadraticCurveTo(-58, -72, -108, -50);
  ctx.lineTo(-108, 66);
  ctx.quadraticCurveTo(-58, 46, -6, 66);
  ctx.closePath();
  ctx.fillStyle = '#fbf3d8';
  ctx.fill();

  // Right cream page
  ctx.beginPath();
  ctx.moveTo(6, -54);
  ctx.quadraticCurveTo(58, -72, 108, -50);
  ctx.lineTo(108, 66);
  ctx.quadraticCurveTo(58, 46, 6, 66);
  ctx.closePath();
  ctx.fillStyle = '#f5e8bf';
  ctx.fill();

  // Subtle horizontal text lines on both pages
  ctx.strokeStyle = 'rgba(12, 82, 61, 0.22)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const yy = -26 + i * 21;
    ctx.beginPath();
    ctx.moveTo(-88, yy);
    ctx.lineTo(-24, yy - 3);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(24, yy - 3);
    ctx.lineTo(88, yy);
    ctx.stroke();
  }

  // Sparkle stars above book
  drawStar(ctx, 0, -96, 15, 5, '#f4d984');
  drawStar(ctx, -78, -86, 8, 2.5, 'rgba(244, 217, 132, 0.78)');
  drawStar(ctx, 84, -84, 9, 3, 'rgba(244, 217, 132, 0.78)');

  ctx.restore();
}

function drawMotif(
  ctx: CanvasRenderingContext2D,
  motif: CoverPalette['motif'],
  cx: number,
  cy: number,
  accent: string,
) {
  ctx.save();
  if (motif === 'guide' || motif === 'general') {
    drawOpenBookMotif(ctx, cx, cy, 1.08);
    ctx.restore();
    return;
  }

  // Soft radial glow behind icon
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 150);
  glow.addColorStop(0, 'rgba(240, 208, 122, 0.22)');
  glow.addColorStop(1, 'rgba(240, 208, 122, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 150, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (motif === 'current') {
    // Stylized Globe
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240, 208, 122, 0.08)';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 96, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-96, 0);
    ctx.lineTo(96, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-82, -46);
    ctx.quadraticCurveTo(0, -28, 82, -46);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-82, 46);
    ctx.quadraticCurveTo(0, 28, 82, 46);
    ctx.stroke();

    drawStar(ctx, 88, -82, 14, 4.5, '#f5d984');
    drawStar(ctx, -92, 68, 9, 3, 'rgba(245, 217, 132, 0.75)');
  } else if (motif === 'math') {
    // Triangle + inscribed circle + math symbols
    drawRoundedRect(ctx, -112, -104, 224, 208, 28);
    ctx.fillStyle = 'rgba(240, 208, 122, 0.08)';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(74, 62);
    ctx.lineTo(-74, 62);
    ctx.closePath();
    ctx.strokeStyle = '#fbf3d8';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 20, 32, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.font = '700 34px "Georgia", serif';
    ctx.fillStyle = '#fbf3d8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('π', -80, -62);
    ctx.fillText('∑', 78, -62);
    ctx.fillText('√', -80, 74);
    ctx.fillText('%', 80, 74);
  } else if (motif === 'lang') {
    // Elegant open page with Bangla & English glyphs
    drawRoundedRect(ctx, -118, -86, 108, 172, 16);
    ctx.fillStyle = '#fbf3d8';
    ctx.fill();
    drawRoundedRect(ctx, 10, -86, 108, 172, 16);
    ctx.fillStyle = '#d5a94e';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#073426';
    ctx.font = '700 78px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    ctx.fillText('অ', -64, 4);

    ctx.fillStyle = '#073426';
    ctx.font = '800 76px "Georgia", serif';
    ctx.fillText('A', 64, 4);

    drawStar(ctx, 0, -108, 13, 4.5, '#f5d984');
  } else if (motif === 'science') {
    // Clean Atom Orbital Motif
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, 102, 36, 0, 0, Math.PI * 2);
      ctx.strokeStyle = angle === 0 ? '#fbf3d8' : accent;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#f5d984';
    ctx.fill();
    drawStar(ctx, 94, -76, 11, 3.5, '#f5d984');
  } else if (motif === 'notice') {
    // Notice Clipboard with gold checkmark
    drawRoundedRect(ctx, -84, -96, 168, 198, 22);
    ctx.fillStyle = '#fbf3d8';
    ctx.fill();

    drawRoundedRect(ctx, -40, -112, 80, 30, 10);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.strokeStyle = 'rgba(7, 52, 38, 0.25)';
    ctx.lineWidth = 7;
    for (let i = 0; i < 3; i++) {
      const yy = -34 + i * 36;
      ctx.beginPath();
      ctx.moveTo(-50, yy);
      ctx.lineTo(50, yy);
      ctx.stroke();
    }

    // Gold badge checkmark
    ctx.beginPath();
    ctx.arc(62, 68, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#073426';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(47, 68);
    ctx.lineTo(58, 79);
    ctx.lineTo(78, 56);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return ['প্রজ্ঞাচর্চা বিসিএস নোট'];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.length > 3 ? `${last.replace(/[.,;।]+$/, '')}…` : last;
        return lines;
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export async function generateBlogCoverImage(params: {
  title: string;
  category: string;
  subtitle?: string;
}): Promise<CompressedImageResult> {
  if (typeof document === 'undefined') {
    throw new Error('ব্রাউজারে কভার ছবি তৈরি করা যাবে।');
  }

  // Give loaded web fonts a brief chance to settle (never block longer than 300ms)
  if ('fonts' in document && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise((resolve) => window.setTimeout(resolve, 300)),
    ]);
  }

  const palette = getCategoryPalette(params.category);
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('কভার ছবি তৈরি করা সম্ভব হয়নি।');
  }

  // Rich emerald radial backdrop
  const bg = ctx.createRadialGradient(
    CANVAS_WIDTH * 0.72,
    CANVAS_HEIGHT * 0.45,
    40,
    CANVAS_WIDTH * 0.5,
    CANVAS_HEIGHT * 0.5,
    CANVAS_WIDTH * 0.78,
  );
  bg.addColorStop(0, palette.bgCenter);
  bg.addColorStop(0.58, palette.bgMid);
  bg.addColorStop(1, palette.bgEdge);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle architectural grid rings
  ctx.save();
  ctx.strokeStyle = 'rgba(240, 208, 122, 0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CANVAS_WIDTH * 0.78, CANVAS_HEIGHT * 0.5, 240, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CANVAS_WIDTH * 0.78, CANVAS_HEIGHT * 0.5, 340, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer brass inset frame
  drawRoundedRect(ctx, 28, 28, CANVAS_WIDTH - 56, CANVAS_HEIGHT - 56, 28);
  ctx.strokeStyle = 'rgba(240, 208, 122, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Right-hand themed editorial illustration motif
  drawMotif(ctx, palette.motif, 922, 340, palette.accent);

  // Left-side Category pill badge
  const categoryLabel = (params.category || 'বিসিএস গাইড').trim().slice(0, 32);
  ctx.font = '700 24px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  const badgeW = Math.min(380, Math.max(170, ctx.measureText(categoryLabel).width + 48));
  drawRoundedRect(ctx, 76, 86, badgeW, 50, 25);
  ctx.fillStyle = palette.accent;
  ctx.fill();
  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(categoryLabel, 100, 112);

  // Main Bengali Headline
  const rawTitle = String(params.title || 'প্রজ্ঞাচর্চা বিসিএস ব্লগ').trim();
  const textMaxW = 640;
  let fontSize = rawTitle.length > 65 ? 44 : rawTitle.length > 44 ? 50 : 58;
  ctx.font = `700 ${fontSize}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
  let lines = wrapLines(ctx, rawTitle, textMaxW, 4);
  if (lines.length === 4 && fontSize > 44) {
    fontSize = 44;
    ctx.font = `700 ${fontSize}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
    lines = wrapLines(ctx, rawTitle, textMaxW, 4);
  }

  const lineHeight = Math.round(fontSize * 1.3);
  const blockH = lines.length * lineHeight;
  const startY = Math.max(185, 315 - blockH / 2 + lineHeight / 2);

  ctx.fillStyle = '#fbf3d8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 76, startY + idx * lineHeight);
  });

  // Brass accent rule under headline
  const ruleY = Math.min(510, startY + (lines.length - 1) * lineHeight + fontSize * 0.85);
  drawRoundedRect(ctx, 76, ruleY, 128, 6, 3);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  // Optional crisp tagline / brand footer
  ctx.fillStyle = 'rgba(251, 243, 216, 0.78)';
  ctx.font = '600 23px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText(params.subtitle || 'প্রজ্ঞাচর্চা • বিসিএস প্রস্তুতি ও রিভিশন নোট', 76, 568);

  // Subtle top-right stars for polish
  drawStar(ctx, 1110, 92, 10, 3, 'rgba(240, 208, 122, 0.55)');
  drawStar(ctx, 1076, 118, 6, 2, 'rgba(240, 208, 122, 0.42)');

  const attempts: Array<{ mime: 'image/webp' | 'image/jpeg'; quality: number }> = [
    { mime: 'image/webp', quality: 0.86 },
    { mime: 'image/webp', quality: 0.76 },
    { mime: 'image/jpeg', quality: 0.82 },
    { mime: 'image/jpeg', quality: 0.72 },
    { mime: 'image/jpeg', quality: 0.6 },
  ];

  for (const { mime, quality } of attempts) {
    const dataUrl = canvas.toDataURL(mime, quality);
    if (
      !dataUrl.startsWith('data:image/webp;base64,') &&
      !dataUrl.startsWith('data:image/jpeg;base64,')
    ) {
      continue;
    }
    if (dataUrl.length <= MAX_DATA_URL_CHARS) {
      const approxBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
      const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
      return { dataUrl, sizeKb };
    }
  }

  throw new Error('কভার ছবিটি কম্প্রেস করা যায়নি।');
}
