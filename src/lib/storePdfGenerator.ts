import { jsPDF } from 'jspdf';
import type { Question } from '../types';
import { OPTION_LETTERS } from './constants';
import { ensureAppFontsLoaded, toBanglaDigits, triggerBlobDownload } from './bangladesh';
import type { StoreEbookPayload, StoreProduct } from './storeApi';

export type StorePdfTheme = 'cream' | 'emerald' | 'classic';

export interface GeneratedStorePdfResult {
  file: File;
  pageCount: number;
  sizeBytes: number;
}

export interface BankGuidePdfInput {
  bookTitle: string;
  subtitle?: string;
  topic?: string;
  authorLabel?: string;
  sections: { name: string; items: Question[] }[];
  answerMode: 'inline' | 'appendix' | 'questions_only';
  includeExplanations: boolean;
  theme?: StorePdfTheme;
  onProgress?: (page: number, statusText: string) => void;
  signal?: AbortSignal;
}

export interface StudyEbookPdfInput {
  ebook: StoreEbookPayload;
  authorLabel?: string;
  theme?: StorePdfTheme;
  includeMcqs?: boolean;
  answerMode?: 'inline' | 'appendix';
  onProgress?: (page: number, statusText: string) => void;
  signal?: AbortSignal;
}

interface Palette {
  paper: string;
  paperInner: string;
  ink: string;
  muted: string;
  accent: string;
  brass: string;
  brassTint: string;
  border: string;
  watermark: string;
  coverBgTop: string;
  coverBgBottom: string;
  coverTitle: string;
  coverSub: string;
  coverBadgeBg: string;
  coverBadgeText: string;
}

function getPalette(theme: StorePdfTheme = 'cream'): Palette {
  if (theme === 'emerald') {
    return {
      paper: '#fafcf9',
      paperInner: '#eef7f1',
      ink: '#12221b',
      muted: '#42594e',
      accent: '#064e3b',
      brass: '#9c7118',
      brassTint: '#fdf6df',
      border: '#bad4c5',
      watermark: 'rgba(6, 78, 59, 0.045)',
      coverBgTop: '#064e3b',
      coverBgBottom: '#03291f',
      coverTitle: '#ffffff',
      coverSub: '#d9eee2',
      coverBadgeBg: '#f0d07a',
      coverBadgeText: '#0b2d22',
    };
  }
  if (theme === 'classic') {
    return {
      paper: '#ffffff',
      paperInner: '#f5f6f4',
      ink: '#111827',
      muted: '#4b5563',
      accent: '#0f4c3a',
      brass: '#854d0e',
      brassTint: '#fef9e7',
      border: '#d1d5db',
      watermark: 'rgba(17, 24, 39, 0.04)',
      coverBgTop: '#ffffff',
      coverBgBottom: '#f4f6f4',
      coverTitle: '#0f4c3a',
      coverSub: '#374151',
      coverBadgeBg: '#0f4c3a',
      coverBadgeText: '#ffffff',
    };
  }
  return {
    paper: '#f8f3e4',
    paperInner: '#efe7cf',
    ink: '#1c1917',
    muted: '#57534e',
    accent: '#0b4634',
    brass: '#785312',
    brassTint: '#fcf6e1',
    border: '#cfc3a4',
    watermark: 'rgba(11, 70, 52, 0.048)',
    coverBgTop: '#f8f3e4',
    coverBgBottom: '#efe6cd',
    coverTitle: '#0b4634',
    coverSub: '#44403c',
    coverBadgeBg: '#0b4634',
    coverBadgeText: '#f7e4a8',
  };
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function sanitizePdfText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
    .replace(/\$([^$]+?)\$/g, '$1')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1/$2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\approx/g, '≈')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\degree|\^\\circ/g, '°')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const paragraphs = clean.split('\n');
  const allLines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(' ').filter(Boolean);
    if (words.length === 0) {
      allLines.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        if (line) allLines.push(line);
        if (ctx.measureText(w).width > maxWidth) {
          let chunk = '';
          for (const ch of w) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              allLines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        } else {
          line = w;
        }
      }
    }
    if (line) allLines.push(line);
  }
  return allLines;
}

function makeSafePdfFileName(title: string, fallbackPrefix = 'proggachorcha-note'): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const stamp = Date.now().toString(36).slice(-4);
  return `${ascii || fallbackPrefix}-${stamp}.pdf`;
}

function paintPagePaper(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: Palette,
): void {
  ctx.save();
  ctx.fillStyle = pal.paper;
  ctx.fillRect(0, 0, W, H);

  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = pal.watermark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 84px "Noto Serif Bengali", "Noto Sans Bengali", serif';
  ctx.fillText('প্রজ্ঞাচর্চা · ডিজিটাল স্টোর', 0, -240);
  ctx.fillText('প্রজ্ঞাচর্চা · ডিজিটাল স্টোর', 0, 260);
  ctx.restore();
}

function drawRunningHeaderFooter(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  marginX: number,
  bookTitle: string,
  topicLabel: string,
  pageNum: number,
  pal: Palette,
  showCenterRule: boolean,
): void {
  ctx.save();
  ctx.fillStyle = pal.muted;
  ctx.font = '700 18px "Noto Sans Bengali", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const shortTitle = bookTitle.length > 48 ? `${bookTitle.slice(0, 48)}…` : bookTitle;
  ctx.fillText(`প্রজ্ঞাচর্চা · ${shortTitle}`, marginX, 74);

  ctx.textAlign = 'right';
  ctx.fillText(topicLabel || 'ডিজিটাল স্টোর সংস্করণ', W - marginX, 74);

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(marginX, 90);
  ctx.lineTo(W - marginX, 90);
  ctx.stroke();

  if (showCenterRule) {
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(W / 2, 114);
    ctx.lineTo(W / 2, H - 110);
    ctx.stroke();
  }

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(marginX, H - 96);
  ctx.lineTo(W - marginX, H - 96);
  ctx.stroke();

  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'center';
  ctx.font = '700 19px "Noto Sans Bengali", sans-serif';
  ctx.fillText(`পৃষ্ঠা ${toBanglaDigits(pageNum)}`, W / 2, H - 58);

  ctx.fillStyle = pal.muted;
  ctx.textAlign = 'left';
  ctx.font = '500 16px "Noto Sans Bengali", sans-serif';
  ctx.fillText('সংগ্রহ: প্রজ্ঞাচর্চা ডিজিটাল স্টোর', marginX, H - 58);
  ctx.restore();
}

