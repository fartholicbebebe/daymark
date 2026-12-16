import React, { useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  GitCompareArrows,
  ListChecks,
  Maximize2,
  Plus,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { CalendarEvent, EventType, Priority, Subject } from '../types';
import { EVENT_TYPE_LABELS, addDaysIso, formatReminderLabel, formatRuDateShort, todayIso } from '../utils/dates';
import { generateSubtasks } from '../../shared/parser.mjs';
import { buildGoogleCalendarUrl, buildIcsCalendar } from '../../shared/ics.mjs';

interface EventInspectorProps {
  event: CalendarEvent | null;
  subjects: Subject[];
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<CalendarEvent>) => void;
  onStartFocus: (event: CalendarEvent) => void;
  onAntiCrunch?: (event: CalendarEvent) => void;
  onDuplicate: (event: CalendarEvent) => void;
  onDelete: (id: string) => void;
}

const REMINDER_PRESETS = [10080, 4320, 1440, 180, 60, 15];

export const EventInspector: React.FC<EventInspectorProps> = ({
  event,
  subjects,
  onClose,
  onUpdate,
  onStartFocus,
  onAntiCrunch,
  onDuplicate,
  onDelete,
}) => {
  const [newSubtask, setNewSubtask] = useState('');
  const [zoomImage, setZoomImage] = useState(false);

  if (!event) return null;

  const toggleReminder = (mins: number) => {
    const exists = event.reminders.includes(mins);
    const next = exists
      ? event.reminders.filter((m) => m !== mins)
      : [...event.reminders, mins].sort((a, b) => b - a);
    onUpdate(event.id, { reminders: next });
  };

  const addSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    onUpdate(event.id, {
      subtasks: [
        ...event.subtasks,
        { id: `st-${Date.now().toString(36)}`, text: newSubtask.trim(), done: false },
      ],
    });
    setNewSubtask('');
  };

  const handleAutoDecompose = () => {
    const generated = generateSubtasks(event.type, event.title);
    onUpdate(event.id, { subtasks: [...event.subtasks, ...generated] });
  };

  const handleDownloadSingleIcs = () => {
    const ics = buildIcsCalendar([event], event.title);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.date}-${event.subject.toLowerCase().replace(/\s+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <aside className="inspector-drawer" aria-label="Свойства задачи">
        <div className="inspector-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`pill-btn ${event.completed ? 'primary' : ''}`}
              onClick={() => onUpdate(event.id, { completed: !event.completed })}
            >
              <Check size={14} />
              {event.completed ? 'Выполнено' : 'Готово'}
            </button>
            {!event.completed && (
              <button
                type="button"
                className="pill-btn"
                title="Запустить таймер подготовки на 25 минут"
                onClick={() => onStartFocus(event)}
              >
                <Timer size={13} /> Фокус · 25м
              </button>
            )}
            {!event.completed && onAntiCrunch && (
              <button
                type="button"
                className="pill-btn"
                title="Автоматически разложить подготовку по самым свободным дням перед дедлайном"
                onClick={() => onAntiCrunch(event)}
              >
                <Sparkles size={13} /> Анти-аврал
              </button>
            )}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть панель">
            <X size={16} />
          </button>
        </div>

        <div className="inspector-body">
          <textarea
            className="inspector-title-input"
            rows={2}
            value={event.title}
            onChange={(e) => onUpdate(event.id, { title: e.target.value })}
            aria-label="Название задачи"
          />

          {event.rescheduleHistory.length > 0 && (
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 10,
                background: 'var(--amber-soft)',
                color: 'var(--amber)',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <GitCompareArrows size={14} style={{ flexShrink: 0 }} />
              <span>
                История переноса:{' '}
                {event.rescheduleHistory
                  .map((h) => `${formatRuDateShort(h.fromDate)} → ${formatRuDateShort(h.toDate)}`)
                  .join(', ')}
              </span>
            </div>
          )}

          <div className="field-grid">
            <div className="field-box">
              <label className="field-label">Предмет</label>
              <select
                className="apple-select"
                value={event.subject}
                onChange={(e) => onUpdate(event.id, { subject: e.target.value })}
              >
                {!subjects.some((s) => s.name === event.subject) && (
                  <option value={event.subject}>{event.subject}</option>
                )}
                {subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-box">
              <label className="field-label">Тип</label>
              <select
                className="apple-select"
                value={event.type}
                onChange={(e) => onUpdate(event.id, { type: e.target.value as EventType })}
              >
                {Object.entries(EVENT_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-grid">
            <div className="field-box">
              <label className="field-label">Дата сдачи</label>
              <input
                type="date"
                className="apple-input tabular"
                value={event.date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  if (!newDate) return;
                  const history =
                    newDate !== event.date
                      ? [
                          ...event.rescheduleHistory,
                          { fromDate: event.date, toDate: newDate, at: new Date().toISOString() },
                        ]
                      : event.rescheduleHistory;
                  onUpdate(event.id, { date: newDate, rescheduleHistory: history });
                }}
              />
            </div>

            <div className="field-box">
              <label className="field-label">Время</label>
              <input
                type="time"
                className="apple-input tabular"
                value={event.time}
                onChange={(e) => onUpdate(event.id, { time: e.target.value })}
              />
            </div>
          </div>

          {/* 1-Tap Quick Reschedule Chips */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['Завтра', addDaysIso(todayIso(), 1)],
                ['+2 дня', addDaysIso(event.date, 2)],
                ['+1 неделя', addDaysIso(event.date, 7)],
              ] as const
            ).map(([label, targetDate]) => (
              <button
                key={label}
                type="button"
                className="pill-btn"
                style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}
                onClick={() => {
                  if (targetDate === event.date) return;
                  onUpdate(event.id, {
                    date: targetDate,
                    rescheduleHistory: [
                      ...event.rescheduleHistory,
                      { fromDate: event.date, toDate: targetDate, at: new Date().toISOString() },
                    ],
                  });
                }}
              >
                Перенос: {label}
              </button>
            ))}
          </div>

          <div className="field-box">
            <label className="field-label">Приоритет</label>
            <div className="segmented">
              {(['low', 'medium', 'high'] as Priority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`segmented-item ${event.priority === p ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onUpdate(event.id, { priority: p })}
                >
                  {p === 'low' ? 'Низкий' : p === 'medium' ? 'Средний' : 'Высокий'}
                </button>
              ))}
            </div>
          </div>

          {/* Smart Reminders */}
          <div className="field-box">
            <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Bell size={11} /> Напоминания (встраиваются в .ics)
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {REMINDER_PRESETS.map((mins) => {
                const active = event.reminders.includes(mins);
                return (
                  <button
                    key={mins}
                    type="button"
                    className={`pill-btn ${active ? 'primary' : ''}`}
                    style={{ height: 27, fontSize: 11.5, padding: '0 9px' }}
                    onClick={() => toggleReminder(mins)}
                  >
                    {formatReminderLabel(mins)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subtasks & Auto-decomposition */}
          <div className="field-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ListChecks size={12} /> Этапы подготовки ({event.subtasks.filter((s) => s.done).length}/
                {event.subtasks.length})
              </label>
              <button
                type="button"
                className="bento-action"
                style={{ fontSize: 12 }}
                onClick={handleAutoDecompose}
              >
                + Разбить на этапы
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {event.subtasks.map((st) => (
                <div key={st.id} className="subtask-row">
                  <button
                    type="button"
                    className={`check-circle ${st.done ? 'checked' : ''}`}
                    style={{ width: 17, height: 17 }}
                    onClick={() =>
                      onUpdate(event.id, {
                        subtasks: event.subtasks.map((x) =>
                          x.id === st.id ? { ...x, done: !x.done } : x
                        ),
                      })
                    }
                  >
                    {st.done && <Check size={10} strokeWidth={3} />}
                  </button>
                  <span
                    style={{
                      flex: 1,
                      textDecoration: st.done ? 'line-through' : 'none',
                      color: st.done ? 'var(--text-tertiary)' : 'var(--text-primary)',
                    }}
                  >
                    {st.text}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 22, height: 22 }}
                    onClick={() =>
                      onUpdate(event.id, {
                        subtasks: event.subtasks.filter((x) => x.id !== st.id),
                      })
                    }
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}

              <form onSubmit={addSubtask} style={{ display: 'flex', gap: 6 }}>
                <input
                  className="apple-input"
                  style={{ padding: '6px 10px', fontSize: 12.5 }}
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Новый этап…"
                />
                <button type="submit" className="icon-btn" style={{ border: '1px solid var(--border)' }} title="Добавить этап">
                  <Plus size={14} />
                </button>
              </form>
            </div>
          </div>

          {/* Notes */}
          <div className="field-box">
            <label className="field-label">Заметки и требования</label>
            <textarea
              className="apple-textarea"
              value={event.notes}
              onChange={(e) => onUpdate(event.id, { notes: e.target.value })}
              placeholder="Добавьте заметки…"
            />
          </div>

          {/* Attached Source Screenshot / Quote */}
          {(event.sourceImage || event.sourceQuote) && (
            <div className="field-box">
              <label className="field-label">Источник · {event.sourceLabel || 'Скриншот'}</label>
              {event.sourceImage && (
                <button
                  type="button"
                  className="source-thumb-btn"
                  onClick={() => setZoomImage(true)}
                  title="Открыть исходный скриншот в полном размере"
                >
                  <img src={event.sourceImage} alt="Исходный скриншот" />
                  <span
                    style={{
                      position: 'absolute',
                      right: 8,
                      bottom: 8,
                      padding: '4px 8px',
                      borderRadius: 999,
                      background: 'rgba(0,0,0,0.68)',
                      color: '#FFFFFF',
                      fontSize: 11,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Maximize2 size={11} /> Увеличить
                  </span>
                </button>
              )}
              {event.sourceQuote && (
                <div
                  style={{
                    padding: '9px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                    borderLeft: '2.5px solid var(--border-strong)',
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.45,
                  }}
                >
                  «{event.sourceQuote}»
                </div>
              )}
            </div>
          )}
        </div>

        <div className="inspector-footer">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a
              href={buildGoogleCalendarUrl(event)}
              target="_blank"
              rel="noreferrer"
              className="pill-btn"
              style={{ textDecoration: 'none' }}
              title="Открыть в Google Calendar"
            >
              <ExternalLink size={13} /> Google
            </a>
            <button type="button" className="pill-btn" onClick={handleDownloadSingleIcs} title="Скачать файл события .ics">
              <Download size={13} /> .ics
            </button>
            <button type="button" className="icon-btn" onClick={() => onDuplicate(event)} title="Дублировать задачу">
              <Copy size={14} />
            </button>
          </div>

          <button type="button" className="pill-btn danger" onClick={() => onDelete(event.id)}>
            <Trash2 size={13} /> Удалить
          </button>
        </div>
      </aside>

      {/* Source Screenshot Lightbox */}
      {zoomImage && event.sourceImage && (
        <div className="modal-backdrop" onClick={() => setZoomImage(false)}>
          <div
            style={{
              maxWidth: '90vw',
              maxHeight: '90vh',
              position: 'relative',
              borderRadius: 18,
              overflow: 'hidden',
              boxShadow: 'var(--shadow-lg)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={event.sourceImage}
              alt="Исходный скриншот"
              style={{ display: 'block', maxWidth: '88vw', maxHeight: '85vh', objectFit: 'contain' }}
            />
            <button
              type="button"
              className="pill-btn"
              style={{ position: 'absolute', top: 12, right: 12 }}
              onClick={() => setZoomImage(false)}
            >
              <X size={14} /> Закрыть
            </button>
          </div>
        </div>
      )}
    </>
  );
};
