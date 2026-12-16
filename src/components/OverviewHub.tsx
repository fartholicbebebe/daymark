import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Flame,
  ListChecks,
  Mic,
  NotebookPen,
  Plus,
  Sparkles,
  SunMedium,
  Timer,
  Trash2,
} from 'lucide-react';
import { CalendarEvent, Habit, Subject, TimetableSlot } from '../types';
import {
  WEEKDAYS_SHORT,
  addDaysIso,
  diffDays,
  formatRelativeCountdown,
  formatRuDateFull,
  formatRuDateShort,
  parseIso,
  todayIso,
} from '../utils/dates';
import { APPLE_SUBJECT_COLORS } from '../data/seed';

interface OverviewHubProps {
  events: CalendarEvent[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  habits: Habit[];
  scratchpad: string;
  onChangeScratchpad: (val: string) => void;
  onExtractFromScratchpad: (text: string) => void;
  onToggleHabitDate: (habitId: string, isoDate: string) => void;
  onAddHabit: (title: string, color: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onSelectEvent: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onStartFocus: (ev: CalendarEvent) => void;
  onAutoDecompose: (ev: CalendarEvent) => void;
  onAntiCrunch: (ev: CalendarEvent) => void;
  onOpenCapture: () => void;
  onOpenVoice: () => void;
  onOpenAssistant: () => void;
  onOpenBrief: () => void;
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}

function calcStreak(dates: string[], today: string): number {
  const set = new Set(dates);
  let streak = 0;
  let cur = set.has(today) ? today : addDaysIso(today, -1);
  while (set.has(cur)) {
    streak += 1;
    cur = addDaysIso(cur, -1);
  }
  return streak;
}

export const OverviewHub: React.FC<OverviewHubProps> = ({
  events,
  subjects,
  habits,
  scratchpad,
  onChangeScratchpad,
  onExtractFromScratchpad,
  onToggleHabitDate,
  onAddHabit,
  onDeleteHabit,
  onSelectEvent,
  onToggleComplete,
  onStartFocus,
  onAutoDecompose,
  onAntiCrunch,
  onOpenCapture,
  onOpenVoice,
  onOpenAssistant,
  onOpenBrief,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [addingHabit, setAddingHabit] = useState(false);
  const [newHabitTitle, setNewHabitTitle] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const today = todayIso();

  const activeEvents = useMemo(
    () =>
      events
        .filter((e) => !e.completed)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [events]
  );

  const nextDeadline = useMemo(
    () => activeEvents.find((e) => diffDays(e.date, today) >= 0) || activeEvents[0] || null,
    [activeEvents, today]
  );

  const urgentCount = activeEvents.filter((e) => diffDays(e.date, today) <= 3).length;
  const completedCount = events.filter((e) => e.completed).length;
  const pct = events.length > 0 ? Math.round((completedCount / events.length) * 100) : 0;

  // Live countdown to nextDeadline
  const countdown = useMemo(() => {
    if (!nextDeadline) return null;
    const target = new Date(`${nextDeadline.date}T${nextDeadline.time || '23:59'}:00`).getTime();
    const diff = Math.max(0, target - nowMs);
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return { days, hours, mins, secs, expired: target < nowMs };
  }, [nextDeadline, nowMs]);

  // Last 7 days for habit matrix
  const last7Days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysIso(today, i - 6);
        const d = parseIso(iso);
        return { iso, wd: WEEKDAYS_SHORT[(d.getDay() + 6) % 7], day: d.getDate() };
      }),
    [today]
  );

  const bestStreak = useMemo(
    () => Math.max(0, ...habits.map((h) => calcStreak(h.completedDates, today))),
    [habits, today]
  );

  // Smart dynamic AI insights
  const unsplitBigTask = activeEvents.find(
    (e) => (e.type === 'exam' || e.type === 'project' || e.type === 'lab') && e.subtasks.length === 0
  );

