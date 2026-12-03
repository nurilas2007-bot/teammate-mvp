// =====================================================================
// app.js — поведение экранов: переходы, выбор навыков, проверка
// заполнения, сохранение профиля и удаление данных.
//
// Как устроены экраны: все они (и главная тоже) лежат в index.html, видимый — один.
// Какой показывать, решает адрес после «#»: ...github.io/teammate-mvp/#p2
// Поэтому кнопка «Назад» на телефоне тоже работает.
// =====================================================================

const MAX_SKILLS = 5;
const MAX_EXAMPLES = 3;
const MIN_HOURS = 1;
const MAX_HOURS = 40;

// Короткая запись для поиска элемента по id
const $ = (id) => document.getElementById(id);

// Когда тестер открыл первый экран профиля и экран проекта —
// чтобы посчитать время заполнения
let profileStartedAt = null;
let projectStartedAt = null;

// ---------------------------------------------------------------------
// 1. Переходы между экранами
// ---------------------------------------------------------------------
const SCREENS = ["home", "consent", "p1", "p2", "p3", "project", "recs", "candidate", "talk", "data"];

// «Домашний» экран: куда вести человека в зависимости от того, что он уже заполнил
function homeScreen() {
  if (!appState.profileSavedAt) return "p1";
  if (!appState.projectSavedAt) return "project";
  return "recs";
}

// Куда пускать, если человек открыл неподходящий экран
function allowedScreen(wanted) {
  if (wanted === "home") return "home";                              // главная открыта всем
  if (!appState.consentAt) return wanted === "consent" ? "consent" : "home";  // без согласия — главная или согласие
  if (wanted === "consent") return homeScreen();
  if (wanted === "project" && !appState.profileSavedAt) return "p1";  // проект — только после профиля
  if (["recs", "candidate", "talk"].includes(wanted) && !appState.projectSavedAt) return homeScreen();
  if (SCREENS.includes(wanted)) return wanted;
  return homeScreen();                                               // пустой или неизвестный адрес
}

function showScreen() {
  // Адрес вида #candidate/c01: экран «candidate», параметр «c01»
  const [wanted, param] = location.hash.replace("#", "").split("/");
  const screen = allowedScreen(wanted);
  if (screen !== wanted) {
    history.replaceState(null, "", "#" + screen);
  }
  for (const id of SCREENS) $(id).hidden = (id !== screen);
  window.scrollTo(0, 0);

  if (screen === "home") renderHome();
  if (screen === "p1" && !profileStartedAt) profileStartedAt = Date.now();
  if (screen === "project") {
    if (!projectStartedAt) projectStartedAt = Date.now();
    renderProjectHint();
  }
  if (screen === "recs") renderRecs();
  if (screen === "candidate") renderCandidate(param);
  if (screen === "talk") renderTalk(param);
  if (screen === "data") renderDataScreen();
}

function goTo(screen) {
  location.hash = "#" + screen;   // это вызовет событие hashchange → showScreen
}

// ---------------------------------------------------------------------
// 2. Мелкие помощники
// ---------------------------------------------------------------------
let toastTimer = null;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

function showError(id, text) {
  const el = $(id);
  el.textContent = text;
  el.hidden = !text;
  if (text) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Сегодняшняя дата в формате 2026-10-15 по местному времени
function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

// Выбранные кнопки (чипы) внутри контейнера
function pressedValues(containerId) {
  return [...$(containerId).querySelectorAll('[aria-pressed="true"]')].map(b => b.dataset.value);
}

function radioValue(name) {
  const checked = document.querySelector('input[name="' + name + '"]:checked');
  return checked ? checked.value : null;
}

// ---------------------------------------------------------------------
// Главная. Кто уже начал — кнопка ведёт туда, где он остановился.
// ---------------------------------------------------------------------
function renderHome() {
  const started = Boolean(appState.consentAt);
  for (const id of ["home-start", "home-start-2"]) {
    $(id).textContent = started ? "Continue →" : "Find teammates →";
    $(id).href = started ? "#" + homeScreen() : "#consent";
  }
  $("home-data").hidden = !started;
  if (!$("home-ring").firstChild) $("home-ring").appendChild(ringElement(90, 64));
}

// ---------------------------------------------------------------------
// 3. Экран согласия
// ---------------------------------------------------------------------
$("consent-check").addEventListener("change", (e) => {
  $("consent-start").disabled = !e.target.checked;
});

$("consent-start").addEventListener("click", () => {
  updateState({ consentAt: new Date().toISOString() });
  logEvent("consent_given");
  goTo("p1");
});

// ---------------------------------------------------------------------
// 4. Профиль, экран 1: курс, специальность, навыки, примеры
// ---------------------------------------------------------------------

// Курс: можно выбрать только один
$("year").addEventListener("click", (e) => {
  const btn = e.target.closest(".seg");
  if (!btn) return;
  for (const b of $("year").querySelectorAll(".seg")) b.setAttribute("aria-pressed", String(b === btn));
});

// Создаём кнопки-чипы из списка (SKILLS и ROLES лежат в config.js)
function buildChips(containerId, items, maxSelected) {
  const box = $(containerId);
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.dataset.value = item;
    btn.setAttribute("aria-pressed", "false");
    btn.textContent = item;
    box.appendChild(btn);
  }
  box.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    const isOn = btn.getAttribute("aria-pressed") === "true";
    if (!isOn && maxSelected && pressedValues(containerId).length >= maxSelected) {
      toast("You can choose up to " + maxSelected);
      return;
    }
    btn.setAttribute("aria-pressed", String(!isOn));
  });
}
buildChips("skills", SKILLS, MAX_SKILLS);
buildChips("roles", ROLES, null);

