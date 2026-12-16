import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  GitCompareArrows,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CalendarEvent, EventType, Subject, TimetableSlot, WorkspaceView } from '../types';
import {
  WEEKDAYS_SHORT,
  diffDays,
  formatRelativeCountdown,
  formatRuDateFull,
  formatRuDateShort,
  getMonthGrid,
  getWeekDates,
  todayIso,
  EVENT_TYPE_LABELS,
} from '../utils/dates';

interface CalendarViewsProps {
  view: WorkspaceView;
  anchorDate: string; // YYYY-MM-DD
  events: CalendarEvent[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  selectedEventId: string | null;
  onSelectEvent: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onMoveEventDate: (id: string, newDate: string) => void;
  onQuickAddOnDate: (isoDate: string) => void;
  onUpdateSubjectScore?: (subjectId: string, delta: number) => void;
  onClearCompleted?: () => void;
}

const HOURS = Array.from({ length: 16 }, (_, i) => i + 8); // 08:00 - 23:00

function timeToOffsetPx(timeStr: string): number {
  const [h = 12, m = 0] = (timeStr || '12:00').split(':').map(Number);
  const clampedH = Math.max(8, Math.min(23.5, h + m / 60));
  return (clampedH - 8) * 58;
}

export const CalendarViews: React.FC<CalendarViewsProps> = ({
  view,
  anchorDate,
  events,
  subjects,
  timetable,
  selectedEventId,
  onSelectEvent,
  onToggleComplete,
  onMoveEventDate,
  onQuickAddOnDate,
  onUpdateSubjectScore,
  onClearCompleted,
}) => {
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [agendaQuery, setAgendaQuery] = useState('');
  const [agendaType, setAgendaType] = useState<'all' | EventType>('all');

  const today = todayIso();

  const colorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) map.set(s.name.toLowerCase(), s.color);
    return map;
  }, [subjects]);

  const getColor = (subj: string) => colorMap.get(subj.toLowerCase()) || 'var(--accent)';

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }
    return map;
  }, [events]);

  // 1. MONTH VIEW (with drag-and-drop rescheduling!)
  if (view === 'month') {
    const [y, m] = anchorDate.split('-').map(Number);
    const cells = getMonthGrid(y, (m || 1) - 1);

    return (
      <div className="month-view">
        <div className="month-weekdays">
          {WEEKDAYS_SHORT.map((wd) => (
            <div key={wd} className="month-weekday">
              {wd}
            </div>
          ))}
        </div>

        <div className="month-grid">
          {cells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.iso) || [];
            const isToday = cell.iso === today;
            const isDropTarget = dragOverDate === cell.iso;

            return (
              <div
                key={cell.iso}
                className={`month-cell ${!cell.inMonth ? 'other-month' : ''} ${
                  isDropTarget ? 'drag-target' : ''
                }`}
                onDragOver={(e) => {
                  if (!dragEventId) return;
                  e.preventDefault();
                  if (dragOverDate !== cell.iso) setDragOverDate(cell.iso);
                }}
                onDragLeave={() => {
                  if (dragOverDate === cell.iso) setDragOverDate(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/daymark-event') || dragEventId;
                  if (droppedId) onMoveEventDate(droppedId, cell.iso);
                  setDragEventId(null);
                  setDragOverDate(null);
                }}
              >
                <div className="month-cell-head">
                  <button
                    type="button"
                    className="month-cell-add"
                    title={`Добавить задачу на ${formatRuDateShort(cell.iso)}`}
                    onClick={() => onQuickAddOnDate(cell.iso)}
                  >
                    <Plus size={12} />
                  </button>
                  <span className={`month-day-num tabular ${isToday ? 'today' : ''}`}>
                    {cell.day}
                  </span>
                </div>

                <div className="month-events">
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        setDragEventId(ev.id);
                        e.dataTransfer.setData('text/daymark-event', ev.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDragEventId(null);
                        setDragOverDate(null);
                      }}
                      className={`event-pill ${selectedEventId === ev.id ? 'selected' : ''} ${
                        ev.completed ? 'completed' : ''
                      }`}
                      style={{ borderLeftColor: getColor(ev.subject) }}
                      onClick={() => onSelectEvent(ev.id)}
                      title={`${ev.title} (${ev.subject}, ${ev.time}) — перетащите на другой день для переноса`}
                    >
                      <span className="event-pill-time">{ev.time}</span>
                      <span className="event-pill-title">{ev.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. WEEK VIEW (Combines Base Timetable classes + Deadlines!)
  if (view === 'week') {
    const days = getWeekDates(anchorDate);
    const now = new Date();
    const nowMinutes = now.getHours() + now.getMinutes() / 60;
    const showNowLine = nowMinutes >= 8 && nowMinutes <= 23.5;
    const nowTop = (nowMinutes - 8) * 58;

    return (
      <div className="week-view">
        <div className="week-head">
          <div style={{ padding: 10, fontSize: 10.5, color: 'var(--text-tertiary)', textAlign: 'right' }}>
            Время
          </div>
          {days.map((d) => (
            <div key={d.iso} className="week-head-cell">
              <span className="week-head-wd">{d.weekdayShort}</span>
              <button
                type="button"
                className={`week-head-day tabular ${d.iso === today ? 'today' : ''}`}
                style={{ border: 'none', background: d.iso === today ? 'var(--red)' : 'transparent' }}
                title={`Добавить задачу на ${d.day} ${d.monthShort}`}
                onClick={() => onQuickAddOnDate(d.iso)}
              >
                {d.day}
              </button>
            </div>
          ))}
        </div>

        <div className="week-scroll">
          <div className="week-grid-body">
            <div className="week-hours-col">
              {HOURS.map((h) => (
                <div key={h} className="week-hour-label tabular">
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>

            {days.map((d) => {
              const dayTimetable = timetable.filter((slot) => slot.dayOfWeek === d.dayOfWeek);
              const dayEvents = eventsByDate.get(d.iso) || [];

              return (
                <div key={d.iso} className="week-day-col">
                  {HOURS.map((h) => (
                    <div key={h} className="week-hour-line" />
                  ))}

                  {/* Base Timetable Background Slots */}
                  {dayTimetable.map((slot) => {
                    const top = timeToOffsetPx(slot.startTime);
                    const bottom = timeToOffsetPx(slot.endTime);
                    const height = Math.max(42, bottom - top);
                    return (
                      <div
                        key={slot.id}
                        className="week-timetable-block"
                        style={{
                          top,
                          height,
                          borderLeft: `3px solid ${getColor(slot.subject)}`,
                        }}
                      >
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 11 }}>
                          {slot.subject}
                        </div>
                        <div className="tabular" style={{ fontSize: 10 }}>
                          {slot.startTime}–{slot.endTime} {slot.room ? `· ${slot.room}` : ''}
                        </div>
                      </div>
                    );
                  })}

                  {/* Actual Deadlines / Events */}
                  {dayEvents.map((ev, idx) => {
                    const top = Math.min(868, timeToOffsetPx(ev.time) + idx * 14);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={`week-event-card ${selectedEventId === ev.id ? 'selected' : ''}`}
                        style={{
                          top,
                          borderLeftColor: getColor(ev.subject),
                          opacity: ev.completed ? 0.52 : 1,
                        }}
                        onClick={() => onSelectEvent(ev.id)}
                      >
                        <span className="tabular" style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>
                          {ev.time} · {ev.subject}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            lineHeight: 1.25,
                            textDecoration: ev.completed ? 'line-through' : 'none',
                          }}
                        >
                          {ev.title}
                        </span>
                      </button>
                    );
                  })}

                  {/* Current time indicator */}
                  {d.iso === today && showNowLine && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: nowTop,
                        height: 2,
                        background: 'var(--red)',
                        zIndex: 8,
                        pointerEvents: 'none',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          left: -4,
                          top: -3,
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: 'var(--red)',
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 3. AGENDA / URGENCY LIST VIEW
  if (view === 'agenda') {
    const q = agendaQuery.trim().toLowerCase();
    const filtered = events.filter((ev) => {
      if (agendaType !== 'all' && ev.type !== agendaType) return false;
      if (q) {
        const hay = `${ev.title} ${ev.subject} ${ev.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );

    const completedCount = events.filter((e) => e.completed).length;

    const groups: Array<{ id: string; title: string; tone?: 'overdue'; items: CalendarEvent[] }> = [
      { id: 'overdue', title: 'Просрочено', tone: 'overdue', items: [] },
      { id: 'today', title: 'Сегодня', items: [] },
      { id: 'week', title: 'Ближайшие 7 дней', items: [] },
      { id: 'later', title: 'Позже', items: [] },
      { id: 'done', title: 'Выполнено', items: [] },
    ];

    for (const ev of sorted) {
      if (ev.completed) {
        groups[4].items.push(ev);
        continue;
      }
      const d = diffDays(ev.date, today);
      if (d < 0) groups[0].items.push(ev);
      else if (d === 0) groups[1].items.push(ev);
      else if (d <= 7) groups[2].items.push(ev);
      else groups[3].items.push(ev);
    }

    const nonEmpty = groups.filter((g) => g.items.length > 0);

    const TYPE_PILLS: Array<{ id: 'all' | EventType; label: string }> = [
      { id: 'all', label: 'Все' },
      { id: 'exam', label: 'Экзамены' },
      { id: 'lab', label: 'Лабы' },
      { id: 'homework', label: 'ДЗ' },
      { id: 'project', label: 'Проекты' },
      { id: 'meeting', label: 'Встречи' },
    ];

    return (
      <div className="agenda-view">
        <div className="agenda-inner">
          {/* Quick Inline Search + Task-Type Filter Bar */}
          <div className="view-filter-bar">
            <div className="view-search-wrap">
              <Search size={14} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
              <input
                className="view-search-input"
                value={agendaQuery}
                onChange={(e) => setAgendaQuery(e.target.value)}
                placeholder="Фильтр по названию, предмету или заметке…"
              />
              {agendaQuery && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 22, height: 22 }}
                  onClick={() => setAgendaQuery('')}
                  aria-label="Очистить поиск"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="view-filter-pills">
              {TYPE_PILLS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pill-btn ${agendaType === p.id ? 'primary' : ''}`}
                  style={{ height: 28, fontSize: 12, padding: '0 11px' }}
                  onClick={() => setAgendaType(p.id)}
                >
                  {p.label}
                </button>
              ))}
              {completedCount > 0 && onClearCompleted && (
                <button
                  type="button"
                  className="pill-btn danger"
                  style={{ height: 28, fontSize: 12, padding: '0 11px' }}
                  onClick={onClearCompleted}
                  title="Удалить все выполненные задачи (можно отменить)"
                >
                  <Trash2 size={12} /> Очистить ({completedCount})
                </button>
              )}
            </div>
          </div>

          {nonEmpty.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '72px 20px', color: 'var(--text-secondary)' }}>
              <CalendarPlus size={34} style={{ opacity: 0.45, marginBottom: 12 }} />
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
                Пока нет задач по текущему фильтру
              </div>
              <p style={{ fontSize: 13.5, margin: '6px 0 18px' }}>
                Нажмите Ctrl+V чтобы вставить скриншот или добавьте дедлайн вручную.
              </p>
              <button type="button" className="pill-btn primary" onClick={() => onQuickAddOnDate(today)}>
                <Plus size={14} /> Добавить задачу
              </button>
            </div>
          ) : (
            nonEmpty.map((group) => (
              <section key={group.id}>
                <div className="agenda-group-head">
                  <span className={`agenda-group-title ${group.tone === 'overdue' ? 'overdue' : ''}`}>
                    {group.title}
                  </span>
                  <span className="sidebar-count">{group.items.length}</span>
                </div>

                {group.items.map((ev) => {
                  const cd = formatRelativeCountdown(ev.date);
                  const doneSub = ev.subtasks.filter((s) => s.done).length;
                  return (
                    <div
                      key={ev.id}
                      className={`agenda-card ${selectedEventId === ev.id ? 'selected' : ''} ${
                        ev.completed ? 'completed' : ''
                      }`}
                      onClick={() => onSelectEvent(ev.id)}
                    >
                      <button
                        type="button"
                        className={`check-circle ${ev.completed ? 'checked' : ''}`}
                        aria-label={ev.completed ? 'Вернуть в активные' : 'Отметить выполненным'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleComplete(ev.id);
                        }}
                      >
                        {ev.completed && <Check size={12} strokeWidth={2.8} />}
                      </button>

                      <div className="agenda-card-body">
                        <div className="agenda-card-title">{ev.title}</div>
                        <div className="agenda-card-meta tabular">
                          <span className="meta-chip">
                            <span className="subject-dot" style={{ background: getColor(ev.subject) }} />
                            {ev.subject}
                          </span>

                          {!ev.completed && (
                            <span className={`meta-chip ${cd.tone}`}>
                              {cd.label} · {formatRuDateShort(ev.date)}, {ev.time}
                            </span>
                          )}

                          {ev.completed && (
                            <span>
                              {formatRuDateFull(ev.date)} · {ev.time}
                            </span>
                          )}

                          <span>{EVENT_TYPE_LABELS[ev.type] || 'Задача'}</span>

                          {ev.subtasks.length > 0 && (
                            <span>
                              Этапы: {doneSub}/{ev.subtasks.length}
                            </span>
                          )}

                          {ev.rescheduleHistory.length > 0 && (
                            <span className="meta-chip soon">
                              <GitCompareArrows size={11} /> Перенесено
                            </span>
                          )}

                          {ev.sourceImage && (
                            <span className="meta-chip">
                              <ImageIcon size={11} /> Скрин
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            ))
          )}
        </div>
      </div>
    );
  }

  // 4. WORKLOAD & OVERLOAD ANALYTICS VIEW
  const activeEvents = events.filter((e) => !e.completed);
  const completedCount = events.filter((e) => e.completed).length;
  const urgentCount = activeEvents.filter((e) => diffDays(e.date, today) <= 3).length;
  const rescheduledCount = events.filter((e) => e.rescheduleHistory.length > 0).length;

  // Compute next 4 weeks load buckets
  const weekBuckets = Array.from({ length: 4 }, (_, wIdx) => {
    const startDelta = wIdx * 7;
    const endDelta = startDelta + 6;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + startDelta);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + endDelta);

    const bucketEvents = activeEvents.filter((ev) => {
      const d = diffDays(ev.date, today);
      return d >= startDelta && d <= endDelta;
    });

    const label =
      wIdx === 0
        ? 'Эта неделя'
        : wIdx === 1
        ? 'Следующая неделя'
        : `${startDate.getDate()}–${endDate.getDate()} (${wIdx + 1}-я нед.)`;

    return {
      label,
      count: bucketEvents.length,
      highCount: bucketEvents.filter((e) => e.priority === 'high' || e.type === 'exam' || e.type === 'project').length,
      events: bucketEvents,
    };
  });

  const maxWeekCount = Math.max(4, ...weekBuckets.map((b) => b.count));

  const subjectCounts = subjects
    .map((s) => ({
      subject: s,
      active: activeEvents.filter((e) => e.subject.toLowerCase() === s.name.toLowerCase()).length,
      done: events.filter((e) => e.completed && e.subject.toLowerCase() === s.name.toLowerCase()).length,
    }))
    .filter((row) => row.active + row.done > 0)
    .sort((a, b) => b.active - a.active);

  const overloadedWeek = weekBuckets.find((b) => b.count >= 4 || b.highCount >= 2);

  return (
    <div className="workload-view">
      <div className="workload-inner">
        <div className="stat-row">
          <div className="stat-card">
            <div className="stat-label">Активные дедлайны</div>
            <div className="stat-value">{activeEvents.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Горят в 72 часа</div>
            <div className="stat-value" style={{ color: urgentCount > 0 ? 'var(--red)' : 'inherit' }}>
              {urgentCount}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Выполнено</div>
            <div className="stat-value" style={{ color: 'var(--green)' }}>
              {completedCount}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Отслежено переносов</div>
            <div className="stat-value">{rescheduledCount}</div>
          </div>
        </div>

        {overloadedWeek && (
          <div
            className="workload-panel"
            style={{
              background: 'var(--amber-soft)',
              borderColor: 'transparent',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
            }}
          >
            <AlertTriangle size={18} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
                Пик нагрузки: {overloadedWeek.label.toLowerCase()} ({overloadedWeek.count} сдачи)
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                Рекомендуем открыть крупные задачи в инспекторе и разбить их на этапы заранее.
              </div>
            </div>
          </div>
        )}

        <div className="workload-panel">
          <h3>Тепловая карта на 4 недели</h3>
          {weekBuckets.map((b) => {
            const pct = Math.min(100, Math.round((b.count / maxWeekCount) * 100));
            const tone = b.count >= 4 ? 'heavy' : b.count >= 2 ? 'medium' : '';
            return (
              <div key={b.label} className="week-bar-row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{b.label}</span>
                <div className="week-bar-track">
                  <div className={`week-bar-fill ${tone}`} style={{ width: `${Math.max(4, pct)}%` }} />
                </div>
                <span className="tabular" style={{ fontSize: 12.5, textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {b.count} задач
                </span>
              </div>
            );
          })}
        </div>

        <div className="workload-panel">
          <h3>Трекер баллов и прогресса по предметам (БРС / Автомат)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {subjects.slice(0, 6).map((subj) => {
              const cur = subj.currentScore ?? 0;
              const target = subj.targetScore ?? 60;
              const pct = Math.min(100, Math.round((cur / Math.max(1, target)) * 100));
              return (
                <div key={subj.id} className="score-row">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500 }}>
                    <span className="subject-dot" style={{ background: subj.color }} />
                    {subj.name}
                  </span>
                  <div className="week-bar-track">
                    <div className="week-bar-fill" style={{ width: `${Math.max(4, pct)}%`, background: subj.color }} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24, border: '1px solid var(--border)' }}
                      onClick={() => onUpdateSubjectScore?.(subj.id, -2)}
                      title="-2 балла"
                    >
                      −
                    </button>
                    <span className="tabular" style={{ fontSize: 12.5, minWidth: 52, textAlign: 'center', fontWeight: 600 }}>
                      {cur}/{target}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24, border: '1px solid var(--border)' }}
                      onClick={() => onUpdateSubjectScore?.(subj.id, 2)}
                      title="+2 балла"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="workload-panel">
          <h3>Нагрузка по предметам</h3>
          {subjectCounts.length === 0 ? (
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>Пока нет данных по предметам.</div>
          ) : (
            subjectCounts.map(({ subject, active, done }) => (
              <div key={subject.id} className="week-bar-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500 }}>
                  <span className="subject-dot" style={{ background: subject.color }} />
                  {subject.name}
                </span>
                <div className="week-bar-track">
                  <div
                    className="week-bar-fill"
                    style={{
                      background: subject.color,
                      width: `${Math.min(100, Math.max(8, (active / Math.max(1, activeEvents.length)) * 100))}%`,
                    }}
                  />
                </div>
                <span className="tabular" style={{ fontSize: 12, textAlign: 'right', color: 'var(--text-secondary)' }}>
                  {active} акт. / {done} гот.
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
