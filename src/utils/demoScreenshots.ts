import { DemoPreset } from '../types';

export interface ComputedHighlightBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface RenderedDemoShot {
  dataUrl: string;
  boxes: ComputedHighlightBox[];
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const p of paragraphs) {
    const words = p.split(' ');
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function roundRectPath(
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

const cache = new Map<string, RenderedDemoShot>();

/**
 * Renders a 2x Retina-crisp mock Telegram/Portal screenshot and computes
 * mathematically exact Live Text highlight boxes for every message or schedule row.
 */
export function renderDemoScreenshotWithBoxes(preset: DemoPreset, isDark = true): RenderedDemoShot {
  const key = `${preset.id}-${isDark ? 'dark' : 'light'}-v2`;
  if (cache.has(key)) return cache.get(key)!;

  const logicalW = 760;
  const logicalH = 500;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: '', boxes: [] };
  ctx.scale(dpr, dpr);

  // Clean chat backdrop
  ctx.fillStyle = isDark ? '#111215' : '#EEF1F6';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Subtle top ambient sheen
  const headerBg = ctx.createLinearGradient(0, 0, logicalW, 74);
  headerBg.addColorStop(0, isDark ? '#191B20' : '#FFFFFF');
  headerBg.addColorStop(1, isDark ? '#16171B' : '#FAFBFD');
  ctx.fillStyle = headerBg;
  ctx.fillRect(0, 0, logicalW, 72);

  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
  ctx.fillRect(0, 71, logicalW, 1);

  // Avatar circle with smooth gradient
  const avGrad = ctx.createLinearGradient(26, 16, 66, 56);
  avGrad.addColorStop(0, preset.messages[0]?.accent || '#0071E3');
  avGrad.addColorStop(1, '#2979FF');
  ctx.fillStyle = avGrad;
  ctx.beginPath();
  ctx.arc(46, 36, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(preset.chatHeader.slice(0, 1).toUpperCase(), 46, 37);

  // Chat title & subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#F5F5F7' : '#1D1D1F';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(preset.chatHeader, 80, 28);

  ctx.fillStyle = isDark ? '#8E8E93' : '#6E6E73';
  ctx.font = '400 13.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(preset.chatSub, 80, 50);

  // Date pill (well clear of first message bubble & its tag)
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.065)';
  roundRectPath(ctx, logicalW / 2 - 50, 88, 100, 24, 12);
  ctx.fill();
  ctx.fillStyle = isDark ? '#C7C7CC' : '#515154';
  ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Сегодня', logicalW / 2, 100);

  // Message bubbles with generous top margin for clean Live Text tags
  ctx.textAlign = 'left';
  let cursorY = 142;
  const bx = 48;
  const bubbleW = 664;
  const computedBoxes: ComputedHighlightBox[] = [];

  preset.messages.forEach((msg, msgIdx) => {
    ctx.font = '400 16.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    const isSingleMultiItem = preset.messages.length === 1 && preset.highlights.length > 1;
    const lineH = isSingleMultiItem ? 50 : 25;
    const lines = wrapText(ctx, msg.text, bubbleW - 52);
    const bubbleH = 44 + lines.length * lineH + 18;

    // Bubble card
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.36)' : 'rgba(0,0,0,0.06)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = isDark ? '#1D1F24' : '#FFFFFF';
    roundRectPath(ctx, bx, cursorY, bubbleW, bubbleH, 18);
    ctx.fill();
    ctx.restore();

    // Subtle hairline stroke
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, bx + 0.5, cursorY + 0.5, bubbleW - 1, bubbleH - 1, 18);
    ctx.stroke();

    // Sender name
    ctx.fillStyle = msg.accent || '#68B8FF';
    ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(msg.sender, bx + 20, cursorY + 23);

    // Lines
    ctx.fillStyle = isDark ? '#F5F5F7' : '#1D1D1F';
    ctx.font = '400 16.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';

    let bulletIndex = 0;
    lines.forEach((line, idx) => {
      const ly = cursorY + (isSingleMultiItem && idx > 0 ? 58 : 48) + idx * lineH;
      ctx.fillText(line, bx + 20, ly);

      // For multi-line single-bubble schedule presets, bind each highlight strictly to its exact bullet row!
      if (isSingleMultiItem && line.trim().startsWith('•') && preset.highlights[bulletIndex]) {
        computedBoxes.push({
          x: (bx + 12) / logicalW,
          y: (ly - 17) / logicalH,
          w: (bubbleW - 24) / logicalW,
          h: 34 / logicalH,
          label: preset.highlights[bulletIndex].label,
        });
        bulletIndex += 1;
      }
    });

    // Timestamp
    ctx.fillStyle = isDark ? '#8E8E93' : '#86868B';
    ctx.font = '400 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(msg.time, bx + bubbleW - 18, cursorY + bubbleH - 13);
    ctx.textAlign = 'left';

    // Exact bubble-aligned highlight box for 1-message-per-task chats
    if (!isSingleMultiItem && preset.highlights[msgIdx]) {
      computedBoxes.push({
        x: bx / logicalW,
        y: cursorY / logicalH,
        w: bubbleW / logicalW,
        h: bubbleH / logicalH,
        label: preset.highlights[msgIdx].label,
      });
    }

    cursorY += bubbleH + 34; // Generous vertical room so tag pills never overlap the bubble above
  });

  const result: RenderedDemoShot = {
    dataUrl: canvas.toDataURL('image/png'),
    boxes: computedBoxes,
  };
  cache.set(key, result);
  return result;
}

export function renderDemoScreenshot(preset: DemoPreset, isDark = true): string {
  return renderDemoScreenshotWithBoxes(preset, isDark).dataUrl;
}
