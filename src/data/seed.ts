import { AiSettings, CalendarEvent, DemoPreset, Habit, Subject, TimetableSlot } from '../types';

function isoOffset(daysFromToday: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const APPLE_SUBJECT_COLORS = [
  '#0071E3', // Apple Blue
  '#FF3B30', // Apple Coral Red
  '#34C759', // Apple Green
  '#AF52DE', // Apple Purple
  '#FF9500', // Apple Orange
  '#5856D6', // Apple Indigo
  '#00A3A3', // Teal
  '#6E6E73', // Graphite
];

export const DEFAULT_SUBJECTS: Subject[] = [
  { id: 'subj-math', name: 'Матанализ', color: '#0071E3', visible: true, currentScore: 38, targetScore: 60 },
  { id: 'subj-phys', name: 'Физика', color: '#FF3B30', visible: true, currentScore: 44, targetScore: 60 },
  { id: 'subj-algo', name: 'Алгоритмы', color: '#5856D6', visible: true, currentScore: 52, targetScore: 60 },
  { id: 'subj-eng', name: 'Английский', color: '#248A3D', visible: true, currentScore: 48, targetScore: 60 },
  { id: 'subj-work', name: 'Работа', color: '#C96A00', visible: true, currentScore: 70, targetScore: 100 },
  { id: 'subj-school', name: 'Семья и школа', color: '#008B8B', visible: true, currentScore: 10, targetScore: 20 },
  { id: 'subj-personal', name: 'Личное', color: '#6E6E73', visible: true, currentScore: 15, targetScore: 20 },
];

export function createSeedHabits(): Habit[] {
  return [
    {
      id: 'hab-1',
      title: '30 мин фокуса без телефона',
      color: '#0071E3',
      completedDates: [isoOffset(-3), isoOffset(-2), isoOffset(-1)],
    },
    {
      id: 'hab-2',
      title: 'Разобрать входящие чаты и ДЗ',
      color: '#248A3D',
      completedDates: [isoOffset(-2), isoOffset(-1), isoOffset(0)],
    },
    {
      id: 'hab-3',
      title: 'Повторить конспект за день',
      color: '#5856D6',
      completedDates: [isoOffset(-1)],
    },
  ];
}

export const DEFAULT_TIMETABLE: TimetableSlot[] = [
  { id: 'tt-1', dayOfWeek: 1, startTime: '10:10', endTime: '11:40', subject: 'Матанализ', room: 'Г-402', kind: 'lecture' },
  { id: 'tt-2', dayOfWeek: 1, startTime: '13:30', endTime: '15:00', subject: 'Алгоритмы', room: 'К-214', kind: 'practice' },
  { id: 'tt-3', dayOfWeek: 2, startTime: '10:10', endTime: '11:40', subject: 'Физика', room: 'Ф-108', kind: 'lab' },
  { id: 'tt-4', dayOfWeek: 2, startTime: '12:00', endTime: '13:30', subject: 'Английский', room: 'Л-305', kind: 'seminar' },
  { id: 'tt-5', dayOfWeek: 3, startTime: '11:50', endTime: '13:20', subject: 'Алгоритмы', room: 'К-301', kind: 'lecture' },
  { id: 'tt-6', dayOfWeek: 4, startTime: '13:30', endTime: '15:00', subject: 'Матанализ', room: 'Г-218', kind: 'practice' },
  { id: 'tt-7', dayOfWeek: 5, startTime: '10:10', endTime: '11:40', subject: 'Физика', room: 'Ф-204', kind: 'lecture' },
];

export function getDefaultServerUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return window.location.origin;
    }
  }
  return 'http://localhost:3847';
}

export const DEFAULT_SETTINGS: AiSettings = {
  provider: 'auto',
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  baseUrl: 'https://api.openai.com/v1',
  syncWithServer: true,
  serverUrl: getDefaultServerUrl(),
  notificationsEnabled: false,
};

