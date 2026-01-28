/* StudyBuddy SPA - Vanilla JS
   Requirements covered:
   - Real SPA: single HTML, no reload, hash routing + preventDefault + hashchange
   - Active nav state + mobile hamburger
   - Tasks CRUD + Filter + Sort + Validation + localStorage
   - Habits weekly tracker + localStorage
   - Resources fetch from resources.json + loading/error + favorites in localStorage
   - Settings: theme toggle + reset + about saved
*/

const KEYS = {
  TASKS: "sb_tasks",
  HABITS: "sb_habits",
  FAVS: "sb_favs",
  SETTINGS: "sb_settings"
};

const state = {
  tasks: [],
  habits: [],
  favorites: [],
  settings: {
    theme: "light",
    studentName: "",
    appDesc: "StudyBuddy يساعد الطالب على تنظيم المهام وتتبع العادات وحفظ الموارد التعليمية."
  },
  resources: [],
  resourcesLoaded: false
};

// ---------- helpers ----------
function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}
function safeJSONParse(str, fallback) {
  try { return JSON.parse(str); } catch { return fallback; }
}
function loadFromStorage() {
  state.tasks = safeJSONParse(localStorage.getItem(KEYS.TASKS), [])
  if (!Array.isArray(state.tasks)) state.tasks = [];

  state.habits = safeJSONParse(localStorage.getItem(KEYS.HABITS), []);
  if (!Array.isArray(state.habits)) state.habits = [];

  state.favorites = safeJSONParse(localStorage.getItem(KEYS.FAVS), []);
  if (!Array.isArray(state.favorites)) state.favorites = [];

  const s = safeJSONParse(localStorage.getItem(KEYS.SETTINGS), {});
  if (s && typeof s === "object") {
    state.settings = { ...state.settings, ...s };
  }
}
function saveTasks(){ localStorage.setItem(KEYS.TASKS, JSON.stringify(state.tasks)); }
function saveHabits(){ localStorage.setItem(KEYS.HABITS, JSON.stringify(state.habits)); }
function saveFavs(){ localStorage.setItem(KEYS.FAVS, JSON.stringify(state.favorites)); }
function saveSettings(){ localStorage.setItem(KEYS.SETTINGS, JSON.stringify(state.settings)); }

function $(sel){ return document.querySelector(sel); }
function $all(sel){ return Array.from(document.querySelectorAll(sel)); }

function todayISO(){
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const dd = String(d.getDate()).padStart(2,"0");
  return `${yyyy}-${mm}-${dd}`;
}
function toDate(iso){
  // iso: YYYY-MM-DD
  const [y,m,d] = iso.split("-").map(Number);
  return new Date(y, m-1, d);
}
function daysBetween(aISO, bISO){
  const a = toDate(aISO);
  const b = toDate(bISO);
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / (1000*60*60*24));
}
function clamp(n, min, max){ return Math.max(min, Math.min(max, n)); }

function priorityRank(p){
  if (p === "high") return 3;
  if (p === "medium") return 2;
  return 1;
}

// ---------- SPA navigation ----------
function showView(route){
  const views = $all(".view");
  views.forEach(v => v.classList.add("hidden"));
  const el = document.querySelector(`[data-view="${route}"]`);
  (el || $("#dashboard")).classList.remove("hidden");

  $all(".nav-link").forEach(a => {
    a.classList.toggle("active", a.dataset.route === route);
  });

  // close mobile nav
  const nav = $("#appNav");
  nav.classList.remove("open");
  $("#burgerBtn").setAttribute("aria-expanded", "false");

  // render view-specific if needed
  if (route === "tasks") renderTasks();
  if (route === "habits") renderHabits();
  if (route === "resources") renderResourcesUI();
  if (route === "settings") renderSettings();
  renderDashboard();
}
function getRouteFromHash(){
  const h = (location.hash || "#dashboard").replace("#","");
  const allowed = ["dashboard","tasks","habits","resources","settings"];
  return allowed.includes(h) ? h : "dashboard";
}
function setupNav(){
  $all(".nav-link").forEach(a => {
    a.addEventListener("click", (e) => {
      e.preventDefault();              // required in rubric
      location.hash = a.getAttribute("href"); // #route
    });
  });

  window.addEventListener("hashchange", () => {
    showView(getRouteFromHash());
  });

  // mobile burger
  $("#burgerBtn").addEventListener("click", () => {
    const nav = $("#appNav");
    const open = !nav.classList.contains("open");
    nav.classList.toggle("open", open);
    $("#burgerBtn").setAttribute("aria-expanded", String(open));
  });
}

