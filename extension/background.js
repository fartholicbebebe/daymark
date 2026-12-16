const DEFAULT_SERVER = 'https://daymark-cbnn.onrender.com';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'daymark-selection',
    title: 'Отправить выделенный текст в Daymark',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: 'daymark-page',
    title: 'Снять скриншот страницы в Daymark',
    contexts: ['page', 'image'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const { serverUrl = DEFAULT_SERVER, workspaceId = 'default' } = await chrome.storage.local.get([
    'serverUrl',
    'workspaceId',
  ]);
  const cleanServer = String(serverUrl || DEFAULT_SERVER).replace(/\/$/, '');
  const wsParam = encodeURIComponent(workspaceId || 'default');

  if (info.menuItemId === 'daymark-selection' && info.selectionText) {
    try {
      const parseRes = await fetch(`${cleanServer}/api/parse?ws=${wsParam}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: info.selectionText,
          sourceLabel: tab?.title ? `Chrome · ${tab.title}` : 'Chrome-расширение',
          referenceDate: new Date().toISOString(),
        }),
      });
      if (parseRes.ok) {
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
          sourceLabel: c.sourceLabel,
          reminders: c.reminders,
          subtasks: c.subtasks,
        }));
        if (events.length > 0) {
          await fetch(`${cleanServer}/api/events?ws=${wsParam}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ events }),
          });
          chrome.action.setBadgeText({ text: `+${events.length}` });
          chrome.action.setBadgeBackgroundColor({ color: '#0A84FF' });
          setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3500);
        }
      }
    } catch {
      await chrome.storage.local.set({ pendingText: info.selectionText });
      chrome.action.openPopup?.();
    }
  }

  if (info.menuItemId === 'daymark-page' && tab?.windowId) {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      await chrome.storage.local.set({
        pendingImage: dataUrl,
        pendingLabel: tab.title || 'Скриншот вкладки',
      });
      chrome.action.openPopup?.();
    } catch {
      // ignore if restricted chrome:// page
    }
  }
});
