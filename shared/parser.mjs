// Shared intelligent parser for Russian & English chat messages, schedules, and OCR output.
// Used identically by the Web App, Sync Server, Chrome Extension, and Telegram Bot.

const MONTHS_RU = {
  январ: 0, янв: 0, jan: 0, january: 0,
  феврал: 1, февр: 1, фев: 1, feb: 1, february: 1,
  март: 2, мар: 2, mar: 2, march: 2,
  апрел: 3, апр: 3, apr: 3, april: 3,
  ма: 4, мая: 4, май: 4, мае: 4, may: 4,
  июн: 5, jun: 5, june: 5,
  июл: 6, jul: 6, july: 6,
  август: 7, авг: 7, aug: 7, august: 7,
  сентябр: 8, сент: 8, сен: 8, sep: 8, sept: 8, september: 8,
  октябр: 9, окт: 9, oct: 9, october: 9,
  ноябр: 10, нояб: 10, ноя: 10, nov: 10, november: 10,
  декабр: 11, дек: 11, dec: 11, december: 11,
};

// 1 = Mon ... 7 = Sun (ISO weekday)
const W = '[а-яёa-z]*';
const WB_L = '(?:^|[^а-яёa-z0-9])';
const WB_R = '(?=$|[^а-яёa-z0-9])';

const WEEKDAYS_RU = [
  { iso: 1, patterns: [new RegExp(`${WB_L}понедельник${W}${WB_R}`, 'i'), new RegExp(`${WB_L}пн${WB_R}`, 'i'), /\bmonday\b/i, /\bmon\b/i] },
  { iso: 2, patterns: [new RegExp(`${WB_L}вторник${W}${WB_R}`, 'i'), new RegExp(`${WB_L}вт${WB_R}`, 'i'), /\btuesday\b/i, /\btue\b/i] },
  { iso: 3, patterns: [new RegExp(`${WB_L}сред[уаеы]${WB_R}`, 'i'), new RegExp(`${WB_L}ср${WB_R}`, 'i'), /\bwednesday\b/i, /\bwed\b/i] },
  { iso: 4, patterns: [new RegExp(`${WB_L}четверг${W}${WB_R}`, 'i'), new RegExp(`${WB_L}чт${WB_R}`, 'i'), /\bthursday\b/i, /\bthu\b/i] },
  { iso: 5, patterns: [new RegExp(`${WB_L}пятниц${W}${WB_R}`, 'i'), new RegExp(`${WB_L}пт${WB_R}`, 'i'), /\bfriday\b/i, /\bfri\b/i] },
  { iso: 6, patterns: [new RegExp(`${WB_L}суббот${W}${WB_R}`, 'i'), new RegExp(`${WB_L}сб${WB_R}`, 'i'), /\bsaturday\b/i, /\bsat\b/i] },
  { iso: 7, patterns: [new RegExp(`${WB_L}воскресен${W}${WB_R}`, 'i'), new RegExp(`${WB_L}вс${WB_R}`, 'i'), /\bsunday\b/i, /\bsun\b/i] },
];

const SUBJECT_ALIASES = [
  { keywords: ['матан', 'матанализ', 'математическ', 'вышмат', 'интеграл', 'предел', 'производн'], name: 'Матанализ' },
  { keywords: ['физик', 'лаба по физ', 'оптик', 'механик', 'электромаг'], name: 'Физика' },
  { keywords: ['алгоритм', 'прог', 'python', 'c++', 'питон', 'структур данных', 'код', 'лаба по аисд', 'аисд'], name: 'Алгоритмы' },
  { keywords: ['англ', 'english', 'эссе', 'essay', 'ielts', 'презентац на англ'], name: 'Английский' },
  { keywords: ['истор', 'коллоквиум по ист', 'семинар по ист'], name: 'История' },
  { keywords: ['эконом', 'микроэконом', 'макроэконом'], name: 'Экономика' },
  { keywords: ['дизайн', 'клиент', 'макет', 'figma', 'фигм', 'созвон', 'лендинг', 'правк', 'договор', 'счёт', 'оплат'], name: 'Работа' },
  { keywords: ['школ', 'родительск', 'собрани', 'поделк', 'сменк', 'учитель', 'классный', 'экскурси'], name: 'Семья и школа' },
];

