import type { CalendarEvent } from '../src/types';

export function buildIcsCalendar(events?: CalendarEvent[], calendarName?: string): string;
export function buildGoogleCalendarUrl(ev: CalendarEvent): string;
