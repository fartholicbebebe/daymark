import React, { useState } from 'react';
import { ArrowRight, Check, Plus, Timer } from 'lucide-react';
import { CalendarEvent, EventStatus, Subject } from '../types';
import { formatRelativeCountdown, formatRuDateShort } from '../utils/dates';

interface KanbanViewProps {
  events: CalendarEvent[];
  subjects: Subject[];
  selectedEventId: string | null;
  onSelectEvent: (id: string) => void;
  onChangeStatus: (id: string, status: EventStatus) => void;
  onStartFocus: (ev: CalendarEvent) => void;
  onQuickAdd: () => void;
}

const COLUMNS: Array<{ id: EventStatus; title: string; dot: string }> = [
  { id: 'todo', title: 'Надо сделать', dot: '#68B8FF' },
  { id: 'in_progress', title: 'В работе', dot: '#7DF5D4' },
  { id: 'review', title: 'На проверке / Сдача', dot: '#FF9F0A' },
  { id: 'done', title: 'Готово', dot: '#30D158' },
];

function resolveStatus(ev: CalendarEvent): EventStatus {
  if (ev.completed) return 'done';
  if (ev.status && ev.status !== 'done') return ev.status;
  if (ev.subtasks.some((s) => s.done)) return 'in_progress';
  return 'todo';
}

export const KanbanView: React.FC<KanbanViewProps> = ({
  events,
  subjects,
  selectedEventId,
  onSelectEvent,
  onChangeStatus,
  onStartFocus,
  onQuickAdd,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<EventStatus | null>(null);

  const getColor = (name: string) =>
    subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())?.color || 'var(--accent)';

  const nextStatus = (s: EventStatus): EventStatus => {
    const order: EventStatus[] = ['todo', 'in_progress', 'review', 'done'];
    return order[(order.indexOf(s) + 1) % order.length];
  };

  return (
    <div className="kanban-view">
      <div className="kanban-board">
        {COLUMNS.map((col) => {
          const items = events
            .filter((ev) => resolveStatus(ev) === col.id)
            .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

          return (
            <div
              key={col.id}
              className={`kanban-col ${dragOverCol === col.id ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.id) setDragOverCol(col.id);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.id) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.getData('text/daymark-kanban') || dragId;
                if (dropped) onChangeStatus(dropped, col.id);
                setDragId(null);
                setDragOverCol(null);
              }}
            >
              <div className="kanban-col-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="subject-dot" style={{ background: col.dot }} />
                  <span className="kanban-col-title">{col.title}</span>
                  <span className="sidebar-count">{items.length}</span>
                </div>
                {col.id === 'todo' && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    title="Новая задача"
                    onClick={onQuickAdd}
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>

              <div className="kanban-col-list">
                {items.length === 0 ? (
                  <div className="kanban-empty">Перетащите карточку сюда</div>
                ) : (
                  items.map((ev) => {
                    const cd = formatRelativeCountdown(ev.date);
                    const doneSub = ev.subtasks.filter((s) => s.done).length;
                    const subPct = ev.subtasks.length ? Math.round((doneSub / ev.subtasks.length) * 100) : 0;

                    return (
                      <div
                        key={ev.id}
                        draggable
                        onDragStart={(e) => {
                          setDragId(ev.id);
                          e.dataTransfer.setData('text/daymark-kanban', ev.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDragId(null);
                          setDragOverCol(null);
                        }}
                        className={`kanban-card ${selectedEventId === ev.id ? 'selected' : ''} ${
                          col.id === 'done' ? 'done' : ''
                        }`}
                        style={{ borderTopColor: getColor(ev.subject) }}
                        onClick={() => onSelectEvent(ev.id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span className="meta-chip" style={{ fontSize: 11 }}>
                            <span className="subject-dot" style={{ background: getColor(ev.subject) }} />
                            {ev.subject}
                          </span>
                          {col.id !== 'done' ? (
                            <span className={`meta-chip ${cd.tone} tabular`} style={{ fontSize: 10.5 }}>
                              {formatRuDateShort(ev.date)}
                            </span>
                          ) : (
                            <Check size={14} style={{ color: 'var(--green)' }} />
                          )}
                        </div>

                        <div className="kanban-card-title">{ev.title}</div>

                        {ev.subtasks.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-tertiary)' }}>
                              <span>Этапы</span>
                              <span className="tabular">
                                {doneSub}/{ev.subtasks.length}
                              </span>
                            </div>
                            <div className="week-bar-track" style={{ height: 5 }}>
                              <div className="week-bar-fill" style={{ width: `${subPct}%`, background: getColor(ev.subject) }} />
                            </div>
                          </div>
                        )}

                        <div className="kanban-card-foot">
                          <span className="tabular" style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                            {ev.time}
                          </span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            {col.id !== 'done' && (
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 24, height: 24 }}
                                title="Запустить фокус 25м"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onStartFocus(ev);
                                }}
                              >
                                <Timer size={12} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 24, height: 24 }}
                              title="Передвинуть в следующую колонку"
                              onClick={(e) => {
                                e.stopPropagation();
                                onChangeStatus(ev.id, nextStatus(col.id));
                              }}
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
