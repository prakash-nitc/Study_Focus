/* ======================================================================
   StudyFocus v2 — Background Service Worker
   Handles: Focus Mode, Study Timer, Stats, Website Blocker,
            Daily Goals, To-Do List, Streaks, Achievements, Pet,
            Break Reminders, Auto-Pause, Scheduled Sessions
   ====================================================================== */

// ─── State ────────────────────────────────────────────────────────────
let state = {
  // Focus mode
  focusMode: false,
  focusTabId: null,
  focusDomain: null,
  focusUrl: null,

  // Study timer
  timerRunning: false,
  timerStart: null,
  timerElapsed: 0,
  timerDate: null,

  // Blocked sites
  blockedSites: [
    'reddit.com', 'twitter.com', 'x.com', 'instagram.com',
    'facebook.com', 'tiktok.com', 'twitch.tv', 'discord.com',
    'netflix.com', '9gag.com'
  ],

  // Daily goal
  dailyGoalMins: 120, // default 2 hours

  // Streak
  streak: 0,
  lastStudyDate: null,

  // Break reminders
  breakReminderEnabled: true,
  breakIntervalMins: 45,
  lastBreakTime: null,
  continuousStudyStart: null,

  // Auto-pause
  autoPauseEnabled: true,
  autoPaused: false,
};

// ─── Initialise from storage ──────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(null, (res) => {
    if (!res.studyfocus_stats) chrome.storage.local.set({ studyfocus_stats: {} });
    if (res.studyfocus_blockedSites) state.blockedSites = res.studyfocus_blockedSites;
    if (res.studyfocus_state) Object.assign(state, res.studyfocus_state);
  });
});

// Restore on service worker wake
chrome.storage.local.get(null, (res) => {
  if (res.studyfocus_state) {
    const saved = res.studyfocus_state;
    Object.assign(state, saved);
    if (state.timerRunning) {
      updateBadge();
      chrome.alarms.create('badge-update', { periodInMinutes: 0.5 });
      if (state.breakReminderEnabled) {
        chrome.alarms.create('break-reminder', { periodInMinutes: 1 });
      }
    }
    if (state.focusMode) {
      chrome.action.setBadgeBackgroundColor({ color: '#6C63FF' });
    }
  }
  if (res.studyfocus_blockedSites) state.blockedSites = res.studyfocus_blockedSites;
});

// ─── Persistence ──────────────────────────────────────────────────────
function saveState() {
  chrome.storage.local.set({ studyfocus_state: { ...state } });
}

// ─── Utility ──────────────────────────────────────────────────────────
function getDomain(url) {
  try { return new URL(url).hostname.replace('www.', ''); }
  catch { return ''; }
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function checkDailyReset() {
  const today = getTodayKey();
  if (!state.timerDate) {
    state.timerDate = today;
    return;
  }
  if (state.timerDate !== today) {
    if (state.timerRunning) {
      const now = Date.now();
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);

      const sessionStart = state.timerStart;
      if (sessionStart < midnight.getTime()) {
        const timeBeforeMidnight = Math.floor((midnight.getTime() - sessionStart) / 1000);
        recordStudyTime(timeBeforeMidnight, state.timerDate);
        state.timerElapsed = 0;
        state.timerStart = midnight.getTime();
      }
    } else {
      state.timerElapsed = 0;
    }
    state.timerDate = today;
    saveState();
  }
}

function isBlockedUrl(url) {
  const domain = getDomain(url);
  if (domain.includes('youtube.com') && url.includes('/shorts')) return true;
  return state.blockedSites.some(site => domain.includes(site));
}

function isFocusAllowed(url) {
  if (!state.focusMode) return true;
  const domain = getDomain(url);
  if (domain === state.focusDomain) {
    if (domain.includes('youtube.com') && url.includes('/shorts')) return false;
    return true;
  }
  if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) return true;
  return false;
}

// ─── Focus Mode ───────────────────────────────────────────────────────
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!state.focusMode || !changeInfo.url) return;
  if (!isFocusAllowed(changeInfo.url)) {
    chrome.tabs.update(tabId, { url: chrome.runtime.getURL('blocked/blocked.html') + '?reason=focus&url=' + encodeURIComponent(changeInfo.url) });
  }
});

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (!state.focusMode || details.frameId !== 0) return;
  if (details.url && !isFocusAllowed(details.url)) {
    chrome.tabs.update(details.tabId, { url: chrome.runtime.getURL('blocked/blocked.html') + '?reason=focus&url=' + encodeURIComponent(details.url) });
  }
});

