// STUDYTRACK — integrated browser version
// Existing "sessions" localStorage data is preserved.

const STORAGE_KEYS = {
  sessions: "sessions",
  goal: "studyTrackDailyGoal",
  sleep: "studyTrackSleepRecords",
  schedule: "studyTrackSchedule"
};

let startTime = null;
let timerInterval = null;
let sessions = loadArray(STORAGE_KEYS.sessions);
let sleepRecords = loadArray(STORAGE_KEYS.sleep);
let scheduleItems = loadArray(STORAGE_KEYS.schedule);
let dailyGoal = Number(localStorage.getItem(STORAGE_KEYS.goal)) || 120;

const $ = (id) => document.getElementById(id);

const timer = $("timer");
const subject = $("subject");
const startBtn = $("startBtn");
const stopBtn = $("stopBtn");
const studyTime = $("studyTime");
const codingTime = $("codingTime");
const sessionCount = $("sessionCount");
const sessionList = $("sessionList");

function loadArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.warn("Could not read saved data for", key, error);
    return [];
  }
}

function saveArray(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDuration(milliseconds) {
  const safeMs = Math.max(0, Number(milliseconds) || 0);
  const totalMinutes = Math.floor(safeMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatClock(milliseconds) {
  const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map(n => String(n).padStart(2, "0")).join(":");
}

function getSessionsForDate(date) {
  return sessions.filter(session => session.date === date);
}

function getTodaySessions() {
  return getSessionsForDate(getLocalDate());
}

function getTotalTime(sessionList) {
  return sessionList.reduce((sum, session) => sum + (Number(session.duration) || 0), 0);
}

function getWeekDates(referenceDate = new Date()) {
  const sunday = new Date(referenceDate);
  sunday.setHours(12, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(sunday);
    day.setDate(sunday.getDate() + index);
    return getLocalDate(day);
  });
}

function getWeekSessions() {
  return getWeekDates().map(date => ({ date, sessions: getSessionsForDate(date) }));
}

function getMonthSessions() {
  const now = new Date();
  return sessions.filter(session => {
    if (!session.date) return false;
    const date = new Date(`${session.date}T12:00:00`);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
}

function updateTimerDisplay() {
  if (startTime !== null) timer.textContent = formatClock(Date.now() - startTime);
}

function startTimer() {
  if (startTime !== null) return;
  if (!subject.value) {
    showNotice("Please select a subject first.");
    subject.focus();
    return;
  }

  startTime = Date.now();
  startBtn.disabled = true;
  stopBtn.disabled = false;
  subject.disabled = true;
  $("timerStatus").textContent = "In progress";
  $("timerStatus").classList.add("running");
  $("timerMessage").textContent = `Recording your ${subject.value} session.`;
  updateTimerDisplay();
  timerInterval = setInterval(updateTimerDisplay, 250);
}

function stopTimer() {
  if (startTime === null) return;

  clearInterval(timerInterval);
  const duration = Date.now() - startTime;
  const session = {
    id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    subject: subject.value,
    duration,
    date: getLocalDate(),
    createdAt: new Date().toISOString()
  };

  sessions.push(session);
  saveArray(STORAGE_KEYS.sessions, sessions);

  startTime = null;
  timerInterval = null;
  timer.textContent = "00:00:00";
  startBtn.disabled = false;
  stopBtn.disabled = true;
  subject.disabled = false;
  $("timerStatus").textContent = "Saved";
  $("timerStatus").classList.remove("running");
  $("timerMessage").textContent = "Session saved. Great work!";
  renderDashboard();
  showNotice("Your study session was saved.");
}

function showNotice(message) {
  const notice = $("appNotice");
  notice.textContent = message;
  window.setTimeout(() => {
    if (notice.textContent === message) notice.textContent = "";
  }, 3500);
}

function updateStats() {
  const todaySessions = getTodaySessions();
  const total = getTotalTime(todaySessions);
  const coding = todaySessions.filter(s => s.subject === "JavaScript");
  studyTime.textContent = formatDuration(total);
  codingTime.textContent = formatDuration(getTotalTime(coding));
  sessionCount.textContent = String(todaySessions.length);
  $("monthTotal").textContent = formatDuration(getTotalTime(getMonthSessions()));
  $("weekTotal").textContent = formatDuration(getTotalTime(getWeekSessions().flatMap(day => day.sessions)));
  $("currentStreak").textContent = `${calculateCurrentStreak()} days`;
}

function updateSessionList() {
  sessionList.innerHTML = "";
  const todays = getTodaySessions().slice().sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  if (todays.length === 0) {
    sessionList.innerHTML = '<p class="empty-state">No sessions recorded yet today.</p>';
    return;
  }

  todays.forEach(session => {
    const item = document.createElement("article");
    item.className = "session-item";
    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = session.subject || "Unspecified subject";
    const sub = document.createElement("div");
    sub.className = "session-sub";
    sub.textContent = `${formatDuration(session.duration)} · ${session.date || "Date unavailable"}`;
    info.append(title, sub);
    item.append(info);
    sessionList.append(item);
  });
}

function renderWeeklyChart() {
  const chart = $("weeklyChart");
  chart.innerHTML = "";
  const days = getWeekSessions();
  const values = days.map(day => getTotalTime(day.sessions));
  const max = Math.max(...values, 1);

  days.forEach((day, index) => {
    const column = document.createElement("div");
    column.className = "bar-column";
    const value = document.createElement("span");
    value.className = "bar-value";
    value.textContent = values[index] ? formatDuration(values[index]) : "—";
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.height = `${(values[index] / max) * 100}%`;
    track.append(fill);
    const label = document.createElement("span");
    label.className = "bar-day";
    label.textContent = new Date(`${day.date}T12:00:00`).toLocaleDateString("en", { weekday: "short" });
    column.append(value, track, label);
    chart.append(column);
  });
}

function renderSubjectBreakdown() {
  const container = $("subjectBreakdown");
  container.innerHTML = "";
  const totals = {};
  getTodaySessions().forEach(session => {
    const name = session.subject || "Other";
    totals[name] = (totals[name] || 0) + (Number(session.duration) || 0);
  });
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    container.innerHTML = '<p class="empty-state">Your subject breakdown will appear after you record a session.</p>';
    return;
  }
  const max = entries[0][1] || 1;
  entries.forEach(([name, duration]) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";
    const label = document.createElement("span");
    label.textContent = name;
    const track = document.createElement("div");
    track.className = "mini-track";
    const fill = document.createElement("div");
    fill.className = "mini-fill";
    fill.style.width = `${(duration / max) * 100}%`;
    track.append(fill);
    const time = document.createElement("span");
    time.className = "breakdown-time";
    time.textContent = formatDuration(duration);
    row.append(label, track, time);
    container.append(row);
  });
}

function calculateCurrentStreak() {
  const activeDates = new Set(sessions.filter(s => s.date && Number(s.duration) > 0).map(s => s.date));
  let cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  // A streak may include today or continue from yesterday if today has not been logged yet.
  if (!activeDates.has(getLocalDate(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (activeDates.has(getLocalDate(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function renderHeatmap() {
  const container = $("heatmap");
  container.innerHTML = "";
  const end = new Date();
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setDate(end.getDate() - 111);
  // Align to Sunday to create a tidy 16-week grid.
  start.setDate(start.getDate() - start.getDay());

  const totals = {};
  sessions.forEach(session => {
    if (session.date) totals[session.date] = (totals[session.date] || 0) + (Number(session.duration) || 0);
  });

  for (let i = 0; i < 112; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const key = getLocalDate(date);
    const minutes = Math.floor((totals[key] || 0) / 60000);
    let level = 0;
    if (minutes >= 30) level = 1;
    if (minutes >= 60) level = 2;
    if (minutes >= 120) level = 3;
    if (minutes >= 240) level = 4;
    const cell = document.createElement("div");
    cell.className = `heat-cell level-${level}`;
    cell.title = `${key}: ${minutes} study minutes`;
    cell.setAttribute("aria-label", cell.title);
    container.append(cell);
  }
}

function updateGoal() {
  $("dailyGoal").value = dailyGoal;
  const minutesDone = Math.floor(getTotalTime(getTodaySessions()) / 60000);
  const percent = Math.min((minutesDone / dailyGoal) * 100, 100);
  $("dailyProgress").style.width = `${percent}%`;
  $("goalMessage").textContent = `${minutesDone} of ${dailyGoal} minutes completed today (${Math.round(percent)}%).`;
}

function renderBestDay() {
  const totals = {};
  sessions.forEach(session => {
    if (session.date) totals[session.date] = (totals[session.date] || 0) + (Number(session.duration) || 0);
  });
  const best = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];
  $("bestDay").textContent = best
    ? `Your highest recorded study day: ${best[0]} (${formatDuration(best[1])}).`
    : "Your most productive day will appear after you record sessions.";
}

function renderSleep() {
  const container = $("sleepSummary");
  container.innerHTML = "";
  const latest = sleepRecords.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  if (!latest.length) {
    container.innerHTML = '<p class="empty-state">No sleep records yet.</p>';
    return;
  }
  latest.forEach(record => {
    const row = document.createElement("div");
    row.className = "record-item";
    const text = document.createElement("span");
    text.textContent = `${record.date} · ${record.hours}h ${record.minutes}m`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      sleepRecords = sleepRecords.filter(item => item.id !== record.id);
      saveArray(STORAGE_KEYS.sleep, sleepRecords);
      renderSleep();
    });
    row.append(text, remove);
    container.append(row);
  });
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function renderSchedule() {
  const container = $("scheduleList");
  container.innerHTML = "";
  const todays = scheduleItems.filter(item => item.date === getLocalDate()).sort((a, b) => a.start.localeCompare(b.start));
  if (!todays.length) {
    container.innerHTML = '<p class="empty-state">No activities planned for today.</p>';
    return;
  }
  todays.forEach(item => {
    const row = document.createElement("div");
    row.className = "record-item";
    const text = document.createElement("span");
    text.textContent = `${item.start}–${item.end} · ${item.title}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      scheduleItems = scheduleItems.filter(entry => entry.id !== item.id);
      saveArray(STORAGE_KEYS.schedule, scheduleItems);
      renderSchedule();
    });
    row.append(text, remove);
    container.append(row);
  });
}

function renderDashboard() {
  updateStats();
  updateSessionList();
  renderWeeklyChart();
  renderSubjectBreakdown();
  renderHeatmap();
  updateGoal();
  renderBestDay();
  renderSleep();
  renderSchedule();
}

function exportSessionsCSV() {
  const rows = [["Date", "Subject", "Duration milliseconds", "Duration minutes"]];
  sessions.forEach(session => rows.push([
    session.date || "",
    session.subject || "",
    String(session.duration || 0),
    String(Math.round((Number(session.duration) || 0) / 60000))
  ]));
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
  downloadFile("studytrack-sessions.csv", csv, "text/csv");
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadBackup() {
  const backup = {
    app: "StudyTrack",
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions,
    dailyGoal,
    sleepRecords,
    scheduleItems
  };
  downloadFile("studytrack-backup.json", JSON.stringify(backup, null, 2), "application/json");
}

function restoreBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      if (!backup || !Array.isArray(backup.sessions)) throw new Error("This file is not a valid StudyTrack backup.");
      if (!confirm("Restoring will replace the StudyTrack records currently saved in this browser. Continue?")) return;
      sessions = backup.sessions;
      sleepRecords = Array.isArray(backup.sleepRecords) ? backup.sleepRecords : [];
      scheduleItems = Array.isArray(backup.scheduleItems) ? backup.scheduleItems : [];
      dailyGoal = Number(backup.dailyGoal) > 0 ? Number(backup.dailyGoal) : 120;
      saveArray(STORAGE_KEYS.sessions, sessions);
      saveArray(STORAGE_KEYS.sleep, sleepRecords);
      saveArray(STORAGE_KEYS.schedule, scheduleItems);
      localStorage.setItem(STORAGE_KEYS.goal, String(dailyGoal));
      renderDashboard();
      showNotice("Backup restored successfully.");
    } catch (error) {
      showNotice(error.message || "Could not restore that backup.");
    }
  };
  reader.readAsText(file);
}

// Event listeners
startBtn.addEventListener("click", startTimer);
stopBtn.addEventListener("click", stopTimer);

$("saveGoalBtn").addEventListener("click", () => {
  const value = Number($("dailyGoal").value);
  if (!Number.isInteger(value) || value < 1 || value > 1440) {
    showNotice("Enter a daily goal between 1 and 1440 minutes.");
    return;
  }
  dailyGoal = value;
  localStorage.setItem(STORAGE_KEYS.goal, String(dailyGoal));
  updateGoal();
  showNotice("Daily goal saved.");
});

$("sleepForm").addEventListener("submit", event => {
  event.preventDefault();
  const date = $("sleepDate").value;
  const start = $("sleepStart").value;
  const end = $("sleepEnd").value;
  if (!date || !start || !end || start === end) {
    showNotice("Enter a valid sleep date, bedtime and wake-up time.");
    return;
  }
  let duration = timeToMinutes(end) - timeToMinutes(start);
  if (duration < 0) duration += 24 * 60;
  sleepRecords.push({
    id: `${Date.now()}-${Math.random()}`,
    date,
    hours: Math.floor(duration / 60),
    minutes: duration % 60
  });
  saveArray(STORAGE_KEYS.sleep, sleepRecords);
  $("sleepForm").reset();
  $("sleepDate").value = getLocalDate();
  renderSleep();
  showNotice("Sleep record saved.");
});

$("scheduleForm").addEventListener("submit", event => {
  event.preventDefault();
  const title = $("taskTitle").value.trim();
  const start = $("taskStart").value;
  const end = $("taskEnd").value;
  if (!title || !start || !end || timeToMinutes(end) <= timeToMinutes(start)) {
    showNotice("Enter an activity and an end time later than its start time.");
    return;
  }
  scheduleItems.push({
    id: `${Date.now()}-${Math.random()}`,
    date: getLocalDate(),
    title,
    start,
    end
  });
  saveArray(STORAGE_KEYS.schedule, scheduleItems);
  $("scheduleForm").reset();
  renderSchedule();
  showNotice("Activity added to today's schedule.");
});

$("exportBtn").addEventListener("click", exportSessionsCSV);
$("backupBtn").addEventListener("click", downloadBackup);
$("importFile").addEventListener("change", event => {
  const file = event.target.files[0];
  if (file) restoreBackup(file);
  event.target.value = "";
});

// Initial setup
$("todayLabel").textContent = new Date().toLocaleDateString("en", {
  weekday: "long", month: "short", day: "numeric", year: "numeric"
});
$("sleepDate").value = getLocalDate();
stopBtn.disabled = true;
renderDashboard();
