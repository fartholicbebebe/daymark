import React, { useState } from 'react';
import { Clock, Plus, Trash2, X } from 'lucide-react';
import { Subject, TimetableSlot } from '../types';
import { WEEKDAYS_FULL } from '../utils/dates';

interface TimetableModalProps {
  isOpen: boolean;
  timetable: TimetableSlot[];
  subjects: Subject[];
  onClose: () => void;
  onAddSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  onRemoveSlot: (id: string) => void;
}

const KIND_LABELS: Record<TimetableSlot['kind'], string> = {
  lecture: 'Лекция',
  practice: 'Практика',
  lab: 'Лабораторная',
  seminar: 'Семинар',
};

export const TimetableModal: React.FC<TimetableModalProps> = ({
  isOpen,
  timetable,
  subjects,
  onClose,
  onAddSlot,
  onRemoveSlot,
}) => {
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('10:10');
  const [endTime, setEndTime] = useState('11:40');
  const [subject, setSubject] = useState(subjects[0]?.name || 'Матанализ');
  const [room, setRoom] = useState('');
  const [kind, setKind] = useState<TimetableSlot['kind']>('lecture');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    onAddSlot({ dayOfWeek, startTime, endTime, subject: subject.trim(), room: room.trim(), kind });
    setRoom('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Базовое расписание недели</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Помогает ИИ точно вычислять фразы вроде «к следующей паре по матану» и отображается в виде «Неделя»
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <form
            onSubmit={handleSubmit}
            style={{
              padding: 16,
              borderRadius: 14,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: 10,
              alignItems: 'end',
            }}
          >
            <div className="field-box">
              <label className="field-label">День</label>
              <select
                className="apple-select"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
              >
                {WEEKDAYS_FULL.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-box">
              <label className="field-label">Предмет</label>
              <select
                className="apple-select"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-box">
              <label className="field-label">Начало</label>
              <input type="time" className="apple-input tabular" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>

            <div className="field-box">
              <label className="field-label">Конец</label>
              <input type="time" className="apple-input tabular" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>

            <div className="field-box">
              <label className="field-label">Тип</label>
              <select className="apple-select" value={kind} onChange={(e) => setKind(e.target.value as TimetableSlot['kind'])}>
                {Object.entries(KIND_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-box">
              <label className="field-label">Аудитория</label>
              <input
                className="apple-input"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Г-402"
              />
            </div>

            <button type="submit" className="pill-btn primary" style={{ height: 36, justifyContent: 'center' }}>
              <Plus size={14} /> Добавить пару
            </button>
          </form>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            {WEEKDAYS_FULL.slice(0, 6).map((dayName, idx) => {
              const isoDay = idx + 1;
              const slots = timetable
                .filter((t) => t.dayOfWeek === isoDay)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));

              return (
                <div
                  key={dayName}
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-canvas)',
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10 }}>{dayName}</div>
                  {slots.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>Нет занятий</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 10,
                            background: 'var(--bg-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{slot.subject}</div>
                            <div className="tabular" style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                              <Clock size={11} />
                              {slot.startTime}–{slot.endTime} · {KIND_LABELS[slot.kind]}
                              {slot.room ? ` · ${slot.room}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Удалить занятие"
                            onClick={() => onRemoveSlot(slot.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-foot">
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Всего занятий в неделе: <strong>{timetable.length}</strong>
          </span>
          <button type="button" className="pill-btn primary" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
