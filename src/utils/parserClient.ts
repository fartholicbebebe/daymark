import { AiSettings, CalendarEvent, ParsedCandidate, Subject, TimetableSlot } from '../types';
import { parseTextToEvents } from '../../shared/parser.mjs';

export interface ParseResult {
  engine: 'gemini' | 'openrouter' | 'openai' | 'local';
  sharedMode?: boolean;
  quota?: { used: number; limit: number; remaining: number };
  candidates: ParsedCandidate[];
  aiError?: string | null;
  needsApiKeyForImage?: boolean;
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
}): Promise<ParseResult> {
  const { text = '', imageBase64 = null, mimeType = 'image/jpeg', sourceLabel, settings, subjects, timetable, existingEvents } = params;
  const referenceDate = new Date().toISOString();

  // Always try unified server first when sync is on or cloud AI is chosen (enables shared server AI key for ALL users!)
  if (settings.syncWithServer || settings.provider !== 'local') {
    try {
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
        return {
          engine: data.engine || 'local',
          sharedMode: Boolean(data.sharedMode),
          quota: data.quota,
          candidates: data.candidates || [],
          aiError: data.aiError || null,
          needsApiKeyForImage: Boolean(data.needsApiKeyForImage),
        };
      }
    } catch {
      // Server offline — transparently fall through to direct browser local parser
    }
  }

  const candidates: ParsedCandidate[] = parseTextToEvents({
    text: text || (imageBase64 ? '' : 'Новая задача'),
    referenceDate,
    subjects,
    timetable,
    existingEvents,
    sourceImage: imageBase64,
    sourceLabel: sourceLabel || 'Локальный анализатор',
  });

  return {
    engine: 'local',
    sharedMode: false,
    candidates,
    needsApiKeyForImage: Boolean(imageBase64 && !text.trim() && !settings.apiKey),
  };
}