export function formatIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIsoWeekday(date) {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function addDays(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function nextWeekdayDate(refDate, targetIso, forceNextWeek = false) {
  const currentIso = getIsoWeekday(refDate);
  let diff = targetIso - currentIso;
  if (diff <= 0) diff += 7;
  if (forceNextWeek && diff < 7) diff += 7;
  return addDays(refDate, diff);
}

function resolveNextTimetableSlot(refDate, subjectName, timetable = []) {
  if (!subjectName || !Array.isArray(timetable) || timetable.length === 0) return null;
  const normTarget = subjectName.toLowerCase();
  const matchingSlots = timetable.filter((slot) => {
    const slotSubj = (slot.subject || '').toLowerCase();
    return slotSubj === normTarget || slotSubj.includes(normTarget) || normTarget.includes(slotSubj);
  });
  if (matchingSlots.length === 0) return null;

  const currentIso = getIsoWeekday(refDate);
  const currentMinutes = refDate.getHours() * 60 + refDate.getMinutes();

  let best = null;
  for (const slot of matchingSlots) {
    const [h, m] = (slot.startTime || '10:00').split(':').map(Number);
    const slotMinutes = (h || 10) * 60 + (m || 0);
    let deltaDays = slot.dayOfWeek - currentIso;
    if (deltaDays < 0 || (deltaDays === 0 && slotMinutes <= currentMinutes + 30)) {
      deltaDays += 7;
    }
    const candidateDate = addDays(refDate, deltaDays);
    if (!best || deltaDays < best.deltaDays || (deltaDays === best.deltaDays && slotMinutes < best.slotMinutes)) {
      best = {
        date: formatIsoDate(candidateDate),
        time: slot.startTime || '10:00',
        deltaDays,
        slotMinutes,
        room: slot.room || '',
        dayOfWeek: slot.dayOfWeek,
      };
    }
  }
  return best;
}

const WEEKDAY_SHORT_RU = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function detectSubject(text, subjects = []) {
  const lower = text.toLowerCase();

  // 1. Direct match against user's configured subjects first
  for (const subj of subjects) {
    const name = typeof subj === 'string' ? subj : subj.name;
    if (!name) continue;
    const norm = name.toLowerCase();
    if (lower.includes(norm)) return { subject: name, confident: true };
    const stem = norm.slice(0, Math.max(4, norm.length - 2));
    if (stem.length >= 4 && lower.includes(stem)) return { subject: name, confident: true };
  }

  // 2. Match known aliases and map back to user's subject if similar
  for (const entry of SUBJECT_ALIASES) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      const existing = subjects.find((s) => {
        const n = (typeof s === 'string' ? s : s.name).toLowerCase();
        return n.includes(entry.name.toLowerCase().slice(0, 4)) || entry.name.toLowerCase().includes(n.slice(0, 4));
      });
      return {
        subject: existing ? (typeof existing === 'string' ? existing : existing.name) : entry.name,
        confident: true,
      };
    }
  }

  return { subject: 'Личное', confident: false };
}

export function detectEventType(text) {
  const lower = text.toLowerCase();
  if (/(экзамен|зач[её]т|коллоквиум|контрольн|к\/р|(^|[^а-яё])кр([^а-яё]|$)|тест|рубежк|экз([^а-яё]|$))/i.test(lower)) return 'exam';
  if (/(лабораторн|лаб[ауые]?([^а-яё]|$)|практикум|отч[её]т по лаб)/i.test(lower)) return 'lab';
  if (/(курсов|курсач|проект|презентац|доклад|диплом|макет|лендинг|релиз|эссе)/i.test(lower)) return 'project';
  if (/(созвон|встреч|собрани|консультац|zoom|meet|звонок|врач|при[её]м)/i.test(lower)) return 'meeting';
  return 'homework';
}

export function defaultRemindersForType(type) {
  switch (type) {
    case 'exam':
      return [10080, 4320, 1440]; // 7d, 3d, 1d
    case 'project':
      return [10080, 4320, 1440];
    case 'lab':
      return [2880, 1440, 180]; // 2d, 1d, 3h
    case 'meeting':
      return [1440, 60, 15]; // 1d, 1h, 15m
    default:
      return [1440, 180]; // 1d, 3h
  }
}