// Примеры задач: карточка с двумя полями
let exampleCounter = 0;
function addExample(task, did) {
  exampleCounter++;
  const n = exampleCounter;
  const card = document.createElement("div");
  card.className = "card example";
  card.innerHTML =
    '<div class="example-head"><b>Example</b>' +
    '<button type="button" class="remove">Delete</button></div>' +
    '<label class="hint" for="ex-task-' + n + '">What was the task</label>' +
    '<input class="field ex-task" id="ex-task-' + n + '" type="text" maxlength="150" placeholder="For example, a group marketing case">' +
    '<label class="hint" for="ex-did-' + n + '">What did you do yourself</label>' +
    '<textarea class="field ex-did" id="ex-did-' + n + '" rows="2" maxlength="150" placeholder="For example, put the survey answers into a table"></textarea>';
  // Значения вставляем отдельно, а не в HTML выше, — так спецсимволы не сломают разметку
  card.querySelector(".ex-task").value = task || "";
  card.querySelector(".ex-did").value = did || "";
  card.querySelector(".remove").addEventListener("click", () => {
    card.remove();
    updateAddButton();
  });
  $("examples").appendChild(card);
  updateAddButton();
  return card;
}

function updateAddButton() {
  $("add-example").hidden = $("examples").children.length >= MAX_EXAMPLES;
}

$("add-example").addEventListener("click", () => {
  addExample().querySelector(".ex-task").focus();
});

// Собираем примеры. Пустые карточки пропускаем.
// Возвращает null, если пример заполнен наполовину.
function collectExamples() {
  const result = [];
  for (const card of $("examples").children) {
    const task = card.querySelector(".ex-task").value.trim();
    const did = card.querySelector(".ex-did").value.trim();
    if (!task && !did) continue;
    if (!task || !did) return null;
    result.push({ task: task, did: did });
  }
  return result;
}

$("p1-next").addEventListener("click", () => {
  if (pressedValues("year").length === 0) return showError("p1-error", "Choose your year");
  if (pressedValues("skills").length === 0) return showError("p1-error", "Choose at least one skill");
  if (collectExamples() === null) return showError("p1-error", "Fill in both lines of the example, or delete it");
  showError("p1-error", "");
  goTo("p2");
});

// ---------------------------------------------------------------------
// 5. Профиль, экран 2: роли и привычки
// ---------------------------------------------------------------------
$("p2-next").addEventListener("click", () => {
  if (pressedValues("roles").length === 0) return showError("p2-error", "Choose at least one role");
  for (const name of ["work_rhythm", "comm_pref", "shares_drafts", "goal"]) {
    if (!radioValue(name)) return showError("p2-error", "Answer all the questions on this screen");
  }
  showError("p2-error", "");
  goTo("p3");
});

// ---------------------------------------------------------------------
// 6. Профиль, экран 3: время и сохранение
// ---------------------------------------------------------------------
let hours = 5;
function setHours(value) {
  hours = Math.min(MAX_HOURS, Math.max(MIN_HOURS, value));
  $("hours").textContent = hours;
}
$("hours-minus").addEventListener("click", () => setHours(hours - 1));
$("hours-plus").addEventListener("click", () => setHours(hours + 1));

$("until").min = todayISO();

// Собираем всё, что заполнено на трёх экранах, в один объект.
// Названия полей совпадают с колонками таблицы profiles в базе.
function collectProfile() {
  return {
    year: Number(pressedValues("year")[0]),
    major: $("major").value.trim() || null,
    skills: pressedValues("skills"),
    task_examples: collectExamples() || [],
    preferred_roles: pressedValues("roles"),
    work_rhythm: radioValue("work_rhythm"),
    comm_pref: radioValue("comm_pref"),
    shares_drafts: radioValue("shares_drafts") === "true",
    goal: radioValue("goal"),
    hours_per_week: hours,
    available_until: $("until").value
  };
}

$("p3-save").addEventListener("click", async () => {
  const until = $("until").value;
  if (!until) return showError("p3-error", "Say until what date you are available");
  if (until < todayISO()) return showError("p3-error", "The date can’t be in the past");
  showError("p3-error", "");

  const profile = collectProfile();
  const button = $("p3-save");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "Saving…";

  try {
    await dbInsert("profiles", Object.assign({
      session_id: appState.sessionId,
      consent_at: appState.consentAt
    }, profile));

    const version = (appState.profileVersion || 0) + 1;
    updateState({ profile: profile, profileSavedAt: new Date().toISOString(), profileVersion: version });
    logEvent("profile_created", {
      version: version,
      skills_count: profile.skills.length,
      examples_count: profile.task_examples.length,
      fill_seconds: profileStartedAt ? Math.round((Date.now() - profileStartedAt) / 1000) : null
    });
    profileStartedAt = null;
    goTo("project");
  } catch (e) {
    console.error(e);
    showError("p3-error", "Couldn’t save. Check your internet and tap again. (" + e.message + ")");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.textContent = "Save profile";
  }
});

