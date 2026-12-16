import type { CalendarEvent, EventType, ParsedCandidate, Subject, Subtask, TimetableSlot } from '../src/types';

export function parseTextToEvents(params: {
  text?: string;
  referenceDate?: string | Date;
  subjects?: Subject[];
  timetable?: TimetableSlot[];
  existingEvents?: CalendarEvent[];
  sourceImage?: string | null;
  sourceLabel?: string;
}): ParsedCandidate[];

export function defaultRemindersForType(type: EventType): number[];
export function generateSubtasks(type: EventType, title?: string): Subtask[];
