import React, { useRef, useState } from 'react';
import { Bot, SendHorizontal, X } from 'lucide-react';
import { AiSettings, CalendarEvent, TimetableSlot } from '../types';
import { WEEKDAYS_FULL, diffDays, formatRuDateFull, todayIso } from '../utils/dates';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  events: CalendarEvent[];
  timetable: TimetableSlot[];
  settings: AiSettings;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  engine?: string;
}

const QUICK_PROMPTS = [
  'Что горит на этой неделе?',
  'Составь план подготовки на 3 дня',
  'Найди свободные окна в моём расписании',
  'Как разгрузить самую тяжёлую неделю?',
];

function buildLocalSmartReply(query: string, events: CalendarEvent[], timetable: TimetableSlot[]): string {
  const q = query.toLowerCase();
  const today = todayIso();
  const active = events
    .filter((e) => !e.completed)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  if (active.length === 0) {
    return 'Активных дедлайнов сейчас нет — отличный момент отдохнуть или заранее накидать расписание на следующую неделю.';
  }

  if (q.includes('окн') || q.includes('свобод') || q.includes('расписан')) {
    const busyByDay = new Map<number, number>();
    for (const s of timetable) {
      busyByDay.set(s.dayOfWeek, (busyByDay.get(s.dayOfWeek) || 0) + 1);
    }
    const freeDays = [1, 2, 3, 4, 5, 6]
      .filter((d) => (busyByDay.get(d) || 0) <= 1)
      .map((d) => WEEKDAYS_FULL[d - 1]);
    return [
      'Свободные окна по вашему базовому расписанию:',
      freeDays.length > 0
        ? `• Самые разгруженные дни: ${freeDays.join(', ')} (0–1 пара).`
        : '• Все будни заняты парами — лучшие окна для фокуса после 15:30.',
      `• Первым делом поставьте в свободный слот «${active[0].title}» (${formatRuDateFull(active[0].date)}).`,
      active[1] ? `• Следом закройте «${active[1].title}» (${formatRuDateFull(active[1].date)}).` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (q.includes('план') || q.includes('3 дн') || q.includes('подготов')) {
    const top3 = active.slice(0, 3);
    const lines = ['План подготовки на ближайшие 3 дня:'];
    if (top3[0]) {
      lines.push(`1. Сегодня (2 фокус-сессии по 25 мин): закрыть основу по «${top3[0].title}» (${top3[0].subject}, сдача ${formatRuDateFull(top3[0].date)}).`);
    }
    if (top3[1]) {
      lines.push(`2. Завтра: финальная проверка «${top3[0]?.title}» + старт «${top3[1].title}» (${top3[1].subject}).`);
    }
    if (top3[2]) {
      lines.push(`3. Послезавтра: разбить «${top3[2].title}» на этапы и сделать черновик заранее, чтобы избежать аврала.`);
    }
    lines.push('\nСовет: нажмите «Фокус · 25м» в карточке задачи и включите шум дождя в Dynamic Island.');
    return lines.join('\n');
  }

  const urgent = active.filter((e) => diffDays(e.date, today) <= 7);
  if (urgent.length === 0) {
    return `На ближайшие 7 дней горящих задач нет. Ближайшая сдача: «${active[0].title}» (${formatRuDateFull(active[0].date)}, ${active[0].time}).`;
  }

  return [
    `В ближайшие 7 дней у вас ${urgent.length} активн. сдач:`,
    ...urgent.slice(0, 5).map(
      (e, idx) => `${idx + 1}. ${formatRuDateFull(e.date)}, ${e.time} — [${e.subject}] ${e.title}`
    ),
    '',
    'Рекомендую начать с №1 прямо сейчас — так остальная неделя пройдёт спокойно.',
  ].join('\n');
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  events,
  timetable,
  settings,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Привет! Я вижу все ваши дедлайны и расписание пар. Спросите, что горит, попросите план подготовки на 3 дня или найдём свободные окна.',
      engine: 'Daymark AI',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    let replyText = '';
    let engineLabel = 'Локальный советник';

    try {
      const endpoint = settings.syncWithServer
        ? `${settings.serverUrl.replace(/\/$/, '')}/api/chat`
        : '/api/chat';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          events,
          timetable,
          referenceDate: todayIso(),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.ok && data.reply) {
          replyText = data.reply;
          engineLabel = data.engine || 'Daymark AI';
        }
      }
    } catch {
      // fallback cleanly to local advisor
    }

    if (!replyText) {
      replyText = buildLocalSmartReply(trimmed, events, timetable);
    }

    setMessages((prev) => [
      ...prev,
      { id: `a-${Date.now()}`, role: 'assistant', text: replyText, engine: engineLabel },
    ]);
    setLoading(false);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 60);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ justifyContent: 'flex-end', padding: 0 }}>
      <aside
        className="assistant-drawer"
        role="dialog"
        aria-label="AI Ассистент Daymark"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inspector-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="focus-island-icon" style={{ width: 30, height: 30 }}>
              <Bot size={16} />
            </span>
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 600 }}>AI Ассистент Daymark</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Знает ваши дедлайны и расписание
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        <div className="assistant-messages" ref={scrollRef}>
          {messages.map((m) => (
            <div key={m.id} className={`assistant-bubble ${m.role}`}>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{m.text}</div>
              {m.engine && m.role === 'assistant' && (
                <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 6 }}>
                  {m.engine}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="assistant-bubble assistant" style={{ opacity: 0.7 }}>
              Анализирую ваше расписание…
            </div>
          )}
        </div>

        <div className="assistant-quick-chips">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              className="pill-btn"
              style={{ height: 27, fontSize: 11.5, padding: '0 10px' }}
              onClick={() => sendMessage(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <form
          className="assistant-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
        >
          <input
            className="apple-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Спросите про дедлайны, окна или план…"
          />
          <button type="submit" className="pill-btn primary" disabled={!input.trim() || loading}>
            <SendHorizontal size={14} />
          </button>
        </form>
      </aside>
    </div>
  );
};
