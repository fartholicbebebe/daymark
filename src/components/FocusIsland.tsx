import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, Plus, Timer, X } from 'lucide-react';
import { CalendarEvent } from '../types';

interface FocusIslandProps {
  event: CalendarEvent | null;
  onClose: () => void;
  onCompleteEvent: (id: string) => void;
  onNotify: (msg: string) => void;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.6);
    });
  } catch {
    // ignore audio restrictions
  }
}

export const FocusIsland: React.FC<FocusIslandProps> = ({
  event,
  onClose,
  onCompleteEvent,
  onNotify,
}) => {
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!event) return;
    setTotalSeconds(25 * 60);
    setSecondsLeft(25 * 60);
    setRunning(true);
  }, [event?.id]);

  useEffect(() => {
    if (!event || !running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playGentleChime();
          onNotify(`Фокус-сессия по «${event.title}» завершена!`);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Daymark · Фокус-сессия завершена', {
              body: `Отличная работа над «${event.title}»!`,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [event, running, onNotify]);

  if (!event) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const pct = Math.max(0, Math.min(100, ((totalSeconds - secondsLeft) / Math.max(1, totalSeconds)) * 100));

  return (
    <div className="focus-island" role="region" aria-label="Таймер фокуса">
      <div className="focus-island-progress" style={{ width: `${pct}%` }} />

      <div className="focus-island-left">
        <span className="focus-island-icon">
          <Timer size={14} />
        </span>
        <div className="focus-island-meta">
          <span className="focus-island-title">{event.title}</span>
          <span className="focus-island-sub">{event.subject} · Фокус-сессия</span>
        </div>
      </div>

      <div className="focus-island-time tabular">
        {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </div>

      <div className="focus-island-controls">
        <button
          type="button"
          className="island-btn"
          title={running ? 'Пауза' : 'Продолжить'}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <button
          type="button"
          className="island-btn"
          title="Добавить 5 минут"
          onClick={() => {
            setSecondsLeft((s) => s + 300);
            setTotalSeconds((t) => t + 300);
          }}
        >
          <Plus size={12} />5м
        </button>
        <button
          type="button"
          className="island-btn accent"
          title="Завершить задачу"
          onClick={() => {
            onCompleteEvent(event.id);
            onClose();
          }}
        >
          <Check size={13} />
        </button>
        <button type="button" className="island-btn" title="Закрыть таймер" onClick={onClose}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
};
