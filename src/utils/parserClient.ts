import { AiSettings, CalendarEvent, ParsedCandidate, Subject, TimetableSlot } from '../types';
import { parseTextToEvents } from '../../shared/parser.mjs';
import { runUnlimitedBrowserOcr } from './browserOcr';

export interface ParseResult {
  engine: 'gemini' | 'mistral' | 'groq' | 'openrouter' | 'openai' | 'ocr' | 'local';
  engineLabel?: string;
  sharedMode?: boolean;
  quota?: { used: number; limit: number; remaining: number };
  candidates: ParsedCandidate[];
  aiError?: string | null;
  needsClientOcr?: boolean;
}

export async function runSmartParse(params: {
  text?: string;
  imageBase64?: string | null;
  mimeType?: string;
  sourceLabel?: string;
  settings: AiSettings;
  subjects: Subject[];
  timetable: TimetableSlot[];
  existingEvents: CalendarEvent[];
  onStatusProgress?: (pct: number, statusText: string) => void;
}): Promise<ParseResult> {
  const {
    text = '',
    imageBase64 = null,
    mimeType = 'image/jpeg',
    sourceLabel,
    settings,
    subjects,
    timetable,
    existingEvents,
    onStatusProgress,
  } = params;
  const referenceDate = new Date().toISOString();

  // Direct Unlimited Browser OCR mode when explicitly selected
  if (settings.provider === 'ocr' && imageBase64 && !text.trim()) {
    try {
      const ocrText = await runUnlimitedBrowserOcr(imageBase64, onStatusProgress);
      const candidates = parseTextToEvents({
        text: ocrText || 'Новая задача со скриншота',
        referenceDate,
        subjects,
        timetable,
        existingEvents,
        sourceImage: imageBase64,
        sourceLabel: sourceLabel || 'Браузерный OCR (без лимитов)',
      });
      return {
        engine: 'ocr',
        engineLabel: 'Браузерный OCR (без лимитов)',
        candidates,
      };
    } catch (err) {
      return {
        engine: 'local',
        aiError: err instanceof Error ? err.message : 'Ошибка OCR',
        candidates: parseTextToEvents({
          text: 'Новая задача со скриншота',
          referenceDate,
          subjects,
          timetable,
          existingEvents,
          sourceImage: imageBase64,
          sourceLabel,
        }),
      };
    }
  }

  let serverAiError: string | null = null;
  let serverQuota: ParseResult['quota'] = undefined;

  // 1. Try unified 4-provider free cloud cascade on server first (Gemini -> Mistral -> Groq -> OpenRouter)
  if ((settings.syncWithServer || settings.provider !== 'local') && settings.provider !== 'ocr') {
    try {
      onStatusProgress?.(35, 'Анализ через Vision AI каскад…');
      const endpoint = settings.syncWithServer
        ? `${settings.serverUrl.replace(/\/$/, '')}/api/parse`
        : '/api/parse';

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          imageBase64,
          mimeType,
          sourceLabel,
          provider: settings.provider,
          apiKey: settings.apiKey,
          model: settings.model,
          baseUrl: settings.baseUrl,
          referenceDate,
          subjects,
          timetable,
          existingEvents,
        }),
      });

      if (resp.ok) {
        const data = await resp.json();
        serverQuota = data.quota;
        serverAiError = data.aiError || null;
        if (data.engine && data.engine !== 'local') {
          return {
            engine: data.engine,
            engineLabel: data.engineLabel,
            sharedMode: Boolean(data.sharedMode),
            quota: data.quota,
            candidates: data.candidates || [],
            aiError: data.aiError || null,
          };
        }
      }
    } catch {
      // Server offline — fall through cleanly to unlimited client OCR + local parser
    }
  }

  // 2. Automatic Unlimited Browser OCR Fallback whenever an image has no manual text!
  if (imageBase64 && !text.trim()) {
    try {
      const ocrText = await runUnlimitedBrowserOcr(imageBase64, onStatusProgress);
      if (ocrText.length >= 4) {
        const candidates = parseTextToEvents({
          text: ocrText,
          referenceDate,
          subjects,
          timetable,
          existingEvents,
          sourceImage: imageBase64,
          sourceLabel: sourceLabel || 'Браузерный OCR (без лимитов)',
        });
        return {
          engine: 'ocr',
          engineLabel: 'Браузерный OCR (без лимитов)',
          quota: serverQuota,
          aiError: null, // Seamless zero-friction fallback!
          candidates,
        };
      }
    } catch (err) {
      serverAiError = serverAiError || (err instanceof Error ? err.message : null);
    }
  }

  // 3. Pure text instant local engine
  const candidates: ParsedCandidate[] = parseTextToEvents({
    text: text || 'Новая задача',
    referenceDate,
    subjects,
    timetable,
    existingEvents,
    sourceImage: imageBase64,
    sourceLabel: sourceLabel || 'Локальный анализатор',
  });

  return {
    engine: 'local',
    engineLabel: 'Локальный парсер',
    quota: serverQuota,
    aiError: serverAiError,
    candidates,
  };
}
