import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from '../shared/env.mjs';
import { parseTextToEvents, defaultRemindersForType, generateSubtasks } from '../shared/parser.mjs';
import { buildIcsCalendar } from '../shared/ics.mjs';
import { createTelegramBot } from '../bot/index.mjs';

dns.setDefaultResultOrder('ipv4first');
loadEnvFile();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(__dirname, 'data.json');
const SHARES_PATH = path.join(__dirname, 'shares.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || process.env.DAYMARK_PORT || 3847);
const DAILY_AI_LIMIT = Math.max(1, Number(process.env.DAYMARK_DAILY_AI_LIMIT || 25));
const PUBLIC_URL = (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || process.env.DAYMARK_WEB_URL || '').replace(/\/$/, '');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const WEBHOOK_SECRET = BOT_TOKEN
  ? crypto.createHash('sha256').update(BOT_TOKEN).digest('hex').slice(0, 24)
  : '';
const EMBED_BOT =
  Boolean(BOT_TOKEN) &&
  (process.env.EMBED_BOT === 'true' || Boolean(process.env.RENDER_EXTERNAL_URL) || process.env.NODE_ENV === 'production');
const embeddedBot = EMBED_BOT
  ? createTelegramBot({
      botToken: BOT_TOKEN,
      serverUrl: `http://127.0.0.1:${PORT}`,
      webUrl: PUBLIC_URL || `http://localhost:${PORT}`,
    })
  : null;

// Per-user daily quota map for shared server AI key ("YYYY-MM-DD:userKey" -> count)
const dailyUsage = new Map();

function getClientKey(req, body) {
  if (body?.userId) return `u:${String(body.userId).slice(0, 48)}`;
  const fwd = req.headers['x-forwarded-for'];
  const ip = typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket.remoteAddress || 'local';
  return `ip:${ip}`;
}

function getQuotaInfo(clientKey) {
  const dayKey = `${new Date().toISOString().slice(0, 10)}:${clientKey}`;
  const used = dailyUsage.get(dayKey) || 0;
  return { dayKey, used, limit: DAILY_AI_LIMIT, remaining: Math.max(0, DAILY_AI_LIMIT - used) };
}

function consumeQuota(dayKey) {
  dailyUsage.set(dayKey, (dailyUsage.get(dayKey) || 0) + 1);
  // Keep memory bounded
  if (dailyUsage.size > 5000) {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    for (const k of dailyUsage.keys()) {
      if (!k.startsWith(todayPrefix)) dailyUsage.delete(k);
    }
  }
}

function getAvailableCloudProviders() {
  const list = [];
  if (process.env.GEMINI_API_KEY) {
    list.push({
      provider: 'gemini',
      label: 'Gemini Vision',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      apiKey: process.env.GEMINI_API_KEY,
    });
  }
  if (process.env.MISTRAL_API_KEY) {
    list.push({
      provider: 'mistral',
      label: 'Mistral Pixtral',
      model: process.env.MISTRAL_MODEL || 'pixtral-12b-2409',
      apiKey: process.env.MISTRAL_API_KEY,
      baseUrl: 'https://api.mistral.ai/v1',
    });
  }
  if (process.env.GROQ_API_KEY) {
    list.push({
      provider: 'groq',
      label: 'Groq Vision',
      model: process.env.GROQ_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct',
      apiKey: process.env.GROQ_API_KEY,
      baseUrl: 'https://api.groq.com/openai/v1',
    });
  }
  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      provider: 'openrouter',
      label: 'OpenRouter Vision',
      model: process.env.OPENROUTER_MODEL || 'qwen/qwen2.5-vl-72b-instruct:free',
      apiKey: process.env.OPENROUTER_API_KEY,
      baseUrl: 'https://openrouter.ai/api/v1',
    });
  }
  if (process.env.OPENAI_API_KEY) {
    list.push({
      provider: 'openai',
      label: 'OpenAI Vision',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    });
  }
  return list;
}