// ---------- Dashboard ----------
function renderDashboard(){
  // counts
  const total = state.tasks.length;
  const completed = state.tasks.filter(t => t.completed).length;
  const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
  $("#completedCount").textContent = String(completed);
  $("#progressText").textContent = `${progress}%`;
  $("#progressBar").style.width = `${clamp(progress, 0, 100)}%`;

  // due soon: within 3 days, active
  const now = todayISO();
  const dueSoon = state.tasks.filter(t => !t.completed && t.dueDate && daysBetween(now, t.dueDate) >= 0 && daysBetween(now, t.dueDate) <= 3);
  $("#dueSoonCount").textContent = String(dueSoon.length);

  // today list
  const today = now;
  const list = $("#todayList");
  list.innerHTML = "";
  const todays = state.tasks
    .filter(t => t.dueDate === today)
    .sort((a,b) => priorityRank(b.priority) - priorityRank(a.priority));

  $("#todayHint").style.display = todays.length ? "none" : "block";
  todays.forEach(t => {
    const li = document.createElement("li");
    li.textContent = `${t.title} • ${t.priority.toUpperCase()}${t.completed ? " (Completed)" : ""}`;
    list.appendChild(li);
  });

  const streak = calcHabitStreak();
  $("#habitStreak").textContent = String(streak);
}

$("#quickTaskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const title = form.querySelector('input[name="title"]').value.trim();
  const dueDate = form.querySelector('input[name="dueDate"]').value;

  if (!title || !dueDate) return;

  state.tasks.push({
    id: uid(),
    title,
    description: "",
    dueDate,
    priority: "medium",
    category: "study",
    completed: false,
    createdAt: Date.now()
  });
  saveTasks();
  e.currentTarget.reset();
  renderDashboard();
  renderTasks(); // if user is in tasks view
});

// ---------- Tasks CRUD + Filter + Sort ----------
const taskUI = {
  search: $("#taskSearch"),
  status: $("#taskStatus"),
  sort: $("#taskSort"),
  list: $("#taskList"),
  empty: $("#taskEmpty"),
  form: $("#taskForm"),
  cancel: $("#taskCancelBtn"),
  formTitle: $("#taskFormTitle")
};

function applyTaskFilters(tasks) {
  tasks = Array.isArray(tasks) ? tasks : [];
  const q = taskUI.search && taskUI.search.value
    ? taskUI.search.value.trim().toLowerCase()
    : "";

  const status = taskUI.status ? taskUI.status.value : "all";
  const sort = taskUI.sort ? taskUI.sort.value : "dueAsc";

  let out = [...tasks];

  if (q) {
    out = out.filter(t =>
      (t.title || "").toLowerCase().includes(q) ||
      (t.description || "").toLowerCase().includes(q)
    );
  }

  if (status === "active") out = out.filter(t => !t.completed);
  if (status === "completed") out = out.filter(t => t.completed);

  if (sort === "dueAsc") out.sort((a,b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
  if (sort === "dueDesc") out.sort((a,b) => (b.dueDate || "").localeCompare(a.dueDate || ""));
  if (sort === "priority") out.sort((a,b) => priorityRank(b.priority) - priorityRank(a.priority));
  if (sort === "createdDesc") out.sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));

  return out;
}

function renderTasks(){
  const tasks = applyTaskFilters(state.tasks);
  taskUI.list.innerHTML = "";
  taskUI.empty.style.display = tasks.length ? "none" : "block";

  tasks.forEach(t => {
    const card = document.createElement("div");
    card.className = "task-card";
    card.dataset.id = t.id;

    const title = document.createElement("h4");
    title.style.margin = "0 0 6px";
    title.textContent = t.title + (t.completed ? " ✅" : "");
    card.appendChild(title);

    if (t.description){
      const p = document.createElement("p");
      p.className = "muted";
      p.style.margin = "0 0 8px";
      p.textContent = t.description;
      card.appendChild(p);
    }

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.innerHTML = `
      <span class="badge">${t.category}</span>
      <span class="badge ${t.priority}">${t.priority.toUpperCase()}</span>
      <span class="badge">Due: ${t.dueDate || "—"}</span>
    `;
    card.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";
    actions.innerHTML = `
      <button class="btn" data-action="toggle">${t.completed ? "Uncomplete" : "Complete"}</button>
      <button class="btn" data-action="edit">Edit</button>
      <button class="btn danger" data-action="delete">Delete</button>
    `;
    card.appendChild(actions);

    taskUI.list.appendChild(card);
  });

  renderDashboard();
}

