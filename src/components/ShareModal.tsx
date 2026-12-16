import React, { useState } from 'react';
import { Calendar, Check, Copy, Download, Image as ImageIcon, Link2, MessageSquareText, Printer, Users, X } from 'lucide-react';
import { AiSettings, CalendarEvent, Habit, Subject, TimetableSlot } from '../types';
import { formatRuDateFull } from '../utils/dates';
import { encodeSharePayload } from '../utils/shareCodec';
import { generateWeekStoryCardPng } from '../utils/storyCard';

interface ShareModalProps {
  isOpen: boolean;
  workspaceId: string;
  events: CalendarEvent[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  habits: Habit[];
  settings: AiSettings;
  onClose: () => void;
  onDownloadAllIcs: () => void;
  onShowToast: (msg: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  workspaceId,
  events,
  subjects,
  timetable,
  habits,
  settings,
  onClose,
  onDownloadAllIcs,
  onShowToast,
}) => {
  const [groupName, setGroupName] = useState('БИВТ-24 · Общий календарь');
  const [shareUrl, setShareUrl] = useState('');
  const [serverFeedUrl, setServerFeedUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [renderingPoster, setRenderingPoster] = useState(false);

  if (!isOpen) return null;

  const handleDownloadStoryCard = async () => {
    setRenderingPoster(true);
    try {
      const dataUrl = await generateWeekStoryCardPng({
        events,
        subjects,
        habits,
        groupName,
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `daymark-week-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      onShowToast('Карточка недели (PNG 1080×1350) сохранена');
    } catch {
      onShowToast('Не удалось сформировать карточку недели');
    } finally {
      setRenderingPoster(false);
    }
  };

  const liveIcsUrl = `${settings.serverUrl.replace(/\/$/, '')}/api/calendar.ics?ws=${encodeURIComponent(workspaceId)}`;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onShowToast(label);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onShowToast('Не удалось скопировать в буфер');
    }
  };

  const handleGenerateShareLink = async () => {
    setPublishing(true);
    try {
      // Compact payload without large base64 images for clean URL sharing
      const compactPayload = {
        g: groupName.trim() || 'Общий календарь',
        e: events
          .filter((e) => !e.completed)
          .slice(0, 25)
          .map((e) => ({
            t: e.title,
            s: e.subject,
            d: e.date,
            tm: e.time,
            tp: e.type,
            p: e.priority,
            n: e.notes.slice(0, 140),
          })),
      };
      const b64 = encodeSharePayload(compactPayload);
      const url = `${window.location.origin}${window.location.pathname}#share=${b64}`;
      setShareUrl(url);

      // Also publish to local server if running
      if (settings.syncWithServer) {
        try {
          const resp = await fetch(`${settings.serverUrl.replace(/\/$/, '')}/api/share`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groupName, events, subjects, timetable }),
          });
          if (resp.ok) {
            const data = await resp.json();
            setServerFeedUrl(data.feedUrl);
          }
        } catch {
          // Local server optional
        }
      }
      onShowToast('Ссылка для группы создана');
    } finally {
      setPublishing(false);
    }
  };

  const buildTelegramDigest = () => {
    const active = events
      .filter((e) => !e.completed)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 12);

    if (active.length === 0) return 'На ближайшее время активных дедлайнов нет.';

    const lines = [`${groupName}`, ''];
    for (const ev of active) {
      lines.push(`• ${formatRuDateFull(ev.date)}, ${ev.time} — [${ev.subject}] ${ev.title}`);
    }
    lines.push('', 'Собрано в Daymark');
    return lines.join('\n');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Экспорт и общий календарь группы</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Синхронизация с Apple Calendar, Google Calendar и подписка для одногруппников
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 1. Native Calendar (.ics) */}
          <div style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
              <Calendar size={16} /> Apple Calendar / Google Calendar / Outlook
            </div>
            <p style={{ margin: '6px 0 12px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Скачайте файл <code>daymark.ics</code> с умными напоминаниями (VALARM) или добавьте живую
              URL-подписку в ваш календарь.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="pill-btn primary" onClick={onDownloadAllIcs}>
                <Download size={14} /> Скачать daymark.ics ({events.length})
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => copyText('ics', liveIcsUrl, 'Ссылка на .ics подписку скопирована')}
              >
                {copiedKey === 'ics' ? <Check size={14} /> : <Copy size={14} />}
                Скопировать live .ics URL
              </button>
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
              <button
                type="button"
                className="pill-btn"
                disabled={renderingPoster}
                onClick={handleDownloadStoryCard}
              >
                <ImageIcon size={14} /> {renderingPoster ? 'Рендер…' : 'Карточка недели (PNG)'}
              </button>
            </div>
          </div>

          {/* 2. Group Share Link */}
          <div style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
              <Users size={16} /> Поделиться с группой (режим старосты)
            </div>
            <p style={{ margin: '6px 0 12px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Создайте ссылку-снимок: любой участник группы откроет её и добавит все актуальные дедлайны
              в свой календарь в один клик.
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: shareUrl ? 10 : 0 }}>
              <input
                className="apple-input"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Название группы или проекта"
              />
              <button
                type="button"
                className="pill-btn primary"
                disabled={publishing}
                onClick={handleGenerateShareLink}
              >
                <Link2 size={14} /> Создать
              </button>
            </div>

            {shareUrl && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="apple-input" readOnly value={shareUrl} style={{ fontSize: 12 }} />
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => copyText('share', shareUrl, 'Ссылка для группы скопирована')}
                  >
                    {copiedKey === 'share' ? <Check size={14} /> : <Copy size={14} />} Копировать
                  </button>
                </div>
                {serverFeedUrl && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Групповая .ics лента на сервере:{' '}
                    <code style={{ fontFamily: 'var(--font-mono)' }}>{serverFeedUrl}</code>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Telegram Chat Digest */}
          <div style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
              <MessageSquareText size={16} /> Дайджест для чата Telegram
            </div>
            <pre
              style={{
                margin: '10px 0 12px',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border)',
                fontSize: 12,
                fontFamily: 'var(--font-sans)',
                whiteSpace: 'pre-wrap',
                maxHeight: 150,
                overflowY: 'auto',
                color: 'var(--text-primary)',
              }}
            >
              {buildTelegramDigest()}
            </pre>
            <button
              type="button"
              className="pill-btn"
              onClick={() => copyText('digest', buildTelegramDigest(), 'Дайджест скопирован для отправки в чат')}
            >
              {copiedKey === 'digest' ? <Check size={14} /> : <Copy size={14} />}
              Скопировать текст дайджеста
            </button>
          </div>
        </div>

        <div className="modal-foot">
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            Формат RFC 5545 · работает оффлайн и с сервером
          </span>
          <button type="button" className="pill-btn primary" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