function getSharedProviderInfo() {
  const providers = getAvailableCloudProviders();
  if (providers.length > 0) {
    return {
      configured: true,
      provider: providers[0].provider,
      label:
        providers.length > 1
          ? `Каскад AI (${providers.map((p) => p.label.split(' ')[0]).join(' → ')})`
          : `${providers[0].label} (общий)`,
      model: providers[0].model,
      cascade: providers.map((p) => ({ provider: p.provider, label: p.label, model: p.model })),
    };
  }
  return {
    configured: false,
    provider: 'local',
    label: 'Браузерный OCR + локальный парсер',
    model: 'tesseract-unlimited',
    cascade: [],
  };
}

function loadJson(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.error(`[Daymark] Failed reading ${filePath}:`, err.message);
  }
  return fallback;
}

function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getWorkspaceId(urlObj, req, body = null) {
  const raw =
    urlObj.searchParams.get('ws') ||
    req.headers['x-daymark-workspace'] ||
    body?.ws ||
    'default';
  return String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

function getAllStores() {
  const loaded = loadJson(DATA_PATH, {});
  // Transparently migrate legacy flat single-user store into workspaces map
  if (Array.isArray(loaded.events)) {
    return {
      workspaces: {
        default: {
          events: loaded.events,
          subjects: loaded.subjects || [],
          timetable: loaded.timetable || [],
          updatedAt: loaded.updatedAt || null,
        },
      },
    };
  }
  return { workspaces: loaded.workspaces || {} };
}

function getStore(wsId = 'default') {
  const all = getAllStores();
  return (
    all.workspaces[wsId] || {
      events: [],
      subjects: [],
      timetable: [],
      updatedAt: null,
    }
  );
}

function setStore(next, wsId = 'default') {
  const all = getAllStores();
  const payload = { ...next, updatedAt: new Date().toISOString() };
  all.workspaces[wsId] = payload;
  saveJson(DATA_PATH, all);
  return payload;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    const LIMIT = 18 * 1024 * 1024;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > LIMIT) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Daymark-Workspace',
  });
  res.end(JSON.stringify(data));
}

function buildVisionPrompt({ referenceDate, subjects, timetable, existingEvents, extraText }) {
  const subjNames = (subjects || []).map((s) => (typeof s === 'string' ? s : s.name)).join(', ');
  const ttText = (timetable || [])
    .map((t) => `День ${t.dayOfWeek} (1=Пн..7=Вс), ${t.startTime}-${t.endTime}: ${t.subject}${t.room ? ` (${t.room})` : ''}`)
    .join('\n');
  const existingText = (existingEvents || [])
    .filter((e) => !e.completed)
    .slice(0, 25)
    .map((e) => `ID=${e.id} | ${e.date} ${e.time} | [${e.subject}] ${e.title}`)
    .join('\n');

  return `Ты — точный экстрактор дедлайнов и расписания для приложения Daymark.
Текущая дата и время (ISO): ${referenceDate}.
Известные предметы пользователя: ${subjNames || 'Матанализ, Физика, Алгоритмы, Английский, Работа, Семья и школа, Личное'}.
Базовое еженедельное расписание пользователя (используй его, если в сообщении написано «к следующей паре», «на практике» и т.п.):
${ttText || 'Не задано'}

Текущие активные задачи пользователя (если в новом скрине/сообщении говорится о переносе или изменении уже существующей задачи, укажи её ID в matchedEventId):
${existingText || 'Пока пусто'}

Дополнительный текст от пользователя: ${extraText || '(нет)'}

Проанализируй изображение и/или текст и верни СТРОГО валидный JSON-массив (без markdown-обёртки) объектов формата:
[
  {
    "title": "Краткий понятный заголовок задачи",
    "subject": "Название предмета/категории",
    "date": "YYYY-MM-DD",
    "time": "HH:MM",
    "type": "homework" | "lab" | "exam" | "project" | "meeting",
    "priority": "low" | "medium" | "high",
    "notes": "Подробности и исходная цитата",
    "sourceQuote": "Точная фраза из скрина/сообщения",
    "resolutionNote": "Если дата вычислена по расписанию или перенесена — короткое пояснение, иначе null",
    "confidence": "high" | "medium" | "low",
    "uncertainFields": [],
    "matchedEventId": null
  }
]`;
}

