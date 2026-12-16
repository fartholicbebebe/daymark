export type ThemeMode = 'light' | 'paper' | 'dark' | 'system';

export type AccentName = 'blue' | 'graphite' | 'coral' | 'indigo' | 'forest' | 'amber';

export type WorkspaceView = 'hub' | 'month' | 'week' | 'kanban' | 'agenda' | 'workload';

export type EventStatus = 'todo' | 'in_progress' | 'review' | 'done';

export type SmartListFilter = 'all' | 'urgent' | 'rescheduled' | 'completed';

export type EventType = 'homework' | 'lab' | 'exam' | 'project' | 'meeting';

export type Priority = 'low' | 'medium' | 'high';

export interface Subtask {
  id: string;
  text: string;
  done: boolean;
}

export interface RescheduleRecord {
  fromDate: string;
  toDate: string;
  at: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  type: EventType;
  priority: Priority;
  status?: EventStatus;
  completed: boolean;
  notes: string;
  sourceQuote?: string;
  sourceImage?: string | null;
  sourceLabel?: string;
  reminders: number[]; // minutes before
  subtasks: Subtask[];
  rescheduleHistory: RescheduleRecord[];
  createdAt: string;
  updatedAt?: string;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  currentScore?: number;
  targetScore?: number;
}

export interface Habit {
  id: string;
  title: string;
  color: string;
  completedDates: string[]; // YYYY-MM-DD[]
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: number; // 1 = Mon ... 7 = Sun
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  kind: 'lecture' | 'practice' | 'lab' | 'seminar';
}

export interface AiSettings {
  provider: 'auto' | 'local' | 'ocr' | 'gemini' | 'mistral' | 'groq' | 'openrouter' | 'openai';
  apiKey: string;
  model: string;
  baseUrl: string;
  syncWithServer: boolean;
  serverUrl: string;
  notificationsEnabled: boolean;
}

export interface ServerHealthInfo {
  online: boolean;
  sharedAi?: {
    configured: boolean;
    provider: string;
    label: string;
    model: string;
    cascade?: Array<{ provider: string; label: string; model: string }>;
  };
  quota?: {
    used: number;
    limit: number;
    remaining: number;
  };
  hasTelegramEnv?: boolean;
  telegramBotUsername?: string;
}

export interface ParsedConflict {
  matchedEventId: string;
  matchedEventTitle: string;
  previousDate: string;
  previousTime: string;
  isReschedule: boolean;
}

export interface ParsedCandidate {
  tempId: string;
  selected: boolean;
  title: string;
  subject: string;
  date: string;
  time: string;
  type: EventType;
  priority: Priority;
  notes: string;
  reminders: number[];
  subtasks: Subtask[];
  confidence: 'high' | 'medium' | 'low';
  uncertainFields: string[];
  matchedDateFragment?: string | null;
  resolutionNote?: string | null;
  sourceQuote: string;
  sourceImage?: string | null;
  sourceLabel?: string;
  conflict: ParsedConflict | null;
  resolutionMode: 'create' | 'update';
}

export interface DemoPreset {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  rawText: string;
  highlights: Array<{ x: number; y: number; w: number; h: number; label: string }>;
  chatHeader: string;
  chatSub: string;
  messages: Array<{ sender: string; time: string; text: string; accent?: string }>;
}
