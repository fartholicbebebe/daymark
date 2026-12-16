import React, { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, Plus, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { CalendarEvent } from '../types';

type AmbientMode = 'off' | 'rain' | 'brown' | 'drone';
const AMBIENT_LABELS: Record<AmbientMode, string> = {
  off: 'Без звука',
  rain: 'Дождь',
  brown: 'Фокус-шум',
  drone: 'Эмбиент',
};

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
  const [ambient, setAmbient] = useState<AmbientMode>('off');
  const audioCleanupRef = useRef<(() => void) | null>(null);

  // Pure Web Audio API ambient study soundscape synthesizer (zero external files!)
  useEffect(() => {
    audioCleanupRef.current?.();
    audioCleanupRef.current = null;
    if (!event || !running || ambient === 'off') return;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.055;
      master.connect(ctx.destination);

      if (ambient === 'drone') {
        const freqs = [130.81, 196.0, 261.63]; // warm C3-G3-C4 ambient pad
        const oscs = freqs.map((f) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f;
          const g = ctx.createGain();
          g.gain.value = 0.28;
          o.connect(g);
          g.connect(master);
          o.start();
          return o;
        });
        audioCleanupRef.current = () => {
          oscs.forEach((o) => {
            try { o.stop(); } catch {}
          });
          ctx.close().catch(() => {});
        };
      } else {
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i += 1) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + (ambient === 'brown' ? 0.02 : 0.08) * white) / (ambient === 'brown' ? 1.02 : 1.08);
          data[i] = lastOut * (ambient === 'brown' ? 3.2 : 1.8);
        }
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = ambient === 'rain' ? 'bandpass' : 'lowpass';
        filter.frequency.value = ambient === 'rain' ? 900 : 320;
        src.connect(filter);
        filter.connect(master);
        src.start();
        audioCleanupRef.current = () => {
          try { src.stop(); } catch {}
          ctx.close().catch(() => {});
        };
      }
    } catch {
      // ignore audio context restrictions
    }

    return () => {
      audioCleanupRef.current?.();
      audioCleanupRef.current = null;
    };
  }, [ambient, event, running]);

  const cycleAmbient = () => {
    const order: AmbientMode[] = ['off', 'rain', 'brown', 'drone'];
    setAmbient((prev) => order[(order.indexOf(prev) + 1) % order.length]);
  };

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
          title={`Фоновый звук: ${AMBIENT_LABELS[ambient]} (нажмите чтобы переключить)`}
          onClick={cycleAmbient}
        >
          {ambient === 'off' ? <VolumeX size={13} /> : <Volume2 size={13} style={{ color: '#7DF5D4' }} />}
          <span className="hide-sm">{AMBIENT_LABELS[ambient]}</span>
        </button>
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