function extractJsonArray(rawText) {
  const trimmed = (rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error('Model response did not contain JSON array');
  return JSON.parse(candidate.slice(start, end + 1));
}

async function callGeminiVision({ apiKey, model, prompt, imageBase64, mimeType }) {
  const candidates = Array.from(
    new Set([model || 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.0-flash', 'gemini-2.5-flash-lite'])
  );
  const parts = [{ text: prompt }];
  if (imageBase64) {
    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    parts.push({
      inline_data: {
        mime_type: mimeType || 'image/jpeg',
        data: cleanBase64,
      },
    });
  }

  let lastError = null;
  for (const targetModel of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.15 },
      }),
    });
    if (resp.ok) {
      const json = await resp.json();
      const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      return extractJsonArray(text);
    }
    const errText = await resp.text();
    lastError = new Error(`Gemini API ${resp.status}: ${errText.slice(0, 220)}`);
    // Only cascade to next fallback model if this model name is deprecated/not found
    if (resp.status !== 404 && resp.status !== 400) break;
  }
  throw lastError || new Error('Gemini API call failed');
}

async function callOpenAiCompatibleVision({ apiKey, baseUrl, model, prompt, imageBase64, mimeType, extraHeaders = {} }) {
  const endpoint = `${(baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
  const content = [{ type: 'text', text: prompt }];
  if (imageBase64) {
    const dataUrl = imageBase64.startsWith('data:')
      ? imageBase64
      : `data:${mimeType || 'image/jpeg'};base64,${imageBase64}`;
    content.push({ type: 'image_url', image_url: { url: dataUrl } });
  }
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      temperature: 0.15,
      messages: [{ role: 'user', content }],
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Vision API ${resp.status}: ${errText.slice(0, 220)}`);
  }
  const json = await resp.json();
  const text = json?.choices?.[0]?.message?.content || '';
  return extractJsonArray(text);
}

