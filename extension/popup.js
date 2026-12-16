const DEFAULT_SERVER = 'https://daymark-cbnn.onrender.com';

const textEl = document.getElementById('quick-text');
const statusEl = document.getElementById('status-line');
const listEl = document.getElementById('upcoming-list');
const shotWrap = document.getElementById('shot-preview-wrap');
const shotImg = document.getElementById('shot-preview');
const shotBeam = document.getElementById('shot-beam');
const tabCountEl = document.getElementById('tab-count');
const nextCard = document.getElementById('next-spotlight');
const nextTitle = document.getElementById('next-title');
const nextMeta = document.getElementById('next-meta');
const wsInput = document.getElementById('ws-id-input');
const srvInput = document.getElementById('server-url-input');
const syncNote = document.getElementById('sync-note');

let currentImage = null;
let currentLabel = 'Chrome-расширение';
let serverUrl = DEFAULT_SERVER;
let workspaceId = 'default';

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  document.querySelectorAll('[data-theme-btn]').forEach((b) => {
    b.classList.toggle('active', b.dataset.themeBtn === t);
  });
  chrome.storage?.local?.set({ extTheme: t });
}

document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
  btn.addEventListener('click', () => applyTheme(btn.dataset.themeBtn));
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === target));
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${target}`));
  });
});

async function loadInitial() {
  const saved = await chrome.storage?.local?.get([
    'extTheme',
    'serverUrl',
    'workspaceId',
    'pendingImage',
    'pendingText',
    'pendingLabel',
  ]);
  applyTheme(saved?.extTheme || 'dark');
  serverUrl = (saved?.serverUrl || DEFAULT_SERVER).replace(/\/$/, '');
  workspaceId = saved?.workspaceId || 'default';
  wsInput.value = workspaceId;
  srvInput.value = serverUrl;

  if (saved?.pendingText) {
    textEl.value = saved.pendingText;
    chrome.storage.local.remove('pendingText');
  }
  if (saved?.pendingImage) {
    currentImage = saved.pendingImage;
    currentLabel = saved.pendingLabel || 'Скриншот вкладки';
    shotImg.src = currentImage;
    shotWrap.classList.remove('hidden');
    chrome.storage.local.remove(['pendingImage', 'pendingLabel']);
  }
  refreshUpcoming();
}

async function refreshUpcoming() {
  try {
    const resp = await fetch(`${serverUrl}/api/events?ws=${encodeURIComponent(workspaceId)}`);
    if (!resp.ok) throw new Error('offline');
    const data = await resp.json();
    statusEl.textContent = 'Синхронизация активна';

    const upcoming = (data.events || [])
      .filter((e) => !e.completed)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

    tabCountEl.textContent = String(upcoming.length);

    if (upcoming.length === 0) {
      nextCard.classList.add('hidden');
      listEl.innerHTML = '<div class="empty">Активных дедлайнов пока нет — переключитесь на «Захват»</div>';
      return;
    }

    const first = upcoming[0];
    nextCard.classList.remove('hidden');
    nextTitle.textContent = first.title;
    nextMeta.textContent = `${first.subject} · ${first.date.split('-').reverse().join('.')} в ${first.time}`;

    listEl.innerHTML = '';
    for (const ev of upcoming.slice(0, 6)) {
      const row = document.createElement('div');
      row.className = 'item';
      row.innerHTML = `
        <div class="item-left">
          <button type="button" class="done-btn" title="Отметить выполненным">✓</button>
          <span class="item-title">[${ev.subject}] ${ev.title}</span>
        </div>
        <span class="item-date">${ev.date.slice(5).split('-').reverse().join('.')} · ${ev.time}</span>
      `;
      row.querySelector('.done-btn').addEventListener('click', async () => {
        await fetch(`${serverUrl}/api/events/${encodeURIComponent(ev.id)}?ws=${encodeURIComponent(workspaceId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ completed: true }),
        }).catch(() => {});
        refreshUpcoming();
      });
      listEl.appendChild(row);
    }
  } catch {
    statusEl.textContent = 'Сервер просыпается или оффлайн';
  }
}

document.getElementById('btn-capture-tab').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    currentImage = dataUrl;
    currentLabel = tab.title ? `Chrome · ${tab.title}` : 'Скриншот вкладки';
    shotImg.src = dataUrl;
    shotWrap.classList.remove('hidden');
    statusEl.textContent = 'Скриншот готов к разбору';
  } catch {
    statusEl.textContent = 'Откройте обычный сайт (не chrome://)';
  }
});

document.getElementById('btn-clear-shot').addEventListener('click', () => {
  currentImage = null;
  shotImg.src = '';
  shotWrap.classList.add('hidden');
});

document.getElementById('btn-open-app').addEventListener('click', () => {
  const url = workspaceId && workspaceId !== 'default' ? `${serverUrl}/?ws=${encodeURIComponent(workspaceId)}` : serverUrl;
  chrome.tabs.create({ url });
});

document.getElementById('btn-save-sync').addEventListener('click', async () => {
  workspaceId = wsInput.value.trim() || 'default';
  serverUrl = (srvInput.value.trim() || DEFAULT_SERVER).replace(/\/$/, '');
  await chrome.storage?.local?.set({ workspaceId, serverUrl });
  syncNote.textContent = 'Настройки сохранены ✓';
  refreshUpcoming();
});

document.getElementById('btn-send').addEventListener('click', async () => {
  const txt = textEl.value.trim();
  if (!txt && !currentImage) {
    statusEl.textContent = 'Снимите скриншот или введите текст';
    return;
  }
  statusEl.textContent = 'AI разбирает даты и предметы…';
  shotBeam.classList.remove('hidden');
  try {
    const parseRes = await fetch(`${serverUrl}/api/parse?ws=${encodeURIComponent(workspaceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: txt,
        imageBase64: currentImage,
        sourceLabel: currentLabel,
        ws: workspaceId,
        referenceDate: new Date().toISOString(),
      }),
    });
    if (!parseRes.ok) throw new Error('parse failed');
    const parsed = await parseRes.json();
    const events = (parsed.candidates || []).map((c) => ({
      title: c.title,
      subject: c.subject,
      date: c.date,
      time: c.time,
      type: c.type,
      priority: c.priority,
      notes: c.notes,
      sourceQuote: c.sourceQuote,
      sourceImage: currentImage,
      sourceLabel: currentLabel,
      reminders: c.reminders,
      subtasks: c.subtasks,
      updateEventId: c.conflict && c.resolutionMode === 'update' ? c.conflict.matchedEventId : undefined,
    }));

    const saveRes = await fetch(`${serverUrl}/api/events?ws=${encodeURIComponent(workspaceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events, ws: workspaceId }),
    });
    if (!saveRes.ok) throw new Error('save failed');

    textEl.value = '';
    currentImage = null;
    shotWrap.classList.add('hidden');
    statusEl.textContent = `Добавлено в Daymark: ${events.length} ✓`;
    refreshUpcoming();
  } catch {
    statusEl.textContent = 'Не удалось связаться с сервером';
  } finally {
    shotBeam.classList.add('hidden');
  }
});

loadInitial();
