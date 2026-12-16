import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  FileText,
  GitCompareArrows,
  ImagePlus,
  KeyRound,
  PenLine,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import {
  AiSettings,
  CalendarEvent,
  DemoPreset,
  EventType,
  ParsedCandidate,
  Priority,
  ServerHealthInfo,
  Subject,
  TimetableSlot,
} from '../types';
import { getDemoPresets } from '../data/seed';
import { ComputedHighlightBox, renderDemoScreenshotWithBoxes } from '../utils/demoScreenshots';
import { compressImageFile } from '../utils/imageCompress';
import { runSmartParse } from '../utils/parserClient';
import { EVENT_TYPE_LABELS, formatRuDateShort, todayIso } from '../utils/dates';
import { defaultRemindersForType } from '../../shared/parser.mjs';

interface CaptureModalProps {
  isOpen: boolean;
  initialTab?: 'image' | 'text' | 'manual';
  initialDate?: string;
  initialPreset?: DemoPreset | null;
  initialImageDataUrl?: string | null;
  initialPastedText?: string | null;
  resolvedTheme: 'light' | 'paper' | 'dark';
  settings: AiSettings;
  serverInfo: ServerHealthInfo;
  subjects: Subject[];
  timetable: TimetableSlot[];
  existingEvents: CalendarEvent[];
  onClose: () => void;
  onOpenSettings: () => void;
  onCommitCandidates: (candidates: ParsedCandidate[]) => void;
}

