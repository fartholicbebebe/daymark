import React from 'react';
import { Check, Flame, Printer, Timer, X } from 'lucide-react';
import { CalendarEvent, Subject } from '../types';
import { diffDays, formatRuDateFull, todayIso } from '../utils/dates';

interface TodayBriefModalProps {
  isOpen: boolean;
  events: CalendarEvent[];
  subjects: Subject[];
  onClose: () => void;
  onSelectEvent: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onStartFocus: (ev: CalendarEvent) => void;
}

export const TodayBriefModal: React.FC<TodayBriefModalProps> = ({
  isOpen,
  events,
  subjects,
  onClose,
  onSelectEvent,
  onToggleComplete,
  onStartFocus,
}) => {
  if (!isOpen) return null;

  const today = todayIso();
  const active = events
    .filter((e) => !e.completed)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const urgent = active.filter((e) => diffDays(e.date, today) <= 2);
  const completedCount = events.filter((e) => e.completed).length;
  const totalCount = Math.max(1, events.length);
  const pct = Math.round((completedCount / totalCount) * 100);
  const topPriority = urgent[0] || active[0] || null;

  const getColor = (name: string) =>
    subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())?.color || 'var(--accent)';

  const ringRadius = 26;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (pct / 100) * ringCirc;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet narrow" role="dialog" aria-modal="true" aria-label="План дня" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title">План дня · {formatRuDateFull(today)}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Фокус на главном сегодня и в ближайшие 48 часов
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Progress Ring + Summary */}
          <div
            style={{
              padding: 18,
              borderRadius: 18,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <svg width="64" height="64" viewBox="0 0 64 64">
                <defs>
                  <linearGradient id="briefRingGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#7DF5D4" />
                    <stop offset="0.55" stopColor="#68B8FF" />
                    <stop offset="1" stopColor="#2979FF" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="32" r={ringRadius} fill="none" stroke="var(--border-strong)" strokeWidth="5.5" />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#briefRingGrad)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 32 32)"
                  style={{ transition: 'stroke-dashoffset 0.5s var(--ease-spring)' }}
                />
                <text
                  x="32"
                  y="36"
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="13"
                  fontWeight="700"
                >
                  {pct}%
                </text>
              </svg>

              <div>
                <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
                  Выполнено {completedCount} из {events.length}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {urgent.length > 0
                    ? `Горят в ближайшие 48 ч: ${urgent.length}`
                    : 'Срочных задач на 48 часов нет — спокойный день.'}
                </div>
              </div>
            </div>

            {topPriority && (
              <button
                type="button"
                className="pill-btn primary"
                onClick={() => {
                  onStartFocus(topPriority);
                  onClose();
                }}
              >
                <Timer size={14} /> Фокус на главной задаче
              </button>
            )}
          </div>

          {/* Top Priority Spotlight */}
          {topPriority && (
            <div
              style={{
                padding: 16,
                borderRadius: 16,
                background: 'linear-gradient(135deg, rgba(125,245,212,0.08), rgba(41,121,255,0.10))',
                border: '1px solid rgba(125,245,212,0.24)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--aurora-1)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                <Flame size={13} /> Главный приоритет сейчас
              </div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{topPriority.title}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }} className="tabular">
                {topPriority.subject} · {formatRuDateFull(topPriority.date)}, {topPriority.time}
              </div>
            </div>
          )}

          {/* Urgent List */}
          <div>
            <div className="field-label" style={{ marginBottom: 8 }}>
              Ближайшие задачи ({Math.min(5, active.length)})
            </div>
            {active.length === 0 ? (
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', padding: '12px 0' }}>
                Все задачи выполнены!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {active.slice(0, 5).map((ev) => (
                  <div
                    key={ev.id}
                    className="agenda-card"
                    style={{ marginBottom: 0, padding: '11px 13px' }}
                    onClick={() => {
                      onSelectEvent(ev.id);
                      onClose();
                    }}
                  >
                    <button
                      type="button"
                      className={`check-circle ${ev.completed ? 'checked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleComplete(ev.id);
                      }}
                    >
                      {ev.completed && <Check size={12} strokeWidth={2.8} />}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ev.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, display: 'flex', gap: 8, alignItems: 'center' }} className="tabular">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <span className="subject-dot" style={{ background: getColor(ev.subject) }} />
                          {ev.subject}
                        </span>
                        <span>·</span>
                        <span>{formatRuDateFull(ev.date)}, {ev.time}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              onClose();
              setTimeout(() => window.print(), 180);
            }}
          >
            <Printer size={14} /> Печать / PDF
          </button>
          <button type="button" className="pill-btn primary" onClick={onClose}>
            К календарю
          </button>
        </div>
      </div>
    </div>
  );
};
