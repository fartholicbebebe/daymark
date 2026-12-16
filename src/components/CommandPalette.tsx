import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Chrome,
  Clock,
  Download,
  ImagePlus,
  Moon,
  Search,
  Settings,
  Share2,
  Sun,
} from 'lucide-react';
import { CalendarEvent, ThemeMode, WorkspaceView } from '../types';
import { formatRuDateShort } from '../utils/dates';

interface CommandPaletteProps {
  isOpen: boolean;
  events: CalendarEvent[];
  onClose: () => void;
  onSelectEvent: (id: string) => void;
  onOpenCapture: () => void;
  onOpenTimetable: () => void;
  onOpenExtension: () => void;
  onOpenShare: () => void;
  onOpenSettings: () => void;
  onChangeView: (v: WorkspaceView) => void;
  onChangeTheme: (t: ThemeMode) => void;
  onDownloadIcs: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  events,
  onClose,
  onSelectEvent,
  onOpenCapture,
  onOpenTimetable,
  onOpenExtension,
  onOpenShare,
  onOpenSettings,
  onChangeView,
  onChangeTheme,
  onDownloadIcs,
}) => {
  const [query, setQuery] = useState('');

  const actions = useMemo(
    () => [
      { id: 'act-capture', label: 'Загрузить скриншот или текст чата', icon: ImagePlus, kbd: 'N', run: onOpenCapture },
      { id: 'act-hub', label: 'Вид: Хаб (Command Center)', icon: Calendar, kbd: '1', run: () => onChangeView('hub') },
      { id: 'act-month', label: 'Вид: Месяц', icon: Calendar, kbd: '2', run: () => onChangeView('month') },
      { id: 'act-week', label: 'Вид: Неделя и расписание', icon: Calendar, kbd: '3', run: () => onChangeView('week') },
      { id: 'act-kanban', label: 'Вид: Канбан-доска задач', icon: Calendar, kbd: '4', run: () => onChangeView('kanban') },
      { id: 'act-agenda', label: 'Вид: Список дедлайнов', icon: Calendar, kbd: '5', run: () => onChangeView('agenda') },
      { id: 'act-workload', label: 'Вид: Нагрузка и баллы БРС', icon: Calendar, kbd: '6', run: () => onChangeView('workload') },
      { id: 'act-tt', label: 'Редактировать базовое расписание', icon: Clock, kbd: '', run: onOpenTimetable },
      { id: 'act-ext', label: 'Установить расширение для браузера (.zip)', icon: Chrome, kbd: '', run: onOpenExtension },
      { id: 'act-ics', label: 'Скачать календарь (.ics)', icon: Download, kbd: '', run: onDownloadIcs },
      { id: 'act-share', label: 'Поделиться и скачать карточку недели PNG', icon: Share2, kbd: '', run: onOpenShare },
      { id: 'act-light', label: 'Тема: Светлая (apple.com)', icon: Sun, kbd: '', run: () => onChangeTheme('light') },
      { id: 'act-paper', label: 'Тема: Тёплая бумага', icon: Sun, kbd: '', run: () => onChangeTheme('paper') },
      { id: 'act-dark', label: 'Тема: Тёмная (macOS Graphite)', icon: Moon, kbd: '', run: () => onChangeTheme('dark') },
      { id: 'act-settings', label: 'Открыть настройки, AI Vision и бота', icon: Settings, kbd: '', run: onOpenSettings },
    ],
    [onOpenCapture, onChangeView, onOpenTimetable, onOpenExtension, onDownloadIcs, onOpenShare, onChangeTheme, onOpenSettings]
  );

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const matchedEvents = events
    .filter(
      (e) =>
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q)
    )
    .slice(0, 6);

  const matchedActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ alignItems: 'flex-start', paddingTop: '12vh' }}>
      <div className="spotlight-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="spotlight-input-row">
          <Search size={17} style={{ color: 'var(--text-tertiary)' }} />
          <input
            className="spotlight-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по задачам, предметам и действиям…"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="spotlight-list">
          {matchedEvents.length > 0 && (
            <>
              <div className="sidebar-section-label" style={{ paddingTop: 6 }}>
                Задачи
              </div>
              {matchedEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className="spotlight-item"
                  onClick={() => {
                    onSelectEvent(ev.id);
                    onClose();
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <strong>{ev.title}</strong>{' '}
                    <span style={{ color: 'var(--text-secondary)' }}>· {ev.subject}</span>
                  </span>
                  <span className="tabular" style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0 }}>
                    {formatRuDateShort(ev.date)}, {ev.time}
                  </span>
                </button>
              ))}
            </>
          )}

          {matchedActions.length > 0 && (
            <>
              <div className="sidebar-section-label" style={{ paddingTop: 10 }}>
                Быстрые действия
              </div>
              {matchedActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    className="spotlight-item"
                    onClick={() => {
                      act.run();
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                      <Icon size={15} style={{ color: 'var(--text-secondary)' }} />
                      {act.label}
                    </span>
                    {act.kbd && <span className="kbd">{act.kbd}</span>}
                  </button>
                );
              })}
            </>
          )}

          {matchedEvents.length === 0 && matchedActions.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13.5 }}>
              Ничего не найдено по запросу «{query}»
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