export const CaptureModal: React.FC<CaptureModalProps> = ({
  isOpen,
  initialTab = 'image',
  initialDate,
  initialPreset = null,
  initialImageDataUrl = null,
  initialPastedText = null,
  resolvedTheme,
  settings,
  serverInfo,
  subjects,
  timetable,
  existingEvents,
  onClose,
  onOpenSettings,
  onCommitCandidates,
}) => {
  const presets = useMemo(() => getDemoPresets(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'image' | 'text' | 'manual'>(initialTab);
  const [stage, setStage] = useState<'input' | 'scanning' | 'review'>('input');
  const [dragActive, setDragActive] = useState(false);

  // Input state
  const [textInput, setTextInput] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState('image/png');
  const [sourceLabel, setSourceLabel] = useState('Скриншот');
  const [activeHighlights, setActiveHighlights] = useState<ComputedHighlightBox[]>([]);

  // Review state
  const [candidates, setCandidates] = useState<ParsedCandidate[]>([]);
  const [parseEngine, setParseEngine] = useState<string>('local');
  const [parseEngineLabel, setParseEngineLabel] = useState<string>('Локальный парсер');
  const [scanProgress, setScanProgress] = useState<{ pct: number; text: string }>({
    pct: 0,
    text: 'Извлекаем даты, предметы и переносы…',
  });
  const [quotaBadge, setQuotaBadge] = useState<string | null>(null);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [needsKeyHint, setNeedsKeyHint] = useState(false);

  // Manual form state
  const [mTitle, setMTitle] = useState('');
  const [mSubject, setMSubject] = useState(subjects[0]?.name || 'Личное');
  const [mDate, setMDate] = useState(initialDate || todayIso());
  const [mTime, setMTime] = useState('18:00');
  const [mType, setMType] = useState<EventType>('homework');
  const [mPriority, setMPriority] = useState<Priority>('medium');
  const [mNotes, setMNotes] = useState('');

  // Reset / hydrate on open
  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setStage('input');
    setCandidates([]);
    setParseNotice(null);
    setNeedsKeyHint(false);
    setActiveHighlights([]);
    setMTitle('');
    setMNotes('');
    setMDate(initialDate || todayIso());
    setMSubject(subjects[0]?.name || 'Личное');

    if (initialPreset) {
      const shot = renderDemoScreenshotWithBoxes(initialPreset, resolvedTheme === 'dark');
      setImageDataUrl(shot.dataUrl);
      setSourceLabel(initialPreset.sourceLabel);
      setActiveHighlights(shot.boxes);
      executeParse({ text: initialPreset.rawText, image: shot.dataUrl, label: initialPreset.sourceLabel });
    } else if (initialImageDataUrl) {
      setImageDataUrl(initialImageDataUrl);
      setSourceLabel('Скриншот из буфера обмена');
      executeParse({ text: '', image: initialImageDataUrl, label: 'Скриншот из буфера обмена' });
    } else if (initialPastedText) {
      setTab('text');
      setTextInput(initialPastedText);
      setSourceLabel('Вставленный текст');
      executeParse({ text: initialPastedText, image: null, label: 'Вставленный текст' });
    } else {
      setImageDataUrl(null);
      setTextInput('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, initialDate, initialPreset, initialImageDataUrl, initialPastedText]);

  if (!isOpen) return null;

  async function executeParse(opts: { text: string; image: string | null; label: string; mime?: string }) {
    setStage('scanning');
    setParseNotice(null);
    setNeedsKeyHint(false);
    setScanProgress({ pct: 18, text: 'Анализ скриншота и сверка с расписанием…' });

    const minDelay = new Promise((r) => setTimeout(r, 560));
    const [result] = await Promise.all([
      runSmartParse({
        text: opts.text,
        imageBase64: opts.image,
        mimeType: opts.mime || imageMime,
        sourceLabel: opts.label,
        settings,
        subjects,
        timetable,
        existingEvents,
        onStatusProgress: (pct, statusText) => setScanProgress({ pct, text: statusText }),
      }),
      minDelay,
    ]);

    setParseEngine(result.engine);
    setParseEngineLabel(result.engineLabel || result.engine);
    setQuotaBadge(
      result.sharedMode && result.quota
        ? `${result.engineLabel || 'Общий AI'} · ${result.quota.remaining}/${result.quota.limit}`
        : null
    );
    setNeedsKeyHint(false);
    if (result.aiError && result.engine === 'local') {
      setParseNotice(`Облачный AI недоступен (${result.aiError}). Использован локальный разбор.`);
    }

    const hydrated = result.candidates.map((c) => ({
      ...c,
      sourceImage: opts.image || c.sourceImage || null,
      sourceLabel: opts.label,
    }));
    setCandidates(hydrated);
    setStage('review');
  }

  function handleFile(file: File) {
    if (!file) return;
    if (file.type.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      const reader = new FileReader();
      reader.onload = () => {
        const txt = String(reader.result || '');
        setTextInput(txt);
        setTab('text');
        executeParse({ text: txt, image: null, label: file.name });
      };
      reader.readAsText(file);
      return;
    }
    if (!file.type.startsWith('image/')) return;
    compressImageFile(file).then(({ dataUrl, mimeType }) => {
      setImageDataUrl(dataUrl);
      setImageMime(mimeType);
      setSourceLabel(file.name);
      setActiveHighlights([]);
      executeParse({ text: textInput.trim(), image: dataUrl, label: file.name, mime: mimeType });
    });
  }

  function handleRunPreset(preset: DemoPreset) {
    const shot = renderDemoScreenshotWithBoxes(preset, resolvedTheme === 'dark');
    setImageDataUrl(shot.dataUrl);
    setSourceLabel(preset.sourceLabel);
    setActiveHighlights(shot.boxes);
    executeParse({ text: preset.rawText, image: shot.dataUrl, label: preset.sourceLabel });
  }

  function updateCandidate(tempId: string, patch: Partial<ParsedCandidate>) {
    setCandidates((prev) => prev.map((c) => (c.tempId === tempId ? { ...c, ...patch } : c)));
  }

  function addEmptyCandidate() {
    setCandidates((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now().toString(36)}`,
        selected: true,
        title: 'Новая задача со скриншота',
        subject: subjects[0]?.name || 'Личное',
        date: initialDate || todayIso(),
        time: '18:00',
        type: 'homework',
        priority: 'medium',
        notes: '',
        reminders: defaultRemindersForType('homework'),
        subtasks: [],
        confidence: 'high',
        uncertainFields: [],
        sourceQuote: '',
        sourceImage: imageDataUrl,
        sourceLabel,
        conflict: null,
        resolutionMode: 'create',
      },
    ]);
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mTitle.trim()) return;
    const candidate: ParsedCandidate = {
      tempId: `manual-${Date.now().toString(36)}`,
      selected: true,
      title: mTitle.trim(),
      subject: mSubject,
      date: mDate,
      time: mTime,
      type: mType,
      priority: mPriority,
      notes: mNotes.trim(),
      reminders: defaultRemindersForType(mType),
      subtasks: [],
      confidence: 'high',
      uncertainFields: [],
      sourceQuote: mNotes.trim(),
      sourceImage: null,
      sourceLabel: 'Создано вручную',
      conflict: null,
      resolutionMode: 'create',
    };
    onCommitCandidates([candidate]);
    onClose();
  }

  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onPaste={(e) => {
        if (stage !== 'input') return;
        const items = Array.from(e.clipboardData.items);
        const imgItem = items.find((i) => i.type.startsWith('image/'));
        if (imgItem) {
          const f = imgItem.getAsFile();
          if (f) {
            e.preventDefault();
            handleFile(f);
          }
        }
      }}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {stage === 'review' && (
              <button
                type="button"
                className="icon-btn"
                title="Назад к выбору источника"
                onClick={() => setStage('input')}
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <h2 className="modal-title">
              {stage === 'input'
                ? 'Добавить из скриншота, чата или вручную'
                : stage === 'scanning'
                ? 'Live Text разбор…'
                : `Проверка перед добавлением (${selectedCount})`}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {stage === 'input' && (
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-item ${tab === 'image' ? 'active' : ''}`}
                  onClick={() => setTab('image')}
                >
                  <ImagePlus size={13} /> Скриншот
                </button>
                <button
                  type="button"
                  className={`segmented-item ${tab === 'text' ? 'active' : ''}`}
                  onClick={() => setTab('text')}
                >
                  <FileText size={13} /> Текст чата
                </button>
                <button
                  type="button"
                  className={`segmented-item ${tab === 'manual' ? 'active' : ''}`}
                  onClick={() => setTab('manual')}
                >
                  <PenLine size={13} /> Вручную
                </button>
              </div>
            )}

            <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {/* STAGE 1: INPUT */}
          {stage === 'input' && tab === 'image' && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.txt,.md"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = '';
                }}
              />

              <div
                className={`capture-dropzone ${dragActive ? 'active' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    margin: '0 auto 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Upload size={20} />
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
                  Перетащите скриншот, выберите файл или нажмите Ctrl+V
                </div>
                <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  PNG, JPG, WebP (автосжатие) или текстовый экспорт · Движок:{' '}
                  <strong>
                    {settings.provider === 'ocr'
                      ? 'Браузерный OCR (100% без лимитов)'
                      : settings.apiKey && settings.provider !== 'local' && settings.provider !== 'auto'
                      ? `${settings.provider.toUpperCase()} Vision (ваш ключ)`
                      : serverInfo.sharedAi?.configured
                      ? `${serverInfo.sharedAi.label} + авто-OCR без лимитов`
                      : 'Браузерный OCR (без лимитов) + локальный парсер'}
                  </strong>
                </p>
              </div>

              <div style={{ marginTop: 14 }}>
                <label className="field-label" style={{ display: 'block', marginBottom: 6 }}>
                  Подпись или текст со скрина (необязательно — помогает без облачного API)
                </label>
                <input
                  className="apple-input"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Например: сдать лабу №4 по физике к следующей паре"
                />
              </div>

              <div style={{ marginTop: 22 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <span className="field-label">Или проверьте на готовом скриншоте за 1 клик</span>
                  <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    С реальным определением расписания и переносов
                  </span>
                </div>

                <div className="preset-grid">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="preset-tile"
                      onClick={() => handleRunPreset(preset)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                        <span style={{ fontSize: 14, fontWeight: 600 }}>{preset.title}</span>
                        <span className="meta-chip">{preset.badge}</span>
                      </div>
                      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {preset.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {stage === 'input' && tab === 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="field-label">
                Вставьте пересланное сообщение из Telegram, WhatsApp, VK или портала вуза
              </label>
              <textarea
                className="apple-textarea"
                style={{ minHeight: 190, fontSize: 14 }}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  'Например:\nРебят, дз по матану сдать к следующей паре.\nЗащиту лабы №3 по физике перенесли на пятницу в 11:30.\nСозвон с клиентом по макету завтра в 16:00.'
                }
                autoFocus
              />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => setTextInput(presets[0].rawText)}
                  >
                    Вставить пример чата группы
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => setTextInput(presets[1].rawText)}
                  >
                    Вставить пример сессии
                  </button>
                </div>

                <button
                  type="button"
                  className="pill-btn primary"
                  disabled={!textInput.trim()}
                  onClick={() =>
                    executeParse({ text: textInput.trim(), image: null, label: 'Пересланное сообщение' })
                  }
                >
                  Разобрать даты и предметы
                </button>
              </div>
            </div>
          )}

          {stage === 'input' && tab === 'manual' && (
            <form id="manual-create-form" onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field-box">
                <label className="field-label">Название задачи или события</label>
                <input
                  className="apple-input"
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="Например: Сдать отчёт по лабораторной №4"
                  required
                  autoFocus
                />
              </div>

              <div className="field-grid">
                <div className="field-box">
                  <label className="field-label">Предмет / Категория</label>
                  <select className="apple-select" value={mSubject} onChange={(e) => setMSubject(e.target.value)}>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-box">
                  <label className="field-label">Тип</label>
                  <select className="apple-select" value={mType} onChange={(e) => setMType(e.target.value as EventType)}>
                    {Object.entries(EVENT_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-grid">
                <div className="field-box">
                  <label className="field-label">Дата</label>
                  <input type="date" className="apple-input tabular" value={mDate} onChange={(e) => setMDate(e.target.value)} required />
                </div>
                <div className="field-box">
                  <label className="field-label">Время</label>
                  <input type="time" className="apple-input tabular" value={mTime} onChange={(e) => setMTime(e.target.value)} required />
                </div>
              </div>

              <div className="field-box">
                <label className="field-label">Приоритет</label>
                <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                  {(['low', 'medium', 'high'] as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`segmented-item ${mPriority === p ? 'active' : ''}`}
                      onClick={() => setMPriority(p)}
                    >
                      {p === 'low' ? 'Низкий' : p === 'medium' ? 'Средний' : 'Высокий'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-box">
                <label className="field-label">Заметки и требования</label>
                <textarea
                  className="apple-textarea"
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Аудитория, ссылка на задание, требования преподавателя…"
                />
              </div>
            </form>
          )}

          {/* STAGE 2: LIVE TEXT SCANNING */}
          {stage === 'scanning' && (
            <div style={{ maxWidth: 520, margin: '18px auto', textAlign: 'center' }}>
              {imageDataUrl ? (
                <div className="demo-screen-frame" style={{ marginBottom: 18 }}>
                  <img src={imageDataUrl} alt="Сканирование скриншота" />
                  <div className="live-scan-beam" />
                </div>
              ) : (
                <div
                  style={{
                    height: 160,
                    borderRadius: 16,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    position: 'relative',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 18,
                  }}
                >
                  <div className="live-scan-beam" />
                  <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                    Анализ текста и сверка с расписанием…
                  </span>
                </div>
              )}
              <div style={{ fontSize: 16, fontWeight: 600 }}>{scanProgress.text}</div>
              {scanProgress.pct > 0 && (
                <div className="week-bar-track" style={{ maxWidth: 320, margin: '12px auto 0', height: 6 }}>
                  <div className="week-bar-fill" style={{ width: `${scanProgress.pct}%` }} />
                </div>
              )}
              <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Каскад Vision AI + безлимитный браузерный OCR · сверка с расписанием и переносами
              </p>
            </div>
          )}

          {/* STAGE 3: HUMAN-IN-THE-LOOP REVIEW */}
          {stage === 'review' && (
            <div>
              {parseNotice && (
                <div
                  style={{
                    padding: '11px 14px',
                    borderRadius: 12,
                    background: 'var(--amber-soft)',
                    color: 'var(--amber)',
                    fontSize: 13,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    {parseNotice}
                  </span>
                  {needsKeyHint && (
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                    >
                      <KeyRound size={13} /> Подключить AI ключ
                    </button>
                  )}
                </div>
              )}

              <div className={imageDataUrl ? 'review-split' : ''}>
                {imageDataUrl && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="field-label">Источник · {sourceLabel}</span>
                      <span className="meta-chip">
                        {quotaBadge || parseEngineLabel || parseEngine}
                      </span>
                    </div>

                    <div className="demo-screen-frame">
                      <img src={imageDataUrl} alt={sourceLabel} />
                      {activeHighlights.map((box, idx) => (
                        <div
                          key={idx}
                          className="live-box"
                          style={{
                            left: `${box.x * 100}%`,
                            top: `${box.y * 100}%`,
                            width: `${box.w * 100}%`,
                            height: `${box.h * 100}%`,
                          }}
                        >
                          <span className="live-box-tag">{box.label}</span>
                        </div>
                      ))}
                    </div>

                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      Этот скриншот автоматически прикрепится к созданным задачам — вы сможете открыть его
                      в один клик из календаря.
                    </p>
                  </div>
                )}

                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <span className="field-label">Распознанные события ({candidates.length})</span>
                    <button type="button" className="pill-btn" style={{ height: 28, fontSize: 12 }} onClick={addEmptyCandidate}>
                      <Plus size={13} /> Добавить ещё
                    </button>
                  </div>

                  {candidates.map((cand) => {
                    const hasUncertainty = cand.uncertainFields.length > 0;
                    return (
                      <div
                        key={cand.tempId}
                        className={`candidate-card ${hasUncertainty ? 'uncertain' : ''} ${
                          !cand.selected ? 'excluded' : ''
                        }`}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                          <button
                            type="button"
                            className={`check-circle ${cand.selected ? 'checked' : ''}`}
                            onClick={() => updateCandidate(cand.tempId, { selected: !cand.selected })}
                            aria-label="Включить в импорт"
                          >
                            {cand.selected && <Check size={12} strokeWidth={2.8} />}
                          </button>

                          <input
                            className="apple-input"
                            style={{ fontWeight: 600 }}
                            value={cand.title}
                            onChange={(e) => updateCandidate(cand.tempId, { title: e.target.value })}
                          />
                        </div>

                        {cand.conflict && (
                          <div
                            style={{
                              padding: '9px 11px',
                              borderRadius: 10,
                              background: 'var(--amber-soft)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: 'var(--amber)' }}>
                              <GitCompareArrows size={14} />
                              <span>
                                Совпадение: «{cand.conflict.matchedEventTitle}» ({formatRuDateShort(cand.conflict.previousDate)} →{' '}
                                {formatRuDateShort(cand.date)})
                              </span>
                            </div>
                            <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                              <button
                                type="button"
                                className={`segmented-item ${cand.resolutionMode === 'update' ? 'active' : ''}`}
                                onClick={() => updateCandidate(cand.tempId, { resolutionMode: 'update' })}
                              >
                                Обновить дату без дубля
                              </button>
                              <button
                                type="button"
                                className={`segmented-item ${cand.resolutionMode === 'create' ? 'active' : ''}`}
                                onClick={() => updateCandidate(cand.tempId, { resolutionMode: 'create' })}
                              >
                                Создать отдельно
                              </button>
                            </div>
                          </div>
                        )}

                        {cand.resolutionNote && (
                          <div style={{ fontSize: 12, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Clock size={12} />
                            <span>{cand.resolutionNote}</span>
                          </div>
                        )}

                        <div className="field-grid">
                          <div className="field-box">
                            <label className="field-label">
                              Предмет {cand.uncertainFields.includes('subject') ? '· проверьте' : ''}
                            </label>
                            <select
                              className="apple-select"
                              value={cand.subject}
                              onChange={(e) =>
                                updateCandidate(cand.tempId, {
                                  subject: e.target.value,
                                  uncertainFields: cand.uncertainFields.filter((f) => f !== 'subject'),
                                })
                              }
                            >
                              {!subjects.some((s) => s.name === cand.subject) && (
                                <option value={cand.subject}>{cand.subject}</option>
                              )}
                              {subjects.map((s) => (
                                <option key={s.id} value={s.name}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="field-box">
                            <label className="field-label">Тип</label>
                            <select
                              className="apple-select"
                              value={cand.type}
                              onChange={(e) => updateCandidate(cand.tempId, { type: e.target.value as EventType })}
                            >
                              {Object.entries(EVENT_TYPE_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="field-grid">
                          <div className="field-box">
                            <label className="field-label">
                              Дата {cand.uncertainFields.includes('date') ? '· проверьте' : ''}
                            </label>
                            <input
                              type="date"
                              className="apple-input tabular"
                              value={cand.date}
                              onChange={(e) =>
                                updateCandidate(cand.tempId, {
                                  date: e.target.value,
                                  uncertainFields: cand.uncertainFields.filter((f) => f !== 'date'),
                                })
                              }
                            />
                          </div>

                          <div className="field-box">
                            <label className="field-label">Время</label>
                            <input
                              type="time"
                              className="apple-input tabular"
                              value={cand.time}
                              onChange={(e) => updateCandidate(cand.tempId, { time: e.target.value })}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          {stage === 'input' && tab === 'manual' ? (
            <>
              <button type="button" className="pill-btn" onClick={onClose}>
                Отмена
              </button>
              <button type="submit" form="manual-create-form" className="pill-btn primary">
                Сохранить в календарь
              </button>
            </>
          ) : stage === 'review' ? (
            <>
              <button type="button" className="pill-btn" onClick={() => setStage('input')}>
                Загрузить другой
              </button>
              <button
                type="button"
                className="pill-btn primary"
                disabled={selectedCount === 0}
                onClick={() => {
                  onCommitCandidates(candidates.filter((c) => c.selected));
                  onClose();
                }}
              >
                Добавить в календарь ({selectedCount})
              </button>
            </>
          ) : (
            <>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Совет: на основном экране можно просто нажать <span className="kbd">Ctrl+V</span> со скриншотом в буфере
              </span>
              <button type="button" className="pill-btn" onClick={onClose}>
                Закрыть
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
