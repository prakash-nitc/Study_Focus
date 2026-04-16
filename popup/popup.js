/* ======================================================================
   StudyFocus v2 — Popup Logic
   Tab navigation, all features, real-time updates
   ====================================================================== */

const $ = (id) => document.getElementById(id);

// ─── Messaging ────────────────────────────────────────────────────────
function sendMsg(action, data = {}) {
    return new Promise(resolve => {
        chrome.runtime.sendMessage({ action, ...data }, r => resolve(r || {}));
    });
}

// ─── Helpers ──────────────────────────────────────────────────────────
function fmtTime(s) {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

// ─── State ────────────────────────────────────────────────────────────
let currentState = {};
let loopId = null;

// ─── SVG Gradient for Goal Ring ───────────────────────────────────────
function injectSvgGradient() {
    const svg = document.querySelector('.goal-ring');
    if (!svg) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const grad = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    grad.setAttribute('id', 'goalGradient');
    grad.setAttribute('x1', '0%'); grad.setAttribute('y1', '0%');
    grad.setAttribute('x2', '100%'); grad.setAttribute('y2', '100%');
    const s1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#6C63FF');
    const s2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#00D9A6');
    grad.appendChild(s1); grad.appendChild(s2);
    defs.appendChild(grad);
    svg.insertBefore(defs, svg.firstChild);
    // Now set stroke to use gradient
    $('goalRingFill').setAttribute('stroke', 'url(#goalGradient)');
}

// ─── Tab Navigation ───────────────────────────────────────────────────
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        $(`tab-${tab}`).classList.add('active');

        if (tab === 'settings') { refreshBlockedSites(); refreshSettingsUI(); }
    });
});

// ─── Init ─────────────────────────────────────────────────────────────
async function init() {
    injectSvgGradient();
    await refreshState();
    await refreshGoal();
    await refreshStats();

    loopId = setInterval(refreshState, 1000);
    setInterval(refreshGoal, 10000);
}

// ─── Refresh State (called every second) ──────────────────────────────
async function refreshState() {
    const s = await sendMsg('getState');
    currentState = s;

    // Streak
    $('streakCount').textContent = s.streak || 0;

    // Focus
    $('focusToggle').checked = s.focusMode;
    const fc = $('focusCard');
    if (s.focusMode) {
        fc.classList.add('active');
        $('focusDesc').textContent = 'Locked to study tab';
        $('focusInfo').style.display = 'block';
        $('focusDomain').textContent = s.focusDomain || '—';
    } else {
        fc.classList.remove('active');
        $('focusDesc').textContent = 'Lock to current tab';
        $('focusInfo').style.display = 'none';
    }

    // Study Timer
    const el = s.currentElapsed || 0;
    $('studyTimerDisplay').textContent = fmtTime(el);
    const tc = $('studyTimerCard');
    const ap = $('autoPauseIndicator');
    if (s.autoPaused) {
        ap.style.display = 'block';
        $('timerToggleBtn').textContent = 'Resume';
        $('timerToggleBtn').classList.remove('running');
        tc.classList.remove('running');
    } else if (s.timerRunning) {
        ap.style.display = 'none';
        $('timerToggleBtn').textContent = 'Pause';
        $('timerToggleBtn').classList.add('running');
        tc.classList.add('running');
    } else {
        ap.style.display = 'none';
        $('timerToggleBtn').textContent = el > 0 ? 'Resume' : 'Start';
        $('timerToggleBtn').classList.remove('running');
        tc.classList.remove('running');
    }
}

// ─── Daily Goal ───────────────────────────────────────────────────────
async function refreshGoal() {
    const g = await sendMsg('getDailyProgress');
    if (!g) return;
    const pct = g.percent || 0;
    $('goalPercent').textContent = `${pct}%`;

    const todayMins = Math.floor((g.todaySeconds || 0) / 60);
    $('goalDetail').textContent = `${todayMins}m / ${g.dailyGoalMins}m`;
    $('goalInput').value = g.dailyGoalMins;

    // Animate ring
    const circumference = 326.73;
    const offset = circumference - (pct / 100) * circumference;
    $('goalRingFill').setAttribute('stroke-dashoffset', offset);
}