// Если профиль уже есть — заполняем им формы (для «Изменить профиль»)
function fillFormsFromProfile(p) {
  if (!p) return;
  for (const b of $("year").querySelectorAll(".seg")) b.setAttribute("aria-pressed", String(Number(b.dataset.value) === p.year));
  $("major").value = p.major || "";
  for (const b of $("skills").querySelectorAll(".chip")) b.setAttribute("aria-pressed", String(p.skills.includes(b.dataset.value)));
  for (const b of $("roles").querySelectorAll(".chip")) b.setAttribute("aria-pressed", String(p.preferred_roles.includes(b.dataset.value)));
  $("examples").innerHTML = "";
  for (const ex of p.task_examples) addExample(ex.task, ex.did);
  const radios = { work_rhythm: p.work_rhythm, comm_pref: p.comm_pref, shares_drafts: String(p.shares_drafts), goal: p.goal };
  for (const name in radios) {
    const input = document.querySelector('input[name="' + name + '"][value="' + radios[name] + '"]');
    if (input) input.checked = true;
  }
  setHours(p.hours_per_week);
  $("until").value = p.available_until;
}

// ---------------------------------------------------------------------
// 7. Проект: что нужно команде
// ---------------------------------------------------------------------
const SKILLS_VISIBLE = 6;   // сколько навыков видно до «Показать все навыки»

buildChips("pr-skills", SKILLS, MAX_SKILLS);
buildChips("pr-roles", ROLES, null);

// Показываем первые 6 навыков (и все уже выбранные), остальные — по кнопке
function collapseProjectSkills() {
  const chips = $("pr-skills").querySelectorAll(".chip");
  chips.forEach((chip, i) => {
    chip.hidden = i >= SKILLS_VISIBLE && chip.getAttribute("aria-pressed") !== "true";
  });
  $("pr-skills-more").hidden = ![...chips].some(c => c.hidden);
}
$("pr-skills-more").addEventListener("click", () => {
  for (const chip of $("pr-skills").querySelectorAll(".chip")) chip.hidden = false;
  $("pr-skills-more").hidden = true;
});

$("pr-deadline").min = todayISO();

// Подпись внизу экрана: ритм и цель берём из профиля, а не спрашиваем ещё раз
const RHYTHM_TEXT = { gradually: "bit by bit, early", near_deadline: "closer to the deadline", mixed: "it varies" };
const GOAL_TEXT = { max_grade: "top grade", solid_pass: "pass with confidence", learn_skill: "learn something new" };
function renderProjectHint() {
  const p = appState.profile;
  if (!p) return;
  $("pr-from-profile").textContent = "Work rhythm and goal come from your profile: " +
    RHYTHM_TEXT[p.work_rhythm] + ", " + GOAL_TEXT[p.goal] + ".";
}

// Целое число из поля, или null, если введено не число
function intFromField(id) {
  const value = $(id).value.trim();
  return /^\d+$/.test(value) ? Number(value) : null;
}

// Названия полей совпадают с колонками таблицы projects в базе
function collectProject() {
  return {
    title: $("pr-title").value.trim(),
    course: $("pr-course").value.trim() || null,
    description: $("pr-desc").value.trim() || null,
    needed_skills: pressedValues("pr-skills"),
    needed_roles: pressedValues("pr-roles"),
    team_size: intFromField("pr-size"),
    deadline: $("pr-deadline").value,
    desired_rhythm: appState.profile.work_rhythm,
    desired_goal: appState.profile.goal,
    min_hours_per_week: intFromField("pr-hours")
  };
}

// Проверка. Возвращает текст ошибки или пустую строку, если всё в порядке.
function validateProject(pr) {
  if (!pr.title) return "Enter a project title";
  if (!pr.description || pr.description.length < 20) return "Describe the task in at least one sentence: the AI compares candidates’ experience with it";
  if (pr.needed_skills.length === 0) return "Choose at least one skill the team is missing";
  if (pr.needed_roles.length === 0) return "Choose at least one role";
  if (!pr.deadline) return "Set a deadline";
  if (pr.deadline < todayISO()) return "The deadline can’t be in the past";
  if (pr.min_hours_per_week === null || pr.min_hours_per_week < 1 || pr.min_hours_per_week > 40) return "Hours per week: a number from 1 to 40";
  if (pr.team_size === null || pr.team_size < 2 || pr.team_size > 15) return "Team size: a number from 2 to 15";
  return "";
}

$("pr-save").addEventListener("click", async () => {
  const project = collectProject();
  const problem = validateProject(project);
  if (problem) return showError("pr-error", problem);
  showError("pr-error", "");

  const button = $("pr-save");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "Saving…";

  try {
    await dbInsert("projects", Object.assign({ session_id: appState.sessionId }, project));

    const version = (appState.projectVersion || 0) + 1;
    updateState({ project: project, projectSavedAt: new Date().toISOString(), projectVersion: version });
    logEvent("project_created", {
      version: version,
      skills_count: project.needed_skills.length,
      roles_count: project.needed_roles.length,
      fill_seconds: projectStartedAt ? Math.round((Date.now() - projectStartedAt) / 1000) : null
    });
    projectStartedAt = null;
    goTo("recs");
  } catch (e) {
    console.error(e);
    showError("pr-error", "Couldn’t save. Check your internet and tap again. (" + e.message + ")");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.textContent = "Find teammates";
  }
});

// Если проект уже есть — заполняем им форму (для «Изменить проект»)
function fillProjectForm(pr) {
  if (pr) {
    $("pr-title").value = pr.title;
    $("pr-course").value = pr.course || "";
    $("pr-desc").value = pr.description || "";
    for (const b of $("pr-skills").querySelectorAll(".chip")) b.setAttribute("aria-pressed", String(pr.needed_skills.includes(b.dataset.value)));
    for (const b of $("pr-roles").querySelectorAll(".chip")) b.setAttribute("aria-pressed", String(pr.needed_roles.includes(b.dataset.value)));
    $("pr-deadline").value = pr.deadline;
    $("pr-hours").value = pr.min_hours_per_week;
    $("pr-size").value = pr.team_size;
  }
  collapseProjectSkills();
}

