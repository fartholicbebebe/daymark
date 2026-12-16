export const MONTHS_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

export const MONTHS_RU_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

export const MONTHS_RU_SHORT = [
  'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const WEEKDAYS_FULL = [
  'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье',
];

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDaysIso(iso: string, delta: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

export function diffDays(targetIso: string, baseIso: string = todayIso()): number {
  const a = parseIso(targetIso).getTime();
  const b = parseIso(baseIso).getTime();
  return Math.round((a - b) / 86400000);
}

export function formatRuDateShort(iso: string): string {
  const d = parseIso(iso);
  return `${d.getDate()} ${MONTHS_RU_SHORT[d.getMonth()]}`;
}

export function formatRuDateFull(iso: string): string {
  const d = parseIso(iso);
  const wd = WEEKDAYS_SHORT[(d.getDay() + 6) % 7];
  return `${wd}, ${d.getDate()} ${MONTHS_RU_GEN[d.getMonth()]}`;
}

export function formatRelativeCountdown(iso: string): { label: string; tone: 'overdue' | 'today' | 'soon' | 'normal' } {
  const delta = diffDays(iso);
  if (delta < -1) return { label: `Просрочено на ${Math.abs(delta)} дн.`, tone: 'overdue' };
  if (delta === -1) return { label: 'Вчера', tone: 'overdue' };
  if (delta === 0) return { label: 'Сегодня', tone: 'today' };
  if (delta === 1) return { label: 'Завтра', tone: 'soon' };
  if (delta === 2) return { label: 'Послезавтра', tone: 'soon' };
  if (delta <= 4) return { label: `Через ${delta} дня`, tone: 'soon' };
  return { label: `Через ${delta} дн.`, tone: 'normal' };
}

export function getMonthGrid(year: number, monthIndex: number): Array<{ iso: string; day: number; inMonth: boolean }> {
  const first = new Date(year, monthIndex, 1, 12, 0, 0);
  const startOffset = (first.getDay() + 6) % 7; // Mon = 0
  const start = new Date(year, monthIndex, 1 - startOffset, 12, 0, 0);
  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];

  for (let i = 0; i < 42; i += 1) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0);
    cells.push({
      iso: toIsoDate(cur),
      day: cur.getDate(),
      inMonth: cur.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function getWeekDates(anchorIso: string): Array<{ iso: string; dayOfWeek: number; day: number; weekdayShort: string; monthShort: string }> {
  const d = parseIso(anchorIso);
  const offset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset, 12, 0, 0);

  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0);
    return {
      iso: toIsoDate(cur),
      dayOfWeek: i + 1,
      day: cur.getDate(),
      weekdayShort: WEEKDAYS_SHORT[i],
      monthShort: MONTHS_RU_SHORT[cur.getMonth()],
    };
  });
}

export function formatReminderLabel(minutes: number): string {
  if (minutes >= 10080) return `За ${Math.round(minutes / 1440)} дн.`;
  if (minutes >= 1440) {
    const d = Math.round(minutes / 1440);
    return d === 1 ? 'За 1 день' : `За ${d} дн.`;
  }
  if (minutes >= 60) {
    const h = Math.round(minutes / 60);
    return h === 1 ? 'За 1 час' : `За ${h} ч.`;
  }
  return `За ${minutes} мин.`;
}

export const EVENT_TYPE_LABELS: Record<string, string> = {
  homework: 'Домашняя работа',
  lab: 'Лабораторная',
  exam: 'Экзамен / Тест',
  project: 'Проект / Курсовая',
  meeting: 'Встреча / Созвон',
};

export const PRIORITY_LABELS: Record<string, string> = {
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};
