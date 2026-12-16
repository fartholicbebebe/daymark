import { CalendarEvent, Habit, Subject } from '../types';
import { addDaysIso, diffDays, formatRuDateShort, todayIso } from './dates';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function calcBestStreak(habits: Habit[], today: string): number {
  let best = 0;
  for (const h of habits) {
    const set = new Set(h.completedDates);
    let streak = 0;
    let cur = set.has(today) ? today : addDaysIso(today, -1);
    while (set.has(cur)) {
      streak += 1;
      cur = addDaysIso(cur, -1);
    }
    if (streak > best) best = streak;
  }
  return best;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface StoryCardInput {
  events: CalendarEvent[];
  subjects: Subject[];
  habits: Habit[];
  groupName?: string;
}

/**
 * Generates an Apple Pro Obsidian Aurora 1080×1350 PNG Week Summary Poster
 * ready to share in Telegram, Instagram Stories, or group chats.
 */
export async function generateWeekStoryCardPng(input: StoryCardInput): Promise<string> {
  const { events, subjects, habits, groupName } = input;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const today = todayIso();
  const weekEnd = addDaysIso(today, 6);
  const font = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';

  // 1. Deep Obsidian Canvas Background
  ctx.fillStyle = '#030407';
  ctx.fillRect(0, 0, W, H);

  // 2. Sculpted Multi-Stop Aurora Ambient Lights (exact Daymark Hero palette)
  const drawGlow = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  drawGlow(180, 210, 560, 'rgba(125, 245, 212, 0.22)');
  drawGlow(880, 320, 620, 'rgba(41, 121, 255, 0.24)');
  drawGlow(540, 1180, 660, 'rgba(104, 184, 255, 0.14)');

  // Subtle fine diagonal sheen line
  const sheen = ctx.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.5, 'rgba(125,245,212,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // 3. Top Header (Brand Icon + Wordmark + Date Pill)
  const icon = await loadImage('/daymark-icon.png');
  if (icon) {
    ctx.save();
    roundRect(ctx, 72, 68, 72, 72, 18);
    ctx.clip();
    ctx.drawImage(icon, 72, 68, 72, 72);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 72, 68, 72, 72, 18);
    ctx.stroke();
  }

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 34px ${font}`;
  ctx.fillText('Daymark OS', 164, 102);

  ctx.fillStyle = '#8E8E93';
  ctx.font = `500 21px ${font}`;
  ctx.fillText(groupName?.trim() || 'Недельный ритм и дедлайны', 164, 134);

  // Date range glass capsule on top right
  const rangeLabel = `${formatRuDateShort(today)} — ${formatRuDateShort(weekEnd)}`;
  ctx.font = `600 20px ${font}`;
  const pillW = ctx.measureText(rangeLabel).width + 46;
  const pillX = W - 72 - pillW;
  roundRect(ctx, pillX, 82, pillW, 46, 23);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#E5E5EA';
  ctx.fillText(rangeLabel, pillX + 23, 112);

  // 4. Stats Computation
  const completedCount = events.filter((e) => e.completed).length;
  const totalCount = events.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;
  const activeEvents = events
    .filter((e) => !e.completed)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const urgentCount = activeEvents.filter((e) => diffDays(e.date, today) <= 3).length;
  const bestStreak = calcBestStreak(habits, today);

  // 5. Centerpiece Glass Metric Panel with Apple-style Activity Ring
  const cardX = 72;
  const cardY = 192;
  const cardW = W - 144;
  const cardH = 340;
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = 'rgba(20, 22, 28, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top aurora specular hairline
  const topLine = ctx.createLinearGradient(cardX + 80, cardY, cardX + cardW - 80, cardY);
  topLine.addColorStop(0, 'rgba(125,245,212,0)');
  topLine.addColorStop(0.5, 'rgba(125,245,212,0.75)');
  topLine.addColorStop(1, 'rgba(104,184,255,0)');
  ctx.strokeStyle = topLine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 80, cardY + 1);
  ctx.lineTo(cardX + cardW - 80, cardY + 1);
  ctx.stroke();

  // Activity Ring
  const ringCx = cardX + 168;
  const ringCy = cardY + cardH / 2;
  const ringR = 104;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const ringGrad = ctx.createLinearGradient(ringCx - ringR, ringCy - ringR, ringCx + ringR, ringCy + ringR);
  ringGrad.addColorStop(0, '#7DF5D4');
  ringGrad.addColorStop(0.55, '#68B8FF');
  ringGrad.addColorStop(1, '#2979FF');
  ctx.strokeStyle = ringGrad;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + Math.max(0.08, pct / 100) * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, startAngle, endAngle);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 54px ${font}`;
  ctx.fillText(`${pct}%`, ringCx, ringCy + 14);
  ctx.fillStyle = '#8E8E93';
  ctx.font = `500 18px ${font}`;
  ctx.fillText('закрыто', ringCx, ringCy + 42);
  ctx.textAlign = 'left';

  // Right Metrics inside Center Card
  const mx = cardX + 332;
  ctx.fillStyle = '#7DF5D4';
  ctx.font = `600 20px ${font}`;
  ctx.fillText('ОБЗОР НЕДЕЛИ', mx, cardY + 76);

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 44px ${font}`;
  ctx.fillText(`${completedCount} из ${totalCount} задач`, mx, cardY + 132);

  // 3 Mini Stat Pills
  const stats = [
    { label: 'В работе', val: String(activeEvents.length), color: '#68B8FF' },
    { label: 'Горят 72ч', val: String(urgentCount), color: urgentCount > 0 ? '#FF6B6B' : '#7DF5D4' },
    { label: 'Стрик', val: `${bestStreak} дн.`, color: '#FFCA66' },
  ];
  stats.forEach((st, idx) => {
    const sx = mx + idx * 184;
    const sy = cardY + 178;
    roundRect(ctx, sx, sy, 168, 108, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = st.color;
    ctx.font = `700 34px ${font}`;
    ctx.fillText(st.val, sx + 22, sy + 52);
    ctx.fillStyle = '#A1A1A6';
    ctx.font = `500 18px ${font}`;
    ctx.fillText(st.label, sx + 22, sy + 84);
  });

  // 6. Upcoming Deadlines Glass List
  const listY = 576;
  ctx.fillStyle = '#A1A1A6';
  ctx.font = `600 22px ${font}`;
  ctx.fillText('БЛИЖАЙШИЕ ДЕДЛАЙНЫ', 76, listY);

  const getColor = (subj: string) =>
    subjects.find((s) => s.name.toLowerCase() === subj.toLowerCase())?.color || '#0A84FF';

  const topItems = activeEvents.slice(0, 4);
  if (topItems.length === 0) {
    roundRect(ctx, 72, listY + 28, W - 144, 180, 28);
    ctx.fillStyle = 'rgba(20,22,28,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,245,212,0.3)';
    ctx.stroke();
    ctx.fillStyle = '#7DF5D4';
    ctx.font = `700 32px ${font}`;
    ctx.fillText('Все дедлайны закрыты', 114, listY + 108);
    ctx.fillStyle = '#A1A1A6';
    ctx.font = `500 22px ${font}`;
    ctx.fillText('Неделя полностью под контролем — отличный ритм!', 114, listY + 150);
  } else {
    topItems.forEach((ev, idx) => {
      const iy = listY + 28 + idx * 144;
      roundRect(ctx, 72, iy, W - 144, 124, 26);
      ctx.fillStyle = 'rgba(20, 22, 28, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const col = getColor(ev.subject);
      // Left accent pill bar
      roundRect(ctx, 94, iy + 26, 8, 72, 4);
      ctx.fillStyle = col;
      ctx.fill();

      // Subject & Date
      ctx.fillStyle = '#A1A1A6';
      ctx.font = `600 20px ${font}`;
      ctx.fillText(ev.subject.toUpperCase(), 126, iy + 48);

      ctx.fillStyle = '#F5F5F7';
      ctx.font = `600 28px ${font}`;
      ctx.fillText(truncateText(ctx, ev.title, 590), 126, iy + 92);

      // Right date badge
      const dateText = `${formatRuDateShort(ev.date)} · ${ev.time}`;
      ctx.font = `600 21px ${font}`;
      const dw = ctx.measureText(dateText).width + 36;
      const dx = W - 72 - 24 - dw;
      const dLeft = diffDays(ev.date, today);
      roundRect(ctx, dx, iy + 39, dw, 46, 23);
      ctx.fillStyle =
        dLeft <= 1
          ? 'rgba(255, 69, 58, 0.2)'
          : dLeft <= 3
          ? 'rgba(255, 159, 10, 0.2)'
          : 'rgba(104, 184, 255, 0.16)';
      ctx.fill();
      ctx.fillStyle = dLeft <= 1 ? '#FF7A72' : dLeft <= 3 ? '#FFD07A' : '#8AD0FF';
      ctx.fillText(dateText, dx + 18, iy + 69);
    });
  }

  // 7. Crisp Footer Signature
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(72, H - 114, W - 144, 1);

  ctx.fillStyle = '#8E8E93';
  ctx.font = `500 21px ${font}`;
  ctx.fillText('Собрано в Daymark OS · Режим ясности', 72, H - 62);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#7DF5D4';
  ctx.font = `600 21px ${font}`;
  ctx.fillText('daymark-cbnn.onrender.com', W - 72, H - 62);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
