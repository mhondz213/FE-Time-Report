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

function localDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const today = () => localDateStr(new Date());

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

// Week key (Monday-based), returns the Monday date as local YYYY-MM-DD
function weekKey(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getDay(); // 0 Sun - 6 Sat
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  return localDateStr(monday);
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
      <tr data-index="${r._i}" data-id="${esc(r.id)}">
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
  $("totalWeeks").textContent = uniqueWeeks;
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
let dragMouseX = 0;
let dragMouseY = 0;
let dragScrollFrame = null;
let dragBadge = null;
let dragGhost = null;
let dragOffsetX = 0;
let dragOffsetY = 0;
let dragPointerId = null;

function clearDragIndicators() {
  $("rows").querySelectorAll("tr").forEach((tr) => {
    tr.classList.remove("dragging", "drag-source", "drag-over-before", "drag-over-after");
  });
}

// Move the held row immediately when it lines up with another row.
// We move the existing <tr> in the DOM (instead of re-rendering) so the
// touch/pointer target stays alive and the drag never stops mid-way.
function moveRowLive(targetIndex, after) {
  const fromIndex = dragState.fromIndex;
  const tbody = $("rows");
  const sourceTr = tbody.querySelector(`tr[data-index="${fromIndex}"]`);
  const targetTr = tbody.querySelector(`tr[data-index="${targetIndex}"]`);
  if (!sourceTr || !targetTr || sourceTr === targetTr) return false;

  let insertAt = targetIndex;
  if (fromIndex < targetIndex) insertAt = targetIndex - 1;
  if (after) insertAt += 1;
  if (insertAt < 0) insertAt = 0;
  if (insertAt >= data.length) insertAt = data.length - 1;
  if (insertAt === fromIndex) return false;

  // 1) Move the row element itself in the DOM
  if (after) targetTr.after(sourceTr);
  else targetTr.before(sourceTr);

  // 2) Mirror the new order in the data array
  const next = data.slice();
  const [moving] = next.splice(fromIndex, 1);
  next.splice(insertAt, 0, moving);
  data = next;

  // 3) Re-sync visible row indices to the new data order (uses id, safe with filters)
  tbody.querySelectorAll("tr[data-id]").forEach((tr) => {
    const newIndex = data.findIndex((item) => item.id === tr.dataset.id);
    if (newIndex >= 0) tr.dataset.index = String(newIndex);
    tr.classList.remove("drag-over-before", "drag-over-after");
  });

  dragState.fromIndex = Number(sourceTr.dataset.index);
  dragState.overIndex = dragState.fromIndex;
  dragState.overAfter = false;
  dragState.didMove = true;
  sourceTr.classList.add("drag-source");
  return true;
}

function updateDragTarget(clientY) {
  if (!dragState) return;
  const el = document.elementFromPoint(dragMouseX, clientY);
  const tr = el ? el.closest("#rows tr") : null;
  if (!tr || !tr.dataset.index) return;

  const rect = tr.getBoundingClientRect();
  const after = clientY > rect.top + rect.height / 2;
  const targetIndex = Number(tr.dataset.index);

  // Live reorder: swap positions as soon as the held row lines up with this row
  if (targetIndex !== dragState.fromIndex) {
    if (moveRowLive(targetIndex, after)) return;
  }

  dragState.overIndex = targetIndex;
  dragState.overAfter = after;

  clearDragIndicators();
  const fromTr = $("rows").querySelector(`tr[data-index="${dragState.fromIndex}"]`);
  if (fromTr) fromTr.classList.add("drag-source");
  tr.classList.add(after ? "drag-over-after" : "drag-over-before");
}

// Auto-scroll the table while dragging near the top/bottom edge
// (no need to use the mouse wheel)
function autoScrollWhileDragging() {
  if (!dragState) return;
  const wrap = document.querySelector(".table-wrap");
  if (!wrap) return;

  const rect = wrap.getBoundingClientRect();
  const edge = 55;
  const maxSpeed = 16;

  let speed = 0;
  if (dragMouseY < rect.top + edge) {
    const distance = rect.top + edge - dragMouseY;
    speed = -Math.min(maxSpeed, Math.max(2, distance / 3));
  } else if (dragMouseY > rect.bottom - edge) {
    const distance = dragMouseY - (rect.bottom - edge);
    speed = Math.min(maxSpeed, Math.max(2, distance / 3));
  }

  if (speed !== 0) {
    const before = wrap.scrollTop;
    wrap.scrollTop = before + speed;
    if (wrap.scrollTop !== before) updateDragTarget(dragMouseY);
  }

  dragScrollFrame = requestAnimationFrame(autoScrollWhileDragging);
}

function finishDrag(commit) {
  if (!dragState) return;
  const { fromIndex, overIndex, overAfter, didMove } = dragState;

  if (dragScrollFrame) cancelAnimationFrame(dragScrollFrame);
  dragScrollFrame = null;
  if (dragBadge) dragBadge.remove();
  dragBadge = null;
  if (dragGhost) dragGhost.remove();
  dragGhost = null;
  dragPointerId = null;

  clearDragIndicators();
  document.body.classList.remove("is-dragging");
  const wrap = document.querySelector(".table-wrap");
  if (wrap) wrap.classList.remove("drag-active");
  dragState = null;

  if (!commit) return;

  if (didMove) {
    // Live reorder already happened; just save the final order
    persist("Row moved ✓");
    render();
    return;
  }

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

function startDrag(clientX, clientY, tr, handle) {
  if (dragState) return;
  dragMouseX = clientX;
  dragMouseY = clientY;

  dragState = {
    fromIndex: Number(handle.dataset.dragHandle),
    overIndex: Number(handle.dataset.dragHandle),
    overAfter: false,
    didMove: false
  };

  document.body.classList.add("is-dragging");
  const wrap = document.querySelector(".table-wrap");
  if (wrap) wrap.classList.add("drag-active");

  clearDragIndicators();

  // Build a floating copy of the row that visually detaches from the table
  const rect = tr.getBoundingClientRect();
  dragOffsetX = clientX - rect.left;
  dragOffsetY = clientY - rect.top;

  dragGhost = document.createElement("div");
  dragGhost.className = "drag-ghost";
  dragGhost.style.width = rect.width + "px";

  const ghostTable = document.createElement("table");
  ghostTable.style.minWidth = "0";
  ghostTable.style.width = "100%";
  ghostTable.innerHTML = "<tbody>" + tr.outerHTML + "</tbody>";
  dragGhost.appendChild(ghostTable);

  dragGhost.style.left = rect.left + "px";
  dragGhost.style.top = rect.top + "px";
  document.body.appendChild(dragGhost);

  // Original row stays in place as an empty placeholder
  tr.classList.add("drag-source");

  dragBadge = document.createElement("div");
  dragBadge.className = "drag-badge";
  dragBadge.textContent = "Moving row…";
  dragBadge.style.left = clientX + 14 + "px";
  dragBadge.style.top = clientY + 14 + "px";
  document.body.appendChild(dragBadge);

  dragScrollFrame = requestAnimationFrame(autoScrollWhileDragging);
}

// Pointer events handle mouse, touch, and pen in one flow.
// Pointer capture keeps events firing even when the finger moves fast or off the row.
$("rows").addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return; // primary button / touch
  const handle = e.target.closest("[data-drag-handle]");
  if (!handle) return;
  const tr = handle.closest("tr");
  if (!tr) return;

  e.preventDefault(); // stop text selection and scrolling
  try { handle.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  dragPointerId = e.pointerId;
  startDrag(e.clientX, e.clientY, tr, handle);
});

document.addEventListener(
  "pointermove",
  (e) => {
    if (!dragState) return;
    if (dragPointerId !== null && e.pointerId !== dragPointerId) return;
    e.preventDefault(); // prevent page/table scroll while dragging

    dragMouseX = e.clientX;
    dragMouseY = e.clientY;
    if (dragGhost) {
      dragGhost.style.left = e.clientX - dragOffsetX + "px";
      dragGhost.style.top = e.clientY - dragOffsetY + "px";
    }
    if (dragBadge) {
      dragBadge.style.left = e.clientX + 14 + "px";
      dragBadge.style.top = e.clientY + 14 + "px";
    }
    updateDragTarget(e.clientY);
  },
  { passive: false }
);

document.addEventListener("pointerup", (e) => {
  if (!dragState) return;
  if (dragPointerId !== null && e.pointerId !== dragPointerId) return;
  dragPointerId = null;
  finishDrag(true);
});

document.addEventListener("pointercancel", (e) => {
  if (!dragState) return;
  if (dragPointerId !== null && e.pointerId !== dragPointerId) return;
  dragPointerId = null;
  finishDrag(false);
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

// Auto-refresh date/day display when the day changes (even if page stays open)
let lastSeenDate = today();

function refreshDateIfNeeded() {
  const now = today();
  const banner = $("todayDisplay");
  if (banner) banner.textContent = "Today: " + formatLongDate(now);

  if (now !== lastSeenDate) {
    lastSeenDate = now;
    render(); // refresh "This Day" totals and day-dependent UI
  }
}

setInterval(refreshDateIfNeeded, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshDateIfNeeded();
});
window.addEventListener("focus", refreshDateIfNeeded);
