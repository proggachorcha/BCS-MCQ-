import leaderboardBannerImg from '../assets/images/leaderboard_trophy_banner_1798386535893.jpg';
import { isSafeAvatarUrl } from './avatarPresets';
import { toBanglaDigits } from './bangladesh';
import { getInitials } from './gamification';
import { getRankBadgeMeta } from './studyTools';

export interface LeaderboardPosterEntry {
  uid: string;
  displayName: string;
  username?: string;
  avatarUrl?: string | null;
  displayXp: number;
  highlightLine: string;
  streak: number;
  accuracy: number;
  sessionsCount: number;
  correctTotal: number;
  xp: number;
}

export interface LeaderboardPosterInput {
  scopeTitle: string;
  scopeSubtitle: string;
  xpUnit: string;
  participantCount: number;
  entries: LeaderboardPosterEntry[];
}

const FONT_STACK = '"Kohinoor Bangla", "Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';

const MONOGRAM_PALETTES: Array<[string, string]> = [
  ['#0f766e', '#ffffff'],
  ['#1d4ed8', '#ffffff'],
  ['#7c3aed', '#ffffff'],
  ['#b45309', '#ffffff'],
  ['#be123c', '#ffffff'],
  ['#065f46', '#ffffff'],
];

function getMonogramPalette(seed: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_PALETTES[hash % MONOGRAM_PALETTES.length];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const clean = text.trim();
  if (!clean || ctx.measureText(clean).width <= maxWidth) return clean;
  let end = clean.length;
  while (end > 1 && ctx.measureText(`${clean.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${clean.slice(0, end)}…`;
}

async function loadImageSafe(src: string, timeoutMs = 2600): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);
    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function drawCrownIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fillColor: string,
  strokeColor: string,
): void {
  const half = size * 0.52;
  const h = size * 0.42;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - half, cy + h * 0.65);
  ctx.lineTo(cx - half * 1.08, cy - h * 0.55);
  ctx.lineTo(cx - half * 0.44, cy + h * 0.05);
  ctx.lineTo(cx, cy - h * 0.9);
  ctx.lineTo(cx + half * 0.44, cy + h * 0.05);
  ctx.lineTo(cx + half * 1.08, cy - h * 0.55);
  ctx.lineTo(cx + half, cy + h * 0.65);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();
  ctx.restore();
}

function drawCircularAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  ringColor: string,
  ringWidth: number,
  seed: string,
  displayName: string,
): void {
  // Outer ring & soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(6, 40, 29, 0.24)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + ringWidth, 0, Math.PI * 2);
  ctx.fillStyle = ringColor;
  ctx.fill();
  ctx.restore();

  // Clip inner circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  let drewPhoto = false;
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    try {
      const aspect = img.naturalWidth / img.naturalHeight;
      const box = radius * 2;
      let drawW = box;
      let drawH = box;
      if (aspect > 1) {
        drawW = box * aspect;
      } else {
        drawH = box / aspect;
      }
      ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }

  if (!drewPhoto) {
    const [bg, fg] = getMonogramPalette(seed || displayName);
    ctx.fillStyle = bg;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(radius * 0.78)}px ${FONT_STACK}`;
    ctx.fillText(getInitials(displayName), cx, cy + 2);
  }
  ctx.restore();
}

export async function renderLeaderboardPosterBlob(
  input: LeaderboardPosterInput,
): Promise<{ blob: Blob; filename: string; url: string }> {
  const top3 = input.entries.slice(0, 3);
  const rows = input.entries.slice(3, 10);

  const W = 1080;
  const padX = 48;
  const contentW = W - padX * 2;
  const headerH = 228;
  const contextH = 88;
  const podiumH = 474;
  const rowH = 74;
  const listHeaderH = rows.length > 0 ? 74 : 0;
  const listBlockH = rows.length > 0 ? listHeaderH + rows.length * rowH + 26 : 0;
  const footerH = 72;

  const H =
    40 +
    headerH +
    22 +
    contextH +
    24 +
    podiumH +
    (rows.length > 0 ? 24 + listBlockH : 16) +
    footerH +
    24;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ক্যানভাস চালু করা যায়নি।');
  }

  // Warm cream parchment canvas backdrop matching the app surface
  const pageBg = ctx.createLinearGradient(0, 0, 0, H);
  pageBg.addColorStop(0, '#fbf8f1');
  pageBg.addColorStop(1, '#f3ede0');
  ctx.fillStyle = pageBg;
  ctx.fillRect(0, 0, W, H);

  // Preload banner + visible player avatars safely
  const visibleEntries = [...top3, ...rows];
  const [bannerImg, ...avatarImages] = await Promise.all([
    loadImageSafe(leaderboardBannerImg, 2500),
    ...visibleEntries.map((entry) =>
      isSafeAvatarUrl(entry.avatarUrl) && entry.avatarUrl
        ? loadImageSafe(entry.avatarUrl, 2400)
        : Promise.resolve(null),
    ),
  ]);

  const avatarMap = new Map<string, HTMLImageElement | null>();
  visibleEntries.forEach((entry, idx) => {
    avatarMap.set(entry.uid, avatarImages[idx] ?? null);
  });

  // 1. Emerald Hero Trophy Banner
  const bannerY = 40;
  ctx.save();
  drawRoundedRect(ctx, padX, bannerY, contentW, headerH, 32);
  ctx.clip();

  const bannerGrad = ctx.createLinearGradient(padX, bannerY, padX + contentW, bannerY + headerH);
  bannerGrad.addColorStop(0, '#073a2b');
  bannerGrad.addColorStop(0.6, '#084e39');
  bannerGrad.addColorStop(1, '#063325');
  ctx.fillStyle = bannerGrad;
  ctx.fillRect(padX, bannerY, contentW, headerH);

  if (bannerImg && bannerImg.naturalWidth > 0) {
    const scale = Math.max(contentW / bannerImg.naturalWidth, headerH / bannerImg.naturalHeight);
    const dw = bannerImg.naturalWidth * scale;
    const dh = bannerImg.naturalHeight * scale;
    ctx.drawImage(bannerImg, padX, bannerY + (headerH - dh) / 2, dw, dh);
  }

  const overlay = ctx.createLinearGradient(padX, bannerY, padX + contentW, bannerY);
  overlay.addColorStop(0, 'rgba(7, 58, 43, 0.22)');
  overlay.addColorStop(0.45, 'rgba(7, 58, 43, 0.62)');
  overlay.addColorStop(1, 'rgba(6, 51, 37, 0.92)');
  ctx.fillStyle = overlay;
  ctx.fillRect(padX, bannerY, contentW, headerH);
  ctx.restore();

  // Banner border
  ctx.strokeStyle = '#1a6e51';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, padX, bannerY, contentW, headerH, 32);
  ctx.stroke();

  // Banner right-aligned Title
  const titleCenterX = padX + contentW * 0.69;
  drawCrownIcon(ctx, titleCenterX, bannerY + 62, 42, '#ffd95a', '#e09f1f');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 58px ${FONT_STACK}`;
  ctx.fillText('লিডারবোর্ড', titleCenterX, bannerY + 132);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.fillText('শিখুন, খেলুন, এগিয়ে যান…', titleCenterX, bannerY + 168);

  const lineGrad = ctx.createLinearGradient(titleCenterX - 120, 0, titleCenterX + 120, 0);
  lineGrad.addColorStop(0, 'rgba(255, 212, 81, 0)');
  lineGrad.addColorStop(0.5, '#ffd451');
  lineGrad.addColorStop(1, 'rgba(255, 212, 81, 0)');
  ctx.fillStyle = lineGrad;
  drawRoundedRect(ctx, titleCenterX - 120, bannerY + 184, 240, 5, 3);
  ctx.fill();

  // 2. Scope & Participant Context Card
  const contextY = bannerY + headerH + 22;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e5dccb';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, padX, contextY, contentW, contextH, 22);
  ctx.fill();
  ctx.stroke();

  // Left emerald icon pill
  ctx.fillStyle = '#dff5ea';
  drawRoundedRect(ctx, padX + 20, contextY + 19, 50, 50, 14);
  ctx.fill();
  drawCrownIcon(ctx, padX + 45, contextY + 45, 22, '#065f46', '#065f46');

  ctx.textAlign = 'left';
  ctx.fillStyle = '#15251f';
  ctx.font = `800 24px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, input.scopeTitle, 520), padX + 86, contextY + 41);

  ctx.fillStyle = '#5a6b63';
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.fillText(input.scopeSubtitle, padX + 86, contextY + 67);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#065f46';
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.fillText(
    `${toBanglaDigits(input.participantCount)} জন অংশগ্রহণকারী`,
    padX + contentW - 24,
    contextY + 51,
  );

  // 3. Dramatic Top-3 Podium Stage
  const podiumY = contextY + contextH + 24;
  ctx.save();
  drawRoundedRect(ctx, padX, podiumY, contentW, podiumH, 32);
  ctx.clip();

  const stageGrad = ctx.createLinearGradient(0, podiumY, 0, podiumY + podiumH);
  stageGrad.addColorStop(0, '#d9f5e6');
  stageGrad.addColorStop(0.55, '#eafaf1');
  stageGrad.addColorStop(1, '#c7ecd8');
  ctx.fillStyle = stageGrad;
  ctx.fillRect(padX, podiumY, contentW, podiumH);

  // Center warm spotlight behind #1
  const spot = ctx.createRadialGradient(W / 2, podiumY + 130, 20, W / 2, podiumY + 130, 250);
  spot.addColorStop(0, 'rgba(255, 245, 184, 0.78)');
  spot.addColorStop(1, 'rgba(255, 245, 184, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(padX, podiumY, contentW, podiumH);
  ctx.restore();

  ctx.strokeStyle = 'rgba(22, 163, 106, 0.35)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, padX, podiumY, contentW, podiumH, 32);
  ctx.stroke();

  const colW = 286;
  const colGap = 24;
  const podiumStartX = padX + (contentW - (colW * 3 + colGap * 2)) / 2;

  const podiumConfigs: Array<{
    rank: 1 | 2 | 3;
    entry: LeaderboardPosterEntry | undefined;
    colIndex: number;
    avatarR: number;
    cardTopOffset: number;
    pedestalH: number;
    ringColor: string;
    crownFill: string;
    crownStroke: string;
    badgeBg: string;
    badgeText: string;
    cardTopColor: string;
    cardBotColor: string;
    cardBorder: string;
    pedTopColor: string;
    pedBotColor: string;
    xpBg: string;
  }> = [
    {
      rank: 2,
      entry: top3[1],
      colIndex: 0,
      avatarR: 54,
      cardTopOffset: 170,
      pedestalH: 26,
      ringColor: '#9cb1c9',
      crownFill: '#c3d3e3',
      crownStroke: '#7f95ad',
      badgeBg: '#b8cbe0',
      badgeText: '#1e2e40',
      cardTopColor: '#ffffff',
      cardBotColor: '#dde8f2',
      cardBorder: '#bdd0e3',
      pedTopColor: '#c7d6e6',
      pedBotColor: '#6d8299',
      xpBg: '#1e3a52',
    },
    {
      rank: 1,
      entry: top3[0],
      colIndex: 1,
      avatarR: 64,
      cardTopOffset: 138,
      pedestalH: 32,
      ringColor: '#f2c14e',
      crownFill: '#ffd55a',
      crownStroke: '#d99614',
      badgeBg: '#f6c84e',
      badgeText: '#452b00',
      cardTopColor: '#fffdf4',
      cardBotColor: '#fbe8ad',
      cardBorder: '#f1ca63',
      pedTopColor: '#f9d162',
      pedBotColor: '#b57f10',
      xpBg: '#9a650d',
    },
    {
      rank: 3,
      entry: top3[2],
      colIndex: 2,
      avatarR: 50,
      cardTopOffset: 188,
      pedestalH: 22,
      ringColor: '#d78f56',
      crownFill: '#eab07d',
      crownStroke: '#b9692d',
      badgeBg: '#e6a572',
      badgeText: '#3d1e07',
      cardTopColor: '#fffdf9',
      cardBotColor: '#f4dcc7',
      cardBorder: '#e3b891',
      pedTopColor: '#e0a26c',
      pedBotColor: '#8f4e1c',
      xpBg: '#834315',
    },
  ];

  const floorY = podiumY + podiumH - 28;

  for (const cfg of podiumConfigs) {
    const cx = podiumStartX + cfg.colIndex * (colW + colGap) + colW / 2;
    const cardX = cx - colW / 2;
    const pedY = floorY - cfg.pedestalH;
    const cardY = podiumY + cfg.cardTopOffset;
    const cardH = pedY - cardY;

    if (!cfg.entry) {
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(20, 83, 45, 0.2)';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, cardX, pedY - 120, colW, 120, 26);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(20, 83, 45, 0.16)';
      drawRoundedRect(ctx, cardX - 6, pedY, colW + 12, cfg.pedestalH, 12);
      ctx.fill();
      continue;
    }

    // Stand card
    const cGrad = ctx.createLinearGradient(cardX, cardY, cardX, pedY);
    cGrad.addColorStop(0, cfg.cardTopColor);
    cGrad.addColorStop(1, cfg.cardBotColor);
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = cfg.cardBorder;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, cardX, cardY, colW, cardH, 28);
    ctx.fill();
    ctx.stroke();

    // Pedestal base
    const pGrad = ctx.createLinearGradient(cardX, pedY, cardX, floorY);
    pGrad.addColorStop(0, cfg.pedTopColor);
    pGrad.addColorStop(1, cfg.pedBotColor);
    ctx.fillStyle = pGrad;
    drawRoundedRect(ctx, cardX - 8, pedY, colW + 16, cfg.pedestalH, 12);
    ctx.fill();

    // Floating avatar + crown above stand card
    const avatarCenterY = cardY - 16;
    drawCircularAvatar(
      ctx,
      avatarMap.get(cfg.entry.uid) ?? null,
      cx,
      avatarCenterY,
      cfg.avatarR,
      cfg.ringColor,
      6,
      cfg.entry.uid,
      cfg.entry.displayName,
    );

    const crownY = avatarCenterY - cfg.avatarR - 22;
    drawCrownIcon(ctx, cx, crownY, cfg.rank === 1 ? 36 : 30, cfg.crownFill, cfg.crownStroke);

    // Small rank badge dot overlapping crown base
    ctx.fillStyle = cfg.badgeBg;
    ctx.beginPath();
    ctx.arc(cx, crownY + 12, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cfg.badgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 14px ${FONT_STACK}`;
    ctx.fillText(String(cfg.rank), cx, crownY + 13);
    ctx.textBaseline = 'alphabetic';

    // Card text inside stand card
    const textTop = avatarCenterY + cfg.avatarR + 34;
    ctx.fillStyle = '#15251f';
    ctx.font = `800 ${cfg.rank === 1 ? 24 : 21}px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, cfg.entry.displayName, colW - 28), cx, textTop);

    const subLine = cfg.entry.username
      ? `@${cfg.entry.username}`
      : getRankBadgeMeta(
          {
            xp: cfg.entry.xp,
            accuracy: cfg.entry.accuracy,
            streak: cfg.entry.streak,
            sessionsCount: cfg.entry.sessionsCount,
          },
          cfg.rank,
        ).title;
    ctx.fillStyle = '#0d7a57';
    ctx.font = `700 17px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, subLine, colW - 28), cx, textTop + 26);

    // XP Pill
    const xpLabel = `★ ${toBanglaDigits(cfg.entry.displayXp.toLocaleString('en-US'))} XP`;
    const pillW = Math.min(colW - 34, Math.max(150, ctx.measureText(xpLabel).width + 44));
    const pillH = 38;
    const pillX = cx - pillW / 2;
    const pillY = pedY - 72;
    ctx.fillStyle = cfg.xpBg;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 19);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(xpLabel, cx, pillY + pillH / 2 + 1);
    ctx.textBaseline = 'alphabetic';

    // Scope highlight
    ctx.fillStyle = '#53645c';
    ctx.font = `600 15px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, cfg.entry.highlightLine, colW - 24), cx, pedY - 14);
  }

  // 4. Ranked List (#4 - #10) when present
  let cursorY = podiumY + podiumH;
  if (rows.length > 0) {
    const listY = cursorY + 24;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e5dccb';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, padX, listY, contentW, listBlockH, 28);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = '#dff5ea';
    drawRoundedRect(ctx, padX + 24, listY + 20, 38, 38, 11);
    ctx.fill();
    ctx.fillStyle = '#065f46';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillText('★', padX + 43, listY + 40);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#064e3b';
    ctx.font = `800 23px ${FONT_STACK}`;
    ctx.fillText('অন্যান্য সেরা খেলোয়াড়', padX + 74, listY + 40);
    ctx.textBaseline = 'alphabetic';

    // Inner list table box
    const innerX = padX + 22;
    const innerY = listY + listHeaderH;
    const innerW = contentW - 44;
    const innerH = rows.length * rowH;
    ctx.fillStyle = '#fbfaf6';
    ctx.strokeStyle = '#ebe3d5';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 20);
    ctx.fill();
    ctx.stroke();

    rows.forEach((entry, idx) => {
      const rank = idx + 4;
      const ry = innerY + idx * rowH;
      if (idx > 0) {
        ctx.strokeStyle = '#ebe3d5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerX + 16, ry);
        ctx.lineTo(innerX + innerW - 16, ry);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#15251f';
      ctx.font = `900 22px ${FONT_STACK}`;
      ctx.fillText(`#${toBanglaDigits(rank)}`, innerX + 38, ry + rowH / 2);

      drawCircularAvatar(
        ctx,
        avatarMap.get(entry.uid) ?? null,
        innerX + 94,
        ry + rowH / 2,
        24,
        '#d1e7dc',
        2.5,
        entry.uid,
        entry.displayName,
      );

      ctx.textAlign = 'left';
      ctx.fillStyle = '#15251f';
      ctx.font = `800 21px ${FONT_STACK}`;
      ctx.fillText(fitText(ctx, entry.displayName, 440), innerX + 134, ry + rowH / 2 - 11);

      const metaSub = [
        entry.username ? `@${entry.username}` : null,
        entry.highlightLine,
      ]
        .filter(Boolean)
        .join('  ·  ');
      ctx.fillStyle = '#0d7a57';
      ctx.font = `600 15px ${FONT_STACK}`;
      ctx.fillText(fitText(ctx, metaSub, 460), innerX + 134, ry + rowH / 2 + 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#064e3b';
      ctx.font = `800 22px ${FONT_STACK}`;
      ctx.fillText(
        `★ ${toBanglaDigits(entry.displayXp.toLocaleString('en-US'))} XP`,
        innerX + innerW - 22,
        ry + rowH / 2 - 7,
      );

      ctx.fillStyle = '#6b7d75';
      ctx.font = `600 14px ${FONT_STACK}`;
      ctx.fillText(input.xpUnit, innerX + innerW - 22, ry + rowH / 2 + 15);
      ctx.textBaseline = 'alphabetic';
    });

    cursorY = listY + listBlockH;
  }

  // 5. Clean Footer Bar
  const footerY = cursorY + 20;
  const todayBn = new Date().toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#064e3b';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillText('প্রজ্ঞাচর্চা  ·  লাইভ লিডারবোর্ড', padX + 8, footerY + 34);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64756d';
  ctx.font = `600 19px ${FONT_STACK}`;
  ctx.fillText(todayBn, padX + contentW - 8, footerY + 34);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('লিডারবোর্ড ইমেজ তৈরি করা যায়নি।'));
    }, 'image/png');
  });

  const url = URL.createObjectURL(blob);
  const filename = `proggachorcha-leaderboard-${Date.now()}.png`;
  return { blob, filename, url };
}