// Website Blocker (during study sessions, without focus mode)
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0 || state.focusMode || !state.timerRunning) return;
  if (isBlockedUrl(details.url)) {
    chrome.tabs.update(details.tabId, { url: chrome.runtime.getURL('blocked/blocked.html') + '?reason=blocked&url=' + encodeURIComponent(details.url) });
  }
});

// ─── Auto-Pause on Window Focus Change ────────────────────────────────
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (!state.autoPauseEnabled || !state.timerRunning) return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Chrome lost focus — auto-pause
    checkDailyReset();
    const now = Date.now();
    const sessionSeconds = Math.floor((now - state.timerStart) / 1000);
    state.timerElapsed += sessionSeconds;
    recordStudyTime(sessionSeconds);
    state.timerRunning = false;
    state.timerStart = null;
    state.autoPaused = true;
    chrome.alarms.clear('badge-update');
    chrome.action.setBadgeText({ text: '⏸' });
    chrome.action.setBadgeBackgroundColor({ color: '#FFB347' });
    saveState();
  } else if (state.autoPaused) {
    // Chrome regained focus — auto-resume
    state.timerStart = Date.now();
    state.timerRunning = true;
    state.autoPaused = false;
    chrome.alarms.create('badge-update', { periodInMinutes: 0.5 });
    updateBadge();
    saveState();
  }
});

// ─── Badge Timer ──────────────────────────────────────────────────────
function updateBadge() {
  checkDailyReset();
  if (!state.timerRunning) {
    if (!state.autoPaused) chrome.action.setBadgeText({ text: '' });
    return;
  }
  const elapsed = state.timerElapsed + Math.floor((Date.now() - state.timerStart) / 1000);
  const mins = Math.floor(elapsed / 60);
  const hrs = Math.floor(mins / 60);
  chrome.action.setBadgeText({ text: hrs > 0 ? `${hrs}h${mins % 60}` : `${mins}m` });
  chrome.action.setBadgeBackgroundColor({ color: '#00D9A6' });
}

// ─── Alarms ───────────────────────────────────────────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'badge-update') updateBadge();
  if (alarm.name === 'break-reminder') checkBreakReminder();
});

// ─── Break Reminders ──────────────────────────────────────────────────
function checkBreakReminder() {
  if (!state.breakReminderEnabled || !state.timerRunning) return;

  const now = Date.now();
  const continuousMins = state.continuousStudyStart
    ? Math.floor((now - state.continuousStudyStart) / 60000)
    : 0;

  if (continuousMins >= state.breakIntervalMins) {
    chrome.notifications.create('break-reminder-' + now, {
      type: 'basic', iconUrl: 'icons/icon128.png',
      title: '🧘 Time for a Break!',
      message: `You've been studying for ${continuousMins} minutes. Stand up, stretch, drink water! Your brain needs a quick recharge.`,
      priority: 2
    });
    state.continuousStudyStart = now; // Reset counter
    state.lastBreakTime = now;
    saveState();
  }
}

// ─── Streak System ────────────────────────────────────────────────────
function updateStreak(dateKey = getTodayKey()) {
  if (state.lastStudyDate === dateKey) return; // Already updated today

  if (state.lastStudyDate) {
    const lastDate = new Date(state.lastStudyDate);
    const todayDate = new Date(dateKey);
    const diffDays = Math.round((todayDate - lastDate) / 86400000);
    if (diffDays === 1) {
      state.streak++;
    } else if (diffDays > 1) {
      state.streak = 1; // Streak broken
    }
  } else {
    state.streak = 1;
  }
  state.lastStudyDate = today;
  saveState();
}

// ─── Stats helper ─────────────────────────────────────────────────────
function recordStudyTime(seconds, dateKey = getTodayKey()) {
  if (seconds <= 0) return;
  chrome.storage.local.get(['studyfocus_stats'], (res) => {
    const stats = res.studyfocus_stats || {};
    stats[dateKey] = (stats[dateKey] || 0) + seconds;
    chrome.storage.local.set({ studyfocus_stats: stats });

    // Update streak
    updateStreak(dateKey);
  });
}

