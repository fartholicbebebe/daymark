import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Chrome,
  Clock,
  Download,
  Flame,
  GitCompareArrows,
  ImagePlus,
  Inbox,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { CalendarEvent, SmartListFilter, Subject, TimetableSlot } from '../types';
import { APPLE_SUBJECT_COLORS } from '../data/seed';
import { MONTHS_RU, WEEKDAYS_SHORT, diffDays, getMonthGrid, todayIso } from '../utils/dates';

interface SidebarProps {
  collapsed: boolean;
  anchorDate: string;
  events: CalendarEvent[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  smartFilter: SmartListFilter;
  onSelectDate: (iso: string) => void;
  onShiftMiniMonth: (delta: number) => void;
  onChangeSmartFilter: (f: SmartListFilter) => void;
  onToggleSubject: (id: string) => void;
  onAddSubject: (name: string, color: string) => void;
  onDeleteSubject: (id: string) => void;
  onOpenCapture: () => void;
  onDropImageFile: (file: File) => void;
  onOpenTimetable: () => void;
  onOpenExtension: () => void;
  onDownloadIcs: () => void;
  onOpenShare: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  anchorDate,
  events,
  subjects,
  timetable,
  smartFilter,
  onSelectDate,
  onShiftMiniMonth,
  onChangeSmartFilter,
  onToggleSubject,
  onAddSubject,
  onDeleteSubject,
  onOpenCapture,
  onDropImageFile,
  onOpenTimetable,
  onOpenExtension,
  onDownloadIcs,
  onOpenShare,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjColor, setNewSubjColor] = useState(APPLE_SUBJECT_COLORS[0]);

  const today = todayIso();
  const [year, month] = anchorDate.split('-').map(Number);
  const miniCells = useMemo(() => getMonthGrid(year, (month || 1) - 1), [year, month]);

  const eventDatesSet = useMemo(() => {
    const s = new Set<string>();
    for (const ev of events) {
      if (!ev.completed) s.add(ev.date);
    }
    return s;
  }, [events]);