// ---------------------------------------------------------------------
// 8. Рекомендации и карточка кандидата
// ---------------------------------------------------------------------
const AVATAR_COLORS = ["#FFB3D9", "#9BD8FF", "#D7FF3A", "#FFFFFF", "#FFD59B"];
const PART_LABELS = [
  ["skills", "Skills"], ["experience", "Experience (AI)"], ["time", "Time"], ["roles", "Role"],
  ["rhythm", "Work rhythm"], ["goal", "Goal"], ["comm", "Contact"]
];

// Список кандидатов загружаем один раз из data/candidates.json
let candidatesPromise = null;
function loadCandidates() {
  if (!candidatesPromise) {
    candidatesPromise = fetch("data/candidates.json")
      .then(r => {
        if (!r.ok) throw new Error("candidates file not found (" + r.status + ")");
        return r.json();
      })
      .then(data => data.candidates)
      .catch(e => { candidatesPromise = null; throw e; });
  }
  return candidatesPromise;
}

// Последний посчитанный список: нужен карточке кандидата
let currentRecs = [];   // первые 5 — их показываем списком
let allRecs = [];       // все подходящие кандидаты по порядку — для карточек и команды
let lastAi = null;      // последний ответ ИИ об опыте (нужен для команды)
let aiStatus = null;   // как прошёл последний запрос к ИИ: { ok, ms, model, error }

// ---- ИИ: оценка опыта по примерам задач ----
// Серверная функция match-experience в Supabase (supabase/functions/...).
// Ключ ИИ-сервиса хранится там, а не на сайте.
const AI_URL = SUPABASE_URL + "/functions/v1/match-experience";
const AI_TIMEOUT_MS = 25000;
let aiPromise = null;      // запрос, который уже идёт (чтобы не спрашивать ИИ дважды)
let aiPromiseKey = null;