export function createSeedEvents(): CalendarEvent[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'ev-seed-1',
      title: 'Лабораторная №3 — Интерференция света',
      subject: 'Физика',
      date: isoOffset(1),
      time: '10:10',
      type: 'lab',
      priority: 'high',
      completed: false,
      notes: 'Защита у доски + распечатанные графики погрешностей. Определено по чату группы БИВТ-24.',
      sourceQuote: 'Ребят, защита лабы №3 по физике завтра на паре в 10:10, графики обязательно распечатать.',
      sourceLabel: 'Telegram · Группа БИВТ-24',
      reminders: [1440, 180],
      subtasks: [
        { id: 'st-1', text: 'Досчитать таблицу погрешностей', done: true },
        { id: 'st-2', text: 'Распечатать графики в PDF', done: false },
        { id: 'st-3', text: 'Повторить формулы дифракции к защите', done: false },
      ],
      rescheduleHistory: [],
      createdAt: now,
    },
    {
      id: 'ev-seed-2',
      title: 'Домашняя работа: графы и поиск кратчайшего пути',
      subject: 'Алгоритмы',
      date: isoOffset(2),
      time: '23:59',
      type: 'homework',
      priority: 'medium',
      completed: false,
      notes: 'Сдать в контест задачи A–D (Дейкстра + BFS). Решения на Python или C++.',
      sourceQuote: 'Дедлайн по контесту на графы (A–D) через 2 дня до 23:59.',
      sourceLabel: 'LMS · Яндекс Контест',
      reminders: [1440, 180],
      subtasks: [
        { id: 'st-4', text: 'Решить задачи A и B', done: true },
        { id: 'st-5', text: 'Оптимизировать приоритетную очередь в D', done: false },
      ],
      rescheduleHistory: [],
      createdAt: now,
    },
    {
      id: 'ev-seed-3',
      title: 'Рубежная контрольная по интегралам',
      subject: 'Матанализ',
      date: isoOffset(5),
      time: '13:30',
      type: 'exam',
      priority: 'high',
      completed: false,
      notes: 'Перенесено преподавателем со среды. Включает несобственные интегралы и ряды.',
      sourceQuote: 'Внимание: рубежка по матану переносится, пишем через 5 дней в 13:30 в ауд. Г-218.',
      sourceLabel: 'Telegram · Староста',
      reminders: [4320, 1440, 180],
      subtasks: [
        { id: 'st-6', text: 'Прорешать типовой вариант из методички', done: false },
        { id: 'st-7', text: 'Выписать признаки сходимости рядов', done: false },
      ],
      rescheduleHistory: [
        { fromDate: isoOffset(3), toDate: isoOffset(5), at: now },
      ],
      createdAt: now,
    },
    {
      id: 'ev-seed-4',
      title: 'Презентация кейса на английском (5 минут)',
      subject: 'Английский',
      date: isoOffset(6),
      time: '12:00',
      type: 'project',
      priority: 'medium',
      completed: false,
      notes: 'Подготовить 6 слайдов без перегруженного текста + глоссарий 10 терминов.',
      sourceQuote: 'На следующую пару по английскому готовим презентацию на 5 минут.',
      sourceLabel: 'Скрин чата',
      reminders: [2880, 1440],
      subtasks: [
        { id: 'st-8', text: 'Сделать 6 чистых слайдов', done: false },
        { id: 'st-9', text: 'Прогнать речь с таймером', done: false },
      ],
      rescheduleHistory: [],
      createdAt: now,
    },
    {
      id: 'ev-seed-5',
      title: 'Показать интерактивный макет главной клиенту',
      subject: 'Работа',
      date: isoOffset(6),
      time: '17:00',
      type: 'meeting',
      priority: 'high',
      completed: false,
      notes: 'Созвон в Google Meet, показать светлую и тёмную версии прототипа.',
      sourceQuote: 'Давай созвонимся в 17:00, посмотрим новый прототип и финализируем правки.',
      sourceLabel: 'Telegram · Клиент',
      reminders: [1440, 60, 15],
      subtasks: [],
      rescheduleHistory: [],
      createdAt: now,
    },
    {
      id: 'ev-seed-6',
      title: 'Курсовой проект: сдача пояснительной записки',
      subject: 'Алгоритмы',
      date: isoOffset(8),
      time: '18:00',
      type: 'project',
      priority: 'high',
      completed: false,
      notes: 'Загрузить PDF в личный кабинет и принести подписанный титульный лист.',
      sourceQuote: 'Финальный дедлайн по пояснительной записке курсового проекта — через 8 дней до 18:00.',
      sourceLabel: 'Портал вуза',
      reminders: [10080, 4320, 1440],
      subtasks: [
        { id: 'st-10', text: 'Дописать раздел с бенчмарками', done: false },
        { id: 'st-11', text: 'Проверить оформление списка литературы', done: false },
        { id: 'st-12', text: 'Загрузить PDF на портал', done: false },
      ],
      rescheduleHistory: [],
      createdAt: now,
    },
    {
      id: 'ev-seed-7',
      title: 'Сдать домашнее задание №4 по рядам',
      subject: 'Матанализ',
      date: isoOffset(-1),
      time: '10:10',
      type: 'homework',
      priority: 'low',
      completed: true,
      notes: 'Сдано и зачтено на практике.',
      sourceQuote: 'ДЗ №4 принести к понедельнику.',
      sourceLabel: 'Telegram · Группа БИВТ-24',
      reminders: [1440],
      subtasks: [],
      rescheduleHistory: [],
      createdAt: now,
    },
  ];
}