export function generateSubtasks(type, title = '') {
  const idBase = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const mk = (text, idx) => ({ id: `${idBase}-${idx}`, text, done: false });
  switch (type) {
    case 'exam':
      return [
        mk('Собрать список билетов и конспекты', 1),
        mk('Разобрать сложные темы и формулы', 2),
        mk('Прорешать прошлые варианты / тесты', 3),
        mk('Повторить ключевые определения за день до сдачи', 4),
      ];
    case 'project':
      return [
        mk('Зафиксировать требования и структуру', 1),
        mk('Собрать черновую версию / прототип', 2),
        mk('Проверить оформление и внести правки', 3),
        mk('Экспортировать и отправить финальную версию', 4),
      ];
    case 'lab':
      return [
        mk('Изучить методичку и исходные данные', 1),
        mk('Выполнить расчёты / написать код', 2),
        mk('Оформить отчёт и графики', 3),
        mk('Подготовиться к защите у преподавателя', 4),
      ];
    case 'meeting':
      return [
        mk('Подготовить вопросы и материалы к встрече', 1),
        mk('Проверить ссылку / место за 15 минут', 2),
      ];
    default:
      return [
        mk(`Прочитать условие: ${title.slice(0, 42) || 'задание'}`, 1),
        mk('Выполнить основную часть', 2),
        mk('Проверить и загрузить работу до дедлайна', 3),
      ];
  }
}

function extractTime(text, matchedDate = null) {
  const cleaned = matchedDate ? text.replace(matchedDate, ' ') : text;
  // 1. Prefer explicit HH:MM (colon)
  const colonMatch = cleaned.match(/(?:в|до|к|с|at|by)?\s*([01]?\d|2[0-3]):([0-5]\d)(?=$|[^0-9])/i);
  if (colonMatch) {
    return {
      time: `${String(Number(colonMatch[1])).padStart(2, '0')}:${colonMatch[2]}`,
      matched: colonMatch[0].trim(),
    };
  }
  // 2. Dotted time only when explicitly prefixed ("в 18.00", "до 14.30")
  const dotMatch = cleaned.match(/(?:^|[^а-яёa-z])(?:в|до|к|с)\s+([01]?\d|2[0-3])\.([0-5]\d)(?=$|[^0-9.])/i);
  if (dotMatch) {
    return {
      time: `${String(Number(dotMatch[1])).padStart(2, '0')}:${dotMatch[2]}`,
      matched: dotMatch[0].trim(),
    };
  }
  // 3. Spoken hour ("в 9 утра", "в 6 вечера", "к 15 часам")
  const hourWord = cleaned.match(/(?:^|[^а-яёa-z])(?:в|до|к)\s+([01]?\d|2[0-3])\s*(?:час[а-яё]*|утр[а-яё]*|вечер[а-яё]*|дня)/i);
  if (hourWord) {
    let h = Number(hourWord[1]);
    if (/вечер|дня/i.test(hourWord[0]) && h < 12) h += 12;
    return {
      time: `${String(h).padStart(2, '0')}:00`,
      matched: hourWord[0].trim(),
    };
  }
  return { time: null, matched: null };
}

