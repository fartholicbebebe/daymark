import { CalendarEvent, EventType, ParsedCandidate, TimetableSlot } from '../types';
import { addDaysIso, diffDays, parseIso, todayIso } from './dates';

const STAGE_TEMPLATES: Record<EventType, string[]> = {
  exam: [
    'Конспекты и разбор тем',
    'Решение типовых билетов',
    'Финальный прогон сложных вопросов',
  ],
  lab: [
    'Изучение методички и расчёты',
    'Оформление отчёта и графиков',
    'Подготовка к защите',
  ],
  project: [
    'Структура и план проекта',
    'Основная реализация',
    'Проверка и презентация',
  ],
  homework: [
    'Первая часть заданий',
    'Решение сложных задач',
    'Финальная проверка и сдача',
  ],
  meeting: [
    'Сбор материалов и тезисов',
    'Проверка повестки и вопросов',
  ],
};

function pickFreeTimeSlot(dow: number, timetable: TimetableSlot[]): string {
  const dayClasses = timetable.filter((s) => s.dayOfWeek === dow);
  if (dayClasses.length === 0) return '15:00';
  // Find latest class end hour
  let latestMins = 0;
  for (const c of dayClasses) {
    const [h = 12, m = 0] = (c.endTime || '15:00').split(':').map(Number);
    const total = h * 60 + m;
    if (total > latestMins) latestMins = total;
  }
  const candidate = Math.min(20 * 60 + 30, Math.max(16 * 60, latestMins + 75));
  const hh = String(Math.floor(candidate / 60)).padStart(2, '0');
  const mm = String(candidate % 60 < 30 ? 0 : 30).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface AntiCrunchResult {
  candidates: ParsedCandidate[];
  summary: string;
}

/**
 * Smart Anti-Crunch Auto-Scheduler:
 * Analyzes days between today and `event.date`, scores each day by existing
 * classes + active deadlines, and schedules 2–3 evenly spaced preparation blocks
 * on the lightest days so the student never crams on the final night.
 */
export function buildAntiCrunchPlan(
  event: CalendarEvent,
  timetable: TimetableSlot[],
  existingEvents: CalendarEvent[]
): AntiCrunchResult {
  const today = todayIso();
  const daysUntil = diffDays(event.date, today);
  const templates = STAGE_TEMPLATES[event.type] || STAGE_TEMPLATES.homework;

  if (daysUntil <= 0) {
    // Same-day emergency sprint
    const stageCount = Math.min(2, templates.length);
    const candidates: ParsedCandidate[] = templates.slice(0, stageCount).map((stage, idx) => ({
      tempId: `ac-${Date.now().toString(36)}-${idx}`,
      selected: true,
      title: `Спринт (${idx + 1}/${stageCount}): ${stage} — ${event.title}`,
      subject: event.subject,
      date: today,
      time: idx === 0 ? '16:00' : '19:30',
      type: event.type === 'exam' ? 'homework' : event.type,
      priority: 'high',
      notes: `Анти-аврал план для «${event.title}» (дедлайн ${event.date}).`,
      reminders: [60],
      subtasks: [],
      confidence: 'high',
      uncertainFields: [],
      sourceQuote: `Автопланирование к «${event.title}»`,
      sourceLabel: 'Анти-аврал',
      conflict: null,
      resolutionMode: 'create',
    }));
    return {
      candidates,
      summary: `Создано ${candidates.length} фокус-спринта на сегодня`,
    };
  }

  // Collect candidate dates from tomorrow (or today if only 1 day left) up to event.date - 1
  const startOffset = daysUntil === 1 ? 0 : 1;
  const endOffset = Math.max(startOffset, daysUntil - 1);
  const pool: Array<{ iso: string; dow: number; load: number; offset: number }> = [];

  for (let offset = startOffset; offset <= endOffset; offset += 1) {
    const iso = addDaysIso(today, offset);
    const d = parseIso(iso);
    const dow = ((d.getDay() + 6) % 7) + 1; // 1=Mon..7=Sun
    const classCount = timetable.filter((s) => s.dayOfWeek === dow).length;
    const eventCount = existingEvents.filter((e) => !e.completed && e.date === iso).length;
    const load = classCount * 1.4 + eventCount * 2.4;
    pool.push({ iso, dow, load, offset });
  }

  const desiredCount = Math.min(templates.length, Math.max(1, Math.min(3, pool.length)));

  // Partition available window into `desiredCount` buckets and pick the lightest day inside each bucket
  // This guarantees natural spacing AND avoids overloaded days!
  const chosen: Array<{ iso: string; dow: number; load: number }> = [];
  for (let b = 0; b < desiredCount; b += 1) {
    const lo = Math.floor((b * pool.length) / desiredCount);
    const hi = Math.max(lo + 1, Math.floor(((b + 1) * pool.length) / desiredCount));
    const slice = pool.slice(lo, hi);
    slice.sort((a, bItem) => a.load - bItem.load || a.offset - bItem.offset);
    if (slice[0]) chosen.push(slice[0]);
  }

  chosen.sort((a, b) => a.iso.localeCompare(b.iso));

  const candidates: ParsedCandidate[] = chosen.map((slot, idx) => {
    const stageText = templates[idx] || `Этап подготовки ${idx + 1}`;
    const time = pickFreeTimeSlot(slot.dow, timetable);
    return {
      tempId: `ac-${Date.now().toString(36)}-${idx}`,
      selected: true,
      title: `Подготовка (${idx + 1}/${chosen.length}): ${stageText} — ${event.title}`,
      subject: event.subject,
      date: slot.iso,
      time,
      type: event.type === 'exam' ? 'homework' : event.type,
      priority: idx === chosen.length - 1 ? 'high' : 'medium',
      notes: `Спланировано режимом «Анти-аврал» в свободный слот перед сдачей «${event.title}» (${event.date}).`,
      reminders: [180, 30],
      subtasks: [],
      confidence: 'high',
      uncertainFields: [],
      sourceQuote: `Анти-аврал для «${event.title}»`,
      sourceLabel: 'Анти-аврал',
      conflict: null,
      resolutionMode: 'create',
    };
  });

  return {
    candidates,
    summary: `Разложено ${candidates.length} блока подготовки на самые свободные дни`,
  };
}