function resetTaskForm(){
  taskUI.form.reset();
  taskUI.form.elements.id.value = "";
  taskUI.formTitle.textContent = "Add Task";
}
taskUI.cancel.addEventListener("click", resetTaskForm);

taskUI.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(taskUI.form);

  const id = (fd.get("id") || "").toString();
  const title = (fd.get("title") || "").toString().trim();
  const description = (fd.get("description") || "").toString().trim();
  const dueDate = (fd.get("dueDate") || "").toString();
  const priority = (fd.get("priority") || "medium").toString();
  const category = (fd.get("category") || "study").toString();

  if (!title || !dueDate){
    alert("Title و Due Date إجباريين.");
    return;
  }

  if (id){
    const idx = state.tasks.findIndex(t => t.id === id);
    if (idx >= 0){
      state.tasks[idx] = { ...state.tasks[idx], title, description, dueDate, priority, category };
    }
  } else {
    state.tasks.push({
      id: uid(),
      title,
      description,
      dueDate,
      priority,
      category,
      completed: false,
      createdAt: Date.now()
    });
  }

  saveTasks();
  resetTaskForm();
  renderTasks();
});

taskUI.list.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const card = e.target.closest(".task-card");
  if (!card) return;
  const id = card.dataset.id;
  const action = btn.dataset.action;

  const idx = state.tasks.findIndex(t => t.id === id);
  if (idx < 0) return;

  if (action === "toggle"){
    state.tasks[idx].completed = !state.tasks[idx].completed;
    saveTasks();
    renderTasks();
  }
  if (action === "delete"){
    if (!confirm("متأكد تحذف المهمة؟")) return;
    state.tasks.splice(idx, 1);
    saveTasks();
    renderTasks();
  }
  if (action === "edit"){
    const t = state.tasks[idx];
    taskUI.formTitle.textContent = "Edit Task";
    taskUI.form.elements.id.value = t.id;
    taskUI.form.elements.title.value = t.title;
    taskUI.form.elements.description.value = t.description || "";
    taskUI.form.elements.dueDate.value = t.dueDate || "";
    taskUI.form.elements.priority.value = t.priority || "medium";
    taskUI.form.elements.category.value = t.category || "study";
    location.hash = "#tasks";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

["input","change"].forEach(evt => {
  taskUI.search.addEventListener(evt, renderTasks);
  taskUI.status.addEventListener(evt, renderTasks);
  taskUI.sort.addEventListener(evt, renderTasks);
});

// ---------- Habits ----------
function startOfWeekISO(d = new Date()){
  // week starts on Sunday (0) to match checkbox values
  const day = d.getDay();
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  const yyyy = start.getFullYear();
  const mm = String(start.getMonth()+1).padStart(2,"0");
  const dd = String(start.getDate()).padStart(2,"0");
  return `${yyyy}-${mm}-${dd}`;
}
function addDaysISO(iso, days){
  const d = toDate(iso);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const dd = String(d.getDate()).padStart(2,"0");
  return `${yyyy}-${mm}-${dd}`;
}

function habitShouldBeShownToday(h){
  const today = new Date().getDay(); // 0..6
  return Array.isArray(h.days) ? h.days.includes(today) : true;
}

// streak definition (simple & acceptable):
// Count consecutive days (up to today) where there is at least 1 habit completed that day.
function calcHabitStreak(){
  const logs = [];
  const today = todayISO();
  // check last 60 days max
  for (let i=0; i<60; i++){
    const dayISO = addDaysISO(today, -i);
    let anyDone = false;
    for (const h of state.habits){
      if (h.log && h.log[dayISO]) { anyDone = true; break; }
    }
    logs.push({ dayISO, anyDone });
  }
  let streak = 0;
  for (const item of logs){
    if (item.anyDone) streak++;
    else break;
  }
  return streak;
}

function calcWeekCompletion(){
  const start = startOfWeekISO();
  const weekDays = Array.from({length:7}, (_,i) => addDaysISO(start, i));
  let planned = 0;
  let done = 0;

  // For each day, each habit that is scheduled for that weekday counts as planned
  weekDays.forEach((dayISO, i) => {
    state.habits.forEach(h => {
      if (!Array.isArray(h.days) || h.days.includes(i)){
        planned++;
        if (h.log && h.log[dayISO]) done++;
      }
    });
  });

  if (planned === 0) return 0;
  return Math.round((done / planned) * 100);
}

const habitUI = {
  form: $("#habitForm"),
  list: $("#habitList"),
  empty: $("#habitEmpty"),
  weekCompletion: $("#weekCompletion"),
  streak: $("#habitStreak2")
};

habitUI.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(habitUI.form);
  const name = (fd.get("name") || "").toString().trim();
  if (!name) return;

  const days = fd.getAll("days").map(v => Number(v)).filter(n => Number.isFinite(n));
  if (days.length === 0){
    alert("لازم تختار على الأقل يوم واحد.");
    return;
  }

  state.habits.push({
    id: uid(),
    name,
    days,
    log: {} // { "YYYY-MM-DD": true }
  });
  saveHabits();
  habitUI.form.reset();
  renderHabits();
  renderDashboard();
});