// ─── Message Handler ──────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.action) {

    case 'getState': {
      checkDailyReset();
      const now = Date.now();
      const elapsed = state.timerRunning ? state.timerElapsed + Math.floor((now - state.timerStart) / 1000) : state.timerElapsed;
      sendResponse({ ...state, currentElapsed: elapsed });
      break;
    }

    case 'toggleFocus': {
      if (state.focusMode) {
        state.focusMode = false; state.focusTabId = null; state.focusDomain = null; state.focusUrl = null;
        saveState(); sendResponse({ focusMode: false });
      } else {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            state.focusMode = true; state.focusTabId = tabs[0].id;
            state.focusUrl = tabs[0].url; state.focusDomain = getDomain(tabs[0].url);
            chrome.action.setBadgeBackgroundColor({ color: '#6C63FF' });
            saveState(); sendResponse({ focusMode: true, domain: state.focusDomain });
          } else sendResponse({ error: 'No active tab' });
        });
        return true;
      }
      break;
    }

    case 'toggleTimer': {
      checkDailyReset();
      if (state.timerRunning) {
        const sessionSec = Math.floor((Date.now() - state.timerStart) / 1000);
        state.timerElapsed += sessionSec;
        recordStudyTime(sessionSec);
        state.timerRunning = false; state.timerStart = null; state.autoPaused = false;
        state.continuousStudyStart = null;
        chrome.alarms.clear('badge-update'); chrome.alarms.clear('break-reminder');
        updateBadge();
      } else {
        state.timerStart = Date.now(); state.timerRunning = true; state.autoPaused = false;
        state.continuousStudyStart = Date.now();
        chrome.alarms.create('badge-update', { periodInMinutes: 0.5 });
        if (state.breakReminderEnabled) chrome.alarms.create('break-reminder', { periodInMinutes: 1 });
        updateBadge();
      }
      saveState(); sendResponse({ timerRunning: state.timerRunning, elapsed: state.timerElapsed });
      break;
    }

    case 'resetTimer': {
      checkDailyReset();
      if (state.timerRunning) {
        const sessionSec = Math.floor((Date.now() - state.timerStart) / 1000);
        recordStudyTime(sessionSec); // Fix double counting
      }
      state.timerRunning = false; state.timerStart = null; state.timerElapsed = 0;
      state.autoPaused = false; state.continuousStudyStart = null;
      chrome.alarms.clear('badge-update'); chrome.alarms.clear('break-reminder');
      updateBadge(); saveState();
      sendResponse({ timerRunning: false, elapsed: 0 });
      break;
    }

    // ── Blocked Sites ──────────────────────────────────────────────
    case 'getBlockedSites': {
      sendResponse({ blockedSites: state.blockedSites }); break;
    }

    case 'addBlockedSite': {
      const site = msg.site.replace('www.', '').trim().toLowerCase();
      if (site && !state.blockedSites.includes(site)) {
        state.blockedSites.push(site);
        chrome.storage.local.set({ studyfocus_blockedSites: state.blockedSites }); saveState();
      }
      sendResponse({ blockedSites: state.blockedSites }); break;
    }

    case 'removeBlockedSite': {
      state.blockedSites = state.blockedSites.filter(s => s !== msg.site);
      chrome.storage.local.set({ studyfocus_blockedSites: state.blockedSites }); saveState();
      sendResponse({ blockedSites: state.blockedSites }); break;
    }

    // ── Settings ───────────────────────────────────────────────────
    case 'updateSettings': {
      if (msg.breakReminderEnabled !== undefined) state.breakReminderEnabled = msg.breakReminderEnabled;
      if (msg.breakIntervalMins) state.breakIntervalMins = msg.breakIntervalMins;
      if (msg.autoPauseEnabled !== undefined) state.autoPauseEnabled = msg.autoPauseEnabled;
      saveState(); sendResponse({ success: true });
      break;
    }

    // ── Stats ──────────────────────────────────────────────────────
    case 'getStats': {
      checkDailyReset();
      chrome.storage.local.get(['studyfocus_stats'], (res) => {
        const stats = res.studyfocus_stats || {};
        if (state.timerRunning) {
          const key = getTodayKey();
          stats[key] = (stats[key] || 0) + Math.floor((Date.now() - state.timerStart) / 1000);
        }
        sendResponse({ stats });
      });
      return true;
    }

    default: sendResponse({ error: 'Unknown action' });
  }
});
