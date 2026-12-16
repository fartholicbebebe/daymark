import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  ImagePlus,
  Kanban,
  LayoutDashboard,
  ListTodo,
  PanelLeft,
  Search,
  Settings,
  SunMedium,
  Upload,
} from 'lucide-react';
import {
  AccentName,
  AiSettings,
  CalendarEvent,
  DemoPreset,
  EventStatus,
  Habit,
  ParsedCandidate,
  ServerHealthInfo,
  SmartListFilter,
  Subject,
  ThemeMode,
  TimetableSlot,
  WorkspaceView,
} from './types';
import {
  APPLE_SUBJECT_COLORS,
  DEFAULT_SETTINGS,
  DEFAULT_SUBJECTS,
  DEFAULT_TIMETABLE,
  createSeedEvents,
  createSeedHabits,
  getDefaultServerUrl,
} from './data/seed';
import { MONTHS_RU, addDaysIso, diffDays, formatRuDateShort, parseIso, toIsoDate, todayIso } from './utils/dates';
import { decodeSharePayload } from './utils/shareCodec';
import { compressImageFile } from './utils/imageCompress';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { BrandLogo } from './components/BrandLogo';
import { QuickAddBar } from './components/QuickAddBar';
import { FocusIsland } from './components/FocusIsland';
import { TodayBriefModal } from './components/TodayBriefModal';
import { ShowcasePage } from './components/ShowcasePage';
import { Sidebar } from './components/Sidebar';
import { OverviewHub } from './components/OverviewHub';
import { KanbanView } from './components/KanbanView';
import { CalendarViews } from './components/CalendarViews';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { EventInspector } from './components/EventInspector';
import { CaptureModal } from './components/CaptureModal';
import { TimetableModal } from './components/TimetableModal';
import { ShareModal } from './components/ShareModal';
import { SettingsModal } from './components/SettingsModal';
import { ExtensionModal } from './components/ExtensionModal';
import { CommandPalette } from './components/CommandPalette';
import { buildAntiCrunchPlan } from './utils/antiCrunch';
import { buildIcsCalendar } from '../shared/ics.mjs';
import { generateSubtasks } from '../shared/parser.mjs';

const STORAGE_KEYS = {
  events: 'daymark_events_v1',
  subjects: 'daymark_subjects_v1',
  timetable: 'daymark_timetable_v1',
  settings: 'daymark_settings_v1',
  theme: 'daymark_theme_v2',
  accent: 'daymark_accent_v1',
  surface: 'daymark_surface_v1',
  workspaceId: 'daymark_workspace_id_v1',
  habits: 'daymark_habits_v1',
  scratchpad: 'daymark_scratchpad_v1',
};

function resolveWorkspaceId(): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('ws')?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (fromUrl) {
      localStorage.setItem(STORAGE_KEYS.workspaceId, fromUrl);
      return fromUrl;
    }
    const existing = localStorage.getItem(STORAGE_KEYS.workspaceId);
    if (existing) return existing;
    const generated = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(STORAGE_KEYS.workspaceId, generated);
    return generated;
  }
  return 'default';
}

function loadLocal<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore corrupted storage
  }
  return fallback();
}

interface ToastState {
  message: string;
  undoSnapshot?: CalendarEvent[];
}