function extractDate(text, refDate, subjectName, timetable) {
  const lower = text.toLowerCase();

  // 1. ISO date YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})-(0?\d|1[0-2])-(0?\d|[12]\d|3[01])\b/);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    return { date: formatIsoDate(d), matched: isoMatch[0], confident: true, note: null };
  }

  // 2. DD.MM(.YYYY) or DD/MM(.YYYY)
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[./](0?[1-9]|1[0-2])(?:[./](20\d{2}|\d{2}))?\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    let year = refDate.getFullYear();
    if (dmyMatch[3]) {
      year = dmyMatch[3].length === 2 ? 2000 + Number(dmyMatch[3]) : Number(dmyMatch[3]);
    } else {
      const candidate = new Date(year, month, day);
      // If more than 45 days in the past, assume next year (e.g. December -> January)
      if ((refDate.getTime() - candidate.getTime()) / 86400000 > 45) {
        year += 1;
      }
    }
    return {
      date: formatIsoDate(new Date(year, month, day)),
      matched: dmyMatch[0],
      confident: true,
      note: null,
    };
  }

  // 3. "18 декабря", "5 янв", "25 мая 2027"
  const monthNamesPattern = Object.keys(MONTHS_RU).sort((a, b) => b.length - a.length).join('|');
  const namedMonthRegex = new RegExp(`\\b(0?[1-9]|[12]\\d|3[01])(?:-?(?:го|е|ое))?\\s+(${monthNamesPattern})[а-яa-z]*(?:\\s+(20\\d{2}))?`, 'i');
  const namedMatch = text.match(namedMonthRegex);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const monthKey = namedMatch[2].toLowerCase();
    const month = MONTHS_RU[monthKey];
    let year = namedMatch[3] ? Number(namedMatch[3]) : refDate.getFullYear();
    if (!namedMatch[3]) {
      const candidate = new Date(year, month, day);
      if ((refDate.getTime() - candidate.getTime()) / 86400000 > 45) {
        year += 1;
      }
    }
    return {
      date: formatIsoDate(new Date(year, month, day)),
      matched: namedMatch[0],
      confident: true,
      note: null,
    };
  }

  // 4. Timetable-aware relative ("к следующей паре", "на следующей практике", "к уроку")
  const ttRelRegex = /(следующ[а-яё]*\s+(?:пар[а-яё]*|занят[а-яё]*|урок[а-яё]*|практик[а-яё]*|лекц[а-яё]*|семинар[а-яё]*)|к\s+(?:пар[а-яё]*|урок[а-яё]*|практик[а-яё]*|семинар[а-яё]*))/i;
  if (ttRelRegex.test(lower)) {
    const slot = resolveNextTimetableSlot(refDate, subjectName, timetable);
    if (slot) {
      return {
        date: slot.date,
        timeFromTimetable: slot.time,
        matched: text.match(ttRelRegex)?.[0] || 'к следующей паре',
        confident: true,
        note: `Определено по базовому расписанию (${WEEKDAY_SHORT_RU[slot.dayOfWeek]}, ${slot.time}${slot.room ? `, ауд. ${slot.room}` : ''})`,
      };
    }
  }

  // 5. Explicit relative phrases
  if (/(?:^|[^а-яё])послезавтра(?=$|[^а-яё])/i.test(lower)) {
    return { date: formatIsoDate(addDays(refDate, 2)), matched: 'послезавтра', confident: true, note: null };
  }
  if (/(?:^|[^а-яё])завтра(?=$|[^а-яё])|\btomorrow\b/i.test(lower)) {
    return { date: formatIsoDate(addDays(refDate, 1)), matched: 'завтра', confident: true, note: null };
  }
  if (/(?:^|[^а-яё])сегодня(?=$|[^а-яё])|\btoday\b/i.test(lower)) {
    return { date: formatIsoDate(refDate), matched: 'сегодня', confident: true, note: null };
  }
  const inDaysMatch = lower.match(/через\s+(\d+)\s+(?:дн|ден)/i);
  if (inDaysMatch) {
    const n = Number(inDaysMatch[1]);
    return { date: formatIsoDate(addDays(refDate, n)), matched: inDaysMatch[0], confident: true, note: null };
  }
  if (/через\s+недел|на\s+следующей\s+недел/i.test(lower)) {
    // Check if weekday is also specified ("на следующей неделе в среду")
    for (const wd of WEEKDAYS_RU) {
      if (wd.patterns.some((p) => p.test(lower))) {
        return {
          date: formatIsoDate(nextWeekdayDate(refDate, wd.iso, true)),
          matched: text.match(/через\s+недел[а-яё]*|на\s+следующей\s+недел[а-яё]*/i)?.[0] || 'через неделю',
          confident: true,
          note: null,
        };
      }
    }
    return { date: formatIsoDate(addDays(refDate, 7)), matched: 'через неделю', confident: true, note: null };
  }
  if (/до\s+конца\s+недел/i.test(lower)) {
    return { date: formatIsoDate(nextWeekdayDate(refDate, 5)), matched: 'до конца недели', confident: true, note: 'Поставлено на пятницу' };
  }

  // 6. Weekday ("в пятницу", "во вторник", "к четвергу")
  for (const wd of WEEKDAYS_RU) {
    for (const pattern of wd.patterns) {
      const m = text.match(pattern);
      if (m) {
        return {
          date: formatIsoDate(nextWeekdayDate(refDate, wd.iso)),
          matched: m[0],
          confident: true,
          note: null,
        };
      }
    }
  }

  // 7. Day number only ("до 25-го", "на 24 число")
  const dayOnly = text.match(/(?:до|на|к)\s+([12]?\d|3[01])(?:-?(?:го|е|ое)|\s+числ)/i);
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    let month = refDate.getMonth();
    let year = refDate.getFullYear();
    if (day < refDate.getDate()) {
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }
    return {
      date: formatIsoDate(new Date(year, month, day)),
      matched: dayOnly[0],
      confident: false,
      note: 'Месяц определён автоматически — проверьте дату',
    };
  }

  // Fallback: 2 days from now, marked low confidence so user checks it
  return {
    date: formatIsoDate(addDays(refDate, 2)),
    matched: null,
    confident: false,
    note: 'Дата не найдена в тексте — выберите нужный день',
  };
}