function hydrateAiCandidates(rawItems, existingEvents, sourceImage, sourceLabel) {
  return rawItems.map((item, idx) => {
    const type = ['homework', 'lab', 'exam', 'project', 'meeting'].includes(item.type) ? item.type : 'homework';
    const matched = item.matchedEventId
      ? (existingEvents || []).find((e) => e.id === item.matchedEventId)
      : null;

    return {
      tempId: `ai-${Date.now().toString(36)}-${idx}`,
      selected: true,
      title: item.title || 'Новая задача',
      subject: item.subject || 'Личное',
      date: item.date || new Date().toISOString().slice(0, 10),
      time: item.time || '23:59',
      type,
      priority: ['low', 'medium', 'high'].includes(item.priority) ? item.priority : 'medium',
      notes: item.notes || item.sourceQuote || '',
      reminders: defaultRemindersForType(type),
      subtasks: type === 'exam' || type === 'project' || type === 'lab' ? generateSubtasks(type, item.title).slice(0, 3) : [],
      confidence: ['high', 'medium', 'low'].includes(item.confidence) ? item.confidence : 'high',
      uncertainFields: Array.isArray(item.uncertainFields) ? item.uncertainFields : [],
      matchedDateFragment: null,
      resolutionNote: item.resolutionNote || null,
      sourceQuote: item.sourceQuote || item.notes || '',
      sourceImage: sourceImage || null,
      sourceLabel: sourceLabel || 'AI Vision',
      conflict: matched
        ? {
            matchedEventId: matched.id,
            matchedEventTitle: matched.title,
            previousDate: matched.date,
            previousTime: matched.time,
            isReschedule: true,
          }
        : null,
      resolutionMode: matched ? 'update' : 'create',
    };
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.zip': 'application/zip',
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Daymark-Workspace',
    });
    return res.end();
  }

  try {
    // Ultra-fast keep-alive endpoint for UptimeRobot / cron-job.org (prevents Render free tier sleep)
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/ping') {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      return res.end(req.method === 'HEAD' ? undefined : 'ok');
    }

    const wsId = getWorkspaceId(urlObj, req);

    // Health & Shared Multi-User AI Status
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/health') {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Access-Control-Allow-Origin': '*' });
        return res.end();
      }
      const store = getStore(wsId);
      const sharedAi = getSharedProviderInfo();
      const quota = getQuotaInfo(getClientKey(req, {}));
      return sendJson(res, 200, {
        ok: true,
        version: '2.1.0',
        eventsCount: store.events.length,
        sharedAi,
        quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
        hasTelegramEnv: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        telegramBotUsername: embeddedBot?.getBotUsername?.() || process.env.TELEGRAM_BOT_USERNAME || '',
      });
    }

    // Full state sync (per-user isolated workspace!)
    if (req.method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, getStore(wsId));
    }

    if (req.method === 'PUT' && pathname === '/api/state') {
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const saved = setStore(
        {
          events: Array.isArray(body.events) ? body.events : [],
          subjects: Array.isArray(body.subjects) ? body.subjects : [],
          timetable: Array.isArray(body.timetable) ? body.timetable : [],
        },
        targetWs
      );
      return sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt });
    }

    // Events CRUD
    if (req.method === 'GET' && pathname === '/api/events') {
      return sendJson(res, 200, { events: getStore(wsId).events });
    }

    if (req.method === 'POST' && pathname === '/api/events') {
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const store = getStore(targetWs);
      const incomingList = Array.isArray(body.events) ? body.events : [body];
      const created = [];

      for (const item of incomingList) {
        if (item.updateEventId) {
          const idx = store.events.findIndex((e) => e.id === item.updateEventId);
          if (idx !== -1) {
            const prev = store.events[idx];
            const history = Array.isArray(prev.rescheduleHistory) ? [...prev.rescheduleHistory] : [];
            if (item.date && item.date !== prev.date) {
              history.push({ fromDate: prev.date, toDate: item.date, at: new Date().toISOString() });
            }
            store.events[idx] = {
              ...prev,
              ...item,
              id: prev.id,
              rescheduleHistory: history,
              updatedAt: new Date().toISOString(),
            };
            created.push(store.events[idx]);
            continue;
          }
        }
        const ev = {
          id: item.id || `ev-${crypto.randomBytes(4).toString('hex')}`,
          title: item.title || 'Новая задача',
          subject: item.subject || 'Личное',
          date: item.date || new Date().toISOString().slice(0, 10),
          time: item.time || '23:59',
          type: item.type || 'homework',
          priority: item.priority || 'medium',
          completed: Boolean(item.completed),
          notes: item.notes || '',
          sourceQuote: item.sourceQuote || '',
          sourceImage: item.sourceImage || null,
          sourceLabel: item.sourceLabel || 'Внешний источник',
          reminders: Array.isArray(item.reminders) ? item.reminders : defaultRemindersForType(item.type || 'homework'),
          subtasks: Array.isArray(item.subtasks) ? item.subtasks : [],
          rescheduleHistory: Array.isArray(item.rescheduleHistory) ? item.rescheduleHistory : [],
          createdAt: item.createdAt || new Date().toISOString(),
        };
        store.events.push(ev);
        created.push(ev);
      }

      setStore(store, targetWs);
      return sendJson(res, 201, { ok: true, events: created, total: store.events.length });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/events/')) {
      const id = decodeURIComponent(pathname.slice('/api/events/'.length));
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const store = getStore(targetWs);
      const idx = store.events.findIndex((e) => e.id === id);
      if (idx === -1) return sendJson(res, 404, { error: 'Event not found' });
      store.events[idx] = { ...store.events[idx], ...body, id, updatedAt: new Date().toISOString() };
      setStore(store, targetWs);
      return sendJson(res, 200, { ok: true, event: store.events[idx] });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/events/')) {
      const id = decodeURIComponent(pathname.slice('/api/events/'.length));
      const store = getStore(wsId);
      store.events = store.events.filter((e) => e.id !== id);
      setStore(store, wsId);
      return sendJson(res, 200, { ok: true });
    }

    // Timetable add/list endpoint (used by Telegram Bot /addclass)
    if (req.method === 'POST' && pathname === '/api/timetable') {
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const store = getStore(targetWs);
      const slot = {
        id: `tt-${crypto.randomBytes(3).toString('hex')}`,
        dayOfWeek: Number(body.dayOfWeek) || 1,
        startTime: body.startTime || '10:10',
        endTime: body.endTime || '11:40',
        subject: body.subject || 'Матанализ',
        room: body.room || '',
        kind: body.kind || 'lecture',
      };
      store.timetable = [...(store.timetable || []), slot];
      setStore(store, targetWs);
      return sendJson(res, 201, { ok: true, slot, timetable: store.timetable });
    }