interface IncomingShare {
  groupName: string;
  events: CalendarEvent[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [workspaceId] = useState<string>(resolveWorkspaceId);
  // Navigation & Theme
  const [surface, setSurface] = useState<'showcase' | 'workspace'>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ws')) {
      return 'workspace';
    }
    return loadLocal(STORAGE_KEYS.surface, () => 'showcase');
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    loadLocal(STORAGE_KEYS.theme, () => 'dark')
  );
  const [accent, setAccent] = useState<AccentName>(() =>
    loadLocal(STORAGE_KEYS.accent, () => 'blue')
  );
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  // Core Domain State
  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    loadLocal(STORAGE_KEYS.events, createSeedEvents)
  );
  const [subjects, setSubjects] = useState<Subject[]>(() =>
    loadLocal(STORAGE_KEYS.subjects, () => DEFAULT_SUBJECTS)
  );
  const [timetable, setTimetable] = useState<TimetableSlot[]>(() =>
    loadLocal(STORAGE_KEYS.timetable, () => DEFAULT_TIMETABLE)
  );
  const [habits, setHabits] = useState<Habit[]>(() =>
    loadLocal(STORAGE_KEYS.habits, createSeedHabits)
  );
  const [scratchpad, setScratchpad] = useState<string>(() =>
    loadLocal(STORAGE_KEYS.scratchpad, () => '')
  );
  const [settings, setSettings] = useState<AiSettings>(() => {
    const loaded = loadLocal(STORAGE_KEYS.settings, () => DEFAULT_SETTINGS);
    // In cloud production (non-localhost), always migrate saved localhost URL to live origin
    if (
      typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1' &&
      loaded.serverUrl.includes('localhost')
    ) {
      return { ...loaded, serverUrl: getDefaultServerUrl() };
    }
    return loaded;
  });

  // Workspace UI State — starts on Command Center Hub so Daymark feels like a full AI OS!
  const [view, setView] = useState<WorkspaceView>('hub');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 980 : false
  );
  const [smartFilter, setSmartFilter] = useState<SmartListFilter>('all');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [focusEventId, setFocusEventId] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [serverInfo, setServerInfo] = useState<ServerHealthInfo>({ online: false });

  // Modals & Overlays
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureInitialTab, setCaptureInitialTab] = useState<'image' | 'text' | 'manual'>('image');
  const [captureInitialDate, setCaptureInitialDate] = useState<string | undefined>(undefined);
  const [capturePreset, setCapturePreset] = useState<DemoPreset | null>(null);
  const [capturePastedImg, setCapturePastedImg] = useState<string | null>(null);
  const [capturePastedText, setCapturePastedText] = useState<string | null>(null);

  const [timetableOpen, setTimetableOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [globalDragOver, setGlobalDragOver] = useState(false);
  const [pwaPrompt, setPwaPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const undoStackRef = useRef<CalendarEvent[][]>([]);
  const [incomingShare, setIncomingShare] = useState<IncomingShare | null>(null);

  // Resolve Theme (light | paper | dark)
  const resolvedTheme: 'light' | 'paper' | 'dark' =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.accent = accent;
  }, [resolvedTheme, accent]);

  // Auto-collapse sidebar cleanly when user zooms in (200%-300%) or resizes below 980px
  useEffect(() => {
    let wasNarrow = window.innerWidth < 980;
    const onResize = () => {
      const isNarrow = window.innerWidth < 980;
      if (isNarrow && !wasNarrow) {
        setSidebarCollapsed(true);
      }
      wasNarrow = isNarrow;
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Persist locally
  useEffect(() => localStorage.setItem(STORAGE_KEYS.surface, JSON.stringify(surface)), [surface]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(themeMode)), [themeMode]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.accent, JSON.stringify(accent)), [accent]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.events, JSON.stringify(events)), [events]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.subjects, JSON.stringify(subjects)), [subjects]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.timetable, JSON.stringify(timetable)), [timetable]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(habits)), [habits]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.scratchpad, JSON.stringify(scratchpad)), [scratchpad]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)), [settings]);

  const showToast = useCallback((message: string, undoSnapshot?: CalendarEvent[]) => {
    if (undoSnapshot) {
      undoStackRef.current = [...undoStackRef.current.slice(-15), undoSnapshot];
    }
    setToast({ message, undoSnapshot });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4800);
  }, []);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    setEvents(prev);
    setToast({ message: 'Действие отменено' });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Optional Sync Server health check & shared AI info
  const checkServerHealth = useCallback(async () => {
    if (!settings.syncWithServer) {
      setServerInfo({ online: false });
      return false;
    }
    try {
      const resp = await fetch(`${settings.serverUrl.replace(/\/$/, '')}/api/health?ws=${encodeURIComponent(workspaceId)}`);
      if (!resp.ok) {
        setServerInfo({ online: false });
        return false;
      }
      const data = await resp.json();
      setServerInfo({
        online: true,
        sharedAi: data.sharedAi,
        quota: data.quota,
        hasTelegramEnv: Boolean(data.hasTelegramEnv),
        telegramBotUsername: data.telegramBotUsername || '',
      });
      return true;
    } catch {
      setServerInfo({ online: false });
      return false;
    }
  }, [settings.serverUrl, settings.syncWithServer, workspaceId]);

  useEffect(() => {
    checkServerHealth();
  }, [checkServerHealth]);

  // Pull remote state when arriving from a personal Telegram link (?ws=tg_...)
  useEffect(() => {
    if (!serverInfo.online || !settings.syncWithServer) return;
    if (!workspaceId.startsWith('tg_')) return;
    fetch(`${settings.serverUrl.replace(/\/$/, '')}/api/state?ws=${encodeURIComponent(workspaceId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (!remote) return;
        if (Array.isArray(remote.events) && remote.events.length > 0) {
          setEvents((localPrev) => {
            const byId = new Map(localPrev.map((e) => [e.id, e]));
            for (const re of remote.events) byId.set(re.id, re);
            return Array.from(byId.values());
          });
        }
        if (Array.isArray(remote.timetable) && remote.timetable.length > 0) {
          setTimetable(remote.timetable);
        }
      })
      .catch(() => {});
  }, [serverInfo.online, settings.serverUrl, settings.syncWithServer, workspaceId]);

  // Sync changes to personal isolated workspace on server when online
  useEffect(() => {
    if (!serverInfo.online || !settings.syncWithServer) return;
    const timer = window.setTimeout(() => {
      fetch(`${settings.serverUrl.replace(/\/$/, '')}/api/state?ws=${encodeURIComponent(workspaceId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events, subjects, timetable, ws: workspaceId }),
      }).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [events, subjects, timetable, serverInfo.online, settings.serverUrl, settings.syncWithServer, workspaceId]);

  // Poll personal workspace for new events added from Telegram Bot / Chrome Extension
  useEffect(() => {
    if (!serverInfo.online || !settings.syncWithServer) return;
    const interval = window.setInterval(async () => {
      try {
        const resp = await fetch(`${settings.serverUrl.replace(/\/$/, '')}/api/events?ws=${encodeURIComponent(workspaceId)}`);
        if (!resp.ok) return;
        const data = await resp.json();
        const remoteEvents: CalendarEvent[] = data.events || [];
        setEvents((localPrev) => {
          const localIds = new Set(localPrev.map((e) => e.id));
          const brandNew = remoteEvents.filter((re) => !localIds.has(re.id));
          if (brandNew.length === 0) return localPrev;
          showToast(`Получено из Telegram / расширения: ${brandNew.length}`);
          return [...localPrev, ...brandNew];
        });
      } catch {
        // ignore transient poll errors
      }
    }, 6000);
    return () => window.clearInterval(interval);
  }, [serverInfo.online, settings.serverUrl, settings.syncWithServer, workspaceId, showToast]);

  // Detect shared calendar hash (#share=...)
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#share=')) return;
    try {
      const b64 = hash.slice('#share='.length);
      const decoded = decodeSharePayload<{ g?: string; e?: any[] }>(b64);
      if (Array.isArray(decoded.e)) {
        const parsed: CalendarEvent[] = decoded.e.map((item: any, i: number) => ({
          id: `shared-${Date.now().toString(36)}-${i}`,
          title: item.t || 'Задача',
          subject: item.s || 'Личное',
          date: item.d || todayIso(),
          time: item.tm || '18:00',
          type: item.tp || 'homework',
          priority: item.p || 'medium',
          completed: false,
          notes: item.n || '',
          sourceLabel: decoded.g || 'Общий календарь группы',
          reminders: [1440, 180],
          subtasks: [],
          rescheduleHistory: [],
          createdAt: new Date().toISOString(),
        }));
        setIncomingShare({ groupName: decoded.g || 'Общий календарь группы', events: parsed });
        setSurface('workspace');
      }
    } catch {
      // ignore invalid hash
    }
  }, []);

  // Capture PWA native install prompt (beforeinstallprompt)
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPwaPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setPwaPrompt(null);
      showToast('Daymark установлен как приложение');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [showToast]);

  const handleInstallPwa = useCallback(async () => {
    if (!pwaPrompt) return;
    await pwaPrompt.prompt();
    const res = await pwaPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setPwaPrompt(null);
    }
  }, [pwaPrompt]);

  // Open Capture helper
  const openCapture = useCallback(
    (opts?: {
      tab?: 'image' | 'text' | 'manual';
      date?: string;
      preset?: DemoPreset | null;
      image?: string | null;
      text?: string | null;
    }) => {
      setSurface('workspace');
      setCaptureInitialTab(opts?.tab || 'image');
      setCaptureInitialDate(opts?.date);
      setCapturePreset(opts?.preset || null);
      setCapturePastedImg(opts?.image || null);
      setCapturePastedText(opts?.text || null);
      setCaptureOpen(true);
    },
    []
  );

  // Detect Bookmarklet / external clip URL (?clip=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const clip = params.get('clip')?.trim();
    if (!clip) return;
    openCapture({ tab: 'text', text: clip });
    params.delete('clip');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [openCapture]);

  // Global keyboard shortcuts & Ctrl+V screenshot paste
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSurface('workspace');
        setSpotlightOpen((v) => !v);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setSurface('workspace');
        setAssistantOpen((v) => !v);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        if (undoStackRef.current.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        const order: ThemeMode[] = ['light', 'paper', 'dark', 'system'];
        setThemeMode((prev) => order[(order.indexOf(prev) + 1) % order.length]);
        return;
      }

      if (inInput || captureOpen || settingsOpen || timetableOpen || shareOpen || spotlightOpen || extensionOpen) return;

      if (surface === 'workspace') {
        if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          openCapture({ tab: 'image' });
        } else if (e.key.toLowerCase() === 't') {
          setAnchorDate(todayIso());
        } else if (e.key === '1') {
          setView('hub');
        } else if (e.key === '2') {
          setView('month');
        } else if (e.key === '3') {
          setView('week');
        } else if (e.key === '4') {
          setView('kanban');
        } else if (e.key === '5') {
          setView('agenda');
        } else if (e.key === '6') {
          setView('workload');
        }
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (captureOpen) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((i) => i.type.startsWith('image/'));
      if (imgItem) {
        const f = imgItem.getAsFile();
        if (f) {
          e.preventDefault();
          compressImageFile(f).then(({ dataUrl }) => openCapture({ tab: 'image', image: dataUrl }));
        }
        return;
      }

      const pastedText = e.clipboardData?.getData('text/plain')?.trim();
      if (pastedText && pastedText.length > 6) {
        e.preventDefault();
        openCapture({ tab: 'text', text: pastedText });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePaste);
    };
  }, [surface, captureOpen, settingsOpen, timetableOpen, shareOpen, spotlightOpen, extensionOpen, openCapture, handleUndo]);

  // Commit parsed candidates (handles both new creation and conflict/reschedule updates!)
  const handleCommitCandidates = useCallback(
    (incoming: ParsedCandidate[]) => {
      if (incoming.length === 0) return;
      const snapshot = events;
      let updatedCount = 0;
      let createdCount = 0;

      // Auto-register any newly discovered subjects
      setSubjects((prevSubjects) => {
        const existingNames = new Set(prevSubjects.map((s) => s.name.toLowerCase()));
        const additions: Subject[] = [];
        for (const c of incoming) {
          if (c.subject && !existingNames.has(c.subject.toLowerCase())) {
            existingNames.add(c.subject.toLowerCase());
            additions.push({
              id: `subj-${Date.now().toString(36)}-${additions.length}`,
              name: c.subject,
              color: APPLE_SUBJECT_COLORS[(prevSubjects.length + additions.length) % APPLE_SUBJECT_COLORS.length],
              visible: true,
            });
          }
        }
        return additions.length > 0 ? [...prevSubjects, ...additions] : prevSubjects;
      });

      setEvents((prev) => {
        let next = [...prev];
        for (const cand of incoming) {
          if (cand.conflict && cand.resolutionMode === 'update') {
            const idx = next.findIndex((e) => e.id === cand.conflict!.matchedEventId);
            if (idx !== -1) {
              const old = next[idx];
              const history = [...old.rescheduleHistory];
              if (cand.date !== old.date) {
                history.push({ fromDate: old.date, toDate: cand.date, at: new Date().toISOString() });
              }
              next[idx] = {
                ...old,
                date: cand.date,
                time: cand.time,
                notes: cand.notes ? `${old.notes}\n\nОбновление: ${cand.sourceQuote}` : old.notes,
                sourceImage: cand.sourceImage || old.sourceImage,
                rescheduleHistory: history,
                updatedAt: new Date().toISOString(),
              };
              updatedCount += 1;
              continue;
            }
          }

          next.push({
            id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            title: cand.title,
            subject: cand.subject,
            date: cand.date,
            time: cand.time,
            type: cand.type,
            priority: cand.priority,
            completed: false,
            notes: cand.notes,
            sourceQuote: cand.sourceQuote,
            sourceImage: cand.sourceImage || null,
            sourceLabel: cand.sourceLabel || 'Daymark Capture',
            reminders: cand.reminders,
            subtasks: cand.subtasks,
            rescheduleHistory: [],
            createdAt: new Date().toISOString(),
          });
          createdCount += 1;
        }
        return next;
      });

      if (incoming[0]?.date) setAnchorDate(incoming[0].date);
      const parts = [];
      if (createdCount > 0) parts.push(`добавлено: ${createdCount}`);
      if (updatedCount > 0) parts.push(`перенесено: ${updatedCount}`);
      showToast(`Календарь обновлён (${parts.join(', ')})`, snapshot);
    },
    [events, showToast]
  );

  // Event CRUD Handlers
  const handleUpdateEvent = useCallback((id: string, patch: Partial<CalendarEvent>) => {
    setEvents((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e))
    );
  }, []);

  const handleToggleComplete = useCallback(
    (id: string) => {
      const snapshot = events;
      const target = events.find((e) => e.id === id);
      if (!target) return;
      handleUpdateEvent(id, { completed: !target.completed });
      showToast(target.completed ? 'Задача возвращена в активные' : 'Отмечено выполненным', snapshot);
    },
    [events, handleUpdateEvent, showToast]
  );

  const handleMoveEventDate = useCallback(
    (id: string, newDate: string) => {
      const target = events.find((e) => e.id === id);
      if (!target || target.date === newDate) return;
      const snapshot = events;
      const history = [
        ...target.rescheduleHistory,
        { fromDate: target.date, toDate: newDate, at: new Date().toISOString() },
      ];
      handleUpdateEvent(id, { date: newDate, rescheduleHistory: history });
      showToast(`Перенесено на ${formatRuDateShort(newDate)}`, snapshot);
    },
    [events, handleUpdateEvent, showToast]
  );

  const handleDuplicateEvent = useCallback(
    (ev: CalendarEvent) => {
      const copy: CalendarEvent = {
        ...ev,
        id: `ev-${Date.now().toString(36)}`,
        title: `${ev.title} (копия)`,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      setEvents((prev) => [...prev, copy]);
      setSelectedEventId(copy.id);
      showToast('Задача продублирована');
    },
    [showToast]
  );

  const handleDeleteEvent = useCallback(
    (id: string) => {
      const snapshot = events;
      setEvents((prev) => prev.filter((e) => e.id !== id));
      if (selectedEventId === id) setSelectedEventId(null);
      showToast('Задача удалена', snapshot);
    },
    [events, selectedEventId, showToast]
  );

  const handleClearCompleted = useCallback(() => {
    const completed = events.filter((e) => e.completed);
    if (completed.length === 0) return;
    const snapshot = events;
    setEvents((prev) => prev.filter((e) => !e.completed));
    if (selectedEventId && completed.some((c) => c.id === selectedEventId)) {
      setSelectedEventId(null);
    }
    showToast(`Очищено выполненных задач: ${completed.length}`, snapshot);
  }, [events, selectedEventId, showToast]);

  const handleAntiCrunchSchedule = useCallback(
    (ev: CalendarEvent) => {
      const { candidates, summary } = buildAntiCrunchPlan(ev, timetable, events);
      if (candidates.length === 0) return;
      handleCommitCandidates(candidates);
      showToast(`Анти-аврал: ${summary}`, events);
    },
    [timetable, events, handleCommitCandidates, showToast]
  );

  const handleDownloadAllIcs = useCallback(() => {
    const ics = buildIcsCalendar(events, 'Daymark — Дедлайны и расписание');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'daymark-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Файл daymark-calendar.ics скачан');
  }, [events, showToast]);

  const handleExportBackup = () => {
    const data = JSON.stringify({ events, subjects, timetable, exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daymark-backup-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Резервная копия JSON сохранена');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.events)) setEvents(parsed.events);
        if (Array.isArray(parsed.subjects)) setSubjects(parsed.subjects);
        if (Array.isArray(parsed.timetable)) setTimetable(parsed.timetable);
        showToast('Резервная копия успешно восстановлена');
      } catch {
        showToast('Ошибка: файл не является корректным бэкапом Daymark');
      }
    };
    reader.readAsText(file);
  };

  const handleDropImageFile = (file: File) => {
    if (file.type.startsWith('image/')) {
      compressImageFile(file).then(({ dataUrl }) => openCapture({ tab: 'image', image: dataUrl }));
    } else if (file.type.startsWith('text/')) {
      const reader = new FileReader();
      reader.onload = () => openCapture({ tab: 'text', text: String(reader.result || '') });
      reader.readAsText(file);
    }
  };

  // Navigation arrows
  const shiftPeriod = (delta: number) => {
    const d = parseIso(anchorDate);
    if (view === 'week') {
      setAnchorDate(addDaysIso(anchorDate, delta * 7));
    } else {
      d.setMonth(d.getMonth() + delta);
      setAnchorDate(toIsoDate(d));
    }
  };

  // Filtered events
  const visibleSubjectsSet = useMemo(
    () => new Set(subjects.filter((s) => s.visible).map((s) => s.name.toLowerCase())),
    [subjects]
  );

  const filteredEvents = useMemo(() => {
    const today = todayIso();
    return events.filter((ev) => {
      const subjKnown = subjects.some((s) => s.name.toLowerCase() === ev.subject.toLowerCase());
      if (subjKnown && !visibleSubjectsSet.has(ev.subject.toLowerCase())) return false;

      if (smartFilter === 'urgent') return !ev.completed && diffDays(ev.date, today) <= 3;
      if (smartFilter === 'rescheduled') return !ev.completed && ev.rescheduleHistory.length > 0;
      if (smartFilter === 'completed') return ev.completed;
      return true;
    });
  }, [events, subjects, visibleSubjectsSet, smartFilter]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const focusEvent = useMemo(
    () => events.find((e) => e.id === focusEventId) || null,
    [events, focusEventId]
  );

  const [anchorYear, anchorMonth] = anchorDate.split('-').map(Number);

  // SHOWCASE SURFACE (apple.com editorial experience)
  if (surface === 'showcase') {
    return (
      <>
        <ShowcasePage
          themeMode={themeMode}
          resolvedTheme={resolvedTheme}
          onThemeChange={setThemeMode}
          serverInfo={serverInfo}
          events={events}
          subjects={subjects}
          timetable={timetable}
          onOpenWorkspace={(action) => {
            setSurface('workspace');
            if (action === 'capture') openCapture({ tab: 'image' });
            if (action === 'timetable') setTimetableOpen(true);
            if (action === 'settings') setSettingsOpen(true);
            if (action === 'share') setShareOpen(true);
          }}
          onOpenExtension={() => setExtensionOpen(true)}
          canInstallPwa={Boolean(pwaPrompt)}
          onInstallPwa={handleInstallPwa}
          onImportDemoPreset={(preset) => openCapture({ tab: 'image', preset })}
        />

        <ExtensionModal
          isOpen={extensionOpen}
          workspaceId={workspaceId}
          events={events}
          onClose={() => setExtensionOpen(false)}
          onShowToast={(msg) => showToast(msg)}
        />

        {toast && (
          <div className="toast-pill" role="status">
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  // WORKSPACE SURFACE (native macOS Calendar & Deadlines app)
  return (
    <div
      className="workspace-shell"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files?.length) return;
        e.preventDefault();
        setGlobalDragOver(false);
        handleDropImageFile(e.dataTransfer.files[0]);
      }}
    >
      {/* Top macOS Unified Toolbar */}
      <header className="ws-toolbar">
        <div className="ws-toolbar-group">
          <button
            type="button"
            className="icon-btn"
            title="Показать / скрыть боковую панель (Ctrl+\)"
            onClick={() => setSidebarCollapsed((v) => !v)}
          >
            <PanelLeft size={17} />
          </button>

          <button
            type="button"
            className="brand-mark"
            title="На главную страницу обзора"
            onClick={() => setSurface('showcase')}
          >
            <BrandLogo size={26} compactWordmark />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginLeft: 8 }}>
            <button type="button" className="icon-btn" onClick={() => shiftPeriod(-1)} aria-label="Назад">
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="pill-btn" onClick={() => setAnchorDate(todayIso())}>
              Сегодня
            </button>
            <button type="button" className="icon-btn" onClick={() => shiftPeriod(1)} aria-label="Вперёд">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="ws-month-label">
            {MONTHS_RU[(anchorMonth || 1) - 1]} {anchorYear}
          </div>
        </div>

        {/* Center Apple Segmented View Switcher (Full AI OS Views) */}
        <div className="segmented" role="tablist" aria-label="Режим отображения">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'hub'}
            className={`segmented-item ${view === 'hub' ? 'active' : ''}`}
            onClick={() => setView('hub')}
          >
            <LayoutDashboard size={13} />
            <span className="hide-sm">Хаб</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'month'}
            className={`segmented-item ${view === 'month' ? 'active' : ''}`}
            onClick={() => setView('month')}
          >
            <CalendarDays size={13} />
            <span className="hide-sm">Месяц</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'week'}
            className={`segmented-item ${view === 'week' ? 'active' : ''}`}
            onClick={() => setView('week')}
          >
            <Columns3 size={13} />
            <span className="hide-sm">Неделя</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'kanban'}
            className={`segmented-item ${view === 'kanban' ? 'active' : ''}`}
            onClick={() => setView('kanban')}
          >
            <Kanban size={13} />
            <span className="hide-sm">Доска</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'agenda'}
            className={`segmented-item ${view === 'agenda' ? 'active' : ''}`}
            onClick={() => setView('agenda')}
          >
            <ListTodo size={13} />
            <span className="hide-sm">Список</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'workload'}
            className={`segmented-item ${view === 'workload' ? 'active' : ''}`}
            onClick={() => setView('workload')}
          >
            <BarChart3 size={13} />
            <span className="hide-sm">Баллы</span>
          </button>
        </div>

        {/* Right Actions */}
        <div className="ws-toolbar-group">
          <button
            type="button"
            className="pill-btn hide-sm"
            title="AI Ассистент по расписанию (Ctrl+J)"
            onClick={() => setAssistantOpen(true)}
          >
            <Bot size={14} />
            <span>AI</span>
          </button>

          <button
            type="button"
            className="pill-btn hide-sm"
            title="Умный план дня и главный приоритет"
            onClick={() => setBriefOpen(true)}
          >
            <SunMedium size={14} />
            <span>План дня</span>
          </button>

          <button
            type="button"
            className="pill-btn hide-sm"
            title="Быстрый поиск и команды (Ctrl+K)"
            onClick={() => setSpotlightOpen(true)}
          >
            <Search size={13} />
            <span className="kbd">⌘K</span>
          </button>

          <div className="hide-sm">
            <ThemeSwitcher mode={themeMode} onChange={setThemeMode} compact />
          </div>

          <button
            type="button"
            className="icon-btn"
            title="Настройки, AI Vision, бот и расширение"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={17} />
          </button>

          <button
            type="button"
            className="pill-btn primary hide-sm"
            onClick={() => openCapture({ tab: 'image' })}
          >
            <ImagePlus size={14} />
            <span>Скрин / Задача</span>
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="ws-body">
        {!sidebarCollapsed && (
          <div
            className="sidebar-mobile-scrim"
            onClick={() => setSidebarCollapsed(true)}
            aria-hidden="true"
          />
        )}

        <Sidebar
          collapsed={sidebarCollapsed}
          anchorDate={anchorDate}
          events={events}
          subjects={subjects}
          timetable={timetable}
          smartFilter={smartFilter}
          onSelectDate={(iso) => {
            setAnchorDate(iso);
            if (view === 'workload') setView('month');
          }}
          onShiftMiniMonth={(delta) => {
            const d = parseIso(anchorDate);
            d.setMonth(d.getMonth() + delta);
            setAnchorDate(toIsoDate(d));
          }}
          onChangeSmartFilter={(f) => {
            setSmartFilter(f);
            if (f !== 'all' && view === 'workload') setView('agenda');
          }}
          onToggleSubject={(id) =>
            setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s)))
          }
          onAddSubject={(name, color) => {
            setSubjects((prev) => [
              ...prev,
              { id: `subj-${Date.now().toString(36)}`, name, color, visible: true },
            ]);
            showToast(`Предмет «${name}» добавлен`);
          }}
          onDeleteSubject={(id) => {
            setSubjects((prev) => prev.filter((s) => s.id !== id));
          }}
          onOpenCapture={() => openCapture({ tab: 'image' })}
          onDropImageFile={handleDropImageFile}
          onOpenTimetable={() => setTimetableOpen(true)}
          onOpenExtension={() => setExtensionOpen(true)}
          onDownloadIcs={handleDownloadAllIcs}
          onOpenShare={() => setShareOpen(true)}
        />

        <main className="ws-main">
          <QuickAddBar
            subjects={subjects}
            timetable={timetable}
            existingEvents={events}
            onQuickCommit={handleCommitCandidates}
            onOpenImageCapture={() => openCapture({ tab: 'image' })}
            onVoiceError={(msg) => showToast(msg)}
            externalVoiceTrigger={voiceTrigger}
          />

          {smartFilter !== 'all' && (
            <div className="filter-banner">
              <span>
                Активный фильтр:{' '}
                <strong>
                  {smartFilter === 'urgent'
                    ? 'Горит (ближайшие 72 часа)'
                    : smartFilter === 'rescheduled'
                    ? 'Перенесённые задачи'
                    : 'Выполненные задачи'}
                </strong>{' '}
                ({filteredEvents.length})
              </span>
              <button
                type="button"
                className="bento-action"
                style={{ fontSize: 12.5 }}
                onClick={() => setSmartFilter('all')}
              >
                Сбросить фильтр
              </button>
            </div>
          )}

          {view === 'hub' ? (
            <OverviewHub
              events={filteredEvents}
              subjects={subjects}
              timetable={timetable}
              habits={habits}
              scratchpad={scratchpad}
              onChangeScratchpad={setScratchpad}
              onExtractFromScratchpad={(txt) => openCapture({ tab: 'text', text: txt })}
              onToggleHabitDate={(habitId, isoDate) => {
                setHabits((prev) =>
                  prev.map((h) => {
                    if (h.id !== habitId) return h;
                    const exists = h.completedDates.includes(isoDate);
                    return {
                      ...h,
                      completedDates: exists
                        ? h.completedDates.filter((d) => d !== isoDate)
                        : [...h.completedDates, isoDate],
                    };
                  })
                );
              }}
              onAddHabit={(title, color) => {
                setHabits((prev) => [
                  ...prev,
                  { id: `hab-${Date.now().toString(36)}`, title, color, completedDates: [] },
                ]);
                showToast(`Привычка «${title}» добавлена`);
              }}
              onDeleteHabit={(id) => setHabits((prev) => prev.filter((h) => h.id !== id))}
              onSelectEvent={(id) => setSelectedEventId(id)}
              onToggleComplete={handleToggleComplete}
              onStartFocus={(ev) => {
                setFocusEventId(ev.id);
                showToast(`Фокус-сессия запущена: ${ev.title}`);
              }}
              onAutoDecompose={(ev) => {
                const steps = generateSubtasks(ev.type, ev.title);
                handleUpdateEvent(ev.id, { subtasks: [...ev.subtasks, ...steps] });
                setSelectedEventId(ev.id);
                showToast(`Создано ${steps.length} этапов подготовки`);
              }}
              onAntiCrunch={handleAntiCrunchSchedule}
              onOpenCapture={() => openCapture({ tab: 'image' })}
              onOpenVoice={() => setVoiceTrigger((v) => v + 1)}
              onOpenAssistant={() => setAssistantOpen(true)}
              onOpenBrief={() => setBriefOpen(true)}
            />
          ) : view === 'kanban' ? (
            <KanbanView
              events={filteredEvents}
              subjects={subjects}
              selectedEventId={selectedEventId}
              onSelectEvent={(id) => setSelectedEventId(id)}
              onChangeStatus={(id: string, status: EventStatus) => {
                const snapshot = events;
                handleUpdateEvent(id, { status, completed: status === 'done' });
                showToast(status === 'done' ? 'Перенесено в «Готово» ✓' : 'Статус задачи обновлён', snapshot);
              }}
              onStartFocus={(ev) => {
                setFocusEventId(ev.id);
                showToast(`Фокус-сессия запущена: ${ev.title}`);
              }}
              onQuickAdd={() => openCapture({ tab: 'manual', date: todayIso() })}
              onClearCompleted={handleClearCompleted}
            />
          ) : (
            <CalendarViews
              view={view}
              anchorDate={anchorDate}
              events={filteredEvents}
              subjects={subjects}
              timetable={timetable}
              selectedEventId={selectedEventId}
              onSelectEvent={(id) => setSelectedEventId(id)}
              onToggleComplete={handleToggleComplete}
              onMoveEventDate={handleMoveEventDate}
              onQuickAddOnDate={(iso) => openCapture({ tab: 'manual', date: iso })}
              onUpdateSubjectScore={(subjectId, delta) => {
                setSubjects((prev) =>
                  prev.map((s) =>
                    s.id === subjectId
                      ? { ...s, currentScore: Math.max(0, (s.currentScore ?? 0) + delta) }
                      : s
                  )
                );
              }}
              onClearCompleted={handleClearCompleted}
            />
          )}
        </main>

        <EventInspector
          event={selectedEvent}
          subjects={subjects}
          onClose={() => setSelectedEventId(null)}
          onUpdate={handleUpdateEvent}
          onStartFocus={(ev) => {
            setFocusEventId(ev.id);
            showToast(`Фокус-сессия запущена: ${ev.title}`);
          }}
          onAntiCrunch={handleAntiCrunchSchedule}
          onDuplicate={handleDuplicateEvent}
          onDelete={handleDeleteEvent}
        />
      </div>

      {/* Mobile Bottom Tab Bar (Native iOS App Feel on <= 768px) */}
      <nav className="mobile-bottom-nav" aria-label="Мобильная навигация">
        <button
          type="button"
          className={`mobile-nav-btn ${view === 'hub' ? 'active' : ''}`}
          onClick={() => setView('hub')}
        >
          <LayoutDashboard size={18} />
          <span>Хаб</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${view === 'month' || view === 'week' ? 'active' : ''}`}
          onClick={() => setView(view === 'month' ? 'week' : 'month')}
        >
          <CalendarDays size={18} />
          <span>Календарь</span>
        </button>
        <button
          type="button"
          className="mobile-nav-btn capture"
          onClick={() => openCapture({ tab: 'image' })}
        >
          <ImagePlus size={19} />
          <span>Скрин</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${view === 'kanban' ? 'active' : ''}`}
          onClick={() => setView('kanban')}
        >
          <Kanban size={18} />
          <span>Доска</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${assistantOpen ? 'active' : ''}`}
          onClick={() => setAssistantOpen(true)}
        >
          <Bot size={18} />
          <span>AI</span>
        </button>
      </nav>

      {/* Global Drag Overlay */}
      {globalDragOver && (
        <div className="global-drop-overlay">
          <Upload size={36} style={{ color: 'var(--accent)' }} />
          <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em' }}>
            Отпустите скриншот для Live Text разбора
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
            Daymark сам выделит даты, предметы и проверит переносы
          </div>
        </div>
      )}

      {/* Modals */}
      <CaptureModal
        isOpen={captureOpen}
        initialTab={captureInitialTab}
        initialDate={captureInitialDate}
        initialPreset={capturePreset}
        initialImageDataUrl={capturePastedImg}
        initialPastedText={capturePastedText}
        resolvedTheme={resolvedTheme}
        settings={settings}
        serverInfo={serverInfo}
        subjects={subjects}
        timetable={timetable}
        existingEvents={events}
        onClose={() => setCaptureOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onCommitCandidates={handleCommitCandidates}
      />

      <TimetableModal
        isOpen={timetableOpen}
        timetable={timetable}
        subjects={subjects}
        onClose={() => setTimetableOpen(false)}
        onAddSlot={(slot) => {
          setTimetable((prev) => [...prev, { ...slot, id: `tt-${Date.now().toString(36)}` }]);
          showToast(`Пара «${slot.subject}» добавлена в расписание`);
        }}
        onRemoveSlot={(id) => setTimetable((prev) => prev.filter((t) => t.id !== id))}
      />

      <ShareModal
        isOpen={shareOpen}
        workspaceId={workspaceId}
        events={events}
        subjects={subjects}
        timetable={timetable}
        habits={habits}
        settings={settings}
        onClose={() => setShareOpen(false)}
        onDownloadAllIcs={handleDownloadAllIcs}
        onShowToast={(msg) => showToast(msg)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        workspaceId={workspaceId}
        themeMode={themeMode}
        accent={accent}
        settings={settings}
        serverInfo={serverInfo}
        canInstallPwa={Boolean(pwaPrompt)}
        onInstallPwa={handleInstallPwa}
        onOpenExtension={() => setExtensionOpen(true)}
        onClose={() => setSettingsOpen(false)}
        onThemeChange={setThemeMode}
        onAccentChange={setAccent}
        onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        onCheckServer={checkServerHealth}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetDemo={() => {
          setEvents(createSeedEvents());
          setSubjects(DEFAULT_SUBJECTS);
          setTimetable(DEFAULT_TIMETABLE);
          setSelectedEventId(null);
          showToast('Восстановлены исходные демо-данные');
        }}
        onShowToast={(msg) => showToast(msg)}
      />

      <ExtensionModal
        isOpen={extensionOpen}
        workspaceId={workspaceId}
        events={events}
        onClose={() => setExtensionOpen(false)}
        onShowToast={(msg) => showToast(msg)}
      />

      <CommandPalette
        isOpen={spotlightOpen}
        events={events}
        onClose={() => setSpotlightOpen(false)}
        onSelectEvent={(id) => {
          setSelectedEventId(id);
          const ev = events.find((e) => e.id === id);
          if (ev) setAnchorDate(ev.date);
        }}
        onOpenCapture={() => openCapture({ tab: 'image' })}
        onOpenTimetable={() => setTimetableOpen(true)}
        onOpenExtension={() => setExtensionOpen(true)}
        onOpenShare={() => setShareOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onChangeView={setView}
        onChangeTheme={setThemeMode}
        onDownloadIcs={handleDownloadAllIcs}
      />

      <TodayBriefModal
        isOpen={briefOpen}
        events={events}
        subjects={subjects}
        onClose={() => setBriefOpen(false)}
        onSelectEvent={(id) => {
          setSelectedEventId(id);
          const ev = events.find((e) => e.id === id);
          if (ev) setAnchorDate(ev.date);
        }}
        onToggleComplete={handleToggleComplete}
        onStartFocus={(ev) => {
          setFocusEventId(ev.id);
          showToast(`Фокус-сессия запущена: ${ev.title}`);
        }}
      />

      {/* Incoming Shared Group Calendar Modal */}
      {incomingShare && (
        <div className="modal-backdrop" onClick={() => setIncomingShare(null)}>
          <div className="modal-sheet narrow" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">Общий календарь: {incomingShare.groupName}</h2>
            </div>
            <div className="modal-body">
              <p style={{ marginTop: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
                Найдено <strong>{incomingShare.events.length}</strong> актуальных задач. Добавить их в ваш календарь?
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                {incomingShare.events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      fontSize: 13,
                    }}
                  >
                    <span>
                      <strong>{ev.title}</strong> · {ev.subject}
                    </span>
                    <span className="tabular" style={{ color: 'var(--text-secondary)', flexShrink: 0 }}>
                      {formatRuDateShort(ev.date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  setIncomingShare(null);
                  window.history.replaceState(null, '', window.location.pathname);
                }}
              >
                Отмена
              </button>
              <button
                type="button"
                className="pill-btn primary"
                onClick={() => {
                  const snapshot = events;
                  setEvents((prev) => [...prev, ...incomingShare.events]);
                  setIncomingShare(null);
                  window.history.replaceState(null, '', window.location.pathname);
                  showToast(`Импортировано ${incomingShare.events.length} задач группы`, snapshot);
                }}
              >
                Добавить в календарь
              </button>
            </div>
          </div>
        </div>
      )}

      <AiAssistantDrawer
        isOpen={assistantOpen}
        events={events}
        timetable={timetable}
        settings={settings}
        onClose={() => setAssistantOpen(false)}
      />

      {/* Dynamic Island Floating Focus Timer */}
      <FocusIsland
        event={focusEvent}
        onClose={() => setFocusEventId(null)}
        onCompleteEvent={handleToggleComplete}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Floating Undo Toast */}
      {toast && (
        <div className="toast-pill" role="status">
          <span>{toast.message}</span>
          {toast.undoSnapshot && (
            <button type="button" className="toast-undo-btn" onClick={handleUndo}>
              Отменить
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