function renderHabits(){
  habitUI.list.innerHTML = "";
  habitUI.empty.style.display = state.habits.length ? "none" : "block";

  const weekStart = startOfWeekISO();
  const weekDays = Array.from({length:7}, (_,i) => ({ iso: addDaysISO(weekStart, i), dow: i }));

  state.habits.forEach(h => {
    const card = document.createElement("div");
    card.className = "habit-card";
    card.dataset.id = h.id;

    const top = document.createElement("div");
    top.className = "row";
    top.style.justifyContent = "space-between";
    top.innerHTML = `
      <div>
        <h4 style="margin:0">${h.name}</h4>
        <p class="muted small" style="margin:0">أيام محددة: ${h.days.map(d=>["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][d]).join("، ")}</p>
      </div>
      <button class="btn danger" data-action="delete">Delete</button>
    `;
    card.appendChild(top);

    const week = document.createElement("div");
    week.className = "habit-week";

    weekDays.forEach(({iso, dow}) => {
      const allowed = !Array.isArray(h.days) || h.days.includes(dow);
      const checked = !!(h.log && h.log[iso]);
      const chip = document.createElement("label");
      chip.className = "day-chip" + (checked ? " on" : "");
      chip.innerHTML = `
        <input type="checkbox" data-action="toggleDay" data-date="${iso}" ${checked ? "checked" : ""} ${allowed ? "" : "disabled"}>
        <span>${["ح","ن","ث","ر","خ","ج","س"][dow]}</span>
      `;
      week.appendChild(chip);
    });

    card.appendChild(week);
    habitUI.list.appendChild(card);
  });

  habitUI.weekCompletion.textContent = `${calcWeekCompletion()}%`;
  habitUI.streak.textContent = String(calcHabitStreak());
}

habitUI.list.addEventListener("click", (e) => {
  const del = e.target.closest('button[data-action="delete"]');
  if (del){
    const card = e.target.closest(".habit-card");
    const id = card?.dataset.id;
    if (!id) return;
    if (!confirm("متأكد تحذف العادة؟")) return;
    state.habits = state.habits.filter(h => h.id !== id);
    saveHabits();
    renderHabits();
    renderDashboard();
    return;
  }
});

habitUI.list.addEventListener("change", (e) => {
  const cb = e.target.closest('input[type="checkbox"][data-action="toggleDay"]');
  if (!cb) return;

  const card = e.target.closest(".habit-card");
  const id = card?.dataset.id;
  const date = cb.dataset.date;
  const habit = state.habits.find(h => h.id === id);
  if (!habit) return;

  habit.log = habit.log || {};
  if (cb.checked) habit.log[date] = true;
  else delete habit.log[date];

  saveHabits();
  renderHabits();
  renderDashboard();
});

// ---------- Resources (fetch) ----------
const resUI = {
  list: $("#resList"),
  empty: $("#resEmpty"),
  status: $("#resStatus"),
  search: $("#resSearch"),
  category: $("#resCategory"),
  reload: $("#resReloadBtn")
};

async function loadResources(){
  resUI.status.textContent = "Loading...";
  resUI.status.className = "status";

  try{
    const r = await fetch("./resources.json", { cache: "no-store" });
    if (!r.ok) throw new Error("Fetch failed");
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error("Invalid JSON format");

    state.resources = data;
    state.resourcesLoaded = true;

    // categories
    const cats = Array.from(new Set(data.map(x => x.category))).sort();
    resUI.category.innerHTML = `<option value="all" selected>All</option>` + cats.map(c => `<option value="${c}">${c}</option>`).join("");
    resUI.status.textContent = "";
  }catch(err){
    resUI.status.textContent = "Error: تعذر تحميل resources.json (تأكد الملف بنفس المجلد).";
    resUI.status.className = "status";
    state.resourcesLoaded = false;
    state.resources = [];
  }
}