// ─── Stats ────────────────────────────────────────────────────────────
async function refreshStats() {
    const res = await sendMsg('getStats');
    const stats = res.stats || {};
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date();
    const days = [];

    for (let i = 6; i >= 0; i--) {
        const d = new Date(today); d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        days.push({ key, label: dayNames[d.getDay()], seconds: stats[key] || 0, isToday: i === 0 });
    }

    const max = Math.max(...days.map(d => d.seconds), 60);
    let weekTotal = 0;
    const chart = $('statsChart');
    chart.innerHTML = '';

    days.forEach(day => {
        weekTotal += day.seconds;
        const h = Math.max(4, (day.seconds / max) * 100);
        const m = Math.floor(day.seconds / 60);
        const wrap = document.createElement('div');
        wrap.className = 'stat-bar-wrap';
        wrap.innerHTML = `
      <div class="stat-bar-val">${m > 0 ? m + 'm' : ''}</div>
      <div class="stat-bar ${day.isToday ? 'today' : ''}" style="height:${h}%"></div>
      <div class="stat-bar-lbl">${day.label}</div>`;
        chart.appendChild(wrap);
    });

    const todaySec = days[days.length - 1].seconds;
    $('todayTotal').textContent = Math.floor(todaySec / 60) + 'm';
    const wh = Math.floor(weekTotal / 3600), wm = Math.floor((weekTotal % 3600) / 60);
    $('weekTotal').textContent = wh > 0 ? `${wh}h ${wm}m` : `${wm}m`;
}

// ─── Blocked Sites ────────────────────────────────────────────────────
async function refreshBlockedSites() {
    const res = await sendMsg('getBlockedSites');
    const sites = res.blockedSites || [];
    const container = $('blockedList');
    container.innerHTML = '';

    sites.forEach(site => {
        const tag = document.createElement('div');
        tag.className = 'blocked-tag';
        tag.innerHTML = `<span>${site}</span><button data-site="${site}">×</button>`;
        container.appendChild(tag);
    });

    container.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', async () => {
            await sendMsg('removeBlockedSite', { site: btn.dataset.site });
            refreshBlockedSites();
        });
    });
}

// ─── Settings UI Sync ─────────────────────────────────────────────────
async function refreshSettingsUI() {
    const s = await sendMsg('getState');
    $('breakToggle').checked = s.breakReminderEnabled !== false;
    $('breakInterval').value = s.breakIntervalMins || 45;
    $('autoPauseToggle').checked = s.autoPauseEnabled !== false;
}

// ─── Utility ──────────────────────────────────────────────────────────
function escHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

// ─── Event Listeners ──────────────────────────────────────────────────

// Focus
$('focusToggle').addEventListener('change', async () => {
    await sendMsg('toggleFocus');
    refreshState();
});

// Timer
$('timerToggleBtn').addEventListener('click', async () => {
    await sendMsg('toggleTimer');
    refreshState();
    setTimeout(() => { refreshGoal(); refreshStats(); }, 500);
});
$('timerResetBtn').addEventListener('click', async () => {
    await sendMsg('resetTimer');
    refreshState();
    setTimeout(() => { refreshGoal(); refreshStats(); }, 500);
});

// Daily Goal
$('goalSetBtn').addEventListener('click', async () => {
    const mins = parseInt($('goalInput').value) || 120;
    await sendMsg('setDailyGoal', { minutes: mins });
    refreshGoal();
});

// Blocked sites
$('addBlockedBtn').addEventListener('click', async () => {
    const site = $('blockedInput').value.trim();
    if (site) { await sendMsg('addBlockedSite', { site }); $('blockedInput').value = ''; refreshBlockedSites(); }
});
$('blockedInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('addBlockedBtn').click(); });

// Analytics page
$('openAnalyticsBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('analytics/analytics.html') });
});

// Save settings
$('saveSettingsBtn').addEventListener('click', async () => {
    await sendMsg('updateSettings', {
        breakReminderEnabled: $('breakToggle').checked,
        breakIntervalMins: parseInt($('breakInterval').value) || 45,
        autoPauseEnabled: $('autoPauseToggle').checked,
    });
    // Visual feedback
    const btn = $('saveSettingsBtn');
    btn.textContent = '✅ Saved!';
    setTimeout(() => { btn.textContent = '💾 Save Settings'; }, 1500);
});

// ─── Cleanup ──────────────────────────────────────────────────────────
window.addEventListener('unload', () => { if (loopId) clearInterval(loopId); });

// ─── Start ────────────────────────────────────────────────────────────
init();
