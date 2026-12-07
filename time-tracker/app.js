const STORAGE_KEY = 'time-tracker.entries.v1';
const ACTIVE_KEY = 'time-tracker.active.v1';

const elements = {
  form: document.querySelector('#timer-form'), activity: document.querySelector('#activity'),
  clock: document.querySelector('#clock'), buttonLabel: document.querySelector('#button-label'),
  buttonIcon: document.querySelector('#button-icon'), startButton: document.querySelector('.start-button'),
  status: document.querySelector('#running-status'), message: document.querySelector('#form-message'),
  list: document.querySelector('#activity-list'), empty: document.querySelector('#empty-state'),
  total: document.querySelector('#daily-total'), clear: document.querySelector('#clear-button')
};

let entries = readJson(STORAGE_KEY, []);
let active = readJson(ACTIVE_KEY, null);

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function formatClock(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((value) => String(value).padStart(2, '0')).join(':');
}
function formatDuration(milliseconds) {
  const minutes = Math.floor(milliseconds / 60000);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}
function isToday(timestamp) { return new Date(timestamp).toDateString() === new Date().toDateString(); }
function escapeHtml(value) { const node = document.createElement('span'); node.textContent = value; return node.innerHTML; }

function render() {
  const todaysEntries = entries.filter((entry) => isToday(entry.startedAt)).sort((a, b) => b.startedAt - a.startedAt);
  elements.empty.hidden = todaysEntries.length > 0;
  elements.list.innerHTML = todaysEntries.map((entry) => `
    <li class="activity-item">
      <div><div class="activity-name">${escapeHtml(entry.activity)}</div><div class="activity-time">${new Date(entry.startedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})} – ${new Date(entry.endedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}</div></div>
      <span class="activity-duration">${formatDuration(entry.endedAt - entry.startedAt)}</span>
      <button class="delete-entry" data-id="${entry.id}" aria-label="Delete ${escapeHtml(entry.activity)}">×</button>
    </li>`).join('');
  const completed = todaysEntries.reduce((sum, entry) => sum + entry.endedAt - entry.startedAt, 0);
  const current = active && isToday(active.startedAt) ? Date.now() - active.startedAt : 0;
  elements.total.textContent = `${formatDuration(completed + current)} tracked`;
  elements.activity.disabled = Boolean(active);
  elements.activity.value = active?.activity || elements.activity.value;
  elements.buttonLabel.textContent = active ? 'Stop timer' : 'Start timer';
  elements.buttonIcon.textContent = active ? '■' : '▶';
  elements.startButton.classList.toggle('running', Boolean(active));
  elements.status.innerHTML = `<span></span> ${active ? 'Timer is running' : 'Ready when you are'}`;
  updateClock();
}
function updateClock() { elements.clock.textContent = active ? formatClock(Date.now() - active.startedAt) : '00:00:00'; }

elements.form.addEventListener('submit', (event) => {
  event.preventDefault(); elements.message.textContent = '';
  if (active) {
    entries.push({ ...active, endedAt: Date.now() }); localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    active = null; localStorage.removeItem(ACTIVE_KEY); elements.activity.value = '';
  } else {
    const activity = elements.activity.value.trim();
    if (!activity) { elements.message.textContent = 'Add an activity before starting the timer.'; elements.activity.focus(); return; }
    active = { id: crypto.randomUUID(), activity, startedAt: Date.now() };
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
  }
  render();
});
elements.list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-id]'); if (!button) return;
  entries = entries.filter((entry) => entry.id !== button.dataset.id); localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); render();
});
elements.clear.addEventListener('click', () => {
  if (entries.length && window.confirm('Clear all completed time entries?')) { entries = []; localStorage.removeItem(STORAGE_KEY); render(); }
});

render();
setInterval(() => { updateClock(); if (active) elements.total.textContent = `${formatDuration(entries.filter((e) => isToday(e.startedAt)).reduce((sum, e) => sum + e.endedAt - e.startedAt, Date.now() - active.startedAt))} tracked`; }, 1000);
