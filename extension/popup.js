const SERVER_URL = 'https://daymark-cbnn.onrender.com';
const WEB_APP_URL = 'https://daymark-cbnn.onrender.com';

const textEl = document.getElementById('quick-text');
const statusEl = document.getElementById('status-line');
const listEl = document.getElementById('upcoming-list');
const shotWrap = document.getElementById('shot-preview-wrap');
const shotImg = document.getElementById('shot-preview');

let currentImage = null;
let currentLabel = 'Chrome-расширение';

// Theme switching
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

async function loadInitial() {
  const saved = await chrome.storage?.local?.get(['extTheme', 'pendingImage', 'pendingText', 'pendingLabel']);
  if (saved?.extTheme) applyTheme(saved.extTheme);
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
    const resp = await fetch(`${SERVER_URL}/api/events`);
    if (!resp.ok) throw new Error('offline');
    const data = await resp.json();
    statusEl.textContent = 'Синхронизация активна';
    const upcoming = (data.events || [])
      .filter((e) => !e.completed)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 4);

    if (upcoming.length === 0) {
      listEl.innerHTML = '<div class="empty">Активных дедлайнов пока нет</div>';
      return;
    }

    listEl.innerHTML = upcoming
      .map(
        (ev) => `
        <div class="item">
          <span class="item-title">[${ev.subject}] ${ev.title}</span>
          <span class="item-date">${ev.date.slice(5).split('-').reverse().join('.')} · ${ev.time}</span>
        </div>`
      )
      .join('');
  } catch {
    statusEl.textContent = 'Сервер оффлайн (запустите npm start)';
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
    statusEl.textContent = 'Скриншот готов к отправке';
  } catch {
    statusEl.textContent = 'Нельзя снять системную вкладку Chrome';
  }
});

document.getElementById('btn-clear-shot').addEventListener('click', () => {
  currentImage = null;
  shotImg.src = '';
  shotWrap.classList.add('hidden');
});

document.getElementById('btn-open-app').addEventListener('click', () => {
  chrome.tabs.create({ url: WEB_APP_URL });
});

document.getElementById('btn-send').addEventListener('click', async () => {
  const txt = textEl.value.trim();
  if (!txt && !currentImage) {
    statusEl.textContent = 'Сделайте скриншот или введите текст';
    return;
  }
  statusEl.textContent = 'Разбираем даты…';
  try {
    const parseRes = await fetch(`${SERVER_URL}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: txt,
        imageBase64: currentImage,
        sourceLabel: currentLabel,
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

    const saveRes = await fetch(`${SERVER_URL}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
    });
    if (!saveRes.ok) throw new Error('save failed');

    textEl.value = '';
    currentImage = null;
    shotWrap.classList.add('hidden');
    statusEl.textContent = `Добавлено в Daymark: ${events.length}`;
    refreshUpcoming();
  } catch {
    statusEl.textContent = 'Ошибка связи с сервером Daymark';
  }
});

loadInitial();
