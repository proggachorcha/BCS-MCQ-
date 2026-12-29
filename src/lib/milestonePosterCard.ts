import { toBanglaDigits } from './bangladesh';

export type PosterTheme = 'emerald' | 'midnight';

export interface MilestonePosterInput {
  displayName: string;
  username?: string;
  level: number;
  levelTitle: string;
  readinessPct: number;
  streak: number;
  accuracy: number;
  solvedQuestions: number;
  sessionsCount: number;
  rank: number | null;
  activeDays90: number;
  theme: PosterTheme;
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

export async function renderMilestonePosterBlob(
  input: MilestonePosterInput,
): Promise<{ blob: Blob; filename: string; url: string }> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ক্যানভাস চালু করা যায়নি।');
  }

  const isMidnight = input.theme === 'midnight';

  // Rich editorial gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isMidnight) {
    bg.addColorStop(0, '#09101f');
    bg.addColorStop(0.52, '#10203b');
    bg.addColorStop(1, '#0b3a40');
  } else {
    bg.addColorStop(0, '#042f23');
    bg.addColorStop(0.54, '#064e3b');
    bg.addColorStop(1, '#0c6b4d');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft gold ambient glow top-right
  const glow = ctx.createRadialGradient(W * 0.88, H * 0.1, 40, W * 0.88, H * 0.1, 560);
  glow.addColorStop(0, isMidnight ? 'rgba(236, 193, 94, 0.28)' : 'rgba(240, 200, 96, 0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric dot texture
  ctx.fillStyle = 'rgba(240, 208, 122, 0.055)';
  for (let y = 80; y < H - 80; y += 54) {
    for (let x = 80; x < W - 80; x += 54) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ornate double brass hairline border
  ctx.strokeStyle = isMidnight ? 'rgba(236, 193, 94, 0.52)' : 'rgba(240, 208, 122, 0.48)';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 36);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(240, 208, 122, 0.2)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 62, 62, W - 124, H - 124, 26);
  ctx.stroke();

  const fontStack = '"Kohinoor Bangla", "Noto Sans Bengali", "Hind Siliguri", sans-serif';
  const gold = isMidnight ? '#f2c968' : '#f3d47d';
  const softText = isMidnight ? 'rgba(224, 232, 248, 0.78)' : 'rgba(232, 244, 236, 0.8)';

  // Header Brand
  ctx.textAlign = 'center';
  ctx.fillStyle = gold;
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText('প্রজ্ঞাচর্চা  ·  বিসিএস প্রস্তুতি মাইলফলক', W / 2, 148);

  // Subtle decorative hairline under header
  ctx.strokeStyle = 'rgba(240, 208, 122, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 190, 178);
  ctx.lineTo(W / 2 + 190, 178);
  ctx.stroke();

  // Learner Name & Level Title
  const cleanName = (input.displayName || 'প্রজ্ঞাচর্চা শিক্ষার্থী').trim().slice(0, 28);
  ctx.fillStyle = '#fff9ec';
  ctx.font = `700 58px ${fontStack}`;
  ctx.fillText(cleanName, W / 2, 268);

  const subMeta = [
    input.username ? `@${input.username}` : null,
    `লেভেল ${toBanglaDigits(input.level)} · ${input.levelTitle}`,
  ]
    .filter(Boolean)
    .join('   •   ');
  ctx.fillStyle = softText;
  ctx.font = `500 26px ${fontStack}`;
  ctx.fillText(subMeta, W / 2, 322);

  // Readiness Meter Ring
  const cx = W / 2;
  const cy = 588;
  const radius = 178;
  const pct = Math.max(0, Math.min(100, Math.round(input.readinessPct)));

  // Outer faint halo ring
  ctx.strokeStyle = 'rgba(240, 208, 122, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 30, 0, Math.PI * 2);
  ctx.stroke();

  // Track ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Active arc
  if (pct > 0) {
    const arcGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    arcGrad.addColorStop(0, '#4be0a8');
    arcGrad.addColorStop(0.55, gold);
    arcGrad.addColorStop(1, '#fff0b8');
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (Math.PI * 2 * pct) / 100;
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();
  }

  // Center Metric
  ctx.fillStyle = '#fffaf0';
  ctx.font = `800 104px ${fontStack}`;
  ctx.fillText(`${toBanglaDigits(pct)}%`, cx, cy + 20);
  ctx.fillStyle = gold;
  ctx.font = `600 26px ${fontStack}`;
  ctx.fillText('বিসিএস প্রস্তুতি স্কোর', cx, cy + 72);

  // 2x2 Royal Metric Grid
  const cards = [
    {
      label: 'ধারাবাহিক স্ট্রিক',
      value: `${toBanglaDigits(input.streak)} দিন`,
    },
    {
      label: 'সঠিকতার হার',
      value: `${toBanglaDigits(input.accuracy)}%`,
    },
    {
      label: 'মোট প্রশ্ন সমাধান',
      value: `${toBanglaDigits(input.solvedQuestions)}টি`,
    },
    {
      label: input.rank ? 'লিডারবোর্ড র‍্যাঙ্ক' : 'সক্রিয় দিন (৯০ দিনে)',
      value: input.rank
        ? `#${toBanglaDigits(input.rank)}`
        : `${toBanglaDigits(input.activeDays90)} দিন`,
    },
  ];

  const boxW = 420;
  const boxH = 158;
  const gap = 36;
  const startX = (W - (boxW * 2 + gap)) / 2;
  const startY = 852;

  cards.forEach((card, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = startX + col * (boxW + gap);
    const y = startY + row * (boxH + gap);

    ctx.fillStyle = isMidnight ? 'rgba(255, 255, 255, 0.055)' : 'rgba(255, 250, 232, 0.08)';
    ctx.strokeStyle = 'rgba(240, 208, 122, 0.28)';
    ctx.lineWidth = 1.6;
    drawRoundedRect(ctx, x, y, boxW, boxH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = gold;
    ctx.font = `700 50px ${fontStack}`;
    ctx.fillText(card.value, x + boxW / 2, y + 82);

    ctx.fillStyle = softText;
    ctx.font = `500 24px ${fontStack}`;
    ctx.fillText(card.label, x + boxW / 2, y + 126);
  });

  // Footer Signature & Date
  const todayBn = new Date().toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  ctx.fillStyle = 'rgba(255, 245, 215, 0.68)';
  ctx.font = `500 22px ${fontStack}`;
  ctx.fillText(
    `${toBanglaDigits(input.sessionsCount)}টি সম্পন্ন অনুশীলন  ·  ${todayBn}`,
    W / 2,
    1252,
  );

  ctx.fillStyle = gold;
  ctx.font = `600 21px ${fontStack}`;
  ctx.fillText('proggachorcha · নিয়মিত অনুশীলনই সাফল্যের মূলমন্ত্র', W / 2, 1292);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('পোস্টার ইমেজ তৈরি করা যায়নি।'));
    }, 'image/png');
  });

  const url = URL.createObjectURL(blob);
  const filename = `pragyacharcha-milestone-${Date.now()}.png`;
  return { blob, filename, url };
}
