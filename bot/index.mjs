// Daymark Telegram Bot Engine — works BOTH standalone (polling) AND embedded inside server/index.mjs (Webhook or Polling!)
import dns from 'node:dns';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from '../shared/env.mjs';
import { parseTextToEvents } from '../shared/parser.mjs';
import { buildIcsCalendar } from '../shared/ics.mjs';

dns.setDefaultResultOrder('ipv4first');
loadEnvFile();

const WEEKDAY_MAP = {
  пн: 1, понедельник: 1, mon: 1,
  вт: 2, вторник: 2, tue: 2,
  ср: 3, среда: 3, wed: 3,
  чт: 4, четверг: 4, thu: 4,
  пт: 5, пятница: 5, fri: 5,
  сб: 6, суббота: 6, sat: 6,
  вс: 7, воскресенье: 7, sun: 7,
};
const WEEKDAY_NAMES = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function escapeHtml(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function shiftIsoDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days, 12, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function formatFetchError(err) {
  const cause = err?.cause;
  if (cause?.code || cause?.message) {
    return `${err.message} (${cause.code || ''}${cause.code && cause.message ? ': ' : ''}${cause.message || ''})`;
  }
  return err?.message || String(err);
}

export function createTelegramBot({
  botToken = process.env.TELEGRAM_BOT_TOKEN,
  serverUrl = process.env.DAYMARK_SERVER_URL || `http://127.0.0.1:${process.env.PORT || process.env.DAYMARK_PORT || 3847}`,
  webUrl = process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || process.env.DAYMARK_WEB_URL || 'http://localhost:5173',
  apiBase = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org',
} = {}) {
  const SERVER_URL = serverUrl.replace(/\/$/, '');
  const WEB_URL = webUrl.replace(/\/$/, '');
  const TG_API_BASE = apiBase.replace(/\/$/, '');
  const API = `${TG_API_BASE}/bot${botToken}`;

  const pendingDrafts = new Map();
  const groupAutoScan = new Map();
  let offset = 0;
  let botUsername = process.env.TELEGRAM_BOT_USERNAME || '';

  async function tg(method, payload = {}) {
    const resp = await fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
    return data.result;
  }

  async function fetchBotUsername() {
    try {
      const me = await tg('getMe');
      if (me?.username) botUsername = me.username;
    } catch {}
    return botUsername;
  }

  function wsParamForChat(chatId) {
    return `tg_${String(chatId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }

  async function tgSendIcsFile(chatId, icsContent, caption) {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
    form.append('document', new Blob([icsContent], { type: 'text/calendar' }), 'daymark-calendar.ics');
    const resp = await fetch(`${API}/sendDocument`, { method: 'POST', body: form });
    const data = await resp.json();
    if (!data.ok) throw new Error(`Telegram sendDocument: ${data.description}`);
    return data.result;
  }

  async function fetchStore(ws) {
    try {
      const r = await fetch(`${SERVER_URL}/api/state?ws=${encodeURIComponent(ws)}`);
      if (r.ok) return await r.json();
    } catch {}
    return { events: [], subjects: [], timetable: [] };
  }

  async function fetchHealth() {
    try {
      const r = await fetch(`${SERVER_URL}/api/health`);
      if (r.ok) return await r.json();
    } catch {}
    return null;
  }

  async function downloadFileAsDataUrl(fileId, mimeType = 'image/jpeg') {
    const fileInfo = await tg('getFile', { file_id: fileId });
    const url = `${TG_API_BASE}/file/bot${botToken}/${fileInfo.file_path}`;
    const resp = await fetch(url);
    const buf = Buffer.from(await resp.arrayBuffer());
    return `data:${mimeType};base64,${buf.toString('base64')}`;
  }

  async function parseViaServerOrLocal({ text, imageBase64, mimeType, sourceLabel, userId, ws }) {
    try {
      const resp = await fetch(`${SERVER_URL}/api/parse?ws=${encodeURIComponent(ws)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          imageBase64,
          mimeType: mimeType || 'image/jpeg',
          sourceLabel,
          provider: 'auto',
          userId,
          ws,
          referenceDate: new Date().toISOString(),
        }),
      });
      if (resp.ok) return await resp.json();
    } catch {}

    const store = await fetchStore(ws);
    return {
      engine: 'local',
      candidates: parseTextToEvents({
        text,
        referenceDate: new Date(),
        subjects: store.subjects,
        timetable: store.timetable,
        existingEvents: store.events,
        sourceImage: imageBase64,
        sourceLabel,
      }),
    };
  }

  function formatEventLine(ev) {
    const dateShort = (ev.date || '').split('-').reverse().join('.');
    return `• <b>${dateShort}, ${escapeHtml(ev.time || '18:00')}</b> · [${escapeHtml(ev.subject)}] ${escapeHtml(ev.title)}`;
  }

  function renderDraftText(candidates, engineLabel, quota) {
    const lines = candidates.map((c) => {
      const base = formatEventLine(c);
      const conflictNote = c.conflict
        ? `\n   ↳ <i>Перенос существующей задачи (${c.conflict.previousDate.split('-').reverse().join('.')} → ${c.date.split('-').reverse().join('.')})</i>`
        : '';
      const note = c.resolutionNote ? `\n   ↳ <i>${escapeHtml(c.resolutionNote)}</i>` : '';
      return base + conflictNote + note;
    });
    const quotaStr = quota ? ` · квота AI: ${quota.remaining}/${quota.limit}` : '';
    return `<b>Daymark распознал (${escapeHtml(engineLabel)}${quotaStr}):</b>\n\n${lines.join('\n')}`;
  }

  function renderDraftKeyboard(draftId, count) {
    return {
      inline_keyboard: [
        [
          { text: `✅ В календарь (${count})`, callback_data: `ok:${draftId}` },
          { text: '📅 +1 день', callback_data: `shift:${draftId}` },
        ],
        [{ text: 'Отмена', callback_data: `no:${draftId}` }],
      ],
    };
  }

  async function setupCommands() {
    try {
      await tg('setMyCommands', {
        commands: [
          { command: 'start', description: 'О боте и статус AI' },
          { command: 'today', description: 'Задачи на сегодня' },
          { command: 'week', description: 'Дедлайны на 7 дней' },
          { command: 'urgent', description: 'Что горит в ближайшие 72 ч' },
          { command: 'ics', description: 'Скачать файл календаря (.ics)' },
          { command: 'timetable', description: 'Моё базовое расписание' },
          { command: 'digest', description: 'Дайджест недели для чата группы' },
          { command: 'group_on', description: 'Включить авто-разбор в группе' },
          { command: 'group_off', description: 'Пауза авто-разбора в группе' },
        ],
      });
    } catch (err) {
      console.warn('[Daymark Bot] setMyCommands:', formatFetchError(err));
    }
  }

  async function handleMessage(msg) {
    const chatId = msg.chat.id;
    const ws = wsParamForChat(chatId);
    const personalWebUrl = `${WEB_URL}/?ws=${encodeURIComponent(ws)}`;
    const text = (msg.text || msg.caption || '').trim();
    const cmd = text.split(/[\s@]/)[0].toLowerCase();
    const isGroup = msg.chat.type === 'group' || msg.chat.type === 'supergroup';
    const userId = `tg:${msg.from?.id || chatId}`;

    if (cmd === '/start' || cmd === '/help') {
      const [store, health] = await Promise.all([fetchStore(ws), fetchHealth()]);
      const activeCount = store.events.filter((e) => !e.completed).length;
      const aiLine = health?.sharedAi?.configured
        ? `AI Vision: <b>${escapeHtml(health.sharedAi.label)}</b>`
        : 'AI Vision: <i>локальный разбор текста</i>';

      const openBtn = WEB_URL.startsWith('https://')
        ? { inline_keyboard: [[{ text: 'Открыть мой календарь Daymark', url: personalWebUrl }]] }
        : undefined;

      return tg('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        reply_markup: openBtn,
        text: [
          '<b>Daymark — режим ясности в Telegram</b>',
          '',
          'Перешлите сюда сообщение из учебного/рабочего чата или отправьте скриншот — я сам извлеку предмет, дату, проверю переносы и добавлю задачу в ваш личный календарь.',
          '',
          '<b>Команды:</b>',
          '/today — задачи на сегодня (с кнопкой «Готово»)',
          '/urgent — горящие дедлайны (72 ч)',
          '/week — план на 7 дней',
          '/ics — файл календаря для Apple / Google Calendar',
          '/timetable — базовое расписание (/addclass Пн 10:10-11:40 Матанализ Г-402)',
          '/digest — сводка недели для пересылки в чат группы',
          '',
          aiLine,
          `Ваших активных задач: <b>${activeCount}</b>`,
        ].join('\n'),
      });
    }

    if (cmd === '/group_on') {
      groupAutoScan.set(chatId, true);
      return tg('sendMessage', {
        chat_id: chatId,
        text: 'Авто-разбор дедлайнов и скриншотов в этом чате включён. Чтобы получить сводку недели, напишите /digest.',
      });
    }

    if (cmd === '/group_off') {
      groupAutoScan.set(chatId, false);
      return tg('sendMessage', {
        chat_id: chatId,
        text: 'Авто-разбор в чате поставлен на паузу. Включить снова: /group_on.',
      });
    }

    if (cmd === '/today' || cmd === '/urgent' || cmd === '/week') {
      const store = await fetchStore(ws);
      const today = new Date().toISOString().slice(0, 10);
      const limitDays = cmd === '/today' ? 0 : cmd === '/urgent' ? 3 : 7;
      const maxIso = shiftIsoDate(today, limitDays);

      const list = store.events
        .filter((e) => !e.completed && e.date >= today && e.date <= maxIso)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

      const heading =
        cmd === '/today'
          ? 'Задачи на сегодня'
          : cmd === '/urgent'
          ? 'Горит в ближайшие 72 часа'
          : 'Дедлайны на 7 дней';

      if (list.length === 0) {
        return tg('sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text: `<b>${heading}:</b>\n\nСвободно — активных сдач на этот период нет.`,
        });
      }

      const doneButtons =
        cmd !== '/week'
          ? {
              inline_keyboard: list.slice(0, 5).map((ev) => [
                { text: `✓ Готово: ${ev.title.slice(0, 32)}`, callback_data: `done:${ev.id}` },
              ]),
            }
          : undefined;

      return tg('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        reply_markup: doneButtons,
        text: `<b>${heading} (${list.length}):</b>\n\n${list.map(formatEventLine).join('\n')}`,
      });
    }

    if (cmd === '/digest') {
      const store = await fetchStore(ws);
      const today = new Date().toISOString().slice(0, 10);
      const active = store.events
        .filter((e) => !e.completed && e.date >= today)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        .slice(0, 12);

      return tg('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text:
          active.length > 0
            ? `<b>Актуальные дедлайны · Daymark</b>\n\n${active.map(formatEventLine).join('\n')}\n\n<i>Синхронизация календаря: /ics</i>`
            : 'Актуальных дедлайнов пока нет.',
      });
    }

    if (cmd === '/timetable') {
      const store = await fetchStore(ws);
      const slots = (store.timetable || []).sort(
        (a, b) => a.dayOfWeek - b.dayOfWeek || (a.startTime || '').localeCompare(b.startTime || '')
      );
      const body =
        slots.length > 0
          ? slots
              .map(
                (s) =>
                  `• <b>${WEEKDAY_NAMES[s.dayOfWeek] || s.dayOfWeek}</b> ${s.startTime}–${s.endTime} · ${escapeHtml(s.subject)}${
                    s.room ? ` (${escapeHtml(s.room)})` : ''
                  }`
              )
              .join('\n')
          : 'Расписание пока пустое.';

      return tg('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: `<b>Базовое расписание:</b>\n\n${body}\n\nДобавить пару:\n<code>/addclass Чт 13:30-15:00 Матанализ Г-218</code>`,
      });
    }

    if (cmd === '/addclass') {
      const parts = text.replace(/^\/addclass(?:@\S+)?\s*/i, '').trim().split(/\s+/);
      if (parts.length < 3) {
        return tg('sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text: 'Формат: <code>/addclass Пн 10:10-11:40 Матанализ Г-402</code>',
        });
      }
      const dayOfWeek = WEEKDAY_MAP[parts[0].toLowerCase()];
      const [startTime, endTime = '11:40'] = parts[1].split('-');
      const subject = parts[2];
      const room = parts.slice(3).join(' ');
      if (!dayOfWeek || !/^\d{1,2}:\d{2}$/.test(startTime)) {
        return tg('sendMessage', {
          chat_id: chatId,
          parse_mode: 'HTML',
          text: 'Проверьте день и время. Пример: <code>/addclass Вт 12:00-13:30 Физика Ф-108</code>',
        });
      }
      await fetch(`${SERVER_URL}/api/timetable?ws=${encodeURIComponent(ws)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayOfWeek, startTime, endTime, subject, room, kind: 'lecture', ws }),
      });
      return tg('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: `✅ Пара добавлена: <b>${WEEKDAY_NAMES[dayOfWeek]} ${startTime}–${endTime} · ${escapeHtml(subject)}</b>${room ? ` (${escapeHtml(room)})` : ''}`,
      });
    }

    if (cmd === '/ics') {
      const store = await fetchStore(ws);
      const ics = buildIcsCalendar(store.events, 'Daymark — Дедлайны и расписание');
      const feedBase = WEB_URL.startsWith('https://') ? WEB_URL : SERVER_URL;
      const feedLink = `${feedBase}/api/calendar.ics?ws=${encodeURIComponent(ws)}`;
      return tgSendIcsFile(
        chatId,
        ics,
        `Нажмите на файл, чтобы добавить ваши задачи (${store.events.length}) в Apple / Google Calendar.\nЛичная live-ссылка: <code>${escapeHtml(feedLink)}</code>`
      );
    }

    const hasPhoto = Array.isArray(msg.photo) && msg.photo.length > 0;
    const hasImageDoc = Boolean(msg.document?.mime_type?.startsWith('image/'));
    const hasImage = hasPhoto || hasImageDoc;

    if (isGroup) {
      const enabled = groupAutoScan.get(chatId) ?? true;
      if (!enabled) return;
      if (!hasImage) {
        const looksRelevant = /(дз|домаш|дедлайн|сдать|экзамен|зач[её]т|лаб[ауы]|перенес|контрольн|к следующей паре|собрани|созвон|\d{1,2}[./]\d{1,2})/i.test(text);
        if (!looksRelevant) return;
      }
    }

    if (!text && !hasImage) return;

    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

    let imageBase64 = null;
    let mimeType = 'image/jpeg';
    if (hasPhoto) {
      const largest = msg.photo[msg.photo.length - 1];
      imageBase64 = await downloadFileAsDataUrl(largest.file_id, 'image/jpeg');
    } else if (hasImageDoc) {
      mimeType = msg.document.mime_type || 'image/png';
      imageBase64 = await downloadFileAsDataUrl(msg.document.file_id, mimeType);
    }

    const sourceLabel = msg.forward_origin
      ? 'Telegram · Пересланное сообщение'
      : isGroup
      ? `Telegram · ${msg.chat.title || 'Групповой чат'}`
      : 'Telegram-бот';

    const parsed = await parseViaServerOrLocal({ text, imageBase64, mimeType, sourceLabel, userId, ws });
    const candidates = parsed.candidates || [];
    if (candidates.length === 0) return;

    const draftId = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
    pendingDrafts.set(draftId, { candidates, engine: parsed.engine, quota: parsed.quota, ws });

    if (pendingDrafts.size > 200) {
      const oldestKey = pendingDrafts.keys().next().value;
      if (oldestKey) pendingDrafts.delete(oldestKey);
    }

    await tg('sendMessage', {
      chat_id: chatId,
      reply_to_message_id: msg.message_id,
      parse_mode: 'HTML',
      text: renderDraftText(candidates, parsed.engine, parsed.quota),
      reply_markup: renderDraftKeyboard(draftId, candidates.length),
    });
  }

  async function handleCallback(cb) {
    const [action, targetId] = (cb.data || '').split(':');
    const chatWs = wsParamForChat(cb.message.chat.id);

    if (action === 'done' && targetId) {
      await fetch(`${SERVER_URL}/api/events/${encodeURIComponent(targetId)}?ws=${encodeURIComponent(chatWs)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: true }),
      });
      await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Отмечено выполненным ✓' });
      return;
    }

    const draft = pendingDrafts.get(targetId);
    if (!draft || action === 'no') {
      pendingDrafts.delete(targetId);
      await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Отменено' });
      return tg('editMessageReplyMarkup', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        reply_markup: { inline_keyboard: [] },
      }).catch(() => {});
    }

    if (action === 'shift') {
      draft.candidates = draft.candidates.map((c) => ({ ...c, date: shiftIsoDate(c.date, 1) }));
      await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Сдвинуто на +1 день' });
      return tg('editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        parse_mode: 'HTML',
        text: renderDraftText(draft.candidates, draft.engine, draft.quota),
        reply_markup: renderDraftKeyboard(targetId, draft.candidates.length),
      });
    }

    if (action === 'ok') {
      const events = draft.candidates.map((c) => ({
        title: c.title,
        subject: c.subject,
        date: c.date,
        time: c.time,
        type: c.type,
        priority: c.priority,
        notes: c.notes,
        sourceQuote: c.sourceQuote,
        sourceImage: c.sourceImage || null,
        sourceLabel: c.sourceLabel || 'Telegram-бот',
        reminders: c.reminders,
        subtasks: c.subtasks,
        updateEventId: c.conflict && c.resolutionMode === 'update' ? c.conflict.matchedEventId : undefined,
      }));

      const draftWs = draft.ws || chatWs;
      await fetch(`${SERVER_URL}/api/events?ws=${encodeURIComponent(draftWs)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events, ws: draftWs }),
      });

      pendingDrafts.delete(targetId);
      await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Добавлено в Daymark!' });
      const personalUrl = `${WEB_URL}/?ws=${encodeURIComponent(draftWs)}`;
      await tg('editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        parse_mode: 'HTML',
        reply_markup: WEB_URL.startsWith('https://')
          ? { inline_keyboard: [[{ text: 'Открыть календарь', url: personalUrl }]] }
          : undefined,
        text: `✅ <b>Сохранено в ваш календарь Daymark (${events.length})</b>\n\n${events.map(formatEventLine).join('\n')}`,
      });
    }
  }

  async function handleUpdate(upd) {
    try {
      if (upd.message) await handleMessage(upd.message);
      if (upd.callback_query) await handleCallback(upd.callback_query);
    } catch (err) {
      console.error('[Daymark Bot Update Error]', formatFetchError(err));
    }
  }

  async function registerWebhook(webhookUrl) {
    await fetchBotUsername();
    await setupCommands();
    await tg('setWebhook', { url: webhookUrl, allowed_updates: ['message', 'callback_query'] });
    console.log(`  Daymark Telegram Bot Webhook активен: ${webhookUrl}${botUsername ? ` (@${botUsername})` : ''}`);
  }

  async function startPolling() {
    await tg('deleteWebhook').catch(() => {});
    await fetchBotUsername();
    await setupCommands();
    console.log(`\n  Daymark Telegram Bot запущен в polling-режиме (сервер: ${SERVER_URL})`);
    if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) {
      console.log(`  Прокси: ${process.env.HTTPS_PROXY || process.env.HTTP_PROXY}`);
    }
    console.log('');
    let failCount = 0;
    while (true) {
      try {
        const updates = await tg('getUpdates', { offset, timeout: 25 });
        failCount = 0;
        for (const upd of updates) {
          offset = upd.update_id + 1;
          await handleUpdate(upd);
        }
      } catch (err) {
        failCount += 1;
        console.error('[Daymark Bot]', formatFetchError(err));
        if (failCount === 1) {
          console.error(
            '  Подсказка: в облаке (Render/Koyeb) Telegram работает без VPN. На локальном ПК включите TUN в VPN или укажите HTTPS_PROXY в .env.'
          );
        }
        const delayMs = Math.min(15000, 3000 * failCount);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  return {
    setupCommands,
    registerWebhook,
    handleUpdate,
    startPolling,
    fetchBotUsername,
    getBotUsername: () => botUsername,
  };
}

// Run standalone polling only when launched directly (`node bot/index.mjs`)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.error('\n[Daymark Bot] Не найден TELEGRAM_BOT_TOKEN. Заполните .env и перезапустите.\n');
    process.exit(1);
  }
  const bot = createTelegramBot();
  bot.startPolling();
}