  const activeCount = events.filter((e) => !e.completed).length;
  const urgentCount = events.filter((e) => !e.completed && diffDays(e.date, today) <= 3).length;
  const rescheduledCount = events.filter((e) => !e.completed && e.rescheduleHistory.length > 0).length;
  const completedCount = events.filter((e) => e.completed).length;

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    onAddSubject(newSubjName.trim(), newSubjColor);
    setNewSubjName('');
    setAddingSubject(false);
  };

  return (
    <aside className={`ws-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Навигация календаря">
      {/* Compact Always-Ready Drop Zone */}
      <button
        type="button"
        className={`sidebar-dropzone ${dragOver ? 'drag-over' : ''}`}
        onClick={onOpenCapture}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onDropImageFile(f);
        }}
      >
        <div className="sidebar-dropzone-icon">
          <ImagePlus size={17} />
        </div>
        <div>
          <div className="sidebar-dropzone-title">Кинуть скриншот</div>
          <div className="sidebar-dropzone-sub">или нажмите Ctrl+V</div>
        </div>
      </button>

      {/* Mini Calendar */}
      <div className="mini-cal">
        <div className="mini-cal-header">
          <span className="mini-cal-title">
            {MONTHS_RU[(month || 1) - 1]} {year}
          </span>
          <div style={{ display: 'flex', gap: 2 }}>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => onShiftMiniMonth(-1)}
              aria-label="Предыдущий месяц"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => onShiftMiniMonth(1)}
              aria-label="Следующий месяц"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="mini-cal-grid">
          {WEEKDAYS_SHORT.map((wd) => (
            <div key={wd} className="mini-cal-wd">
              {wd}
            </div>
          ))}
          {miniCells.map((c) => {
            const isToday = c.iso === today;
            const isSelected = c.iso === anchorDate && !isToday;
            const hasEvents = eventDatesSet.has(c.iso);
            return (
              <button
                key={c.iso}
                type="button"
                className={`mini-cal-day tabular ${!c.inMonth ? 'muted' : ''} ${
                  isToday ? 'today' : isSelected ? 'selected' : ''
                }`}
                onClick={() => onSelectDate(c.iso)}
              >
                {c.day}
                {hasEvents && <span className="mini-cal-dot" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Smart Lists */}
      <div>
        <div className="sidebar-section-label">Умные списки</div>
        <div className="sidebar-list">
          <button
            type="button"
            className={`sidebar-row ${smartFilter === 'all' ? 'active' : ''}`}
            onClick={() => onChangeSmartFilter('all')}
          >
            <span className="sidebar-row-left">
              <Inbox size={15} style={{ color: 'var(--accent)' }} />
              <span className="sidebar-row-name">Все задачи</span>
            </span>
            <span className="sidebar-count">{activeCount}</span>
          </button>

          <button
            type="button"
            className={`sidebar-row ${smartFilter === 'urgent' ? 'active' : ''}`}
            onClick={() => onChangeSmartFilter('urgent')}
          >
            <span className="sidebar-row-left">
              <Flame size={15} style={{ color: 'var(--red)' }} />
              <span className="sidebar-row-name">Горит (72 ч)</span>
            </span>
            <span className={`sidebar-count ${urgentCount > 0 ? 'urgent' : ''}`}>{urgentCount}</span>
          </button>

          <button
            type="button"
            className={`sidebar-row ${smartFilter === 'rescheduled' ? 'active' : ''}`}
            onClick={() => onChangeSmartFilter('rescheduled')}
          >
            <span className="sidebar-row-left">
              <GitCompareArrows size={15} style={{ color: 'var(--amber)' }} />
              <span className="sidebar-row-name">Перенесённые</span>
            </span>
            <span className="sidebar-count">{rescheduledCount}</span>
          </button>

          <button
            type="button"
            className={`sidebar-row ${smartFilter === 'completed' ? 'active' : ''}`}
            onClick={() => onChangeSmartFilter('completed')}
          >
            <span className="sidebar-row-left">
              <Check size={15} style={{ color: 'var(--green)' }} />
              <span className="sidebar-row-name">Выполнено</span>
            </span>
            <span className="sidebar-count">{completedCount}</span>
          </button>
        </div>
      </div>

      {/* Subjects */}
      <div>
        <div className="sidebar-section-label">
          <span>Предметы</span>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 22, height: 22 }}
            title="Добавить предмет"
            onClick={() => setAddingSubject((v) => !v)}
          >
            <Plus size={13} />
          </button>
        </div>

        {addingSubject && (
          <form
            onSubmit={handleCreateSubject}
            style={{
              padding: 8,
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              marginBottom: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <input
              className="apple-input"
              style={{ padding: '6px 9px', fontSize: 12.5 }}
              value={newSubjName}
              onChange={(e) => setNewSubjName(e.target.value)}
              placeholder="Название предмета…"
              autoFocus
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ display: 'flex', gap: 5 }}>
                {APPLE_SUBJECT_COLORS.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewSubjColor(c)}
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      border: newSubjColor === c ? '2px solid var(--text-primary)' : 'none',
                      background: c,
                      padding: 0,
                    }}
                    aria-label="Цвет предмета"
                  />
                ))}
              </div>
              <button type="submit" className="pill-btn primary" style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}>
                Добавить
              </button>
            </div>
          </form>
        )}

        <div className="sidebar-list">
          {subjects.map((subj) => {
            const count = events.filter(
              (e) => !e.completed && e.subject.toLowerCase() === subj.name.toLowerCase()
            ).length;
            return (
              <div key={subj.id} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button
                  type="button"
                  className="sidebar-row"
                  onClick={() => onToggleSubject(subj.id)}
                  title={subj.visible ? 'Скрыть предмет' : 'Показать предмет'}
                >
                  <span className="sidebar-row-left">
                    <span
                      className="subject-check"
                      style={{
                        borderColor: subj.color,
                        background: subj.visible ? subj.color : 'transparent',
                        color: '#FFFFFF',
                      }}
                    >
                      {subj.visible && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span
                      className="sidebar-row-name"
                      style={{ opacity: subj.visible ? 1 : 0.45 }}
                    >
                      {subj.name}
                    </span>
                  </span>
                  <span className="sidebar-count">{count}</span>
                </button>
                {subjects.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24, opacity: 0.45 }}
                    title={`Удалить «${subj.name}»`}
                    onClick={() => onDeleteSubject(subj.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="sidebar-footer">
        <button type="button" className="sidebar-row" onClick={onOpenTimetable}>
          <span className="sidebar-row-left">
            <Clock size={15} style={{ color: 'var(--text-secondary)' }} />
            <span>Базовое расписание</span>
          </span>
          <span className="sidebar-count">{timetable.length}</span>
        </button>

        <button type="button" className="sidebar-row" onClick={onOpenExtension}>
          <span className="sidebar-row-left">
            <Chrome size={15} style={{ color: 'var(--text-secondary)' }} />
            <span>Расширение браузера</span>
          </span>
          <span className="sidebar-count">.zip</span>
        </button>

        <div className="sidebar-footer-row">
          <button type="button" className="pill-btn" style={{ justifyContent: 'center' }} onClick={onDownloadIcs}>
            <Download size={13} /> .ics
          </button>
          <button type="button" className="pill-btn" style={{ justifyContent: 'center' }} onClick={onOpenShare}>
            <Share2 size={13} /> Группа
          </button>
        </div>
      </div>
    </aside>
  );
};
