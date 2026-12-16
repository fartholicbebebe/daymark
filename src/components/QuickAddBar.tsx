import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Clock, CornerDownLeft, GitCompareArrows, ImagePlus, Mic, MicOff } from 'lucide-react';
import { CalendarEvent, ParsedCandidate, Subject, TimetableSlot } from '../types';
import { parseTextToEvents } from '../../shared/parser.mjs';
import { formatRuDateFull } from '../utils/dates';
import { VoiceSession, startRussianVoiceCapture } from '../utils/voiceInput';

interface QuickAddBarProps {
  subjects: Subject[];
  timetable: TimetableSlot[];
  existingEvents: CalendarEvent[];
  onQuickCommit: (candidates: ParsedCandidate[]) => void;
  onOpenImageCapture: () => void;
  onVoiceError?: (msg: string) => void;
  externalVoiceTrigger?: number;
}

export const QuickAddBar: React.FC<QuickAddBarProps> = ({
  subjects,
  timetable,
  existingEvents,
  onQuickCommit,
  onOpenImageCapture,
  onVoiceError,
  externalVoiceTrigger = 0,
}) => {
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [listening, setListening] = useState(false);
  const voiceRef = useRef<VoiceSession | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggleVoice = () => {
    if (listening) {
      voiceRef.current?.stop();
      setListening(false);
      return;
    }
    setListening(true);
    inputRef.current?.focus();
    voiceRef.current = startRussianVoiceCapture({
      onTranscript: (spoken) => setText(spoken),
      onEnd: () => setListening(false),
      onError: (msg) => {
        setListening(false);
        onVoiceError?.(msg);
      },
    });
  };

  React.useEffect(() => {
    if (externalVoiceTrigger > 0) {
      toggleVoice();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalVoiceTrigger]);

  const preview = useMemo(() => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return null;
    const list = parseTextToEvents({
      text: trimmed,
      referenceDate: new Date(),
      subjects,
      timetable,
      existingEvents,
      sourceLabel: 'Быстрый ввод',
    });
    return list[0] || null;
  }, [text, subjects, timetable, existingEvents]);

  const subjectColor = (name: string) =>
    subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())?.color || 'var(--accent)';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    onQuickCommit([preview]);
    setText('');
  };

  return (
    <div className={`quick-add-wrap ${focused ? 'focused' : ''}`}>
      <form className="quick-add-form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          className="quick-add-input"
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            listening
              ? 'Слушаю… скажите, например: «сдать лабу по физике к следующей паре»'
              : 'Быстрая запись или голосом: «лаба по физике к следующей паре» или Ctrl+V скрин…'
          }
          aria-label="Быстрое добавление задачи естественным языком"
        />

        <div className="quick-add-actions">
          <button
            type="button"
            className={`icon-btn ${listening ? 'voice-live' : ''}`}
            title={listening ? 'Остановить запись голоса' : 'Надиктовать задачу голосом'}
            onClick={toggleVoice}
          >
            {listening ? <MicOff size={15} /> : <Mic size={15} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Загрузить скриншот"
            onClick={onOpenImageCapture}
          >
            <ImagePlus size={15} />
          </button>
          <button
            type="submit"
            className={`pill-btn ${preview ? 'primary' : ''}`}
            style={{ height: 28, padding: '0 11px', fontSize: 12 }}
            disabled={!preview}
          >
            <span>Добавить</span>
            <CornerDownLeft size={12} />
          </button>
        </div>
      </form>

      {preview && (
        <div className="quick-preview-pill">
          <span className="meta-chip">
            <span className="subject-dot" style={{ background: subjectColor(preview.subject) }} />
            {preview.subject}
          </span>
          <span className="quick-preview-title">{preview.title}</span>
          <span className="tabular quick-preview-date">
            <ArrowRight size={11} /> {formatRuDateFull(preview.date)}, {preview.time}
          </span>
          {preview.resolutionNote && (
            <span className="quick-preview-note">
              <Clock size={11} /> {preview.resolutionNote}
            </span>
          )}
          {preview.conflict && (
            <span className="quick-preview-conflict">
              <GitCompareArrows size={11} /> Перенос «{preview.conflict.matchedEventTitle}»
            </span>
          )}
        </div>
      )}
    </div>
  );
};
