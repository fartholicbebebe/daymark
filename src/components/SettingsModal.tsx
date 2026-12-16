import React, { useRef, useState } from 'react';
import {
  Bell,
  Check,
  Chrome,
  Copy,
  Cpu,
  Database,
  Download,
  Eye,
  EyeOff,
  Palette,
  RefreshCw,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { AccentName, AiSettings, ServerHealthInfo, ThemeMode } from '../types';
import { ThemeSwitcher } from './ThemeSwitcher';

interface SettingsModalProps {
  isOpen: boolean;
  workspaceId: string;
  themeMode: ThemeMode;
  accent: AccentName;
  settings: AiSettings;
  serverInfo: ServerHealthInfo;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onOpenExtension: () => void;
  onClose: () => void;
  onThemeChange: (m: ThemeMode) => void;
  onAccentChange: (a: AccentName) => void;
  onUpdateSettings: (patch: Partial<AiSettings>) => void;
  onCheckServer: () => Promise<boolean>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDemo: () => void;
  onShowToast: (msg: string) => void;
}

const ACCENTS: Array<{ id: AccentName; name: string; swatch: string }> = [
  { id: 'blue', name: 'Apple Blue', swatch: '#0071E3' },
  { id: 'graphite', name: 'Графит', swatch: '#3A3A3C' },
  { id: 'coral', name: 'Коралл', swatch: '#FF3B30' },
  { id: 'indigo', name: 'Индиго', swatch: '#5856D6' },
  { id: 'forest', name: 'Шалфей', swatch: '#248A3D' },
  { id: 'amber', name: 'Янтарь', swatch: '#C96A00' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  workspaceId,
  themeMode,
  accent,
  settings,
  serverInfo,
  canInstallPwa,
  onInstallPwa,
  onOpenExtension,
  onClose,
  onThemeChange,
  onAccentChange,
  onUpdateSettings,
  onCheckServer,
  onExportBackup,
  onImportBackup,
  onResetDemo,
  onShowToast,
}) => {
  const [tab, setTab] = useState<'appearance' | 'ai' | 'ecosystem' | 'data'>('appearance');
  const [showKey, setShowKey] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const copyCmd = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      onShowToast('Скопировано в буфер обмена');
      setTimeout(() => setCopied(null), 1600);
    } catch {
      onShowToast('Не удалось скопировать');
    }
  };

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) {
      onShowToast('Браузер не поддерживает уведомления');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      new Notification('Daymark · Уведомления включены', {
        body: 'Мы напомним о ближайших дедлайнах заранее.',
      });
      onShowToast('Уведомления браузера включены');
    } else {
      onShowToast('Разрешение на уведомления отклонено');
    }
  };

  const botLaunchCmd = `npm run bot`;
  const telegramDirectUrl = serverInfo.telegramBotUsername
    ? `https://t.me/${serverInfo.telegramBotUsername}`
    : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="modal-title">Настройки Daymark</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={17} />
          </button>
        </div>

        <div style={{ padding: '12px 22px', borderBottom: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-item ${tab === 'appearance' ? 'active' : ''}`}
              onClick={() => setTab('appearance')}
            >
              <Palette size={13} /> Оформление
            </button>
            <button
              type="button"
              className={`segmented-item ${tab === 'ai' ? 'active' : ''}`}
              onClick={() => setTab('ai')}
            >
              <Cpu size={13} /> AI Vision и сервер
            </button>
            <button
              type="button"
              className={`segmented-item ${tab === 'ecosystem' ? 'active' : ''}`}
              onClick={() => setTab('ecosystem')}
            >
              <Send size={13} /> Бот и расширение
            </button>
            <button
              type="button"
              className={`segmented-item ${tab === 'data' ? 'active' : ''}`}
              onClick={() => setTab('data')}
            >
              <Database size={13} /> Данные и бэкап
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {tab === 'appearance' && (
            <>
              <div className="field-box">
                <label className="field-label">Тема интерфейса</label>
                <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Переключайте между галерейной светлой, тёплой бумажной, глубокой тёмной и системной темой
                  (также доступно горячей клавишей <span className="kbd">Alt+T</span>).
                </p>
                <ThemeSwitcher mode={themeMode} onChange={onThemeChange} />
              </div>

              <div className="field-box">
                <label className="field-label">Акцентный цвет (как в macOS)</label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                  {ACCENTS.map((item) => {
                    const active = accent === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onAccentChange(item.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 12px',
                          borderRadius: 999,
                          border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                          background: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                          fontSize: 13,
                          fontWeight: 500,
                        }}
                      >
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            background: item.swatch,
                          }}
                        />
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'ai' && (
            <>
              {/* Shared AI for ALL users status banner */}
              <div
                style={{
                  padding: 15,
                  borderRadius: 16,
                  background: serverInfo.sharedAi?.configured ? 'var(--green-soft)' : 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5 }}>
                    {serverInfo.sharedAi?.configured
                      ? `Общий AI Vision активен для всех (${serverInfo.sharedAi.label})`
                      : 'AI Vision для всех пользователей (через .env на сервере)'}
                  </strong>
                  {serverInfo.sharedAi?.configured && serverInfo.quota && (
                    <span className="meta-chip tabular">
                      Квота: {serverInfo.quota.remaining}/{serverInfo.quota.limit} сегодня
                    </span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {serverInfo.sharedAi?.configured
                    ? 'Посетителям сайта и пользователям Telegram-бота не нужен свой ключ — сервер сам обрабатывает скрины с дневным лимитом.'
                    : 'Чтобы AI заработал сразу у всех пользователей без ввода ключей, скопируйте .env.example в .env и добавьте GEMINI_API_KEY (бесплатно на aistudio.google.com) или OPENROUTER_API_KEY.'}
                </p>
              </div>

              <div className="field-box">
                <label className="field-label">Режим распознавания в этом браузере</label>
                <div className="segmented" style={{ alignSelf: 'flex-start', marginTop: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['auto', 'Авто (Каскад + OCR)'],
                      ['ocr', 'Браузерный OCR (без лимитов)'],
                      ['gemini', 'Gemini'],
                      ['mistral', 'Mistral'],
                      ['groq', 'Groq'],
                      ['openrouter', 'OpenRouter'],
                      ['openai', 'OpenAI / Ollama'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`segmented-item ${settings.provider === id ? 'active' : ''}`}
                      onClick={() =>
                        onUpdateSettings({
                          provider: id,
                          model:
                            id === 'gemini'
                              ? 'gemini-3.5-flash-lite'
                              : id === 'mistral'
                              ? 'pixtral-12b-2409'
                              : id === 'groq'
                              ? 'meta-llama/llama-4-scout-17b-16e-instruct'
                              : id === 'openrouter'
                              ? 'qwen/qwen2.5-vl-72b-instruct:free'
                              : id === 'openai'
                              ? 'gpt-4o-mini'
                              : settings.model,
                          baseUrl:
                            id === 'mistral'
                              ? 'https://api.mistral.ai/v1'
                              : id === 'groq'
                              ? 'https://api.groq.com/openai/v1'
                              : id === 'openrouter'
                              ? 'https://openrouter.ai/api/v1'
                              : id === 'openai'
                              ? 'https://api.openai.com/v1'
                              : settings.baseUrl,
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {settings.provider !== 'local' && settings.provider !== 'auto' && settings.provider !== 'ocr' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="field-box">
                    <label className="field-label">
                      Личный API-ключ ({settings.provider === 'gemini' ? 'Google AI Studio' : settings.provider === 'openrouter' ? 'OpenRouter' : 'OpenAI'})
                    </label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type={showKey ? 'text' : 'password'}
                        className="apple-input"
                        value={settings.apiKey}
                        onChange={(e) => onUpdateSettings({ apiKey: e.target.value })}
                        placeholder={settings.provider === 'gemini' ? 'AIzaSy…' : settings.provider === 'openrouter' ? 'sk-or-v1-…' : 'sk-…'}
                      />
                      <button type="button" className="icon-btn" style={{ border: '1px solid var(--border)' }} onClick={() => setShowKey(!showKey)}>
                        {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div className="field-grid">
                    <div className="field-box">
                      <label className="field-label">Модель</label>
                      <input
                        className="apple-input"
                        value={settings.model}
                        onChange={(e) => onUpdateSettings({ model: e.target.value })}
                      />
                    </div>
                    {(settings.provider === 'openai' || settings.provider === 'openrouter') && (
                      <div className="field-box">
                        <label className="field-label">Base URL (совместимый API)</label>
                        <input
                          className="apple-input"
                          value={settings.baseUrl}
                          onChange={(e) => onUpdateSettings({ baseUrl: e.target.value })}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="subject-dot"
                      style={{ background: serverInfo.online ? 'var(--green)' : 'var(--text-tertiary)' }}
                    />
                    <strong style={{ fontSize: 13.5 }}>
                      Сервер синхронизации ({serverInfo.online ? 'подключён' : 'оффлайн'})
                    </strong>
                  </div>
                  <button
                    type="button"
                    className="pill-btn"
                    disabled={checking}
                    onClick={async () => {
                      setChecking(true);
                      const ok = await onCheckServer();
                      setChecking(false);
                      onShowToast(ok ? 'Сервер Daymark отвечает' : 'Сервер не запущен — работает режим браузера');
                    }}
                  >
                    <RefreshCw size={13} /> Проверить связь
                  </button>
                </div>

                <div className="field-box">
                  <label className="field-label">URL сервера (для Chrome-расширения, Telegram-бота и .ics)</label>
                  <input
                    className="apple-input"
                    value={settings.serverUrl}
                    onChange={(e) => onUpdateSettings({ serverUrl: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'ecosystem' && (
            <>
              <div style={{ padding: 18, borderRadius: 18, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img
                      src="/daymark-icon.png"
                      alt="Telegram-бот Daymark"
                      width={48}
                      height={48}
                      style={{ borderRadius: 13, border: '1px solid var(--border-strong)', display: 'block' }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Send size={14} /> Telegram-бот Daymark
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {serverInfo.telegramBotUsername
                          ? `@${serverInfo.telegramBotUsername} · личный календарь для каждого чата`
                          : 'Пересылайте скрины и сообщения прямо из Telegram'}
                      </div>
                    </div>
                  </div>
                  {telegramDirectUrl && (
                    <a
                      href={telegramDirectUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="pill-btn primary"
                      style={{ textDecoration: 'none' }}
                    >
                      <Send size={13} /> Открыть в Telegram
                    </a>
                  )}
                </div>

                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Отправьте боту фото расписания, скриншот переписки или пересланное сообщение. Он
                  выделит даты с учётом вашего расписания и пришлёт личную ссылку на ваш календарь и файл <code>.ics</code>.
                  Доступны команды <code>/today</code>, <code>/week</code>, <code>/urgent</code>, <code>/ics</code>, <code>/digest</code>.
                </p>
              </div>

              <div style={{ padding: 18, borderRadius: 18, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14.5 }}>
                      <Chrome size={16} /> Расширение Daymark для браузера
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Obsidian Liquid Glass 1:1 · Chrome, Edge, Arc, Brave + Bookmarklet
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pill-btn primary"
                    onClick={() => {
                      onClose();
                      onOpenExtension();
                    }}
                  >
                    <Download size={13} /> Установить (.zip)
                  </button>
                </div>

                <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Снимайте скриншот любой вкладки (Telegram Web, VK, LMS) или отправляйте выделенный текст
                  в Daymark одним кликом правой кнопки мыши.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label className="field-label">Ваш Workspace ID (для синхронизации расширения)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="apple-input tabular"
                      readOnly
                      value={workspaceId}
                      style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                    />
                    <button type="button" className="pill-btn" onClick={() => copyCmd('wsid', workspaceId)}>
                      {copied === 'wsid' ? <Check size={14} /> : <Copy size={14} />} Копировать
                    </button>
                  </div>
                </div>
              </div>

              {canInstallPwa && onInstallPwa && (
                <div style={{ padding: 16, borderRadius: 16, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>Установить Daymark как приложение (PWA)</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Отдельное окно без вкладок браузера и быстрый запуск с рабочего стола
                    </div>
                  </div>
                  <button type="button" className="pill-btn primary" onClick={onInstallPwa}>
                    <Download size={13} /> Установить
                  </button>
                </div>
              )}

              <details style={{ padding: '12px 16px', borderRadius: 14, background: 'var(--bg-canvas)', border: '1px solid var(--border)' }}>
                <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Для владельца / самостоятельный запуск (self-hosting)
                </summary>
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <div>
                    1. Аватарка для <code>@BotFather</code> (<code>/setuserpic</code>):{' '}
                    <a href="/daymark-icon.png" download="daymark-bot-avatar.png" style={{ color: 'var(--accent)' }}>
                      скачать PNG
                    </a>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="apple-input" readOnly value={botLaunchCmd} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} />
                    <button type="button" className="pill-btn" onClick={() => copyCmd('bot', botLaunchCmd)}>
                      {copied === 'bot' ? <Check size={14} /> : <Copy size={14} />} Команда
                    </button>
                  </div>
                  <div>
                    2. Распакованное Chrome-расширение лежит в папке <code>extension/</code> репозитория проекта.
                  </div>
                </div>
              </details>
            </>
          )}

          {tab === 'data' && (
            <>
              <div style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Bell size={15} /> Системные уведомления браузера
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                    Напоминания о горящих задачах прямо на рабочем столе
                  </div>
                </div>
                <button type="button" className="pill-btn primary" onClick={handleEnableNotifications}>
                  {settings.notificationsEnabled ? 'Проверить уведомление' : 'Включить'}
                </button>
              </div>

              <div style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Резервная копия JSON</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="pill-btn" onClick={onExportBackup}>
                    <Download size={14} /> Экспортировать JSON
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept="application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportBackup(f);
                      e.target.value = '';
                    }}
                  />
                  <button type="button" className="pill-btn" onClick={() => importRef.current?.click()}>
                    <Upload size={14} /> Восстановить из JSON
                  </button>
                  <button
                    type="button"
                    className="pill-btn danger"
                    onClick={() => {
                      onResetDemo();
                      onClose();
                    }}
                  >
                    Сбросить к демо-данным
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            Настройки сохраняются автоматически
          </span>
          <button type="button" className="pill-btn primary" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
