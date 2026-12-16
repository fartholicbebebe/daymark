import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Chrome,
  Copy,
  Download,
  FolderArchive,
  KeyRound,
  Layers,
  Link2,
  MousePointerClick,
  Sparkles,
  X,
} from 'lucide-react';
import { CalendarEvent } from '../types';
import { formatRuDateShort } from '../utils/dates';

interface ExtensionModalProps {
  isOpen: boolean;
  workspaceId: string;
  events: CalendarEvent[];
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

export const ExtensionModal: React.FC<ExtensionModalProps> = ({
  isOpen,
  workspaceId,
  events,
  onClose,
  onShowToast,
}) => {
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light' | 'paper'>('dark');
  const [previewTab, setPreviewTab] = useState<'capture' | 'list'>('capture');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const bookmarkRef = useRef<HTMLAnchorElement>(null);

  const origin = useMemo(() => {
    if (typeof window === 'undefined') return 'https://daymark-cbnn.onrender.com';
    return window.location.origin;
  }, []);

  const bookmarkletCode = useMemo(() => {
    const base = `${origin}/?ws=${encodeURIComponent(workspaceId)}&clip=`;
    return `javascript:(()=>{const s=(window.getSelection&&window.getSelection().toString().trim())||(document.title+' — '+location.href);window.open(${JSON.stringify(
      base
    )}+encodeURIComponent(s.slice(0,1800)),'_blank');})();`;
  }, [origin, workspaceId]);

  useEffect(() => {
    if (isOpen && bookmarkRef.current) {
      bookmarkRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [isOpen, bookmarkletCode]);

  const upcomingPreview = useMemo(
    () =>
      events
        .filter((e) => !e.completed)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        .slice(0, 3),
    [events]
  );

  if (!isOpen) return null;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onShowToast(label);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onShowToast('Не удалось скопировать');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet ext-modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ext-modal-badge-icon">
              <Chrome size={19} />
            </div>
            <div>
              <h2 className="modal-title">Расширение Daymark для браузера</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Obsidian Liquid Glass 1:1 · Chrome, Edge, Arc, Brave и Яндекс Браузер
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body ext-modal-body">
          <div className="ext-modal-grid">
            {/* LEFT: Interactive 1:1 Obsidian Liquid Glass Extension Replica */}
            <div className="ext-preview-stage">
              <div className="ext-preview-head">
                <span className="field-label">Живое превью расширения</span>
                <div className="segmented" style={{ padding: 2 }}>
                  {(
                    [
                      ['dark', 'Тёмная'],
                      ['light', 'Светлая'],
                      ['paper', 'Бумага'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      className={`segmented-item ${previewTheme === id ? 'active' : ''}`}
                      style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                      onClick={() => setPreviewTheme(id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`ext-replica theme-${previewTheme}`}>
                <div className="ext-replica-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <img
                      src="/daymark-icon.png"
                      alt="Daymark"
                      width={24}
                      height={24}
                      style={{ borderRadius: 7, display: 'block' }}
                    />
                    <div>
                      <div className="ext-replica-brand">Daymark</div>
                      <div className="ext-replica-sub">Синхронизация активна</div>
                    </div>
                  </div>
                  <span className="ext-replica-chip">v1.1</span>
                </div>

                <div className="ext-replica-tabs">
                  <button
                    type="button"
                    className={`ext-replica-tab ${previewTab === 'capture' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('capture')}
                  >
                    Захват
                  </button>
                  <button
                    type="button"
                    className={`ext-replica-tab ${previewTab === 'list' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('list')}
                  >
                    Дедлайны ({upcomingPreview.length})
                  </button>
                </div>

                {previewTab === 'capture' ? (
                  <div className="ext-replica-panel">
                    <div className="ext-replica-cta">
                      <Camera size={14} />
                      <span>Снять скриншот вкладки</span>
                    </div>
                    <div className="ext-replica-input">
                      «Защиту лабы №3 перенесли на четверг к 13:30…»
                    </div>
                    <div className="ext-replica-hint">
                      <Sparkles size={12} />
                      <span>Правый клик на любой странице → «В Daymark»</span>
                    </div>
                  </div>
                ) : (
                  <div className="ext-replica-panel">
                    {upcomingPreview.length > 0 ? (
                      upcomingPreview.map((ev) => (
                        <div key={ev.id} className="ext-replica-item">
                          <span className="ext-replica-dot" />
                          <span className="ext-replica-item-title">
                            [{ev.subject}] {ev.title}
                          </span>
                          <span className="ext-replica-item-date tabular">
                            {formatRuDateShort(ev.date)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="ext-replica-hint">Все задачи выполнены</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Download + 3-step install + Sync ID */}
            <div className="ext-install-col">
              <div className="ext-download-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' }}>
                      Установить за 20 секунд
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Готовый архив Manifest V3 · работает с Telegram Web, VK, LMS
                    </div>
                  </div>
                  <a
                    href="/daymark-extension.zip"
                    download="daymark-extension.zip"
                    className="pill-btn primary"
                    style={{ textDecoration: 'none' }}
                    onClick={() => onShowToast('Архив daymark-extension.zip скачивается')}
                  >
                    <Download size={14} /> Скачать (.zip)
                  </a>
                </div>
              </div>

              <div className="ext-steps-list">
                <div className="ext-step-row">
                  <span className="ext-step-num">1</span>
                  <div className="ext-step-body">
                    <div className="ext-step-title">
                      <FolderArchive size={13} /> Распакуйте архив
                    </div>
                    <div className="ext-step-desc">
                      Извлеките папку <code>daymark-extension</code> из скачанного ZIP-файла.
                    </div>
                  </div>
                </div>

                <div className="ext-step-row">
                  <span className="ext-step-num">2</span>
                  <div className="ext-step-body">
                    <div className="ext-step-title">
                      <Layers size={13} /> Откройте страницу расширений
                    </div>
                    <div className="ext-step-desc" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span>Вставьте в адресную строку</span>
                      <code>chrome://extensions</code>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 24, padding: '0 9px', fontSize: 11 }}
                        onClick={() =>
                          copyText('extUrl', 'chrome://extensions', 'Скопировано: вставьте в адресную строку браузера')
                        }
                      >
                        {copiedKey === 'extUrl' ? <Check size={11} /> : <Copy size={11} />}
                        Копировать
                      </button>
                    </div>
                  </div>
                </div>

                <div className="ext-step-row">
                  <span className="ext-step-num">3</span>
                  <div className="ext-step-body">
                    <div className="ext-step-title">
                      <MousePointerClick size={13} /> Включите режим разработчика и перетащите папку
                    </div>
                    <div className="ext-step-desc">
                      Переключите тумблер справа сверху и перетащите распакованную папку в окно Chrome.
                    </div>
                  </div>
                </div>
              </div>

              {/* Personal Workspace ID for 1:1 Sync */}
              <div className="ext-sync-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <KeyRound size={13} style={{ color: 'var(--aurora-1)' }} />
                  Ваш код синхронизации (вкладка «Связь» в расширении)
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    className="apple-input tabular"
                    readOnly
                    value={workspaceId}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => copyText('wsId', workspaceId, 'Workspace ID скопирован')}
                  >
                    {copiedKey === 'wsId' ? <Check size={13} /> : <Copy size={13} />}
                    Копировать
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ZERO-INSTALL BOOKMARKLET STRIP */}
          <div className="ext-bookmarklet-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14 }}>
                  <Bookmark size={15} style={{ color: 'var(--aurora-1)' }} />
                  Мгновенный Daymark Clip без установки (Safari, Firefox, любой ПК)
                </div>
                <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                  Просто перетащите кнопку справа на панель закладок браузера. Выделите любой текст на
                  сайте или в чате и нажмите закладку — Daymark откроется и сразу разберёт дедлайны.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <a
                  ref={bookmarkRef}
                  href="#daymark-clip"
                  draggable
                  className="pill-btn primary"
                  style={{ textDecoration: 'none', cursor: 'grab' }}
                  onClick={(e) => {
                    e.preventDefault();
                    onShowToast('Перетащите кнопку «+ В Daymark» на панель закладок браузера');
                  }}
                >
                  <Link2 size={14} /> + В Daymark
                </a>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => copyText('bm', bookmarkletCode, 'Код закладки скопирован')}
                >
                  {copiedKey === 'bm' ? <Check size={13} /> : <Copy size={13} />}
                  Код
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            Не требует аккаунта · синхронизируется по вашему Workspace ID
          </span>
          <button type="button" className="pill-btn primary" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
