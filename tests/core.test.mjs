import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTextToEvents, generateSubtasks } from '../shared/parser.mjs';
import { buildIcsCalendar, buildGoogleCalendarUrl } from '../shared/ics.mjs';

const SUBJECTS = [
  { id: '1', name: 'Матанализ', color: '#0071E3', visible: true },
  { id: '2', name: 'Физика', color: '#FF3B30', visible: true },
  { id: '3', name: 'Алгоритмы', color: '#5856D6', visible: true },
  { id: '4', name: 'Работа', color: '#C96A00', visible: true },
];

const TIMETABLE = [
  { id: 't1', dayOfWeek: 1, startTime: '10:10', endTime: '11:40', subject: 'Матанализ', room: 'Г-402', kind: 'lecture' },
  { id: 't2', dayOfWeek: 4, startTime: '13:30', endTime: '15:00', subject: 'Матанализ', room: 'Г-218', kind: 'practice' },
  { id: 't3', dayOfWeek: 2, startTime: '10:10', endTime: '11:40', subject: 'Физика', room: 'Ф-108', kind: 'lab' },
];

test('resolves "к следующей паре по матану" using base timetable', () => {
  // 2026-12-16 is Wednesday (ISO day 3) -> next Матанализ is Thursday 2026-12-17 at 13:30
  const ref = new Date('2026-12-16T12:00:00');
  const out = parseTextToEvents({
    text: 'Ребят, сдать типовой расчёт №5 по матану к следующей паре по матану!',
    referenceDate: ref,
    subjects: SUBJECTS,
    timetable: TIMETABLE,
    existingEvents: [],
  });

  assert.equal(out.length, 1);
  assert.equal(out[0].subject, 'Матанализ');
  assert.equal(out[0].date, '2026-12-17');
  assert.equal(out[0].time, '13:30');
  assert.match(out[0].resolutionNote || '', /базовому расписанию/i);
});

test('detects reschedule conflict against existing lab event', () => {
  const ref = new Date('2026-12-16T12:00:00');
  const existing = [
    {
      id: 'ev-lab3',
      title: 'Лабораторная №3 — Интерференция света',
      subject: 'Физика',
      date: '2026-12-17',
      time: '10:10',
      completed: false,
    },
  ];

  const out = parseTextToEvents({
    text: 'Важно: защиту лабы №3 по физике перенесли на 22.12 в 11:30 в ауд. Ф-108.',
    referenceDate: ref,
    subjects: SUBJECTS,
    timetable: TIMETABLE,
    existingEvents: existing,
  });

  assert.equal(out.length, 1);
  assert.equal(out[0].date, '2026-12-22');
  assert.equal(out[0].time, '11:30');
  assert.ok(out[0].conflict, 'Expected conflict match for lab 3');
  assert.equal(out[0].conflict.matchedEventId, 'ev-lab3');
  assert.equal(out[0].resolutionMode, 'update');
});

test('extracts multiple exam deadlines from multi-line schedule', () => {
  const ref = new Date('2026-12-16T12:00:00');
  const out = parseTextToEvents({
    text: [
      '- Зачёт по алгоритмам — 20.12 в 10:00',
      '- Контрольная по физике — 24 декабря в 12:00',
      '- Экзамен по матану — 28.12 в 09:30',
    ].join('\n'),
    referenceDate: ref,
    subjects: SUBJECTS,
    timetable: TIMETABLE,
    existingEvents: [],
  });

  assert.equal(out.length, 3);
  assert.equal(out[0].subject, 'Алгоритмы');
  assert.equal(out[0].date, '2026-12-20');
  assert.equal(out[1].subject, 'Физика');
  assert.equal(out[1].date, '2026-12-24');
  assert.equal(out[2].subject, 'Матанализ');
  assert.equal(out[2].date, '2026-12-28');
  assert.equal(out[2].type, 'exam');
});

test('generates valid RFC 5545 .ics calendar and Google Calendar URL', () => {
  const ev = {
    id: 'test-1',
    title: 'Сдать курсовую',
    subject: 'Алгоритмы',
    date: '2026-12-25',
    time: '18:00',
    notes: 'Загрузить PDF на портал',
    reminders: [4320, 1440],
    subtasks: generateSubtasks('project', 'Сдать курсовую'),
    completed: false,
  };
  const ics = buildIcsCalendar([ev]);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:20261225T180000/);
  assert.match(ics, /TRIGGER:-PT4320M/);
  assert.match(ics, /TRIGGER:-PT1440M/);
  assert.match(ics, /END:VCALENDAR/);

  const gUrl = buildGoogleCalendarUrl(ev);
  assert.match(gUrl, /^https:\/\/calendar\.google\.com\/calendar\/render\?/);
  assert.match(gUrl, /20261225T180000/);
});
