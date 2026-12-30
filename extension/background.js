// Starts the hidden reader page only when needed and closes it when idle.
let starting = null;
let active = 0;

async function ensureReader() {
  if (await chrome.offscreen.hasDocument()) return;
  starting ||= chrome.offscreen.createDocument({
    url: 'offscreen.html', reasons: ['BLOBS'], justification: 'Reads and translates manga pictures on this device.',
  }).finally(() => { starting = null; });
  await starting;
}

// Many picture hosts only answer when the request looks like it came from their site.
async function allowPicture(url, page) {
  const { hostname } = new URL(url);
  let id = 1;
  for (const ch of hostname) id = (id * 31 + ch.charCodeAt(0)) % 2000000000;
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [id + 1],
    addRules: [{
      id: id + 1,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'referer', operation: 'set', value: page }] },
      condition: { requestDomains: [hostname], initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest'] },
    }],
  });
}

async function translate(msg, type, secret) {
  active++;
  try {
    await ensureReader();
    if (msg.url) await allowPicture(msg.url, msg.page);
    const own = await chrome.storage.local.get(['fixes', 'names']);
    return await chrome.runtime.sendMessage({ to: 'reader', type, url: msg.url, data: msg.data, own, secret });
  } finally { active--; }
}

// "…" on the toolbar icon while a picture is being worked on.
function badge(tabId, text) {
  if (tabId === undefined) return;
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#1d1d1f' }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.to !== 'background') return;
  if (msg.type === 'page' || msg.type === 'prepare') {
    // Refer only to the site's address, never the full page address.
    const page = new URL(sender.url).origin + '/';
    const tabId = msg.type === 'page' ? sender.tab?.id : undefined;
    badge(tabId, '…');
    // Pages read in incognito windows are never remembered.
    translate({ url: msg.url, data: msg.data, page }, msg.type, !!sender.tab?.incognito).finally(() => badge(tabId, '')).then(reply, e => reply({ error: String(e.message || e) }));
    return true;
  }
  if (msg.type === 'idle' && !active) chrome.offscreen.closeDocument().catch(() => {});
});

// Start in tabs that are already open, so installing or updating needs no page reloads.
async function joinOpenTabs() {
  const { js } = chrome.runtime.getManifest().content_scripts[0];
  for (const tab of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'], discarded: false })) {
    chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: js }).catch(() => {}); // Chrome's own pages refuse
  }
}

chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason === 'install' || reason === 'update') joinOpenTabs();
  // Korean came with 1.4: offer its language pack once.
  const offer = reason === 'update' && previousVersion.localeCompare('1.4.0', undefined, { numeric: true }) < 0;
  if (reason === 'install' || offer) chrome.tabs.create({ url: 'setup.html' });
});

chrome.commands.onCommand.addListener(async command => {
  if (command !== 'toggle-overlay') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
