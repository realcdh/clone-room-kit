// Clean-room implementation of the public TodoMVC behaviour spec.
const KEY = "todos-rehearsal";
const $ = (s) => document.querySelector(s);

let todos = load();
let route = currentRoute();
let editingId = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((t) => t && typeof t.title === "string") : [];
  } catch {
    return [];
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(todos)); } catch { /* storage full: keep in memory */ }
}
function currentRoute() {
  const h = location.hash.replace(/^#!?\/?/, "");
  return h === "active" || h === "completed" ? h : "all";
}
const visible = () => todos.filter((t) => route === "all" || (route === "active" ? !t.completed : t.completed));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function commit() { save(); render(); }

function itemNode(t) {
  const li = document.createElement("li");
  li.dataset.id = t.id;
  if (t.completed) li.classList.add("completed");
  if (t.id === editingId) li.classList.add("editing");
  const view = document.createElement("div");
  view.className = "view";
  const toggle = Object.assign(document.createElement("input"), { className: "toggle", type: "checkbox", checked: t.completed });
  toggle.setAttribute("aria-label", `Toggle ${t.title}`);
  const label = document.createElement("label");
  label.textContent = t.title;
  const destroy = Object.assign(document.createElement("button"), { className: "destroy" });
  destroy.setAttribute("aria-label", `Delete ${t.title}`);
  view.append(toggle, label, destroy);
  const edit = Object.assign(document.createElement("input"), { className: "edit", value: t.title });
  edit.setAttribute("aria-label", "Edit todo");
  li.append(view, edit);
  return li;
}

function render() {
  const list = $(".todo-list");
  list.replaceChildren(...visible().map(itemNode));
  const left = todos.filter((t) => !t.completed).length;
  $(".main").hidden = $(".footer").hidden = todos.length === 0;
  $(".toggle-all").checked = todos.length > 0 && left === 0;
  $(".todo-count").innerHTML = `<strong>${left}</strong> item${left === 1 ? "" : "s"} left`;
  $(".clear-completed").hidden = todos.length === left;
  document.querySelectorAll(".filters a").forEach((a) => {
    const r = a.getAttribute("href").replace("#/", "") || "all";
    a.classList.toggle("selected", r === route);
  });
  if (editingId) {
    const input = list.querySelector(`li[data-id="${CSS.escape(editingId)}"] .edit`);
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
}

function finishEdit(input, keep) {
  const id = input.closest("li").dataset.id;
  if (editingId !== id) return;
  editingId = null;
  if (keep) {
    const title = input.value.trim();
    todos = title ? todos.map((t) => (t.id === id ? { ...t, title } : t)) : todos.filter((t) => t.id !== id);
  }
  commit();
}

$(".new-todo").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  const title = e.target.value.trim();
  if (!title) return;
  todos = [{ id: uid(), title, completed: false }, ...todos];
  e.target.value = "";
  commit();
});
$(".toggle-all").addEventListener("change", (e) => {
  todos = todos.map((t) => ({ ...t, completed: e.target.checked }));
  commit();
});
$(".clear-completed").addEventListener("click", () => {
  todos = todos.filter((t) => !t.completed);
  commit();
});
const list = $(".todo-list");
list.addEventListener("change", (e) => {
  if (!e.target.matches(".toggle")) return;
  const id = e.target.closest("li").dataset.id;
  todos = todos.map((t) => (t.id === id ? { ...t, completed: e.target.checked } : t));
  commit();
});
list.addEventListener("click", (e) => {
  if (!e.target.matches(".destroy")) return;
  const id = e.target.closest("li").dataset.id;
  todos = todos.filter((t) => t.id !== id);
  commit();
});
list.addEventListener("dblclick", (e) => {
  if (!e.target.matches("label")) return;
  editingId = e.target.closest("li").dataset.id;
  render();
});
list.addEventListener("keydown", (e) => {
  if (!e.target.matches(".edit")) return;
  if (e.key === "Enter") finishEdit(e.target, true);
  if (e.key === "Escape") finishEdit(e.target, false);
});
list.addEventListener("focusout", (e) => {
  if (e.target.matches(".edit")) finishEdit(e.target, true);
});
window.addEventListener("hashchange", () => { route = currentRoute(); render(); });
window.addEventListener("storage", (e) => { if (e.key === KEY) { todos = load(); render(); } });

render();