function filteredResources(){
  const q = (resUI.search.value || "").trim().toLowerCase();
  const cat = resUI.category.value;

  let out = [...state.resources];

  if (cat !== "all") out = out.filter(x => x.category === cat);
  if (q){
    out = out.filter(x =>
      (x.title||"").toLowerCase().includes(q) ||
      (x.description||"").toLowerCase().includes(q)
    );
  }
  return out;
}

function renderResourcesUI(){
  // if not loaded, load once
  if (!state.resourcesLoaded){
    loadResources().then(renderResourcesUI);
    return;
  }

  const data = filteredResources();
  resUI.list.innerHTML = "";
  resUI.empty.style.display = data.length ? "none" : "block";

  data.forEach(item => {
    const card = document.createElement("div");
    card.className = "res-card";
    const fav = state.favorites.includes(item.id);

    card.innerHTML = `
      <div class="row" style="justify-content:space-between; align-items:flex-start;">
        <div>
          <h3>${item.title}</h3>
          <p class="muted" style="margin:0 0 8px">${item.description}</p>
          <span class="badge">${item.category}</span>
        </div>

        <button class="star ${fav ? "on":""}" data-action="fav" data-id="${item.id}" title="Favorite">
          ${fav ? "★" : "☆"}
        </button>
      </div>
      <a href="${item.link}" target="_blank" rel="noopener">Open link</a>
    `;

    resUI.list.appendChild(card);
  });
}

resUI.reload.addEventListener("click", async () => {
  state.resourcesLoaded = false;
  await loadResources();
  renderResourcesUI();
});
resUI.search.addEventListener("input", renderResourcesUI);
resUI.category.addEventListener("change", renderResourcesUI);

resUI.list.addEventListener("click", (e) => {
  const btn = e.target.closest('button[data-action="fav"]');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  if (!Number.isFinite(id)) return;

  const idx = state.favorites.indexOf(id);
  if (idx >= 0) state.favorites.splice(idx, 1);
  else state.favorites.push(id);

  saveFavs();
  renderResourcesUI();
});

// ---------- Settings ----------
const setUI = {
  themeBtn: $("#themeToggleBtn"),
  themeLabel: $("#themeLabel"),
  resetBtn: $("#resetBtn"),
  resetHint: $("#resetHint"),
  aboutForm: $("#aboutForm"),
  savedName: $("#savedStudentName"),
  savedDesc: $("#savedAppDesc")
};

function applyTheme(){
  const dark = state.settings.theme === "dark";
  document.body.classList.toggle("dark", dark);
  setUI.themeLabel.textContent = dark ? "Dark" : "Light";
}

setUI.themeBtn.addEventListener("click", () => {
  state.settings.theme = (state.settings.theme === "dark") ? "light" : "dark";
  saveSettings();
  applyTheme();
});

setUI.resetBtn.addEventListener("click", () => {
  const ok = confirm("هذا سيمسح كل البيانات. متأكد؟");
  if (!ok) return;

  localStorage.removeItem(KEYS.TASKS);
  localStorage.removeItem(KEYS.HABITS);
  localStorage.removeItem(KEYS.FAVS);
  localStorage.removeItem(KEYS.SETTINGS);

  // reset in-memory
  state.tasks = [];
  state.habits = [];
  state.favorites = [];
  state.settings = { theme: "light", studentName: "", appDesc: state.settings.appDesc };

  setUI.resetHint.textContent = "تمت إعادة الضبط.";
  applyTheme();
  renderDashboard();
  renderTasks();
  renderHabits();
  renderResourcesUI();
  renderSettings();
});

setUI.aboutForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(setUI.aboutForm);
  state.settings.studentName = (fd.get("studentName") || "").toString().trim();
  state.settings.appDesc = (fd.get("appDesc") || "").toString().trim();
  saveSettings();
  renderSettings();
});

function renderSettings(){
  setUI.savedName.textContent = state.settings.studentName || "—";
  setUI.savedDesc.textContent = state.settings.appDesc || "";
  setUI.aboutForm.elements.studentName.value = state.settings.studentName || "";
  setUI.aboutForm.elements.appDesc.value = state.settings.appDesc || "";
  applyTheme();
}

// ---------- init ----------
function init(){
  loadFromStorage();
  setupNav();
  applyTheme();

  // initial renders
  renderTasks();
  renderHabits();
  renderDashboard();
  renderSettings();

  // go to route
  if (!location.hash) location.hash = "#dashboard";
  showView(getRouteFromHash());
}

init();
console.log("APP JS LOADED ✅");