function renderStoreCoverDataUrl(opts: {
  W: number;
  H: number;
  title: string;
  subtitle: string;
  topic: string;
  statsLine: string;
  footerLine: string;
  theme: StorePdfTheme;
}): string {
  const pal = getPalette(opts.theme);
  const canvas = document.createElement('canvas');
  // 1.5x on 1654x2339 gives crisp 300 DPI A4 cover
  const scale = 1.5;
  canvas.width = Math.round(opts.W * scale);
  canvas.height = Math.round(opts.H * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const grad = ctx.createLinearGradient(0, 0, 0, opts.H);
  grad.addColorStop(0, pal.coverBgTop);
  grad.addColorStop(1, pal.coverBgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, opts.W, opts.H);

  // Ornamental border frames
  ctx.strokeStyle = opts.theme === 'emerald' ? 'rgba(240, 208, 122, 0.55)' : pal.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 72, opts.W - 144, opts.H - 144);
  ctx.strokeStyle = opts.theme === 'emerald' ? 'rgba(240, 208, 122, 0.28)' : pal.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 92, opts.W - 184, opts.H - 184);

  // Top Header Strip
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = opts.theme === 'emerald' ? '#f0d07a' : pal.brass;
  ctx.font = '700 26px "Noto Serif Bengali", "Noto Sans Bengali", serif';
  ctx.fillText('প্রজ্ঞাচর্চা · বিসিএস ও সরকারি চাকরি প্রস্তুতি', opts.W / 2, 210);

  // Topic Badge Pill
  const badgeText = opts.topic || 'প্রিমিয়াম স্টোর সংস্করণ';
  ctx.font = '700 24px "Noto Sans Bengali", sans-serif';
  const badgeW = Math.min(opts.W - 360, Math.max(320, ctx.measureText(badgeText).width + 110));
  const badgeX = (opts.W - badgeW) / 2;
  ctx.fillStyle = pal.coverBadgeBg;
  ctx.beginPath();
  ctx.roundRect(badgeX, 275, badgeW, 64, 32);
  ctx.fill();
  ctx.fillStyle = pal.coverBadgeText;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, opts.W / 2, 307);

  // Main Book Title
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = pal.coverTitle;
  ctx.font = '800 66px "Noto Serif Bengali", "Noto Sans Bengali", serif';
  const titleLines = wrapTextLines(ctx, opts.title, opts.W - 280).slice(0, 4);
  let y = 520;
  for (const ln of titleLines) {
    ctx.fillText(ln, opts.W / 2, y);
    y += 92;
  }

  // Ornamental Divider
  ctx.strokeStyle = opts.theme === 'emerald' ? '#f0d07a' : pal.brass;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(opts.W / 2 - 140, y + 18);
  ctx.lineTo(opts.W / 2 + 140, y + 18);
  ctx.stroke();

  // Subtitle
  if (opts.subtitle) {
    ctx.fillStyle = pal.coverSub;
    ctx.font = '600 30px "Noto Sans Bengali", sans-serif';
    const subLines = wrapTextLines(ctx, opts.subtitle, opts.W - 320).slice(0, 3);
    let sy = y + 86;
    for (const ln of subLines) {
      ctx.fillText(ln, opts.W / 2, sy);
      sy += 44;
    }
  }

  // Summary Info Card near bottom
  const boxW = opts.W - 340;
  const boxX = 170;
  const boxY = opts.H - 540;
  ctx.fillStyle = opts.theme === 'emerald' ? 'rgba(255,255,255,0.08)' : pal.paperInner;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, 210, 24);
  ctx.fill();
  ctx.strokeStyle = opts.theme === 'emerald' ? 'rgba(240, 208, 122, 0.45)' : pal.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = pal.coverTitle;
  ctx.font = '700 30px "Noto Sans Bengali", sans-serif';
  ctx.fillText(opts.statsLine, opts.W / 2, boxY + 86);

  ctx.fillStyle = pal.coverSub;
  ctx.font = '500 22px "Noto Sans Bengali", sans-serif';
  ctx.fillText(opts.footerLine, opts.W / 2, boxY + 146);

  // Footer Edition Mark
  const yearBn = toBanglaDigits(new Date().getFullYear());
  ctx.fillStyle = opts.theme === 'emerald' ? '#f0d07a' : pal.brass;
  ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
  ctx.fillText(`ডিজিটাল স্টোর বিশেষ প্রকাশনা · ${yearBn}`, opts.W / 2, opts.H - 145);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  letter: string,
  filled: boolean,
  accentColor: string,
  inkColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (filled) {
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
  } else {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 1.65;
    ctx.stroke();
    ctx.fillStyle = inkColor;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(r * 1.18)}px "Noto Sans Bengali", sans-serif`;
  ctx.fillText(letter, cx, cy + 1);
  ctx.restore();
}

/**
 * Generates an A4 Store-ready Question Bank Suggestion/Guide Book PDF File.
 */
export async function buildStoreBankGuidePdfFile(
  opts: BankGuidePdfInput,
): Promise<GeneratedStorePdfResult> {
  const {
    bookTitle,
    subtitle = 'বিষয়ভিত্তিক নির্বাচিত প্রশ্ন, সঠিক উত্তর ও ব্যাখ্যা সংকলন',
    topic = 'বিসিএস প্রস্তুতি',
    authorLabel = 'সম্পাদনা: প্রজ্ঞাচর্চা ডিজিটাল স্টোর',
    sections,
    answerMode,
    includeExplanations,
    theme = 'cream',
    onProgress,
    signal,
  } = opts;

  const totalCount = sections.reduce((sum, s) => sum + s.items.length, 0);
  if (totalCount === 0) {
    throw new Error('PDF তৈরির জন্য অন্তত ১টি প্রশ্ন নির্বাচন করুন।');
  }

  await ensureAppFontsLoaded(true);
  if (signal?.aborted) throw new Error('cancelled');

  const pal = getPalette(theme);
  const W = 1654;
  const H = 2339;
  const marginX = 94;
  const colGap = 58;
  const colW = (W - marginX * 2 - colGap) / 2;
  const topY = 128;
  const bottomLimit = H - 122;

  onProgress?.(1, 'বইয়ের প্রচ্ছদ তৈরি হচ্ছে...');
  await yieldToUi();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const modeSummary =
    answerMode === 'inline'
      ? 'প্রশ্নের নিচেই উত্তর ও সমাধান'
      : answerMode === 'appendix'
        ? 'শেষে উত্তরমালা পরিশিষ্টসহ'
        : 'স্ব-মূল্যায়ন প্রশ্নপত্র সংস্করণ';

  const coverUrl = renderStoreCoverDataUrl({
    W,
    H,
    title: bookTitle,
    subtitle,
    topic,
    statsLine: `মোট ${toBanglaDigits(totalCount)}টি বাছাইকৃত প্রশ্ন · ${modeSummary}`,
    footerLine: authorLabel,
    theme,
  });
  doc.addImage(coverUrl, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

  // Adaptive crisp DPI & JPEG quality keeps text sharp when zoomed while staying well under upload limits
  const scale =
    totalCount > 350 ? 1.15 : totalCount > 250 ? 1.25 : totalCount > 150 ? 1.35 : 1.45;
  const pageJpegQuality =
    totalCount > 350 ? 0.72 : totalCount > 250 ? 0.76 : totalCount > 150 ? 0.8 : 0.84;

  const pageCanvas = document.createElement('canvas');
  pageCanvas.width = Math.round(W * scale);
  pageCanvas.height = Math.round(H * scale);
  const ctx = pageCanvas.getContext('2d')!;
  ctx.scale(scale, scale);

  let pageNum = 1;
  let col = 0;
  let x = marginX;
  let y = topY;

  const startNewPage = (showRule: boolean) => {
    pageNum += 1;
    paintPagePaper(ctx, W, H, pal);
    drawRunningHeaderFooter(ctx, W, H, marginX, bookTitle, topic, pageNum, pal, showRule);
    col = 0;
    x = marginX;
    y = topY;
  };

  const commitCurrentPage = async (label: string) => {
    const jpeg = pageCanvas.toDataURL('image/jpeg', pageJpegQuality);
    doc.addPage('a4', 'portrait');
    doc.addImage(jpeg, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    onProgress?.(pageNum, label);
    await yieldToUi();
    if (signal?.aborted) throw new Error('cancelled');
  };

  const advance = async (neededH: number, showRule: boolean, label: string) => {
    if (y + neededH <= bottomLimit) return;
    if (col === 0) {
      col = 1;
      x = marginX + colW + colGap;
      y = topY;
    } else {
      await commitCurrentPage(label);
      startNewPage(showRule);
    }
  };

  startNewPage(true);

  const inlineAnswers = answerMode === 'inline';

  for (let secIdx = 0; secIdx < sections.length; secIdx++) {
    const sec = sections[secIdx];
    if (sec.items.length === 0) continue;

    await advance(95, true, `অধ্যায় ${toBanglaDigits(secIdx + 1)} · পৃষ্ঠা ${toBanglaDigits(pageNum)}`);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = pal.brass;
    ctx.font = '700 20px "Noto Sans Bengali", sans-serif';
    ctx.fillText(`অধ্যায় ${toBanglaDigits(secIdx + 1)}`, x, y + 22);

    ctx.fillStyle = pal.ink;
    ctx.font = '700 28px "Noto Sans Bengali", sans-serif';
    const secTitleLines = wrapTextLines(ctx, sec.name, colW - 20).slice(0, 2);
    let ty = y + 54;
    for (const ln of secTitleLines) {
      ctx.fillText(ln, x, ty);
      ty += 34;
    }

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, ty - 18);
    ctx.lineTo(x + colW, ty - 18);
    ctx.stroke();

    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.font = '600 18px "Noto Sans Bengali", sans-serif';
    ctx.fillText(`${toBanglaDigits(sec.items.length)}টি প্রশ্ন`, x + colW, y + 22);
    ctx.restore();

    y = ty + 10;

    for (let idx = 0; idx < sec.items.length; idx++) {
      if (idx > 0 && idx % 18 === 0) {
        onProgress?.(pageNum, `পৃষ্ঠা ${toBanglaDigits(pageNum)} সাজানো হচ্ছে...`);
        await yieldToUi();
        if (signal?.aborted) throw new Error('cancelled');
      }

      const item = sec.items[idx];
      ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
      const qLines = wrapTextLines(ctx, `${toBanglaDigits(idx + 1)}. ${item.q}`, colW);

      const cleanOpts = item.opts.slice(0, 4).map((o) => sanitizePdfText(o));
      const useTwoColOpts = cleanOpts.every((o) => o.length <= 16);

      ctx.font = '500 20px "Noto Sans Bengali", sans-serif';
      let optBlockH = 0;
      const optWrapped: string[][] = [];
      if (useTwoColOpts) {
        const subW = (colW - 58) / 2;
        for (let oi = 0; oi < cleanOpts.length; oi += 2) {
          const leftL = wrapTextLines(ctx, cleanOpts[oi], subW);
          const rightL = cleanOpts[oi + 1] ? wrapTextLines(ctx, cleanOpts[oi + 1], subW) : [];
          optWrapped.push(leftL, rightL);
          optBlockH += Math.max(leftL.length, rightL.length) * 28 + 2;
        }
      } else {
        cleanOpts.forEach((opt) => {
          const ls = wrapTextLines(ctx, opt, colW - 54);
          optWrapped.push(ls);
          optBlockH += ls.length * 28 + 2;
        });
      }

      const inlineAnsH = inlineAnswers ? 28 : 0;
      let expLines: string[] = [];
      if (inlineAnswers && includeExplanations && item.exp) {
        ctx.font = '500 18px "Noto Sans Bengali", sans-serif';
        expLines = wrapTextLines(ctx, item.exp, colW - 44);
      }

      const expBoxH = expLines.length > 0 ? expLines.length * 24 + 36 : 0;
      const blockH = qLines.length * 30 + optBlockH + inlineAnsH + expBoxH + 22;

      await advance(blockH, true, `পৃষ্ঠা ${toBanglaDigits(pageNum)} সাজানো হচ্ছে...`);

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = pal.ink;
      ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
      for (const ln of qLines) {
        ctx.fillText(ln, x, y + 22);
        y += 30;
      }
      y += 4;

      const badgeR = 11.5;
      if (useTwoColOpts) {
        const subW = (colW - 58) / 2;
        const col2Offset = 28 + subW + 24;
        for (let oi = 0; oi < cleanOpts.length; oi += 2) {
          const leftLines = optWrapped[oi] || [];
          const rightLines = optWrapped[oi + 1] || [];
          const leftCorrect = inlineAnswers && oi === item.ans;
          const rightCorrect = inlineAnswers && oi + 1 === item.ans;

          drawBadge(ctx, x + 22, y + 13, badgeR, OPTION_LETTERS[oi], leftCorrect, pal.accent, pal.ink);
          ctx.fillStyle = leftCorrect ? pal.accent : pal.muted;
          ctx.font = leftCorrect
            ? '700 20px "Noto Sans Bengali", sans-serif'
            : '500 20px "Noto Sans Bengali", sans-serif';
          leftLines.forEach((ln, li) => ctx.fillText(ln, x + 40, y + 20 + li * 28));

          if (rightLines.length > 0) {
            drawBadge(ctx, x + col2Offset, y + 13, badgeR, OPTION_LETTERS[oi + 1], rightCorrect, pal.accent, pal.ink);
            ctx.fillStyle = rightCorrect ? pal.accent : pal.muted;
            ctx.font = rightCorrect
              ? '700 20px "Noto Sans Bengali", sans-serif'
              : '500 20px "Noto Sans Bengali", sans-serif';
            rightLines.forEach((ln, li) => ctx.fillText(ln, x + col2Offset + 18, y + 20 + li * 28));
          }
          y += Math.max(leftLines.length, rightLines.length) * 28 + 2;
        }
      } else {
        cleanOpts.forEach((_, oi) => {
          const ls = optWrapped[oi] || [];
          const isCorrect = inlineAnswers && oi === item.ans;
          drawBadge(ctx, x + 22, y + 13, badgeR, OPTION_LETTERS[oi], isCorrect, pal.accent, pal.ink);
          ctx.fillStyle = isCorrect ? pal.accent : pal.muted;
          ctx.font = isCorrect
            ? '700 20px "Noto Sans Bengali", sans-serif'
            : '500 20px "Noto Sans Bengali", sans-serif';
          for (const ln of ls) {
            ctx.fillText(ln, x + 40, y + 20);
            y += 28;
          }
          y += 2;
        });
      }

      if (inlineAnswers) {
        const rightLabelX = x + colW - 36;
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'right';
        ctx.font = '700 18.5px "Noto Sans Bengali", sans-serif';
        ctx.fillText('উত্তর:', rightLabelX - 18, y + 18);
        drawBadge(ctx, rightLabelX + 4, y + 12, 12, OPTION_LETTERS[item.ans] || '—', true, pal.accent, pal.ink);
        ctx.textAlign = 'left';
        y += 26;
      }

      if (expLines.length > 0) {
        y += 4;
        const boxH = expLines.length * 24 + 34;
        ctx.fillStyle = pal.paperInner;
        ctx.fillRect(x + 14, y, colW - 18, boxH);
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 14, y, colW - 18, boxH);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 14, y, 4, boxH);

        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 24, y + 7, 66, 22);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 14.5px "Noto Sans Bengali", sans-serif';
        ctx.fillText('ব্যাখ্যা', x + 57, y + 18);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = pal.ink;
        ctx.font = '500 18px "Noto Sans Bengali", sans-serif';
        let ey = y + 48;
        for (const ln of expLines) {
          ctx.fillText(ln, x + 24, ey);
          ey += 24;
        }
        y += boxH;
      }

      y += 16;
      ctx.restore();
    }
    y += 16;
  }

  await commitCurrentPage(`পৃষ্ঠা ${toBanglaDigits(pageNum)} সম্পন্ন`);

  if (answerMode === 'appendix') {
    startNewPage(false);
    y = topY;

    ctx.save();
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.font = '700 32px "Noto Sans Bengali", sans-serif';
    ctx.fillText('উত্তরমালা পরিশিষ্ট (Answer Key)', marginX, y + 26);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(marginX, y + 44);
    ctx.lineTo(W - marginX, y + 44);
    ctx.stroke();
    ctx.restore();
    y += 74;

    const gridCols = 8;
    const cellGap = 12;
    const gridW = W - marginX * 2;
    const cellW = (gridW - cellGap * (gridCols - 1)) / gridCols;
    const cellH = 44;

    for (let s = 0; s < sections.length; s++) {
      const sec = sections[s];
      if (!sec.items.length) continue;
      if (y + 90 > bottomLimit) {
        await commitCurrentPage(`উত্তরমালা · পৃষ্ঠা ${toBanglaDigits(pageNum)}`);
        startNewPage(false);
        y = topY;
      }
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
      ctx.fillText(sec.name, marginX, y + 22);
      ctx.restore();
      y += 38;

      for (let i = 0; i < sec.items.length; i++) {
        const colIdx = i % gridCols;
        if (colIdx === 0 && y + cellH > bottomLimit) {
          await commitCurrentPage(`উত্তরমালা · পৃষ্ঠা ${toBanglaDigits(pageNum)}`);
          startNewPage(false);
          y = topY;
        }
        const cx = marginX + colIdx * (cellW + cellGap);
        ctx.save();
        ctx.fillStyle = pal.paperInner;
        ctx.fillRect(cx, y, cellW, cellH);
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cx, y, cellW, cellH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.ink;
        ctx.font = '700 19px "Noto Sans Bengali", sans-serif';
        const ansChar = OPTION_LETTERS[sec.items[i].ans] || '—';
        ctx.fillText(`${toBanglaDigits(i + 1)}. ${ansChar}`, cx + cellW / 2, y + cellH / 2 + 1);
        ctx.restore();

        if (colIdx === gridCols - 1 || i === sec.items.length - 1) {
          y += cellH + cellGap;
        }
      }
      y += 18;
    }

    await commitCurrentPage('উত্তরমালা সম্পন্ন');
  }

  pageCanvas.width = 0;
  pageCanvas.height = 0;

  if (signal?.aborted) throw new Error('cancelled');
  onProgress?.(pageNum, 'PDF ফাইল চূড়ান্ত করা হচ্ছে...');
  await yieldToUi();

  const pdfBlob = doc.output('blob');
  const filename = makeSafePdfFileName(bookTitle, 'bcs-guide');
  const file = new File([pdfBlob], filename, { type: 'application/pdf' });
  return {
    file,
    pageCount: pageNum,
    sizeBytes: file.size,
  };
}

/**
 * Generates an editorial A4 E-Book / Study Note PDF File from AI or custom chapters + MCQs.
 */
export async function buildStoreEbookPdfFile(
  opts: StudyEbookPdfInput,
): Promise<GeneratedStorePdfResult> {
  const {
    ebook,
    authorLabel = 'সম্পাদনা: প্রজ্ঞাচর্চা ডিজিটাল স্টোর',
    theme = 'cream',
    includeMcqs = true,
    answerMode = 'inline',
    onProgress,
    signal,
  } = opts;

  if (!ebook.chapters.length && !ebook.mcqs.length) {
    throw new Error('PDF তৈরির জন্য অন্তত ১টি অধ্যায় বা প্রশ্ন যোগ করুন।');
  }

  await ensureAppFontsLoaded(true);
  if (signal?.aborted) throw new Error('cancelled');

  const pal = getPalette(theme);
  const W = 1654;
  const H = 2339;
  const marginX = 116;
  const contentW = W - marginX * 2;
  const topY = 140;
  const bottomLimit = H - 126;

  onProgress?.(1, 'ই-বুকের প্রচ্ছদ তৈরি হচ্ছে...');
  await yieldToUi();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const mcqCountShown = includeMcqs ? ebook.mcqs.length : 0;
  const statsParts = [
    ebook.chapters.length > 0 ? `${toBanglaDigits(ebook.chapters.length)}টি অধ্যায়` : '',
    mcqCountShown > 0 ? `${toBanglaDigits(mcqCountShown)}টি যাচাইকৃত MCQ` : '',
  ].filter(Boolean);

  const coverUrl = renderStoreCoverDataUrl({
    W,
    H,
    title: ebook.bookTitle,
    subtitle: ebook.subtitle,
    topic: ebook.topic,
    statsLine: statsParts.join(' · ') || 'বিশেষ স্টাডি নোট',
    footerLine: authorLabel,
    theme,
  });
  doc.addImage(coverUrl, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

  const pageCanvas = document.createElement('canvas');
  const scale = 1.45;
  pageCanvas.width = Math.round(W * scale);
  pageCanvas.height = Math.round(H * scale);
  const ctx = pageCanvas.getContext('2d')!;
  ctx.scale(scale, scale);

  let pageNum = 1;
  let y = topY;

  const startNewPage = () => {
    pageNum += 1;
    paintPagePaper(ctx, W, H, pal);
    drawRunningHeaderFooter(
      ctx,
      W,
      H,
      marginX,
      ebook.bookTitle,
      ebook.topic,
      pageNum,
      pal,
      false,
    );
    y = topY;
  };

  const commitCurrentPage = async (label: string) => {
    const jpeg = pageCanvas.toDataURL('image/jpeg', 0.84);
    doc.addPage('a4', 'portrait');
    doc.addImage(jpeg, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    onProgress?.(pageNum, label);
    await yieldToUi();
    if (signal?.aborted) throw new Error('cancelled');
  };

  const ensureSpace = async (neededH: number, label: string) => {
    if (y + neededH <= bottomLimit) return;
    await commitCurrentPage(label);
    startNewPage();
  };

  startNewPage();

  // Chapters
  for (let cIdx = 0; cIdx < ebook.chapters.length; cIdx++) {
    const ch = ebook.chapters[cIdx];
    const progressLabel = `অধ্যায় ${toBanglaDigits(cIdx + 1)} · পৃষ্ঠা ${toBanglaDigits(pageNum)}`;

    await ensureSpace(130, progressLabel);

    // Chapter Header Banner
    ctx.save();
    ctx.fillStyle = pal.brass;
    ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`অধ্যায় ${toBanglaDigits(cIdx + 1)}`, marginX, y + 24);

    ctx.fillStyle = pal.accent;
    ctx.font = '800 34px "Noto Serif Bengali", "Noto Sans Bengali", serif';
    const headingLines = wrapTextLines(ctx, ch.heading, contentW).slice(0, 2);
    let hy = y + 66;
    for (const ln of headingLines) {
      ctx.fillText(ln, marginX, hy);
      hy += 44;
    }

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(marginX, hy - 14);
    ctx.lineTo(W - marginX, hy - 14);
    ctx.stroke();
    ctx.restore();
    y = hy + 18;

    // Summary Bullet Points
    for (const point of ch.summaryPoints) {
      ctx.font = '500 23px "Noto Sans Bengali", sans-serif';
      const lines = wrapTextLines(ctx, point, contentW - 44);
      const neededH = Math.max(36, lines.length * 34 + 10);
      await ensureSpace(neededH, progressLabel);

      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(marginX + 12, y + 18, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.ink;
      ctx.font = '500 23px "Noto Sans Bengali", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      for (const ln of lines) {
        ctx.fillText(ln, marginX + 34, y + 24);
        y += 34;
      }
      ctx.restore();
      y += 8;
    }

    // Key Facts Table / Callouts
    if (ch.keyFacts.length > 0) {
      y += 8;
      await ensureSpace(100, progressLabel);

      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 22px "Noto Sans Bengali", sans-serif';
      ctx.fillText('গুরুত্বপূর্ণ তথ্য ও পরিসংখ্যান', marginX, y + 22);
      ctx.restore();
      y += 38;

      for (const kf of ch.keyFacts) {
        const labelW = Math.round(contentW * 0.34);
        const detailW = contentW - labelW - 56;
        ctx.font = '700 20px "Noto Sans Bengali", sans-serif';
        const lLines = wrapTextLines(ctx, kf.label, labelW);
        ctx.font = '500 20px "Noto Sans Bengali", sans-serif';
        const dLines = wrapTextLines(ctx, kf.detail, detailW);
        const rowH = Math.max(lLines.length, dLines.length) * 30 + 26;

        await ensureSpace(rowH + 8, progressLabel);

        ctx.save();
        ctx.fillStyle = pal.paperInner;
        ctx.fillRect(marginX, y, contentW, rowH);
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(marginX, y, contentW, rowH);

        ctx.fillStyle = pal.accent;
        ctx.font = '700 20px "Noto Sans Bengali", sans-serif';
        lLines.forEach((ln, idx) => ctx.fillText(ln, marginX + 18, y + 32 + idx * 30));

        ctx.fillStyle = pal.ink;
        ctx.font = '500 20px "Noto Sans Bengali", sans-serif';
        dLines.forEach((ln, idx) => ctx.fillText(ln, marginX + labelW + 34, y + 32 + idx * 30));
        ctx.restore();

        y += rowH + 8;
      }
      y += 10;
    }

    // Shortcut / Memory Trick Box
    if (ch.shortcutTip) {
      ctx.font = '500 21px "Noto Sans Bengali", sans-serif';
      const tipLines = wrapTextLines(ctx, ch.shortcutTip, contentW - 54);
      const boxH = tipLines.length * 32 + 64;
      await ensureSpace(boxH + 14, progressLabel);

      ctx.save();
      ctx.fillStyle = pal.brassTint;
      ctx.fillRect(marginX, y, contentW, boxH);
      ctx.strokeStyle = pal.brass;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(marginX, y, contentW, boxH);
      ctx.fillStyle = pal.brass;
      ctx.fillRect(marginX, y, 6, boxH);

      ctx.fillStyle = pal.brass;
      ctx.font = '700 19px "Noto Sans Bengali", sans-serif';
      ctx.fillText('মনে রাখার শর্টকাট কৌশল', marginX + 24, y + 32);

      ctx.fillStyle = pal.ink;
      ctx.font = '500 21px "Noto Sans Bengali", sans-serif';
      let ty = y + 66;
      for (const ln of tipLines) {
        ctx.fillText(ln, marginX + 24, ty);
        ty += 32;
      }
      ctx.restore();
      y += boxH + 18;
    }

    y += 18;
  }

  // Optional MCQ Practice Section
  if (includeMcqs && ebook.mcqs.length > 0) {
    await ensureSpace(130, `অনুশীলন MCQ · পৃষ্ঠা ${toBanglaDigits(pageNum)}`);

    ctx.save();
    ctx.fillStyle = pal.accent;
    ctx.font = '800 32px "Noto Serif Bengali", "Noto Sans Bengali", serif';
    ctx.fillText('প্রস্তুতি যাচাই: বাছাইকৃত MCQ ও সমাধান', marginX, y + 32);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(marginX, y + 48);
    ctx.lineTo(W - marginX, y + 48);
    ctx.stroke();
    ctx.restore();
    y += 76;

    const showInline = answerMode === 'inline';

    for (let i = 0; i < ebook.mcqs.length; i++) {
      const m = ebook.mcqs[i];
      const lbl = `MCQ ${toBanglaDigits(i + 1)} · পৃষ্ঠা ${toBanglaDigits(pageNum)}`;

      ctx.font = '700 23px "Noto Sans Bengali", sans-serif';
      const qLines = wrapTextLines(ctx, `${toBanglaDigits(i + 1)}. ${m.q}`, contentW);

      ctx.font = '500 21px "Noto Sans Bengali", sans-serif';
      const optW = (contentW - 80) / 2;
      let optH = 0;
      const optLines: string[][] = [];
      for (let oi = 0; oi < m.opts.length; oi++) {
        const ls = wrapTextLines(ctx, m.opts[oi], optW);
        optLines.push(ls);
      }
      for (let oi = 0; oi < m.opts.length; oi += 2) {
        const rowLines = Math.max(optLines[oi]?.length || 1, optLines[oi + 1]?.length || 1);
        optH += rowLines * 30 + 8;
      }

      let expLines: string[] = [];
      if (showInline && m.exp) {
        ctx.font = '500 19px "Noto Sans Bengali", sans-serif';
        expLines = wrapTextLines(ctx, `ব্যাখ্যা: ${m.exp}`, contentW - 44);
      }
      const expH = expLines.length > 0 ? expLines.length * 26 + 24 : 0;
      const blockH = qLines.length * 32 + optH + (showInline ? 32 : 0) + expH + 26;

      await ensureSpace(blockH, lbl);

      ctx.save();
      ctx.fillStyle = pal.ink;
      ctx.font = '700 23px "Noto Sans Bengali", sans-serif';
      for (const ln of qLines) {
        ctx.fillText(ln, marginX, y + 24);
        y += 32;
      }
      y += 6;

      for (let oi = 0; oi < m.opts.length; oi += 2) {
        const l1 = optLines[oi] || [];
        const l2 = optLines[oi + 1] || [];
        const c1 = showInline && oi === m.ans;
        const c2 = showInline && oi + 1 === m.ans;

        drawBadge(ctx, marginX + 20, y + 14, 12, OPTION_LETTERS[oi], c1, pal.accent, pal.ink);
        ctx.fillStyle = c1 ? pal.accent : pal.muted;
        ctx.font = c1 ? '700 21px "Noto Sans Bengali", sans-serif' : '500 21px "Noto Sans Bengali", sans-serif';
        l1.forEach((ln, li) => ctx.fillText(ln, marginX + 42, y + 22 + li * 30));

        if (oi + 1 < m.opts.length) {
          const x2 = marginX + optW + 52;
          drawBadge(ctx, x2, y + 14, 12, OPTION_LETTERS[oi + 1], c2, pal.accent, pal.ink);
          ctx.fillStyle = c2 ? pal.accent : pal.muted;
          ctx.font = c2 ? '700 21px "Noto Sans Bengali", sans-serif' : '500 21px "Noto Sans Bengali", sans-serif';
          l2.forEach((ln, li) => ctx.fillText(ln, x2 + 22, y + 22 + li * 30));
        }
        y += Math.max(l1.length, l2.length || 1) * 30 + 8;
      }

      if (showInline) {
        ctx.fillStyle = pal.accent;
        ctx.font = '700 20px "Noto Sans Bengali", sans-serif';
        ctx.fillText(`সঠিক উত্তর: (${OPTION_LETTERS[m.ans] || '—'})`, marginX + 18, y + 20);
        y += 30;

        if (expLines.length > 0) {
          const eBoxH = expLines.length * 26 + 20;
          ctx.fillStyle = pal.paperInner;
          ctx.fillRect(marginX + 14, y, contentW - 14, eBoxH);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(marginX + 14, y, 4, eBoxH);
          ctx.fillStyle = pal.ink;
          ctx.font = '500 19px "Noto Sans Bengali", sans-serif';
          let ey = y + 30;
          for (const ln of expLines) {
            ctx.fillText(ln, marginX + 28, ey);
            ey += 26;
          }
          y += eBoxH + 8;
        }
      }
      ctx.restore();
      y += 18;
    }

    if (answerMode === 'appendix') {
      await ensureSpace(110, 'উত্তরমালা তৈরি হচ্ছে...');
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 26px "Noto Sans Bengali", sans-serif';
      ctx.fillText('উত্তরমালা', marginX, y + 28);
      ctx.restore();
      y += 46;

      const cols = 6;
      const gap = 14;
      const cellW = (contentW - gap * (cols - 1)) / cols;
      const cellH = 44;
      for (let i = 0; i < ebook.mcqs.length; i++) {
        const colIdx = i % cols;
        if (colIdx === 0) await ensureSpace(cellH + gap, 'উত্তরমালা');
        const cx = marginX + colIdx * (cellW + gap);
        ctx.save();
        ctx.fillStyle = pal.paperInner;
        ctx.fillRect(cx, y, cellW, cellH);
        ctx.strokeStyle = pal.border;
        ctx.strokeRect(cx, y, cellW, cellH);
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 19px "Noto Sans Bengali", sans-serif';
        ctx.fillText(`${toBanglaDigits(i + 1)}. ${OPTION_LETTERS[ebook.mcqs[i].ans] || '—'}`, cx + cellW / 2, y + cellH / 2);
        ctx.restore();
        if (colIdx === cols - 1 || i === ebook.mcqs.length - 1) y += cellH + gap;
      }
    }
  }

  await commitCurrentPage(`পৃষ্ঠা ${toBanglaDigits(pageNum)} সম্পন্ন`);
  pageCanvas.width = 0;
  pageCanvas.height = 0;

  if (signal?.aborted) throw new Error('cancelled');
  onProgress?.(pageNum, 'PDF ফাইল তৈরি সম্পন্ন হচ্ছে...');
  await yieldToUi();

  const pdfBlob = doc.output('blob');
  const filename = makeSafePdfFileName(ebook.bookTitle, 'proggachorcha-ebook');
  const file = new File([pdfBlob], filename, { type: 'application/pdf' });
  return {
    file,
    pageCount: pageNum,
    sizeBytes: file.size,
  };
}

const SUBJECT_ALIAS_GROUPS: string[][] = [
  ['গণিত', 'অঙ্ক', 'math', 'mathematics', 'algebra', 'geometry', 'পাটিগণিত', 'বীজগণিত', 'জ্যামিতি'],
  ['বিজ্ঞান', 'science', 'physics', 'chemistry', 'biology', 'পদার্থ', 'রসায়ন', 'জীববিজ্ঞান'],
  ['বাংলা', 'bangla', 'bengali', 'সাহিত্য', 'ব্যাকরণ'],
  ['ইংরেজি', 'english', 'grammar', 'vocabulary', 'literature'],
  ['বাংলাদেশ', 'bangladesh', 'মুক্তিযুদ্ধ', 'সংবিধান', 'ইতিহাস'],
  ['আন্তর্জাতিক', 'international', 'বিশ্ব', 'সংস্থা', 'global'],
  ['কম্পিউটার', 'তথ্যপ্রযুক্তি', 'ict', 'computer', 'technology'],
  ['মানসিক', 'দক্ষতা', 'mental', 'ability', 'iq'],
  ['ভূগোল', 'পরিবেশ', 'geography', 'environment', 'দুর্যোগ'],
  ['নৈতিকতা', 'মূল্যবোধ', 'সুশাসন', 'ethics', 'governance'],
  ['কারেন্ট', 'সাম্প্রতিক', 'current', 'affairs'],
];

/**
 * Selects relevant questions from the app's local/cloud question bank for a store course or PDF product.
 */
export function matchQuestionsForStoreProduct(
  product: Pick<StoreProduct, 'title' | 'topic' | 'description'>,
  allQuestions: Question[],
  maxQuestions = 150,
): { sections: { name: string; items: Question[] }[]; matchedSpecific: boolean; totalCount: number } {
  if (!allQuestions.length) {
    return { sections: [], matchedSpecific: false, totalCount: 0 };
  }

  const hay = `${product.topic || ''} ${product.title || ''}`.toLowerCase();
  const isFullSuggestion = /পূর্ণাঙ্গ|সাজেশন|মডেল|সকল বিষয়|সব বিষয়|full/.test(hay);

  const activeAliases = new Set<string>();
  for (const group of SUBJECT_ALIAS_GROUPS) {
    if (group.some((kw) => hay.includes(kw))) {
      group.forEach((kw) => activeAliases.add(kw));
    }
  }

  const directWords = hay
    .split(/[\s,·—\-–()/:|]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !['বিসিএস', 'প্রস্তুতি', 'কোর্স', 'বান্ডেল', 'প্যাক', 'শর্টকাট', 'গাইড', 'পিডিএফ', 'pdf', 'bcs'].includes(w));

  let matched: Question[] = [];
  if (!isFullSuggestion && (activeAliases.size > 0 || directWords.length > 0)) {
    matched = allQuestions.filter((q) => {
      const cat = (q.cat || '').toLowerCase();
      if (activeAliases.size > 0) {
        for (const alias of activeAliases) {
          if (cat.includes(alias)) return true;
        }
      }
      for (const word of directWords) {
        if (cat.includes(word)) return true;
      }
      return false;
    });
  }

  const matchedSpecific = matched.length >= 5;
  const sourcePool = matchedSpecific ? matched : allQuestions;
  const capped = sourcePool.slice(0, Math.max(10, Math.min(300, maxQuestions)));

  const grouped = new Map<string, Question[]>();
  for (const q of capped) {
    const key = (q.cat || product.topic || 'সাধারণ প্রস্তুতি').trim();
    const list = grouped.get(key);
    if (list) list.push(q);
    else grouped.set(key, [q]);
  }

  const sections = Array.from(grouped.entries()).map(([name, items]) => ({ name, items }));
  return {
    sections,
    matchedSpecific,
    totalCount: capped.length,
  };
}

export interface AutoProductGuideOptions {
  product: StoreProduct;
  questions: Question[];
  buyerName?: string;
  answerMode?: 'inline' | 'appendix' | 'questions_only';
  includeExplanations?: boolean;
  theme?: StorePdfTheme;
  onProgress?: (page: number, statusText: string) => void;
  signal?: AbortSignal;
}

/**
 * Generates and downloads a branded Bengali A4 study guide PDF directly on the buyer's device
 * after verifying unlock (100% coupon redemption or admin-approved payment).
 */
export async function downloadAutoProductGuidePdf(
  opts: AutoProductGuideOptions,
): Promise<{ pageCount: number; questionCount: number; filename: string }> {
  const {
    product,
    questions,
    buyerName,
    answerMode = 'inline',
    includeExplanations = true,
    theme = 'emerald',
    onProgress,
    signal,
  } = opts;

  const { sections, totalCount } = matchQuestionsForStoreProduct(product, questions, 150);
  if (totalCount === 0 || sections.length === 0) {
    throw new Error('অ্যাপে এখন কোনো প্রশ্ন পাওয়া যায়নি। প্রশ্নব্যাংক লোড হলে আবার চেষ্টা করুন।');
  }

  const cleanBuyer = (buyerName || '').trim().slice(0, 60);
  const subtitleParts: string[] = [];
  if (product.topic) subtitleParts.push(product.topic);
  subtitleParts.push(
    product.type === 'animation_bundle'
      ? 'কোর্স সহায়ক গাইড ও বাছাইকৃত প্রশ্নোত্তর সংকলন'
      : 'অ্যাপ থেকে অটো-জেনারেটেড সাজেশন ও সমাধান গাইড',
  );

  const authorLabel = cleanBuyer
    ? `প্রজ্ঞাচর্চা ডিজিটাল স্টোর · লাইসেন্সপ্রাপ্ত ক্রেতা: ${cleanBuyer}`
    : 'সম্পাদনা: প্রজ্ঞাচর্চা ডিজিটাল স্টোর';

  const result = await buildStoreBankGuidePdfFile({
    bookTitle: product.title,
    subtitle: subtitleParts.join(' · '),
    topic: product.topic || 'বিসিএস প্রস্তুতি',
    authorLabel,
    sections,
    answerMode,
    includeExplanations,
    theme,
    onProgress,
    signal,
  });

  triggerBlobDownload(result.file, result.file.name);
  return {
    pageCount: result.pageCount,
    questionCount: totalCount,
    filename: result.file.name,
  };
}

