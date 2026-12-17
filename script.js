// ===================================
// FE TIME REPORT — Personal Tracker
// ===================================

const DEFAULT_PROJECTS = [
  "General",
  "Meetings",
  "Admin",
  "Training",
  "Project A",
  "Project B"
];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const today = () => new Date().toISOString().slice(0, 10);

const $ = (id) => document.getElementById(id);

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function getDayName(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "";
  return DAY_NAMES[d.getDay()];
}

function formatLongDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

// ---- Theme (Dark Mode) ----
function applyTheme(mode) {
  const isDark = mode === "dark";
  document.body.classList.toggle("dark", isDark);
  const btn = $("darkModeBtn");
  btn.textContent = isDark ? "☀️ Light mode" : "🌙 Dark mode";
  btn.setAttribute("aria-pressed", String(isDark));
}

function initTheme() {
  const saved = localStorage.getItem("fe_theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));
}

$("darkModeBtn").addEventListener("click", () => {
  const next = document.body.classList.contains("dark") ? "light" : "dark";
  localStorage.setItem("fe_theme", next);
  applyTheme(next);
});

// ---- Data ----
let projects = loadJSON("fe_personal_projects", DEFAULT_PROJECTS);
if (!Array.isArray(projects) || projects.length === 0) projects = [...DEFAULT_PROJECTS];

let data = loadJSON("fe_personal_time_rows", null);
if (!Array.isArray(data)) {
  data = [
    { id: uid(), date: today(), hours: 2, project: "General", comment: "Sample entry — click to edit or delete", status: "Completed" },
    { id: uid(), date: today(), hours: 1.5, project: "Meetings", comment: "Team meeting / coordination", status: "In Progress" }
  ];
}

// Normalize older/missing fields
data = data.map((r) => ({
  id: r.id || uid(),
  date: r.date || today(),
  hours: Number(r.hours) || 0,
  project: r.project || projects[0] || "General",
  comment: r.comment || "",
  status: r.status === "Completed" ? "Completed" : "In Progress"
}));

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function persist(message = "Saved just now ✓") {
  localStorage.setItem("fe_personal_time_rows", JSON.stringify(data));
  localStorage.setItem("fe_personal_projects", JSON.stringify(projects));
  $("saveStatus").textContent = message;
}

function options(items, current) {
  const all = [...new Set([...items, current].filter(Boolean))];
  return all
    .map((v) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(v)}</option>`)
    .join("");
}

function refreshProjectFilter() {
  const current = $("projectFilter").value;
  $("projectFilter").innerHTML =
    '<option value="">All projects</option>' + options(projects, current);
  if (current && !projects.includes(current)) {
    const opt = document.createElement("option");
    opt.value = current;
    opt.textContent = current;
    opt.selected = true;
    $("projectFilter").appendChild(opt);
  }
}

function filtered() {
  const from = $("fromDate").value;
  const to = $("toDate").value;
  const pr = $("projectFilter").value;
  const status = $("statusFilter").value;
  const q = $("search").value.toLowerCase().trim();

  return data
    .map((r, i) => ({ ...r, _i: i }))
    .filter((r) => {
      if (from && r.date < from) return false;
      if (to && r.date > to) return false;
      if (pr && r.project !== pr) return false;
      if (status && r.status !== status) return false;
      if (q) {
        const hay = (r.comment + " " + r.project + " " + r.status + " " + getDayName(r.date)).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
}

// Week key (Monday-based) e.g. "2026-W51"
function weekKey(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getDay(); // 0 Sun - 6 Sat
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  return monday.toISOString().slice(0, 10);
}

function getTodayTotal() {
  const t = today();
  return data.reduce((s, r) => {
    if (r.date === t) return s + (Number(r.hours) || 0);
    return s;
  }, 0);
}

function statusClass(status) {
  return status === "Completed" ? "completed" : "in-progress";
}

// Measure how wide the notes text needs to be (based on content length)
const measureCanvas = document.createElement("canvas");
const measureCtx = measureCanvas.getContext("2d");

function noteWidth(text) {
  const value = String(text ?? "");
  if (!value) return 260;
  if (measureCtx) {
    const input = document.querySelector(".note-cell");
    const style = input ? getComputedStyle(input) : null;
    const font = style ? `${style.fontWeight} ${style.fontSize} ${style.fontFamily}` : "14px Arial";
    measureCtx.font = font;
    const textWidth = measureCtx.measureText(value).width;
    const padding = 28; // left/right padding + border
    return Math.ceil(Math.min(Math.max(textWidth + padding, 260), 1200));
  }
  // fallback if canvas unavailable
  return Math.min(Math.max(value.length * 8 + 28, 260), 1200);
}

function render() {
  // Show today's day (e.g. Thursday) prominently
  $("todayDisplay").textContent = "Today: " + formatLongDate(today());

  refreshProjectFilter();
  const list = filtered();

  if (list.length === 0) {
    $("rows").innerHTML = `
      <tr class="empty-row">
        <td colspan="7">No entries found. Click <strong>“＋ Add entry”</strong> to start tracking your time.</td>
      </tr>`;
  } else {
    $("rows").innerHTML = list
      .map((r) => {
        const dayName = getDayName(r.date);
        return `
      <tr data-index="${r._i}">
        <td>
          <input type="date" value="${esc(r.date)}" data-field="date">
        </td>
        <td class="day-cell">${esc(dayName)}</td>
        <td class="hours">
          <input type="number" min="0" max="24" step="0.25" value="${esc(r.hours)}" data-field="hours" placeholder="0">
        </td>
        <td>
          <select class="project-select" data-field="project">
            ${options(projects, r.project)}
          </select>
        </td>
        <td class="note">
          <input type="text" class="note-cell" value="${esc(r.comment)}" data-field="comment" placeholder="What did you work on?" title="${esc(r.comment)}" style="width:${noteWidth(r.comment)}px">
        </td>
        <td>
          <select class="status-select ${statusClass(r.status)}" data-field="status">
            <option value="In Progress" ${r.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Completed" ${r.status === "Completed" ? "selected" : ""}>Completed</option>
          </select>
        </td>
        <td class="row-actions">
          <button class="drag-handle" data-drag-handle="${r._i}" title="Hold and drag to move row">☰</button>
          <button class="danger" data-delete="${r._i}" title="Delete entry">✕</button>
        </td>
      </tr>`;
      })
      .join("");
  }

  const total = list.reduce((s, r) => s + (Number(r.hours) || 0), 0);
  const uniqueDays = new Set(list.map((r) => r.date).filter(Boolean)).size;
  const uniqueMonths = new Set(
    list.map((r) => (r.date || "").slice(0, 7)).filter((v) => /^\d{4}-\d{2}$/.test(v))
  ).size;
  const uniqueWeeks = new Set(list.map((r) => weekKey(r.date)).filter(Boolean)).size;

  const dayTotal = getTodayTotal();

  const fmt = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

  $("totalDays").textContent = uniqueDays;
  $("totalMonths").textContent = uniqueMonths;
  $("totalHours").textContent = fmt(total);
  $("dayHours").textContent = fmt(dayTotal);
  $("footerTotal").textContent = fmt(total);
  $("footerDays").textContent = uniqueDays;
  $("footerWeeks").textContent = uniqueWeeks;

  const rangeNote = [];
  if ($("fromDate").value) rangeNote.push(`From ${$("fromDate").value}`);
  if ($("toDate").value) rangeNote.push(`to ${$("toDate").value}`);
  if ($("statusFilter").value) rangeNote.push(`Status: ${$("statusFilter").value}`);
  $("footerNote").textContent = rangeNote.length
    ? `Showing: ${rangeNote.join(" • ")}`
    : "Showing all entries";
}

// ---- Edit handlers ----
// Live-resize the notes field as the user types so it always fits the content
$("rows").addEventListener("input", (e) => {
  const el = e.target;
  if (el && el.matches && el.matches(".note-cell")) {
    el.style.width = noteWidth(el.value) + "px";
  }
});

$("rows").addEventListener("change", (e) => {
  const el = e.target.closest("[data-field]");
  if (!el) return;
  const tr = el.closest("tr");
  const i = Number(tr.dataset.index);
  const field = el.dataset.field;
  if (!data[i]) return;

  if (field === "hours") {
    let val = Number(el.value);
    if (Number.isNaN(val) || val < 0) val = 0;
    if (val > 24) val = 24;
    data[i].hours = val;
    el.value = val;
  } else if (field === "status") {
    data[i].status = el.value === "Completed" ? "Completed" : "In Progress";
  } else {
    data[i][field] = el.value;
  }

  persist();
  render();
});

$("rows").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches('input:not([type="date"])')) {
    e.preventDefault();
    e.target.blur();
  }
});

$("rows").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-delete]");
  if (!btn) return;
  const i = Number(btn.dataset.delete);
  if (!data[i]) return;
  if (confirm("Delete this time entry?")) {
    data.splice(i, 1);
    persist();
    render();
  }
});

// ---- Drag to reorder rows (hold handle, then drop) ----
let dragState = null;

function clearDragIndicators() {
  $("rows").querySelectorAll("tr").forEach((tr) => {
    tr.classList.remove("dragging", "drag-over-before", "drag-over-after");
  });
}

function finishDrag(commit) {
  if (!dragState) return;
  const { fromIndex, overIndex, overAfter } = dragState;
  clearDragIndicators();
  document.body.classList.remove("is-dragging");
  dragState = null;

  if (!commit) return;
  if (overIndex === null || fromIndex === overIndex) return;

  const moving = data[fromIndex];
  if (!moving) return;

  // Remove the dragged item first
  const next = data.slice();
  next.splice(fromIndex, 1);

  // Compute target insertion index in the array without the dragged item
  let insertAt = overIndex;
  if (fromIndex < overIndex) insertAt = overIndex - 1;
  if (overAfter) insertAt = insertAt + 1;
  if (insertAt < 0) insertAt = 0;
  if (insertAt > next.length) insertAt = next.length;

  next.splice(insertAt, 0, moving);
  data = next;
  persist("Row moved ✓");
  render();
}

$("rows").addEventListener("mousedown", (e) => {
  if (e.button !== 0) return; // left mouse only
  const handle = e.target.closest("[data-drag-handle]");
  if (!handle) return;
  const tr = handle.closest("tr");
  if (!tr) return;

  e.preventDefault(); // prevent text selection
  dragState = {
    fromIndex: Number(handle.dataset.dragHandle),
    overIndex: Number(handle.dataset.dragHandle),
    overAfter: false
  };
  document.body.classList.add("is-dragging");
  clearDragIndicators();
  tr.classList.add("dragging");
});

document.addEventListener("mousemove", (e) => {
  if (!dragState) return;
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const tr = el ? el.closest("#rows tr") : null;
  if (!tr || !tr.dataset.index) return;

  const rect = tr.getBoundingClientRect();
  const after = e.clientY > rect.top + rect.height / 2;
  dragState.overIndex = Number(tr.dataset.index);
  dragState.overAfter = after;

  clearDragIndicators();
  const fromTr = $("rows").querySelector(`tr[data-index="${dragState.fromIndex}"]`);
  if (fromTr) fromTr.classList.add("dragging");
  tr.classList.add(after ? "drag-over-after" : "drag-over-before");
});

document.addEventListener("mouseup", (e) => {
  if (!dragState) return;
  if (e.button !== 0) return;
  finishDrag(true);
});

// Cancel drag if mouse leaves window or user presses Escape
window.addEventListener("blur", () => finishDrag(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && dragState) finishDrag(false);
});

// ---- Add entry ----
$("addBtn").addEventListener("click", () => {
  data.unshift({
    id: uid(),
    date: today(),
    hours: 0,
    project: projects[0] || "General",
    comment: "",
    status: "In Progress"
  });
  persist();
  render();
  const firstNote = $("rows").querySelector('input[data-field="comment"]');
  if (firstNote) firstNote.focus();
});

// ---- Filters ----
["fromDate", "toDate", "projectFilter", "statusFilter", "search"].forEach((id) => {
  $(id).addEventListener("input", render);
});

$("clearFilters").addEventListener("click", () => {
  $("fromDate").value = "";
  $("toDate").value = "";
  $("search").value = "";
  $("projectFilter").value = "";
  $("statusFilter").value = "";
  render();
});

// ---- Projects settings (individual list with edit/delete) ----
function renderProjectSettings() {
  const list = $("projectList");
  if (!projects.length) {
    list.innerHTML = `<div class="project-empty">No projects yet. Add one above.</div>`;
    return;
  }

  list.innerHTML = projects
    .map((p, index) => `
      <div class="project-item" data-project-index="${index}">
        <span class="project-name">${esc(p)}</span>
        <div class="project-item-actions">
          <button data-edit-project="${index}">Edit</button>
          <button class="danger" data-delete-project="${index}">Delete</button>
        </div>
      </div>
    `)
    .join("");
}

function openSettings() {
  renderProjectSettings();
  $("settings").showModal();
  $("newProjectInput").focus();
}

function addProject(name) {
  const trimmed = (name || "").trim();
  if (!trimmed) return false;
  if (projects.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
    alert("This project is already in the list.");
    return false;
  }
  projects.push(trimmed);
  persist("Project added ✓");
  render();
  renderProjectSettings();
  return true;
}

function renameProject(index) {
  const current = projects[index];
  if (current === undefined) return;
  let nextName = prompt("Edit project name:", current);
  if (nextName === null) return;
  nextName = nextName.trim();
  if (!nextName) return;
  if (nextName === current) return;

  const duplicate = projects.some((p, i) => i !== index && p.toLowerCase() === nextName.toLowerCase());
  if (duplicate) {
    alert("This project name already exists.");
    return;
  }

  // Update project name in existing entries so they stay linked
  data = data.map((r) => (r.project === current ? { ...r, project: nextName } : r));
  projects[index] = nextName;
  persist("Project updated ✓");
  render();
  renderProjectSettings();
}

function deleteProject(index) {
  const name = projects[index];
  if (name === undefined) return;

  const usedCount = data.filter((r) => r.project === name).length;
  const msg = usedCount > 0
    ? `Delete "${name}"?\n\nThis project is used in ${usedCount} entr${usedCount === 1 ? "y" : "ies"}. The entries will keep the project name, but it will be removed from the list.`
    : `Delete "${name}"?`;

  if (!confirm(msg)) return;

  projects.splice(index, 1);
  if (projects.length === 0) projects = ["General"];
  persist("Project deleted ✓");
  render();
  renderProjectSettings();
}

$("settingsBtn").addEventListener("click", openSettings);
$("closeSettings").addEventListener("click", () => $("settings").close());

$("addProjectInSettings").addEventListener("click", () => {
  const input = $("newProjectInput");
  if (addProject(input.value)) {
    input.value = "";
    input.focus();
  }
});

$("newProjectInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("addProjectInSettings").click();
  }
});

$("projectList").addEventListener("click", (e) => {
  const editBtn = e.target.closest("[data-edit-project]");
  if (editBtn) {
    renameProject(Number(editBtn.dataset.editProject));
    return;
  }
  const delBtn = e.target.closest("[data-delete-project]");
  if (delBtn) {
    deleteProject(Number(delBtn.dataset.deleteProject));
  }
});

$("addProjectBtn").addEventListener("click", () => {
  let name = prompt("Enter the new project name:");
  if (name === null) return;
  name = name.trim();
  if (!name) return;
  if (projects.some((p) => p.toLowerCase() === name.toLowerCase())) {
    alert("This project is already in the list.");
    return;
  }
  projects.push(name);
  persist("Project added ✓");
  render();
  // refresh settings list if dialog is open
  if ($("settings").open) renderProjectSettings();
});

// ---- Export CSV (respects current filters) ----
$("exportBtn").addEventListener("click", () => {
  const cols = ["Date", "Day", "Hours", "Project", "Notes", "Status"];
  const rows = [
    cols,
    ...filtered().map((r) => [r.date, getDayName(r.date), r.hours, r.project, r.comment, r.status])
  ];

  const csv = rows
    .map((row) => row.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(","))
    .join("\r\n");

  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "FE-Time-Report.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

// ---- Print ----
$("printBtn").addEventListener("click", () => window.print());

// ---- Init ----
initTheme();
render();
