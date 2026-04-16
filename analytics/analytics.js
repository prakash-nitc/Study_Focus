/* ======================================================================
   StudyFocus — Analytics Dashboard Logic
   Loads stats, renders charts, heatmap, scores, achievements
   ====================================================================== */

function sendMsg(action, data = {}) {
    return new Promise(resolve => {
        chrome.runtime.sendMessage({ action, ...data }, r => resolve(r || {}));
    });
}

const $ = (id) => document.getElementById(id);

async function init() {
    const [statsRes, stateRes] = await Promise.all([
        sendMsg('getStats'),
        sendMsg('getState')
    ]);
    const stats = statsRes.stats || {};
    const state = stateRes;

    renderOverview(stats, state);
    render30DayChart(stats);
    renderHeatmap(stats);
    renderScore(stats, state);
    renderTopDays(stats);
    renderAchievements(state);
}

function renderOverview(stats, state) {
    const entries = Object.entries(stats);
    const totalSeconds = Object.values(stats).reduce((a, b) => a + b, 0);
    const totalHrs = Math.floor(totalSeconds / 3600);
    const totalMins = Math.floor((totalSeconds % 3600) / 60);
    $('totalHours').textContent = totalHrs > 0 ? `${totalHrs}h ${totalMins}m` : `${totalMins}m`;

    const activeDays = entries.filter(([, v]) => v > 0).length;
    $('totalDays').textContent = activeDays;

    const avgSec = activeDays > 0 ? totalSeconds / activeDays : 0;
    const avgMins = Math.floor(avgSec / 60);
    $('avgDaily').textContent = avgMins > 60 ? `${Math.floor(avgMins / 60)}h ${avgMins % 60}m` : `${avgMins}m`;

    $('longestStreak').textContent = state.streak || 0;
}

function render30DayChart(stats) {
    const chart = $('chart30');
    chart.innerHTML = '';
    const today = new Date();
    const days = [];

    for (let i = 29; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        days.push({ key, day: d.getDate(), seconds: stats[key] || 0, isToday: i === 0 });
    }

    const max = Math.max(...days.map(d => d.seconds), 60);

    days.forEach(day => {
        const h = Math.max(3, (day.seconds / max) * 100);
        const m = Math.floor(day.seconds / 60);
        const wrap = document.createElement('div');
        wrap.className = 'chart-bar-wrap';
        wrap.title = `${day.key}: ${m}m`;
        wrap.innerHTML = `
      <div class="chart-bar-val">${m > 0 ? m + 'm' : ''}</div>
      <div class="chart-bar ${day.isToday ? 'today' : ''}" style="height:${h}%"></div>
      <div class="chart-bar-lbl">${day.day}</div>`;
        chart.appendChild(wrap);
    });
}

function renderHeatmap(stats) {
    const heatmap = $('heatmap');
    heatmap.innerHTML = '';
    const today = new Date();

    // 91 days / 7 rows = 13 columns
    for (let i = 90; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const sec = stats[key] || 0;
        const mins = Math.floor(sec / 60);

        let bg;
        if (mins === 0) bg = 'rgba(255,255,255,0.03)';
        else if (mins < 30) bg = 'rgba(108,99,255,0.15)';
        else if (mins < 60) bg = 'rgba(108,99,255,0.3)';
        else if (mins < 120) bg = 'rgba(108,99,255,0.5)';
        else if (mins < 180) bg = 'rgba(108,99,255,0.7)';
        else bg = '#6C63FF';

        const cell = document.createElement('div');
        cell.className = 'heatmap-cell';
        cell.style.background = bg;
        cell.title = `${key}: ${mins}m`;
        if (mins > 120) cell.style.boxShadow = '0 0 6px rgba(108,99,255,0.3)';
        heatmap.appendChild(cell);
    }
}

function renderScore(stats, state) {
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const todaySec = stats[key] || 0;
    const goalSec = (state.dailyGoalMins || 120) * 60;

    // Score factors
    const goalPct = Math.min(100, (todaySec / goalSec) * 100);
    const streakBonus = Math.min(20, (state.streak || 0) * 2);
    const consistencyBonus = Object.values(stats).filter(v => v > 0).length > 7 ? 10 : 0;
    let score = Math.min(100, Math.round(goalPct * 0.7 + streakBonus + consistencyBonus));

    $('scoreVal').textContent = score;
    const circumference = 376.99;
    const offset = circumference - (score / 100) * circumference;
    $('scoreFill').setAttribute('stroke-dashoffset', offset);

    const descs = [
        [90, '🌟 Outstanding! You\'re a study machine!'],
        [70, '💪 Great progress! Keep pushing!'],
        [50, '👍 Good effort! Room to grow.'],
        [25, '🌱 Getting started! Build the habit.'],
        [0, '📚 Start studying to see your score!']
    ];
    $('scoreDesc').textContent = (descs.find(([min]) => score >= min) || descs[descs.length - 1])[1];
}

function renderTopDays(stats) {
    const list = $('topDays');
    list.innerHTML = '';
    const entries = Object.entries(stats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];

    if (entries.length === 0) {
        list.innerHTML = '<li style="color:#7070A0;font-size:12px;padding:12px 0;">No study data yet. Start studying!</li>';
        return;
    }

    entries.forEach(([date, sec], i) => {
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const li = document.createElement('li');
        li.className = 'top-day';
        li.innerHTML = `
      <span class="top-rank">${medals[i]}</span>
      <span class="top-date">${date}</span>
      <span class="top-time">${hrs > 0 ? hrs + 'h ' : ''}${mins}m</span>`;
        list.appendChild(li);
    });
}

function renderAchievements(state) {
    const grid = $('achGrid');
    grid.innerHTML = '';
    const defs = state.achievementDefs || [];
    const unlocked = state.achievements || [];

    defs.forEach(a => {
        const isUnlocked = unlocked.includes(a.id);
        const div = document.createElement('div');
        div.className = `ach-item ${isUnlocked ? 'unlocked' : 'locked'}`;
        div.innerHTML = `
      <span class="ach-icon">${a.icon}</span>
      <span class="ach-name">${a.name}</span>
      <span class="ach-desc">${a.desc}</span>`;
        grid.appendChild(div);
    });
}

init();