async function callTextChatCascade({ systemPrompt, userMessage }) {
  const providers = getAvailableCloudProviders();
  for (const p of providers) {
    try {
      if (p.provider === 'gemini') {
        const models = Array.from(new Set([p.model, 'gemini-3.5-flash-lite', 'gemini-3.0-flash', 'gemini-2.5-flash-lite']));
        for (const m of models) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(p.apiKey)}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemPrompt}\n\nВопрос пользователя: ${userMessage}` }] }],
              generationConfig: { temperature: 0.4 },
            }),
          });
          if (resp.ok) {
            const json = await resp.json();
            const reply = json?.candidates?.[0]?.content?.parts?.map((x) => x.text || '').join('') || '';
            if (reply.trim()) return { reply: reply.trim(), engine: p.label };
          }
          if (resp.status !== 404 && resp.status !== 400) break;
        }
      } else {
        const endpoint = `${p.baseUrl.replace(/\/$/, '')}/chat/completions`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${p.apiKey}`,
            ...(p.provider === 'openrouter'
              ? { 'HTTP-Referer': PUBLIC_URL || 'http://localhost:5173', 'X-Title': 'Daymark' }
              : {}),
          },
          body: JSON.stringify({
            model: p.model,
            temperature: 0.4,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage },
            ],
          }),
        });
        if (resp.ok) {
          const json = await resp.json();
          const reply = json?.choices?.[0]?.message?.content || '';
          if (reply.trim()) return { reply: reply.trim(), engine: p.label };
        }
      }
    } catch {
      // silently cascade to next free provider
    }
  }
  return null;
}