export function getDemoPresets(): DemoPreset[] {
  const in4 = isoOffset(4);
  const [, m4, d4] = in4.split('-');
  const in9 = isoOffset(9);
  const [, m9, d9] = in9.split('-');
  const in12 = isoOffset(12);
  const [, m12, d12] = in12.split('-');

  return [
    {
      id: 'preset-student-chat',
      badge: 'Расписание + Перенос',
      title: 'Чат группы БИВТ-24',
      subtitle: 'Понимает «к следующей паре» и находит перенос лабы №3',
      sourceLabel: 'Скрин Telegram · БИВТ-24',
      chatHeader: 'БИВТ-24 · Учебный чат',
      chatSub: '29 участников',
      rawText: `Ребят, сдать типовой расчёт №5 по матану нужно к следующей паре по матану!\nВажно: защиту лабы №3 по физике перенесли на ${d4}.${m4} в 11:30 в ауд. Ф-108.`,
      messages: [
        {
          sender: 'Алина (староста)',
          time: '14:12',
          accent: '#0071E3',
          text: 'Ребят, сдать типовой расчёт №5 по матану нужно к следующей паре по матану!',
        },
        {
          sender: 'Алина (староста)',
          time: '14:13',
          accent: '#FF3B30',
          text: `Важно: защиту лабы №3 по физике перенесли на ${d4}.${m4} в 11:30 в ауд. Ф-108.`,
        },
      ],
      highlights: [
        { x: 0.08, y: 0.25, w: 0.82, h: 0.23, label: 'Матанализ · к следующей паре' },
        { x: 0.08, y: 0.54, w: 0.84, h: 0.25, label: `Перенос лабы №3 → ${d4}.${m4}` },
      ],
    },
    {
      id: 'preset-exams',
      badge: 'Несколько дат сразу',
      title: 'Расписание зачётной недели',
      subtitle: 'Вытаскивает 3 экзамена и теста с аудиториями за 1 проход',
      sourceLabel: 'Скрин портала · Сессия',
      chatHeader: 'Деканат · Объявления',
      chatSub: 'Официальный канал',
      rawText: `- Зачёт по алгоритмам и структурам данных — ${d4}.${m4} в 10:00, ауд. К-301\n- Контрольная по английскому (Listening & Essay) — ${d9}.${m9} в 12:00\n- Экзамен по математическому анализу — ${d12}.${m12} в 09:30, ауд. Г-402`,
      messages: [
        {
          sender: 'Учебный офис',
          time: '09:40',
          accent: '#5856D6',
          text: `Обновлённый график сдачи:\n• Зачёт по алгоритмам — ${d4}.${m4} в 10:00 (К-301)\n• Контрольная по английскому — ${d9}.${m9} в 12:00\n• Экзамен по матанализу — ${d12}.${m12} в 09:30 (Г-402)`,
        },
      ],
      highlights: [
        { x: 0.08, y: 0.34, w: 0.80, h: 0.13, label: `Алгоритмы · ${d4}.${m4}` },
        { x: 0.08, y: 0.49, w: 0.82, h: 0.13, label: `Английский · ${d9}.${m9}` },
        { x: 0.08, y: 0.64, w: 0.82, h: 0.13, label: `Матанализ · ${d12}.${m12}` },
      ],
    },
    {
      id: 'preset-freelance',
      badge: 'Работа / Фриланс',
      title: 'Переписка с клиентом',
      subtitle: 'Фиксирует дедлайн правок и созвон по макету',
      sourceLabel: 'Скрин чата · Дизайн-проект',
      chatHeader: 'Максим · Product Lead',
      chatSub: 'был(а) недавно',
      rawText: `Привет! Пришли финальный макет лендинга в Figma завтра до 19:00.\nИ давай сделаем созвон по запуску в пятницу в 15:30 в Zoom.`,
      messages: [
        {
          sender: 'Максим',
          time: '18:05',
          accent: '#C96A00',
          text: 'Привет! Пришли финальный макет лендинга в Figma завтра до 19:00.',
        },
        {
          sender: 'Максим',
          time: '18:06',
          accent: '#0071E3',
          text: 'И давай сделаем созвон по запуску в пятницу в 15:30 в Zoom.',
        },
      ],
      highlights: [
        { x: 0.08, y: 0.26, w: 0.82, h: 0.22, label: 'Макет Figma · завтра 19:00' },
        { x: 0.08, y: 0.55, w: 0.78, h: 0.21, label: 'Созвон Zoom · пятница 15:30' },
      ],
    },
    {
      id: 'preset-parents',
      badge: 'Родительский чат',
      title: 'Школьный чат 5 «Б»',
      subtitle: 'Отделяет дела и собрание от сотен сообщений',
      sourceLabel: 'Скрин · Родительский чат',
      chatHeader: '5 «Б» · Родители',
      chatSub: '34 участника',
      rawText: `Уважаемые родители! Родительское собрание в четверг в 18:30 в каб. 212.\nДо понедельника нужно принести зимнюю поделку на школьную выставку.`,
      messages: [
        {
          sender: 'Елена Викторовна',
          time: '19:22',
          accent: '#008B8B',
          text: 'Уважаемые родители! Родительское собрание в четверг в 18:30 в каб. 212.',
        },
        {
          sender: 'Елена Викторовна',
          time: '19:23',
          accent: '#248A3D',
          text: 'До понедельника нужно принести зимнюю поделку на школьную выставку.',
        },
      ],
      highlights: [
        { x: 0.08, y: 0.26, w: 0.84, h: 0.23, label: 'Собрание · Чт 18:30' },
        { x: 0.08, y: 0.55, w: 0.82, h: 0.22, label: 'Поделка · до Пн' },
      ],
    },
  ];
}
