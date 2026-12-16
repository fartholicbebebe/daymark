import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CalendarSync,
  Chrome,
  Clock,
  Download,
  GitCompareArrows,
  PlayCircle,
  Plus,
} from 'lucide-react';
import { CalendarEvent, DemoPreset, ServerHealthInfo, Subject, ThemeMode, TimetableSlot } from '../types';
import { getDemoPresets } from '../data/seed';
import { renderDemoScreenshotWithBoxes } from '../utils/demoScreenshots';
import { formatRuDateFull } from '../utils/dates';
import { ThemeSwitcher } from './ThemeSwitcher';
import { BrandLogo } from './BrandLogo';
import { AuroraShaderCanvas } from './AuroraShaderCanvas';
import { parseTextToEvents } from '../../shared/parser.mjs';

interface ShowcasePageProps {
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'paper' | 'dark';
  onThemeChange: (mode: ThemeMode) => void;
  serverInfo: ServerHealthInfo;
  events: CalendarEvent[];
  subjects: Subject[];
  timetable: TimetableSlot[];
  onOpenWorkspace: (initialAction?: 'capture' | 'timetable' | 'settings' | 'share') => void;
  onOpenExtension: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onImportDemoPreset: (preset: DemoPreset) => void;
}

export const ShowcasePage: React.FC<ShowcasePageProps> = ({
  themeMode,
  resolvedTheme,
  onThemeChange,
  serverInfo,
  events,
  subjects,
  timetable,
  onOpenWorkspace,
  onOpenExtension,
  canInstallPwa,
  onInstallPwa,
  onImportDemoPreset,
}) => {
  const presets = useMemo(() => getDemoPresets(), []);
  const [activePresetId, setActivePresetId] = useState<string>(presets[0].id);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const rootRef = useRef<HTMLDivElement>(null);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) || presets[0],
    [presets, activePresetId]
  );

  const renderedShot = useMemo(
    () => renderDemoScreenshotWithBoxes(activePreset, resolvedTheme === 'dark'),
    [activePreset, resolvedTheme]
  );

  const parsedPreview = useMemo(() => {
    return parseTextToEvents({
      text: activePreset.rawText,
      referenceDate: new Date(),
      subjects,
      timetable,
      existingEvents: events,
      sourceLabel: activePreset.sourceLabel,
    });
  }, [activePreset, subjects, timetable, events]);

  // Trigger Live Text scan animation on preset switch
  useEffect(() => {
    setIsScanning(true);
    const timer = window.setTimeout(() => setIsScanning(false), 680);
    return () => window.clearTimeout(timer);
  }, [activePresetId]);

  // Smooth scroll-reveal choreography
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll('.reveal'));
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  const todayNum = new Date().getDate();
  const activeDeadlinesCount = events.filter((e) => !e.completed).length;

  const subjectColor = (name: string) =>
    subjects.find((s) => s.name.toLowerCase() === name.toLowerCase())?.color || 'var(--accent)';

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  // Cursor-tracked specular lighting on bento tiles
  const handleTileMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty('--mx', `${x}px`);
    e.currentTarget.style.setProperty('--my', `${y}px`);
  };

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 16, y: ny * 10 });
  };

  return (
    <div className="showcase-root" ref={rootRef}>
      {/* Sticky Translucent Apple Pro Sub-Nav */}
      <header className="apple-nav">
        <div className="apple-nav-inner">
          <button
            type="button"
            className="brand-mark"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <BrandLogo size={28} />
          </button>

          <div className="apple-nav-right">
            <nav className="apple-nav-links" aria-label="Разделы">
              <button type="button" className="apple-nav-link" onClick={() => scrollToSection('demo-stage')}>
                Живой разбор
              </button>
              <button type="button" className="apple-nav-link" onClick={() => scrollToSection('pro-bento')}>
                Возможности
              </button>
              <button type="button" className="apple-nav-link" onClick={() => scrollToSection('ecosystem')}>
                Экосистема
              </button>
              <button type="button" className="apple-nav-link" onClick={() => onOpenWorkspace('timetable')}>
                Расписание
              </button>
            </nav>

            <div className="apple-nav-actions">
              <ThemeSwitcher mode={themeMode} onChange={onThemeChange} compact />
              <button type="button" className="apple-cta-pill" onClick={() => onOpenWorkspace()}>
                Открыть
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* MONUMENTAL MACBOOK PRO HERO */}
      <section
        className="pro-hero"
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setParallax({ x: 0, y: 0 })}
      >
        <div className="hero-sculpture-stage">
          <AuroraShaderCanvas theme={resolvedTheme} />
          <div className="hero-aurora-halo" />

          <div
            className="hero-monogram-wrap"
            style={{
              transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)`,
            }}
          >
            {/* Shimmering M6-style giant numeral (layered ambient + razor-clipped luminous sweep) */}
            <div className="hero-giant-mark ambient" aria-hidden="true">
              <span>D</span>
              <span>{todayNum}</span>
            </div>
            <div className="hero-giant-mark luminous" aria-hidden="true">
              <span>D</span>
              <span>{todayNum}</span>
            </div>

            {/* Crisp diagonal optical blade with gliding specular gleam */}
            <div className="hero-lid-edge" aria-hidden="true" />

            {/* Machined Space Black / Anodized Aluminum Calendar Deck */}
            <div className="hero-deck-base">
              <div className="deck-ports" aria-hidden="true">
                <span className="deck-slot" />
                <span className="deck-usbc" />
                <span className="deck-usbc" />
                <span className="deck-dot" />
              </div>
              <div className="deck-live-label">
                <span className="deck-pulse" />
                <span>LIVE TEXT · {activeDeadlinesCount} АКТИВН.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Exact Asymmetric MacBook Pro Hero Row */}
        <div className="hero-split-bar">
          <div className="hero-copy-col">
            <div className="hero-product-name">Daymark OS</div>
            <h1 className="hero-iridescent-title">Режим ясности.</h1>
            <p className="hero-subline">
              Скриншоты, голос, Канбан, AI-ассистент и фокус — в одном ритме.
            </p>
          </div>

          <div className="hero-glass-capsule">
            <div className="capsule-meta">
              <span>Хаб · Календарь · Доска · AI-чат · Бот</span>
              <span className="capsule-meta-muted">
                Каскад Vision AI + безлимитный OCR. Бесплатно.
              </span>
            </div>
            <button type="button" className="apple-cta-pill lg" onClick={() => onOpenWorkspace()}>
              Открыть
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2: "Get to know Daymark." + Interactive Live Text Stage */}
      <section className="pro-section reveal" id="demo-stage">
        <div className="pro-section-head">
          <h2 className="pro-section-title">Познакомьтесь с Daymark.</h2>
          <button
            type="button"
            className="pro-blue-link"
            onClick={() => onOpenWorkspace('capture')}
          >
            <span>Загрузить свой скриншот</span>
            <PlayCircle size={18} />
          </button>
        </div>

        <div className="demo-preset-bar" role="tablist" aria-label="Примеры скриншотов">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={preset.id === activePresetId}
              className={`demo-preset-btn ${preset.id === activePresetId ? 'active' : ''}`}
              onClick={() => setActivePresetId(preset.id)}
            >
              {preset.title}
            </button>
          ))}
        </div>

        <div className="macos-demo-window">
          <div className="macos-window-bar">
            <div className="traffic-lights">
              <span className="traffic-dot close" />
              <span className="traffic-dot min" />
              <span className="traffic-dot max" />
            </div>
            <div className="macos-window-title">
              Daymark Live Text · {activePreset.sourceLabel}
            </div>
            <button
              type="button"
              className="apple-cta-pill"
              onClick={() => onImportDemoPreset(activePreset)}
            >
              Открыть в разборе
            </button>
          </div>

          <div className="demo-split">
            <div className="demo-left">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Исходный скриншот
                </span>
                <span className="meta-chip">{activePreset.badge}</span>
              </div>

              <div className="demo-screen-frame">
                <img src={renderedShot.dataUrl} alt={activePreset.title} />
                {isScanning ? (
                  <div className="live-scan-beam" />
                ) : (
                  renderedShot.boxes.map((box, idx) => (
                    <div
                      key={idx}
                      className="live-box"
                      style={{
                        left: `${box.x * 100}%`,
                        top: `${box.y * 100}%`,
                        width: `${box.w * 100}%`,
                        height: `${box.h * 100}%`,
                        animationDelay: `${idx * 95}ms`,
                      }}
                    >
                      <span className="live-box-tag">{box.label}</span>
                    </div>
                  ))
                )}
              </div>

              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                {activePreset.subtitle}
              </p>
            </div>

            <div className="demo-right">
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 14,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {isScanning ? 'Распознавание фрагментов…' : `Извлечено событий: ${parsedPreview.length}`}
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                    Сверяется с расписанием и календарём
                  </span>
                </div>

                <div className="demo-extracted-list">
                  {parsedPreview.map((item, idx) => (
                    <div
                      key={item.tempId}
                      className="demo-result-card"
                      style={{ animationDelay: `${idx * 105}ms` }}
                    >
                      <div className="demo-result-top">
                        <span className="demo-result-title">{item.title}</span>
                        <span className="meta-chip">
                          <span
                            className="subject-dot"
                            style={{ background: subjectColor(item.subject) }}
                          />
                          {item.subject}
                        </span>
                      </div>

                      <div className="demo-result-meta tabular">
                        <span>{formatRuDateFull(item.date)}</span>
                        <span>·</span>
                        <span>{item.time}</span>
                        {item.resolutionNote && (
                          <>
                            <span>·</span>
                            <span style={{ color: 'var(--aurora-1)' }}>{item.resolutionNote}</span>
                          </>
                        )}
                      </div>

                      {item.conflict && (
                        <div className="demo-conflict-note">
                          <GitCompareArrows size={13} />
                          <span>
                            Найден перенос «{item.conflict.matchedEventTitle}»: обновит дату вместо дубликата
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Любое поле редактируется в один клик
                </span>
                <button
                  type="button"
                  className="apple-cta-pill"
                  style={{ height: 34, padding: '0 16px' }}
                  onClick={() => onImportDemoPreset(activePreset)}
                >
                  В календарь
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: EXACT APPLE PRO DARK BENTO STAGE (Screenshot 2 Architecture!) */}
      <section className="pro-section reveal" id="pro-bento">
        <div className="pro-section-head">
          <h2 className="pro-section-title">Создан для реальных дедлайнов.</h2>
          <button
            type="button"
            className="pro-blue-link"
            onClick={() => onOpenWorkspace('timetable')}
          >
            <span>Настроить расписание</span>
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="pro-bento-stage">
          {/* Top Visual Pair */}
          <div className="bento-top-row">
            <button
              type="button"
              className="specular-tile bento-visual-tile"
              onMouseMove={handleTileMouseMove}
              onClick={() => onImportDemoPreset(presets[0])}
            >
              <div className="studio-artwork-plate">
                <div className="floating-demo-pill">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#FF9BBF', letterSpacing: '0.02em' }}>
                      ДЕТЕКТОР ПЕРЕНОСОВ
                    </span>
                    <span className="tabular" style={{ fontSize: 11, opacity: 0.75 }}>
                      19 дек → 23 дек
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    Лабораторная №3 — Физика
                  </div>
                  <div style={{ fontSize: 11.5, opacity: 0.72, marginTop: 3 }}>
                    Старая дата обновлена автоматически без дубля
                  </div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', marginBottom: 5 }}>
                  Точнее. Спокойнее. Без дубликатов.
                </div>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                  Если в чате написали «дедлайн сдвинули», Daymark находит исходную карточку, двигает дату
                  и бережно хранит историю переноса.
                </div>
              </div>
            </button>

            <button
              type="button"
              className="specular-tile bento-visual-tile"
              onMouseMove={handleTileMouseMove}
              onClick={() => onOpenWorkspace('share')}
            >
              <div className="studio-artwork-plate cool">
                <div className="floating-demo-pill" style={{ animationDelay: '-2.2s' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#7DF5D4', letterSpacing: '0.02em' }}>
                      ОБЩИЙ КАЛЕНДАРЬ ГРУППЫ
                    </span>
                    <span className="tabular" style={{ fontSize: 11, opacity: 0.75 }}>
                      29 участников
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    БИВТ-24 · Сессия и дедлайны
                  </div>
                  <div style={{ fontSize: 11.5, opacity: 0.72, marginTop: 3 }}>
                    Один староста грузит скрин — обновляется у всей группы
                  </div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', marginBottom: 5 }}>
                  Один скрин на всю группу.
                </div>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                  Создайте общую ссылку-снимок, дайджест для Telegram или живую .ics подписку в один клик.
                </div>
              </div>
            </button>
          </div>

          {/* Exact 3-Column Symmetric Dark Metric Row (Screenshot 2 signature!) */}
          <div className="bento-triple-row">
            {/* Tile 1: Pink-Coral Neon Outline Icon */}
            <div className="specular-tile bento-metric-tile" onMouseMove={handleTileMouseMove}>
              <div className="bento-metric-icon" aria-hidden="true">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <defs>
                    <linearGradient id="dmPinkGrad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#FF6BA9" />
                      <stop offset="1" stopColor="#FF9472" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M14 8H10C8.895 8 8 8.895 8 10V14M34 8H38C39.105 8 40 8.895 40 10V14M40 34V38C40 39.105 39.105 40 38 40H34M14 40H10C8.895 40 8 39.105 8 38V34"
                    stroke="url(#dmPinkGrad)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <rect x="15" y="16" width="18" height="16" rx="4" stroke="url(#dmPinkGrad)" strokeWidth="2.2" />
                  <path d="M19 22H29M19 26.5H25" stroke="url(#dmPinkGrad)" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </div>
              <p className="bento-tile-caption">
                Мгновенный Live Text разбор скриншотов, переписок, PDF и фото доски по Ctrl+V.
              </p>
            </div>

            {/* Tile 2: Apple Luminous Lime-Mint Hero Stat ("4 more hours" equivalent!) */}
            <div className="specular-tile bento-metric-tile" onMouseMove={handleTileMouseMove}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <span className="bento-tile-sub">Экономит до</span>
                <span className="bento-lime-stat">6 часов в неделю</span>
                <span className="bento-tile-sub">
                  на разборе чатов и ДЗ.
                  <br />
                  (До 100% дедлайнов под контролем.)
                </span>
              </div>
            </div>

            {/* Tile 3: Amber-Gold 12-Ray Sunburst Icon (exact Liquid Retina XDR visual!) */}
            <div className="specular-tile bento-metric-tile" onMouseMove={handleTileMouseMove}>
              <div className="bento-metric-icon" aria-hidden="true">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <defs>
                    <linearGradient id="dmSunGrad" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#FFCA66" />
                      <stop offset="1" stopColor="#FF6B4A" />
                    </linearGradient>
                  </defs>
                  {Array.from({ length: 12 }, (_, i) => {
                    const angle = (i * 30 * Math.PI) / 180;
                    const x1 = 24 + Math.cos(angle) * 9;
                    const y1 = 24 + Math.sin(angle) * 9;
                    const x2 = 24 + Math.cos(angle) * 18.5;
                    const y2 = 24 + Math.sin(angle) * 18.5;
                    return (
                      <line
                        key={i}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="url(#dmSunGrad)"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>
              </div>
              <p className="bento-tile-caption">
                Память базового расписания: точно вычисляет «к следующей паре» и шлёт напоминания заранее.
              </p>
            </div>
          </div>
        </div>

        {/* Exact Floating "+" Pill CTA from Screenshot 2 */}
        <div className="floating-plus-wrap">
          <button
            type="button"
            className="apple-plus-pill"
            onClick={() => onOpenWorkspace('capture')}
          >
            <span>Открыть календарь и добавить скриншот</span>
            <span className="apple-plus-circle" aria-hidden="true">
              <Plus size={18} strokeWidth={2.5} />
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 4: UNIFIED CONSUMER-READY ECOSYSTEM (100% Symmetric Apple Pro Cards) */}
      <section className="pro-section reveal" id="ecosystem">
        <div className="pro-section-head">
          <h2 className="pro-section-title">Везде, где приходят задачи.</h2>
          <button
            type="button"
            className="pro-blue-link"
            onClick={() => onOpenWorkspace()}
          >
            <span>Открыть календарь</span>
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="ecosystem-grid">
          <article className="specular-tile eco-card" onMouseMove={handleTileMouseMove}>
            <div className="eco-card-top">
              <div className="eco-icon">
                <CalendarDays size={20} />
              </div>
              <span className="meta-chip">Web · PWA</span>
            </div>
            <h4>Веб-приложение и PWA</h4>
            <p>
              6 режимов (Хаб, Месяц, Неделя, Канбан, Список, Баллы), голосовой ввод, AI-ассистент,
              режим «Анти-аврал» и вставка скринов по Ctrl+V.
            </p>
            <div className="eco-actions-row">
              <button type="button" className="bento-action" onClick={() => onOpenWorkspace()}>
                Перейти в Хаб <ArrowRight size={14} />
              </button>
              {canInstallPwa && onInstallPwa && (
                <button type="button" className="pill-btn" style={{ height: 30, fontSize: 12 }} onClick={onInstallPwa}>
                  <Download size={13} /> Установить PWA
                </button>
              )}
            </div>
          </article>

          <article className="specular-tile eco-card" onMouseMove={handleTileMouseMove}>
            <div className="eco-card-top">
              <div className="eco-icon">
                <Chrome size={20} />
              </div>
              <span className="meta-chip">Obsidian Glass 1:1</span>
            </div>
            <h4>Расширение для Chrome / Edge / Arc</h4>
            <p>
              Точно такой же дизайн Liquid Glass в компактном окне: снимайте скрин вкладки Telegram Web,
              VK или портала вуза и отправляйте выделенный текст правым кликом.
            </p>
            <div className="eco-actions-row">
              <button type="button" className="bento-action" onClick={onOpenExtension}>
                Установить расширение <ArrowRight size={14} />
              </button>
            </div>
          </article>

          <article className="specular-tile eco-card" onMouseMove={handleTileMouseMove}>
            <div className="eco-card-top">
              <div className="eco-icon" style={{ padding: 0, overflow: 'hidden', borderColor: 'var(--border-strong)' }}>
                <img
                  src="/daymark-icon.png"
                  alt="Telegram-бот Daymark"
                  width={42}
                  height={42}
                  style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
              <span className="meta-chip">24/7 Cloud Webhook</span>
            </div>
            <h4>Telegram-бот Daymark</h4>
            <p>
              Пересылайте скрины и сообщения в личку или добавьте бота в чат группы — он извлечёт
              даты и обновит ваш личный календарь.
            </p>
            <div className="eco-actions-row">
              {serverInfo.telegramBotUsername ? (
                <a
                  href={`https://t.me/${serverInfo.telegramBotUsername}`}
                  target="_blank"
                  rel="noreferrer"
                  className="bento-action"
                  style={{ textDecoration: 'none' }}
                >
                  Открыть бота в Telegram <ArrowRight size={14} />
                </a>
              ) : (
                <button type="button" className="bento-action" onClick={() => onOpenWorkspace('settings')}>
                  Открыть Telegram-бота <ArrowRight size={14} />
                </button>
              )}
            </div>
          </article>

          <article className="specular-tile eco-card" onMouseMove={handleTileMouseMove}>
            <div className="eco-card-top">
              <div className="eco-icon">
                <CalendarSync size={20} />
              </div>
              <span className="meta-chip">RFC 5545 · .ics</span>
            </div>
            <h4>Apple и Google Calendar</h4>
            <p>
              Подпишитесь на личную .ics-ленту один раз — все новые дедлайны, напоминания и переносы
              сами появятся на вашем телефоне и часах.
            </p>
            <div className="eco-actions-row">
              <button type="button" className="bento-action" onClick={() => onOpenWorkspace('share')}>
                Подключить календарь <ArrowRight size={14} />
              </button>
            </div>
          </article>
        </div>
      </section>

      <footer className="showcase-footer">
        <div className="showcase-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <strong style={{ color: 'var(--text-primary)' }}>Daymark</strong>
            <span>·</span>
            <span>Скриншоты и чаты в ясном календаре</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="pill-btn" onClick={onOpenExtension}>
              <Chrome size={13} /> Расширение
            </button>
            <button type="button" className="pill-btn" onClick={() => onOpenWorkspace('timetable')}>
              <Clock size={13} /> Расписание
            </button>
            <button type="button" className="apple-cta-pill" onClick={() => onOpenWorkspace()}>
              Открыть календарь
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