// Multi-User AI Vision + Smart Local Parse Endpoint (with automatic 4-provider free cascade!)
    if (req.method === 'POST' && pathname === '/api/parse') {
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const store = getStore(targetWs);
      const subjects = body.subjects || store.subjects;
      const timetable = body.timetable || store.timetable;
      const existingEvents = body.existingEvents || store.events;
      const referenceDate = body.referenceDate || new Date().toISOString();
      const requestedProvider = body.provider || 'auto';
      const userByokKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';

      const cloudProviders = getAvailableCloudProviders();
      const clientKey = getClientKey(req, body);
      const quota = getQuotaInfo(clientKey);
      const prompt = buildVisionPrompt({
        referenceDate,
        subjects,
        timetable,
        existingEvents,
        extraText: body.text,
      });

      const attempts = [];
      let isSharedMode = false;
      let aiError = null;

      if (userByokKey && requestedProvider !== 'local' && requestedProvider !== 'auto') {
        const baseUrls = {
          mistral: 'https://api.mistral.ai/v1',
          groq: 'https://api.groq.com/openai/v1',
          openrouter: 'https://openrouter.ai/api/v1',
          openai: body.baseUrl || 'https://api.openai.com/v1',
        };
        attempts.push({
          provider: requestedProvider,
          label: `${requestedProvider.toUpperCase()} Vision`,
          apiKey: userByokKey,
          model: body.model || (requestedProvider === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini'),
          baseUrl: baseUrls[requestedProvider] || body.baseUrl || 'https://api.openai.com/v1',
        });
      } else if (cloudProviders.length > 0 && requestedProvider !== 'local') {
        if (quota.remaining > 0) {
          isSharedMode = true;
          attempts.push(...cloudProviders);
        } else {
          aiError = `Общий облачный лимит на сегодня (${DAILY_AI_LIMIT}/${DAILY_AI_LIMIT}) исчерпан — автоматически работает безлимитный браузерный OCR.`;
        }
      }

      const errors = [];
      for (const target of attempts) {
        try {
          let items = [];
          if (target.provider === 'gemini') {
            items = await callGeminiVision({
              apiKey: target.apiKey,
              model: target.model,
              prompt,
              imageBase64: body.imageBase64,
              mimeType: body.mimeType,
            });
          } else {
            items = await callOpenAiCompatibleVision({
              apiKey: target.apiKey,
              baseUrl: target.baseUrl,
              model: target.model,
              prompt,
              imageBase64: body.imageBase64,
              mimeType: body.mimeType,
              extraHeaders:
                target.provider === 'openrouter'
                  ? { 'HTTP-Referer': PUBLIC_URL || 'http://localhost:5173', 'X-Title': 'Daymark' }
                  : {},
            });
          }

          if (isSharedMode) consumeQuota(quota.dayKey);
          const nextQuota = getQuotaInfo(clientKey);
          return sendJson(res, 200, {
            engine: target.provider,
            engineLabel: target.label,
            sharedMode: isSharedMode,
            quota: { used: nextQuota.used, limit: nextQuota.limit, remaining: nextQuota.remaining },
            candidates: hydrateAiCandidates(items, existingEvents, body.imageBase64, body.sourceLabel || target.label),
          });
        } catch (err) {
          errors.push(`${target.label}: ${err.message}`);
        }
      }

      if (errors.length > 0) aiError = errors.join(' | ').slice(0, 280);

      const candidates = parseTextToEvents({
        text: body.text || '',
        referenceDate,
        subjects,
        timetable,
        existingEvents,
        sourceImage: body.imageBase64 || null,
        sourceLabel: body.sourceLabel || 'Локальный анализатор',
      });

      return sendJson(res, 200, {
        engine: 'local',
        sharedMode: false,
        quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
        aiError,
        needsClientOcr: Boolean(body.imageBase64 && !body.text),
        candidates,
      });
    }

    // AI Schedule Assistant Chat Endpoint (uses free cascade with graceful offline fallback on client)
    if (req.method === 'POST' && pathname === '/api/chat') {
      const body = await readBody(req);
      const userMsg = String(body.message || '').trim().slice(0, 1200);
      if (!userMsg) return sendJson(res, 400, { error: 'Empty message' });

      const eventsSummary = (body.events || [])
        .slice(0, 30)
        .map((e) => `${e.completed ? '[ГОТОВО]' : '[АКТИВНО]'} ${e.date} ${e.time} | ${e.subject} | ${e.title} (приоритет: ${e.priority})`)
        .join('\n');
      const ttSummary = (body.timetable || [])
        .map((t) => `День ${t.dayOfWeek}: ${t.startTime}-${t.endTime} ${t.subject} ${t.room || ''}`)
        .join('\n');

      const systemPrompt = `Ты — лаконичный, практичный AI-ассистент планирования в приложении Daymark (в стиле Apple — ясно, структурированно, по делу, на русском языке).
Сегодня: ${body.referenceDate || new Date().toISOString().slice(0, 10)}.
Задачи пользователя:
${eventsSummary || 'Нет задач'}

Базовое расписание:
${ttSummary || 'Не задано'}

Отвечай чётко, с конкретными датами, планом шагов и советами по приоритетам. Максимум 8-12 коротких строк.`;

      const result = await callTextChatCascade({ systemPrompt, userMessage: userMsg });
      if (result) {
        return sendJson(res, 200, { ok: true, reply: result.reply, engine: result.engine });
      }
      return sendJson(res, 200, { ok: false, engine: 'offline', reply: null });
    }

    // Live .ics subscription feed (isolated per workspace!)
    if (req.method === 'GET' && pathname === '/api/calendar.ics') {
      const store = getStore(wsId);
      const ics = buildIcsCalendar(store.events, 'Daymark — Дедлайны и расписание');
      res.writeHead(200, {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="daymark.ics"',
        'Access-Control-Allow-Origin': '*',
      });
      return res.end(ics);
    }

    // Telegram Webhook receiver (for 24/7 free cloud hosting on Render/Koyeb!)
    if (req.method === 'POST' && embeddedBot && pathname === `/api/telegram/webhook/${WEBHOOK_SECRET}`) {
      const update = await readBody(req);
      sendJson(res, 200, { ok: true });
      embeddedBot.handleUpdate(update).catch(() => {});
      return;
    }

    // Group calendar sharing
    if (req.method === 'POST' && pathname === '/api/share') {
      const body = await readBody(req);
      const targetWs = getWorkspaceId(urlObj, req, body);
      const shares = loadJson(SHARES_PATH, {});
      const code = crypto.randomBytes(3).toString('hex').toUpperCase();
      const wsStore = getStore(targetWs);
      shares[code] = {
        code,
        groupName: body.groupName || 'Общий календарь группы',
        events: Array.isArray(body.events) ? body.events : wsStore.events,
        subjects: Array.isArray(body.subjects) ? body.subjects : wsStore.subjects,
        timetable: Array.isArray(body.timetable) ? body.timetable : wsStore.timetable,
        createdAt: new Date().toISOString(),
      };
      saveJson(SHARES_PATH, shares);
      const baseOrigin = PUBLIC_URL.startsWith('https://') ? PUBLIC_URL : `http://localhost:${PORT}`;
      return sendJson(res, 201, { ok: true, code, feedUrl: `${baseOrigin}/api/share/${code}.ics` });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/share/')) {
      const rawCode = pathname.slice('/api/share/'.length);
      const isIcs = rawCode.endsWith('.ics');
      const code = (isIcs ? rawCode.slice(0, -4) : rawCode).toUpperCase();
      const shares = loadJson(SHARES_PATH, {});
      const entry = shares[code];
      if (!entry) return sendJson(res, 404, { error: 'Shared calendar not found' });
      if (isIcs) {
        const ics = buildIcsCalendar(entry.events, entry.groupName);
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        return res.end(ics);
      }
      return sendJson(res, 200, entry);
    }

    // Serve static build if available
    if (fs.existsSync(DIST_DIR)) {
      const safePath = pathname === '/' ? '/index.html' : pathname;
      let filePath = path.join(DIST_DIR, safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath);
      const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
      if (ext === '.zip') {
        headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
      }
      res.writeHead(200, headers);
      return fs.createReadStream(filePath).pipe(res);
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[Daymark Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

const sharedAiBoot = getSharedProviderInfo();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Daymark Server listening on http://0.0.0.0:${PORT}`);
  console.log(`  Shared AI Mode: ${sharedAiBoot.label} (${sharedAiBoot.model})`);
  console.log(`  Live .ics feed: ${PUBLIC_URL || `http://localhost:${PORT}`}/api/calendar.ics\n`);

  if (embeddedBot) {
    if (PUBLIC_URL.startsWith('https://')) {
      const webhookUrl = `${PUBLIC_URL}/api/telegram/webhook/${WEBHOOK_SECRET}`;
      embeddedBot.registerWebhook(webhookUrl).catch((err) => {
        console.error('[Daymark Webhook Error]', err.message);
      });
    } else {
      embeddedBot.startPolling();
    }
  }
});