// Цитата ИИ должна дословно стоять в примерах кандидата — вторая проверка, уже на сайте
function quoteIsReal(quote, c) {
  const norm = t => String(t).toLowerCase().replace(/[«»"“”„]/g, "").replace(/ё/g, "е").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  const source = norm(c.task_examples.map(e => e.task + " " + e.did).join(" "));
  return quote.length >= 8 && source.includes(norm(quote));
}

async function askAi(candidates) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const pr = appState.project;
    const response = await fetch(AI_URL, {
      method: "POST",
      signal: controller.signal,
      headers: dbHeaders(),
      body: JSON.stringify({
        project: { title: pr.title, description: pr.description, needed_skills: pr.needed_skills },
        candidates: candidates.map(c => ({ id: c.id, examples: c.task_examples }))
      })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error((data && data.error) || ("code " + response.status));
    // Оборванный или пустой ответ — это ошибка, а не «ни у кого нет опыта»
    if (!data || !Array.isArray(data.results)) throw new Error("incomplete AI answer");
    const results = {};
    for (const r of data.results || []) {
      const c = candidates.find(x => x.id === r.id);
      if (!c) continue;
      const real = r.level > 0 && r.verified !== false && quoteIsReal(r.quote || "", c);
      results[r.id] = real
        ? { level: r.level, quote: r.quote, reason: r.reason || "" }
        : { level: 0, quote: "", reason: "" };
    }
    aiStatus = { ok: true, ms: Date.now() - started, model: data.model || null };
    // Запоминаем ответ для этой версии проекта: подбор не будет «прыгать» при повторном открытии
    updateState({ ai: { key: aiPromiseKey, results: results } });
    return results;
  } catch (e) {
    console.warn("AI unavailable:", e.message);
    aiStatus = { ok: false, ms: Date.now() - started, error: String(e.message).slice(0, 200) };
    return null;   // подбор посчитается без ИИ
  } finally {
    clearTimeout(timer);
  }
}

function aiResultsFor(candidates) {
  const key = (appState.projectVersion || 0) + ":" + appState.projectSavedAt;
  if (appState.ai && appState.ai.key === key) {
    aiStatus = aiStatus || { ok: true, cached: true };
    return Promise.resolve(appState.ai.results);
  }
  if (aiPromise && aiPromiseKey === key) return aiPromise;
  aiPromiseKey = key;
  aiPromise = askAi(candidates).then(r => { if (r === null) aiPromise = null; return r; });
  return aiPromise;
}

async function computeRecs() {
  const candidates = await loadCandidates();
  const ai = await aiResultsFor(eligible(candidates, appState.project));
  lastAi = ai;
  allRecs = rankAll(candidates, appState.project, appState.profile, appState.sessionId, ai);
  currentRecs = allRecs.slice(0, TOP_N);
  return currentRecs;
}

// Создать элемент с классом и текстом. textContent безопасен:
// любой текст показывается как текст, а не как разметка.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Кольцо с баллом: маленькое (64) для списка, большое (96) для карточки
function ringElement(score, size) {
  const big = size > 70;
  const outer = size / 2 - 2;
  const inner = big ? 36 : 23;
  const width = big ? 7 : 5;
  const circle = 2 * Math.PI * inner;
  const c = size / 2;
  const box = el("div", "ring");
  box.style.width = size + "px";
  box.style.height = size + "px";
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", "Match with the project " + score + " of 100");
  box.innerHTML =
    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
    '<circle cx="' + c + '" cy="' + c + '" r="' + outer + '" fill="#D7FF3A" stroke="#0E0E10" stroke-width="2"/>' +
    '<circle cx="' + c + '" cy="' + c + '" r="' + inner + '" fill="none" stroke="#0E0E10" stroke-opacity="0.15" stroke-width="' + width + '"/>' +
    '<circle cx="' + c + '" cy="' + c + '" r="' + inner + '" fill="none" stroke="#0E0E10" stroke-width="' + width + '" stroke-linecap="round"' +
    ' stroke-dasharray="' + (circle * score / 100).toFixed(1) + ' ' + circle.toFixed(1) + '" transform="rotate(-90 ' + c + ' ' + c + ')"/>' +
    '</svg><b style="font-size:' + (big ? 24 : 17) + 'px">' + score + (big ? "<small>of 100</small>" : "") + "</b>";
  return box;
}

function subtitle(c) {
  return "Year " + c.year + (c.major ? " · " + c.major : "");
}

function recCard(rec, index) {
  const c = rec.candidate;
  const card = el("article", "card rec");

  const head = el("div", "rec-head");
  const ava = el("div", "ava", c.name.charAt(0));
  ava.style.background = AVATAR_COLORS[index % AVATAR_COLORS.length];
  ava.setAttribute("aria-hidden", "true");
  const who = el("div", "grow");
  who.appendChild(el("h2", "rec-name", c.name));
  who.appendChild(el("div", "hint", subtitle(c)));
  head.append(ava, who, ringElement(rec.total, 64));
  card.appendChild(head);

  const tags = el("div", "tags");
  for (const t of rec.hits) tags.appendChild(el("span", t.startsWith("AI:") ? "tag ai" : "tag hit", t));
  for (const t of rec.misses) tags.appendChild(el("span", "tag miss", t));
  card.appendChild(tags);

  // Что нашёл ИИ: дословная цитата из примера кандидата
  if (rec.ai && rec.ai.level > 0) {
    const note = el("div", "ai-note");
    note.append(el("span", "ai-badge", "AI"), el("span", "", "“" + rec.ai.quote + "”"));
    card.appendChild(note);
  }

  if (rec.shortUnknowns.length) {
    card.appendChild(el("div", "unk", "Unknown: " + rec.shortUnknowns.join("; ")));
  }

  const go = el("a", "go", "View profile");
  go.href = "#candidate/" + c.id;
  card.appendChild(go);
  return card;
}

let recsRun = 0;   // номер последнего запуска: если экран перерисовали ещё раз, старый результат не показываем

async function renderRecs() {
  const run = ++recsRun;
  const list = $("recs-list");
  list.innerHTML = "";
  showError("recs-error", "");
  $("recs-project").textContent = appState.project.title;
  $("recs-ai-off").hidden = true;
  $("recs-empty").hidden = true;
  $("recs-loading").hidden = false;   // «ИИ читает примеры…»
  try {
    const recs = await computeRecs();
    if (run !== recsRun) return;
    list.innerHTML = "";
    $("recs-loading").hidden = true;
    $("recs-ai-off").hidden = !(recs.length && recs[0].ai === null);
    showTeamBox(recs.length > 0);
    recs.forEach((rec, i) => list.appendChild(recCard(rec, i)));
    $("recs-count").textContent = recs.length + " " + plural(recs.length, "candidate", "candidates", "candidates");
    $("recs-empty").hidden = recs.length > 0;
    $("recs-legend").hidden = recs.length === 0;
    logEvent("recs_viewed", {
      project_version: appState.projectVersion,
      shown: recs.map(r => ({ id: r.candidate.id, score: r.total, ai_level: r.ai ? r.ai.level : null })),
      ai: aiStatus
    });
  } catch (e) {
    console.error(e);
    if (run !== recsRun) return;
    $("recs-loading").hidden = true;
    showError("recs-error", "Couldn’t load candidates. Refresh the page. (" + e.message + ")");
  }
}

// 1 кандидат, 2 кандидата, 5 кандидатов
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// «Как считается подбор»: записываем, что человек раскрыл объяснение
let howLogged = false;
$("how").addEventListener("toggle", () => {
  if ($("how").open && !howLogged) {
    howLogged = true;
    logEvent("how_scoring_viewed");
  }
});


// ---------------------------------------------------------------------
// «Собери мне команду». Состав выбирает buildTeam (scoring.js) по навыкам,
// ИИ объясняет роли и как участники дополняют друг друга.
// Если ИИ не ответил — показываем ту же команду с объяснением по правилам.
// ---------------------------------------------------------------------
function teamKey() {
  return (appState.projectVersion || 0) + ":" + appState.projectSavedAt;
}

function showTeamBox(visible) {
  $("team-box").hidden = !visible;
  // Если команду для этой версии проекта уже собирали — показываем сразу
  const saved = appState.team && appState.team.key === teamKey() ? appState.team : null;
  $("team-cta").hidden = Boolean(saved);
  $("team-card").hidden = !saved;
  $("team-loading").hidden = true;
  if (saved) renderTeam(saved.ids, saved.explain);
}

async function askAiTeam(team) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const pr = appState.project;
    const response = await fetch(AI_URL, {
      method: "POST",
      signal: controller.signal,
      headers: dbHeaders(),
      body: JSON.stringify({
        mode: "team",
        project: { title: pr.title, description: pr.description, needed_skills: pr.needed_skills },
        members: team.members.map(m => ({
          id: m.rec.candidate.id,
          name: m.rec.candidate.name,
          brings: m.brings,
          skills: m.rec.matchedSkills,
          examples: m.rec.candidate.task_examples
        }))
      })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error((data && data.error) || ("code " + response.status));
    if (!data || !data.summary || !Array.isArray(data.roles)) throw new Error("incomplete AI answer");
    const roles = {};
    for (const r of data.roles) {
      const m = team.members.find(x => x.rec.candidate.id === r.id);
      if (!m) continue;
      // Вторая проверка цитаты — уже на сайте
      const quote = r.quote && quoteIsReal(r.quote, m.rec.candidate) ? r.quote : "";
      roles[r.id] = { role: String(r.role || "").slice(0, 60), quote: quote };
    }
    return { summary: String(data.summary).slice(0, 300), roles: roles };
  } finally {
    clearTimeout(timer);
  }
}

// Объяснение без ИИ — по правилам, чтобы команда показывалась всегда
function plainExplain(team) {
  const roles = {};
  for (const m of team.members) {
    const id = m.rec.candidate.id;
    roles[id] = {
      role: m.brings.length ? "covers: " + m.brings.join(", ").toLowerCase()
                            : "backup: " + m.rec.matchedSkills.join(", ").toLowerCase(),
      quote: ""
    };
  }
  return {
    summary: "Together they cover " + team.covered.length + " of " + appState.project.needed_skills.length + " needed skills.",
    roles: roles,
    plain: true
  };
}

let teamRunning = false;
$("team-build").addEventListener("click", async () => {
  if (teamRunning) return;
  teamRunning = true;
  $("team-cta").hidden = true;
  $("team-loading").hidden = false;
  const started = Date.now();
  let explain = null, aiError = null;
  try {
    const candidates = await loadCandidates();
    const team = buildTeam(candidates, appState.project, appState.profile, appState.sessionId, lastAi);
    try {
      explain = await askAiTeam(team);
      // EN version: the AI writes its explanations in Russian, so keep only its quotes
      const plainEn = plainExplain(team);
      explain.summary = plainEn.summary;
      for (const id of Object.keys(explain.roles || {})) if (plainEn.roles[id]) explain.roles[id].role = plainEn.roles[id].role;
    } catch (e) {
      console.warn("AI did not explain the team:", e.message);
      aiError = String(e.message).slice(0, 200);
      explain = plainExplain(team);
    }
    const ids = team.members.map(m => m.rec.candidate.id);
    // Запоминаем только ответ ИИ; запасное объяснение — нет, чтобы в следующий раз спросить ИИ снова
    if (!explain.plain) updateState({ team: { key: teamKey(), ids: ids, explain: explain } });
    $("team-loading").hidden = true;
    $("team-card").hidden = false;
    renderTeam(ids, explain);
    logEvent("team_built", {
      members: ids,
      covered: team.covered.length,
      needed: appState.project.needed_skills.length,
      ai: { ok: !explain.plain, ms: Date.now() - started, error: aiError }
    });
  } catch (e) {
    console.error(e);
    $("team-loading").hidden = true;
    $("team-cta").hidden = false;
    toast("Couldn’t build a team. Try again");
  } finally {
    teamRunning = false;
  }
});

function renderTeam(ids, explain) {
  const pr = appState.project;
  const members = ids.map(id => allRecs.find(r => r.candidate.id === id)).filter(Boolean);
  // Если кандидатов ещё не посчитали (открыли страницу заново) — показать нечего
  if (!members.length) { $("team-card").hidden = true; $("team-cta").hidden = false; return; }
  const covered = pr.needed_skills.filter(s => members.some(r => r.matchedSkills.includes(s)));
  const missing = pr.needed_skills.filter(s => !covered.includes(s));

  $("team-cover").textContent = covered.length + " of " + pr.needed_skills.length + " skills";
  $("team-summary").textContent = explain.summary;

  const list = $("team-members");
  list.innerHTML = "";
  members.forEach((rec, i) => {
    const c = rec.candidate;
    const role = explain.roles[c.id] || { role: "", quote: "" };
    const row = el("div", "member");
    const ava = el("div", "ava", c.name.charAt(0));
    ava.style.background = AVATAR_COLORS[i % AVATAR_COLORS.length];
    ava.setAttribute("aria-hidden", "true");
    const body = el("div", "member-body");
    const name = el("div", "member-name");
    const link = el("a", "", "Profile");
    link.href = "#candidate/" + c.id;
    link.setAttribute("aria-label", "Profile: " + c.name);
    name.append(el("b", "", c.name), link);
    body.appendChild(name);
    if (role.role) body.appendChild(el("div", "member-role", role.role));
    const tags = el("div", "tags");
    for (const s of rec.matchedSkills) tags.appendChild(el("span", "tag hit", s));
    body.appendChild(tags);
    if (role.quote) body.appendChild(el("div", "member-quote", "“" + role.quote + "”"));
    row.append(ava, body);
    list.appendChild(row);
  });

  $("team-missing").hidden = missing.length === 0;
  $("team-missing").textContent = missing.length
    ? "No candidate covers: " + missing.join(", ") + ". You will need to take this skill on yourself or keep looking."
    : "";

  // Риски считаются правилами из профилей (scoring.js), а не ИИ
  const risks = buildTeam(members.map(r => r.candidate), Object.assign({}, pr, { team_size: members.length + 1 }),
    appState.profile, appState.sessionId, lastAi).risks;
  $("team-risks-box").hidden = risks.length === 0;
  const ul = $("team-risks");
  ul.innerHTML = "";
  for (const r of risks) ul.appendChild(el("li", "", r));
  $("team-note").textContent = explain.plain
    ? "The AI did not answer this time: members are chosen by the skills in their profiles, explained by rules."
    : "Members are chosen by the skills in their profiles; the AI picked the quotes. AI can make mistakes: check the quotes against the profiles.";
}

const DRAFTS_TEXT = { true: "shares drafts", false: "shows finished work" };

function renderAiBlock(rec) {
  const c = rec.candidate;
  let reason, quote = "";
  if (rec.ai === null) reason = "The AI did not answer this time, so experience from task examples is not scored.";
  else if (c.task_examples.length === 0) reason = "No examples of completed tasks: the AI has nothing to compare with your project.";
  else if (rec.ai.level === 0) reason = "The AI found no work similar to your project in the task examples.";
  else {
    reason = (rec.ai.level === 2 ? "Has done very similar work." : "Has done similar work.");
    quote = "“" + rec.ai.quote + "”";
  }
  $("cand-ai-reason").textContent = reason;
  $("cand-ai-quote").textContent = quote;
}

async function renderCandidate(id) {
  // Если страницу открыли сразу по ссылке на кандидата — сначала считаем список
  if (!currentRecs.length) {
    try { await computeRecs(); } catch (e) { return goTo("recs"); }
  }
  const position = allRecs.findIndex(r => r.candidate.id === id);
  if (position === -1) return goTo("recs");   // такого кандидата нет в подборке
  const rec = allRecs[position];
  const c = rec.candidate;

  $("cand-name").textContent = c.name;
  $("cand-sub").textContent = subtitle(c) + " · looking for a team";
  $("cand-ring").replaceChildren(ringElement(rec.total, 96));

  const parts = $("cand-parts");
  parts.innerHTML = "";
  for (const [key, label] of PART_LABELS) {
    const row = el("div", "part");
    const track = el("div", "track");
    const fill = el("div", "fill");
    const value = rec.parts[key];   // null — ИИ не отвечал
    fill.style.width = Math.round(100 * (value || 0) / SCORE_WEIGHTS[key]) + "%";
    track.appendChild(fill);
    row.append(el("span", "", label), track, el("span", "val", (value === null ? "—" : value) + "/" + SCORE_WEIGHTS[key]));
    parts.appendChild(row);
  }

  renderAiBlock(rec);

  const examples = $("cand-examples");
  examples.innerHTML = "";
  if (c.task_examples.length === 0) {
    examples.appendChild(el("p", "hint", "No examples of completed tasks in the profile."));
  }
  for (const ex of c.task_examples) {
    const box = el("div", "ex");
    box.append(el("b", "", ex.task), el("span", "", ex.did));
    examples.appendChild(box);
  }

  const facts = $("cand-facts");
  facts.innerHTML = "";
  for (const s of c.skills) facts.appendChild(el("span", rec.matchedSkills.includes(s) ? "tag hit" : "tag", s));
  for (const t of [
    RHYTHM_SHORT[c.work_rhythm],
    COMM_LABEL[c.comm_pref],
    DRAFTS_TEXT[c.shares_drafts],
    "goal: " + GOAL_LABEL[c.goal],
    "roles: " + c.preferred_roles.join(", ").toLowerCase(),
    c.hours_per_week + " h/week until " + shortDate(c.available_until)
  ]) facts.appendChild(el("span", "tag", t));

  const unknowns = $("cand-unknowns");
  unknowns.innerHTML = "";
  for (const u of rec.unknowns) unknowns.appendChild(el("li", "", u));

  $("cand-prepare").href = "#talk/" + c.id;
  logEvent("candidate_opened", { position: position + 1, score: rec.total }, c.id);
}

// ---------------------------------------------------------------------
// 9. Чек-лист и письмо кандидату
// ---------------------------------------------------------------------
let talkRec = null;          // кому пишем сейчас
let talkDefaultBody = "";    // исходный текст письма — чтобы понять, правил ли его тестер

// "2026-12-10" → "10.12.2026"
function fullDate(iso) {
  const p = iso.split("-");
  return p[2] + "." + p[1] + "." + p[0];
}

// Черновик письма из данных проекта и того, что у кандидата совпало
function draftMail(rec) {
  const pr = appState.project;
  const need = rec.matchedSkills.map(s => s.toLowerCase()).join(", ");
  const subject = "Looking for a teammate: " + pr.title;
  const body =
    "Hi! I found you on TEAMDER, a teammate-finding service. " +
    "I’m working on the project “" + pr.title + "”" + (pr.course ? " for the course “" + pr.course + "”" : "") +
    ", deadline " + fullDate(pr.deadline) + ". " +
    "I need someone who can: " + need + ". " +
    "Do you have time for a quick chat or call this week?";
  return { subject: subject, body: body };
}

// Ссылки, которые открывают готовое письмо.
// mailto: — почтовое приложение телефона (в том числе Outlook).
// outlook.office.com — Outlook в браузере для университетских аккаунтов.
// На этапе A не используются: у демо-кандидатов нет настоящих адресов.
function mailLinks(to, subject, body) {
  const q = "subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  return {
    app: "mailto:" + encodeURIComponent(to) + "?" + q,
    web: "https://outlook.office.com/mail/deeplink/compose?to=" + encodeURIComponent(to) + "&" + q
  };
}

async function renderTalk(id) {
  if (!currentRecs.length) {
    try { await computeRecs(); } catch (e) { return goTo("recs"); }
  }
  const rec = allRecs.find(r => r.candidate.id === id);
  if (!rec) return goTo("recs");
  const c = rec.candidate;

  // Новый кандидат — чистый чек-лист и свежий черновик письма
  if (!talkRec || talkRec.candidate.id !== id) {
    for (const box of $("checklist").querySelectorAll("input")) box.checked = false;
    const mail = draftMail(rec);
    talkDefaultBody = mail.body;
    $("mail-subject").textContent = mail.subject;
    $("mail-body").value = mail.body;
  }
  talkRec = rec;
  $("talk-name").textContent = c.name;
  $("talk-back").href = "#candidate/" + c.id;
  $("mail-to").textContent = c.contact.value;
  logEvent("checklist_viewed", {}, c.id);
}

async function contactClicked(channel) {
  const c = talkRec.candidate;
  const body = $("mail-body").value.trim();
  await logEvent("contact_clicked", {
    channel: channel,                                                      // "mail_app" или "outlook_web"
    checked_items: $("checklist").querySelectorAll("input:checked").length,
    text_edited: body !== talkDefaultBody,
    is_synthetic: c.is_synthetic === true,
    score: talkRec.total,
    ai_level: talkRec.ai ? talkRec.ai.level : null
  }, c.id);

  if (c.is_synthetic) {
    // Демо-кандидат: письмо не открываем, объясняем почему и задаём два вопроса
    askWhy(talkRec);
    return;
  }
  const links = mailLinks(c.contact.value, $("mail-subject").textContent, body);
  if (channel === "mail_app") location.href = links.app;
  else window.open(links.web, "_blank", "noopener");
}

$("mail-app").addEventListener("click", () => contactClicked("mail_app"));
$("mail-web").addEventListener("click", () => contactClicked("outlook_web"));

// Окно поверх экрана. Старые браузеры без showModal просто покажут его.
function openDialog(d) {
  if (typeof d.showModal === "function") d.showModal();
  else d.setAttribute("open", "");
}
function closeDialog(d) {
  if (typeof d.close === "function") d.close();
  else d.removeAttribute("open");
}
// ---------------------------------------------------------------------
// 10. Два вопроса после выбора — главный замер этапа A:
//     может ли человек объяснить выбор и назвать, чего не хватило
// ---------------------------------------------------------------------
let answerFor = null;   // о каком кандидате спрашиваем; null — уже ответили

function askWhy(rec) {
  const c = rec.candidate;
  answerFor = {
    id: c.id,
    score: rec.total,
    position: allRecs.findIndex(r => r.candidate.id === c.id) + 1,
    aiLevel: rec.ai ? rec.ai.level : null
  };
  $("demo-text").textContent = c.name + " is a demo profile: this person doesn’t exist, so the email won’t be sent. " +
    "We have counted your choice. Answer two short questions so we can see whether matching works.";
  $("why-label").textContent = "Why " + c.name + "?";
  $("why").value = "";
  $("missing").value = "";
  openDialog($("demo-dialog"));
}

function saveAnswer(why, missing, skipped) {
  if (!answerFor) return;           // защита от двойной записи
  const a = answerFor;
  answerFor = null;
  logEvent("choice_explained", {
    skipped: skipped,
    why: why,
    missing: missing,
    score: a.score,
    ai_level: a.aiLevel,
    position: a.position
  }, a.id);
}

$("answer-send").addEventListener("click", () => {
  const why = $("why").value.trim();
  const missing = $("missing").value.trim();
  if (!why && !missing) {
    toast("Write at least one answer or tap “Skip”");
    return;
  }
  saveAnswer(why, missing, false);
  closeDialog($("demo-dialog"));
  toast("Thank you! Answer saved");
  goTo("recs");
});

$("answer-skip").addEventListener("click", () => {
  saveAnswer("", "", true);
  closeDialog($("demo-dialog"));
});

// Окно закрыли кнопкой «Назад» на телефоне или клавишей Esc — считаем пропуском
$("demo-dialog").addEventListener("close", () => saveAnswer("", "", true));

// ---------------------------------------------------------------------
// 11. Мои данные и удаление
// ---------------------------------------------------------------------
function renderDataScreen() {
  const list = $("data-list");
  list.innerHTML = "";
  const lines = [];
  const p = appState.profile;
  if (p && appState.profileSavedAt) {
    lines.push("Profile: year " + p.year + (p.major ? ", " + p.major : "") +
      ", skills: " + p.skills.length + ", task examples: " + p.task_examples.length);
  } else {
    lines.push("No profile yet");
  }
  if (appState.project && appState.projectSavedAt) {
    lines.push("Project “" + appState.project.title + "”");
  }
  lines.push("Consent and your activity on the site");
  for (const text of lines) {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  }
  $("data-back").href = "#" + homeScreen();
  showError("data-error", "");
}

$("delete-data").addEventListener("click", async () => {
  if (!confirm("Delete all your data? This cannot be undone.")) return;
  const button = $("delete-data");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    await deleteMyData(appState.sessionId);
    resetState();
    // Перезагружаем страницу, чтобы очистить формы: следующий человек
    // на этом телефоне начнёт с нуля. Флажок нужен, чтобы после
    // перезагрузки показать сообщение «Данные удалены».
    try { sessionStorage.setItem("justDeleted", "1"); } catch (e) {}
    location.hash = "#consent";
    location.reload();
  } catch (e) {
    console.error(e);
    showError("data-error", "Couldn’t delete. Check your internet and try again. (" + e.message + ")");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
});

// ---------------------------------------------------------------------
// 12. Запуск
// ---------------------------------------------------------------------
fillFormsFromProfile(appState.profile);
fillProjectForm(appState.project);
if (appState.consentAt) logEvent("session_started");
window.addEventListener("hashchange", showScreen);
showScreen();
try {
  if (sessionStorage.getItem("justDeleted")) {
    sessionStorage.removeItem("justDeleted");
    toast("Data deleted");
  }
} catch (e) {}
