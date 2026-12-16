// RFC 5545 compliant iCalendar (.ics) generator with VALARM smart reminders

function escapeIcsText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDateTime(dateStr, timeStr = '12:00') {
  const cleanDate = (dateStr || '').replace(/-/g, '');
  const [h = '12', m = '00'] = (timeStr || '12:00').split(':');
  return `${cleanDate}T${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
}

function addHourToIcs(dateStr, timeStr = '12:00') {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h = 12, mi = 0] = (timeStr || '12:00').split(':').map(Number);
  const dt = new Date(y, mo - 1, d, h + 1, mi, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

export function buildIcsCalendar(events = [], calendarName = 'Daymark — Дедлайны и расписание') {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daymark//Smart Schedule Calendar//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    if (!ev.date) continue;
    const uid = `${ev.id || Math.random().toString(36).slice(2)}@daymark.local`;
    const dtStart = toIcsDateTime(ev.date, ev.time || '18:00');
    const dtEnd = addHourToIcs(ev.date, ev.time || '18:00');
    const summary = ev.subject ? `[${ev.subject}] ${ev.title}` : ev.title;
    const descParts = [];
    if (ev.notes) descParts.push(ev.notes);
    if (ev.subtasks?.length) {
      descParts.push(
        'Этапы:\n' + ev.subtasks.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.text}`).join('\n')
      );
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (descParts.length) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
    }
    if (ev.subject) {
      lines.push(`CATEGORIES:${escapeIcsText(ev.subject)}`);
    }
    lines.push(`STATUS:${ev.completed ? 'COMPLETED' : 'CONFIRMED'}`);

    const reminders = Array.isArray(ev.reminders) && ev.reminders.length > 0 ? ev.reminders : [1440];
    for (const mins of reminders) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-PT${Math.max(5, Number(mins) || 60)}M`);
      lines.push(`DESCRIPTION:${escapeIcsText(`Напоминание: ${summary}`)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildGoogleCalendarUrl(ev) {
  const dtStart = toIcsDateTime(ev.date, ev.time || '18:00');
  const dtEnd = addHourToIcs(ev.date, ev.time || '18:00');
  const title = ev.subject ? `[${ev.subject}] ${ev.title}` : ev.title;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${dtStart}/${dtEnd}`,
    details: ev.notes || ev.sourceQuote || 'Создано в Daymark',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