function cleanTitle(rawLine, matchedDate, matchedTime) {
  let t = rawLine
    .replace(/^\s*[-•*—\d.)]+\s*/, '')
    .replace(/^(?:привет|ребят[аы]?|всем привет|коллеги|уважаемые родители|внимание|срочно|напоминаю|важно)[!,.\s:—-]+/gi, '')
    .replace(/^[А-ЯA-ZЁ][а-яa-zё]+(?:\s+[А-ЯA-ZЁ][а-яa-zё]+)?\s*(?:\(\d{1,2}:\d{2}\)|\[\d{1,2}:\d{2}\]|\d{1,2}:\d{2})?:\s*/, '')
    .trim();

  // Keep concise readable headline
  t = t.replace(/\s+/g, ' ');
  if (t.length > 88) {
    const sentenceEnd = t.indexOf('.');
    if (sentenceEnd > 18 && sentenceEnd < 88) {
      t = t.slice(0, sentenceEnd);
    } else {
      t = t.slice(0, 85).trim() + '…';
    }
  }
  if (!t) t = 'Новая задача';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function findMatchingExistingEvent(candidate, existingEvents = []) {
  if (!Array.isArray(existingEvents) || existingEvents.length === 0) return null;
  const candText = `${candidate.title} ${candidate.notes || ''}`.toLowerCase();
  const isRescheduleText = /(перенес|перенос|сдвин|новая дата|вместо|отложил|продлил)/i.test(candText);

  const subjStem = (candidate.subject || '').toLowerCase().slice(0, 5);
  const stopWords = new Set([
    'сдать', 'нужно', 'дедлайн', 'перенесли', 'завтра', 'через', 'неделю', 'ребята',
    'следующей', 'паре', 'важно', 'срочно', 'матан', 'матану', 'физике', 'алгоритмам',
  ]);

  const candNums = (candText.match(/(?:№|#)\s*\d+/g) || []).map((n) => n.replace(/\D/g, ''));
  const candTokens = candText
    .replace(/[^a-zа-яё0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w) && (!subjStem || !w.startsWith(subjStem)));

  let bestMatch = null;
  let bestScore = 0;

  for (const ev of existingEvents) {
    if (ev.completed) continue;
    let score = 0;
    const evTitle = (ev.title || '').toLowerCase();
    const sameSubject = ev.subject && candidate.subject && ev.subject.toLowerCase() === candidate.subject.toLowerCase();
    if (!sameSubject) continue;
    score += 2;

    // Matching task/lab number (e.g., №3 == №3) is a strong match; mismatching numbers (№5 != №3) disqualifies!
    const evNums = (evTitle.match(/(?:№|#)\s*\d+/g) || []).map((n) => n.replace(/\D/g, ''));
    if (candNums.length > 0 && evNums.length > 0) {
      const numMatch = candNums.some((n) => evNums.includes(n));
      if (!numMatch) continue;
      score += 5;
    }

    // Compare strictly against existing event TITLE (not subject name!)
    let sharedWords = 0;
    for (const tok of candTokens) {
      const stem = tok.slice(0, Math.min(tok.length, 4));
      if (stem.length >= 4 && evTitle.includes(stem)) sharedWords += 1;
    }
    score += sharedWords * 2;

    if (isRescheduleText && sharedWords >= 1) {
      score += 3;
    }

    if (score >= 6 && score > bestScore) {
      bestScore = score;
      bestMatch = ev;
    }
  }

  if (!bestMatch) return null;
  return {
    matchedEventId: bestMatch.id,
    matchedEventTitle: bestMatch.title,
    previousDate: bestMatch.date,
    previousTime: bestMatch.time,
    isReschedule: isRescheduleText || bestMatch.date !== candidate.date,
  };
}

function splitIntoChunks(rawText) {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  // Check if lines look like distinct list items or schedule entries
  const meaningfulChunks = [];
  let buffer = [];

  const looksLikeTaskStart = (line) =>
    /^([-•*—]|\d+[.)]|⚡|📌|❗|✅|🔥)/.test(line) ||
    /(\d{1,2}[./]\d{1,2}|\d{1,2}\s+(?:янв|фев|мар|апр|ма[яй]|июн|июл|авг|сен|окт|ноя|дек)|понедельник|вторник|сред[ау]|четверг|пятниц|суббот|завтра|послезавтра|следующ[а-яё]*\s+пар|перенес)/i.test(line);

  for (const line of lines) {
    // Skip pure chat metadata lines like "Чат группы БИВТ-24" or timestamps alone
    if (/^\d{1,2}:\d{2}$/.test(line)) continue;
    if (/^(вчера|сегодня|\d+\s+участник)/i.test(line) && line.length < 28) continue;

    if (looksLikeTaskStart(line) && buffer.length > 0) {
      meaningfulChunks.push(buffer.join(' '));
      buffer = [line];
    } else if (looksLikeTaskStart(line) && buffer.length === 0) {
      buffer.push(line);
    } else {
      // Attach continuation lines to current chunk unless buffer already looks complete and has a date
      if (buffer.length > 0 && buffer.join(' ').length > 90) {
        meaningfulChunks.push(buffer.join(' '));
        buffer = [line];
      } else {
        buffer.push(line);
      }
    }
  }
  if (buffer.length > 0) meaningfulChunks.push(buffer.join(' '));

  // Filter out greeting-only lines that have no task keywords or dates
  const filtered = meaningfulChunks.filter((chunk) => {
    if (meaningfulChunks.length === 1) return true;
    return (
      chunk.length > 10 &&
      /(сда|дз|дом|лаб|экз|зач|тест|контрол|курс|проект|созвон|встреч|собрани|принес|купи|подгот|отч|макет|перенес|к\s+пар|\d{1,2}[./]\d{1,2}|\d{1,2}\s+(?:янв|фев|мар|апр|ма|июн|июл|авг|сен|окт|ноя|дек)|завтра|пятниц|четверг|среду|вторник|понедельник)/i.test(
        chunk
      )
    );
  });

  return filtered.length > 0 ? filtered : [normalized];
}

/**
 * Main offline/hybrid extraction engine.
 * @param {object} params
 * @param {string} params.text
 * @param {string|Date} [params.referenceDate]
 * @param {Array} [params.subjects]
 * @param {Array} [params.timetable]
 * @param {Array} [params.existingEvents]
 * @param {string} [params.sourceImage]
 * @param {string} [params.sourceLabel]
 */
export function parseTextToEvents({
  text,
  referenceDate = new Date(),
  subjects = [],
  timetable = [],
  existingEvents = [],
  sourceImage = null,
  sourceLabel = 'Вставленный текст',
}) {
  const refDate = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const chunks = splitIntoChunks(text || '');
  const results = [];

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    const subjInfo = detectSubject(chunk, subjects);
    const dateInfo = extractDate(chunk, refDate, subjInfo.subject, timetable);
    const timeInfo = extractTime(chunk, dateInfo.matched);
    const type = detectEventType(chunk);
    const title = cleanTitle(chunk, dateInfo.matched, timeInfo.matched);

    const time = timeInfo.time || dateInfo.timeFromTimetable || (type === 'meeting' ? '15:00' : '23:59');
    const uncertainFields = [];
    if (!dateInfo.confident) uncertainFields.push('date');
    if (!subjInfo.confident) uncertainFields.push('subject');

    const daysUntil = Math.round(
      (new Date(`${dateInfo.date}T12:00:00`).getTime() - new Date(`${formatIsoDate(refDate)}T12:00:00`).getTime()) /
        86400000
    );
    const priority =
      type === 'exam' || type === 'project' || daysUntil <= 2 || /(срочно|важно|обязательно|финал)/i.test(chunk)
        ? 'high'
        : type === 'lab' || daysUntil <= 5
        ? 'medium'
        : 'low';

    const candidate = {
      tempId: `cand-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      selected: true,
      title,
      subject: subjInfo.subject,
      date: dateInfo.date,
      time,
      type,
      priority,
      notes: dateInfo.note ? `${dateInfo.note}\n\nИсходник: ${chunk}` : chunk,
      reminders: defaultRemindersForType(type),
      subtasks: type === 'exam' || type === 'project' || type === 'lab' ? generateSubtasks(type, title).slice(0, 3) : [],
      confidence: uncertainFields.length === 0 ? 'high' : uncertainFields.length === 1 ? 'medium' : 'low',
      uncertainFields,
      matchedDateFragment: dateInfo.matched,
      resolutionNote: dateInfo.note,
      sourceQuote: chunk,
      sourceImage,
      sourceLabel,
      conflict: null,
      resolutionMode: 'create',
    };

    const match = findMatchingExistingEvent(candidate, existingEvents);
    if (match) {
      candidate.conflict = match;
      candidate.resolutionMode = 'update';
    }

    results.push(candidate);
  }

  return results;
}