  const getColor = (name: string) =>
    subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())?.color || 'var(--accent)';

  const handleAddHabitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitTitle.trim()) return;
    onAddHabit(
      newHabitTitle.trim(),
      APPLE_SUBJECT_COLORS[habits.length % APPLE_SUBJECT_COLORS.length]
    );
    setNewHabitTitle('');
    setAddingHabit(false);
  };

  return (
    <div className="hub-view">
      <div className="hub-inner">
        {/* Compact 1-2 Line Command Center Header */}
        <section className="hub-hero-bar">
          <div className="hub-hero-left">
            <div className="hub-title-row">
              <h1 className="hub-title">{getTimeGreeting()}</h1>
              <span className="hub-date-inline tabular">{formatRuDateFull(today)}</span>
            </div>
            <p className="hub-sub tabular">
              Активных: <strong>{activeEvents.length}</strong> · Горят (72 ч):{' '}
              <strong style={{ color: urgentCount > 0 ? 'var(--red)' : 'inherit' }}>{urgentCount}</strong> ·
              Прогресс: <strong>{pct}%</strong> · Стрик: <strong>{bestStreak} дн.</strong>
            </p>
          </div>

          <div className="hub-quick-actions">
            <button type="button" className="pill-btn" style={{ height: 30, fontSize: 12.5 }} onClick={onOpenVoice}>
              <Mic size={13} /> Голосом
            </button>
            <button type="button" className="pill-btn" style={{ height: 30, fontSize: 12.5 }} onClick={onOpenAssistant}>
              <Bot size={13} /> AI Ассистент
            </button>
            <button type="button" className="pill-btn" style={{ height: 30, fontSize: 12.5 }} onClick={onOpenBrief}>
              <SunMedium size={13} /> План дня
            </button>
          </div>
        </section>

        {/* Row 1: Next Deadline Live Countdown + AI Risk / Smart Actions */}
        <div className="hub-grid-2">
          <div className="hub-card spotlight">
            <div className="hub-card-head">
              <span className="field-label">
                Ближайший дедлайн · Live-отсчёт
              </span>
              {nextDeadline && (
                <span className="meta-chip">
                  <span className="subject-dot" style={{ background: getColor(nextDeadline.subject) }} />
                  {nextDeadline.subject}
                </span>
              )}
            </div>

            {nextDeadline && countdown ? (
              <>
                <div className="hub-deadline-title" onClick={() => onSelectEvent(nextDeadline.id)}>
                  {nextDeadline.title}
                </div>

                <div className="hub-countdown-row tabular">
                  <div className="countdown-box">
                    <span className="countdown-num">{String(countdown.days).padStart(2, '0')}</span>
                    <span className="countdown-unit">дн</span>
                  </div>
                  <span className="countdown-sep">:</span>
                  <div className="countdown-box">
                    <span className="countdown-num">{String(countdown.hours).padStart(2, '0')}</span>
                    <span className="countdown-unit">ч</span>
                  </div>
                  <span className="countdown-sep">:</span>
                  <div className="countdown-box">
                    <span className="countdown-num">{String(countdown.mins).padStart(2, '0')}</span>
                    <span className="countdown-unit">мин</span>
                  </div>
                  <span className="countdown-sep">:</span>
                  <div className="countdown-box">
                    <span className="countdown-num">{String(countdown.secs).padStart(2, '0')}</span>
                    <span className="countdown-unit">сек</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                  <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {formatRuDateFull(nextDeadline.date)} · {nextDeadline.time}
                  </span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="pill-btn primary" onClick={() => onStartFocus(nextDeadline)}>
                      <Timer size={13} /> Фокус · 25м
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      title="Разложить подготовку по свободным дням до дедлайна"
                      onClick={() => onAntiCrunch(nextDeadline)}
                    >
                      <Sparkles size={13} /> Анти-аврал
                    </button>
                    <button type="button" className="pill-btn" onClick={() => onSelectEvent(nextDeadline.id)}>
                      Открыть <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ padding: '16px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  Все дедлайны закрыты — можно отдыхать или добавить новые скриншоты.
                </span>
                <button type="button" className="pill-btn" onClick={onOpenCapture}>
                  Загрузить скрин
                </button>
              </div>
            )}
          </div>

          {/* Smart AI Advisor Card */}
          <div className="hub-card">
            <div className="hub-card-head">
              <span className="field-label">Умный радар нагрузки</span>
              <button type="button" className="bento-action" style={{ fontSize: 12.5 }} onClick={onOpenAssistant}>
                Спросить AI <ArrowRight size={13} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {urgentCount >= 2 ? (
                <div className="hub-insight-row warn">
                  <AlertTriangle size={16} style={{ flexShrink: 0, color: 'var(--amber)' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                      Плотное окно: {urgentCount} задачи в ближайшие 72 часа
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Запустите AI-ассистента, чтобы разложить подготовку по свободным слотам.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="hub-insight-row ok">
                  <Check size={16} style={{ flexShrink: 0, color: 'var(--green)' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>Спокойный ритм на этой неделе</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Самое время заранее закрыть этапы по крупным проектам и экзаменам.
                    </div>
                  </div>
                </div>
              )}

              {unsplitBigTask && (
                <div className="hub-insight-row">
                  <ListChecks size={16} style={{ flexShrink: 0, color: 'var(--text-secondary)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Без этапов: {unsplitBigTask.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Разбейте крупную работу на шаги в один клик
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 28, fontSize: 12 }}
                    onClick={() => onAutoDecompose(unsplitBigTask)}
                  >
                    Разбить
                  </button>
                </div>
              )}

              <div className="hub-insight-row">
                <Bot size={16} style={{ flexShrink: 0, color: 'var(--accent)' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>AI Ассистент по расписанию</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Составит план на 3 дня, найдёт окна между парами и подскажет приоритеты
                  </div>
                </div>
                <button type="button" className="pill-btn" style={{ height: 28, fontSize: 12 }} onClick={onOpenAssistant}>
                  Открыть
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Daily Habits & Streak Tracker + Smart Scratchpad Notes */}
        <div className="hub-grid-2">
          {/* Habit Tracker */}
          <div className="hub-card">
            <div className="hub-card-head">
              <span className="field-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Flame size={13} style={{ color: 'var(--text-secondary)' }} /> Привычки и стрик (7 дней)
              </span>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}
                onClick={() => setAddingHabit((v) => !v)}
              >
                <Plus size={12} /> Привычка
              </button>
            </div>

            {addingHabit && (
              <form onSubmit={handleAddHabitSubmit} style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input
                  className="apple-input"
                  style={{ padding: '6px 10px', fontSize: 13 }}
                  value={newHabitTitle}
                  onChange={(e) => setNewHabitTitle(e.target.value)}
                  placeholder="Например: 30 минут алгоритмов…"
                  autoFocus
                />
                <button type="submit" className="pill-btn primary" style={{ height: 32 }}>
                  Добавить
                </button>
              </form>
            )}

            <div className="habit-table">
              <div className="habit-header-row">
                <span />
                {last7Days.map((d) => (
                  <span key={d.iso} className={`habit-day-head ${d.iso === today ? 'today' : ''}`}>
                    {d.wd}
                  </span>
                ))}
                <span className="habit-day-head">Стрик</span>
              </div>

              {habits.map((h) => {
                const doneSet = new Set(h.completedDates);
                const streak = calcStreak(h.completedDates, today);
                return (
                  <div key={h.id} className="habit-row">
                    <div className="habit-name-cell">
                      <span className="subject-dot" style={{ background: h.color }} />
                      <span className="habit-name" title={h.title}>
                        {h.title}
                      </span>
                      {habits.length > 1 && (
                        <button
                          type="button"
                          className="icon-btn habit-del"
                          style={{ width: 20, height: 20 }}
                          onClick={() => onDeleteHabit(h.id)}
                          aria-label="Удалить привычку"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>

                    {last7Days.map((d) => {
                      const active = doneSet.has(d.iso);
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          className={`habit-dot-btn ${active ? 'done' : ''} ${d.iso === today ? 'today' : ''}`}
                          style={active ? { background: h.color, borderColor: h.color } : undefined}
                          title={`${h.title} · ${formatRuDateShort(d.iso)}`}
                          onClick={() => onToggleHabitDate(h.id, d.iso)}
                        >
                          {active && <Check size={10} strokeWidth={3} color="#fff" />}
                        </button>
                      );
                    })}

                    <span className="habit-streak tabular">{streak}д</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Smart Scratchpad (Apple Notes -> Extract Tasks!) */}
          <div className="hub-card">
            <div className="hub-card-head">
              <span className="field-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <NotebookPen size={13} /> Быстрые заметки и черновик
              </span>
              <button
                type="button"
                className="pill-btn primary"
                style={{ height: 26, fontSize: 11.5, padding: '0 10px' }}
                disabled={!scratchpad.trim()}
                onClick={() => onExtractFromScratchpad(scratchpad)}
              >
                Извлечь задачи <ArrowRight size={12} />
              </button>
            </div>

            <textarea
              className="hub-scratchpad"
              value={scratchpad}
              onChange={(e) => onChangeScratchpad(e.target.value)}
              placeholder={
                'Записывайте мысли, тезисы с лекции или быстрые пометки прямо сюда.\n\nНапишите например:\n— Сдать отчёт по физике в пятницу в 14:00\n— Купить тетрадь до завтра\n\nИ нажмите «Извлечь задачи» — Daymark сам перенесёт всё в календарь!'
              }
            />
          </div>
        </div>

        {/* Row 3: Upcoming Tasks Interactive Strip */}
        <section className="hub-card">
          <div className="hub-card-head">
            <span className="field-label">Ближайшие дедлайны ({activeEvents.length})</span>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              Нажмите на карточку, чтобы открыть детали или этапы
            </span>
          </div>

          <div className="hub-upcoming-grid">
            {activeEvents.slice(0, 6).map((ev) => {
              const cd = formatRelativeCountdown(ev.date);
              return (
                <div
                  key={ev.id}
                  className="hub-task-tile"
                  onClick={() => onSelectEvent(ev.id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="meta-chip">
                      <span className="subject-dot" style={{ background: getColor(ev.subject) }} />
                      {ev.subject}
                    </span>
                    <button
                      type="button"
                      className={`check-circle ${ev.completed ? 'checked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleComplete(ev.id);
                      }}
                      aria-label="Отметить выполненным"
                    >
                      {ev.completed && <Check size={11} strokeWidth={3} />}
                    </button>
                  </div>

                  <div className="hub-task-title">{ev.title}</div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 'auto' }}>
                    <span className={`meta-chip ${cd.tone} tabular`}>
                      {cd.label} · {ev.time}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 26, height: 26 }}
                      title="Запустить фокус 25м"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartFocus(ev);
                      }}
                    >
                      <Timer size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
