const ISSUES = [
  ["NW-101", "Checkout totals drift by one cent on split payments", "prog", ["Bug"], 3, "MR"],
  ["NW-104", "Add keyboard shortcuts to the command palette", "todo", ["Feature", "Design"], 0, "JA"],
  ["NW-108", "Migrate webhook retries to the new queue", "review", ["Infra"], 2, "TK"],
  ["NW-112", "Empty state copy for archived projects", "done", [], 0, "LS"],
  ["NW-115", "Investigate slow cold start on the reporting dashboard", "prog", ["Performance", "Bug"], 1, "MR"],
  ["NW-119", "Support CSV export with custom column order", "todo", ["Feature"], 2, "JA"],
  ["NW-123", "Fix focus ring clipped inside modal dialogs", "review", ["Accessibility"], 0, "TK"],
];
const PRIO = ["No priority", "Low", "High", "Urgent"];
const prio = (p) => `<span class="prio p${p}" aria-label="${PRIO[p]}"><i></i><i></i><i></i></span>`;
const list = document.querySelector(".issues");
list.innerHTML = ISSUES.map(([key, title, st, labels, p, who], i) => `
  <li class="issue" data-i="${i}" tabindex="0">
    <span class="st ${st}" aria-hidden="true"></span><span class="key">${key}</span><span class="title">${title}</span>
    <span class="meta"><span class="pills">${labels.map((l) => `<span class="pill ${l}">${l}</span>`).join("")}</span>${prio(p)}<span class="av">${who}</span></span>
  </li>`).join("");
const detail = document.querySelector(".detail");
function open(i) {
  const [key, title, , labels, p] = ISSUES[i];
  list.querySelectorAll(".issue").forEach((li) => li.classList.toggle("sel", li.dataset.i === String(i)));
  detail.querySelector(".d-key").textContent = key;
  detail.querySelector(".d-title").textContent = title;
  detail.querySelector(".d-status").value = "In review";
  detail.querySelector(".d-prio").innerHTML = `${prio(p)}${PRIO[p]}`;
  detail.querySelector(".d-labels").innerHTML = labels.map((l) => `<span class="pill ${l}">${l}</span>`).join("");
  detail.querySelector(".d-desc").textContent = i === 2
    ? "The legacy worker drops retries after a deploy. Moving them to the durable queue keeps ordering and adds backoff."
    : "";
  detail.hidden = false;
}
list.addEventListener("click", (e) => { const li = e.target.closest(".issue"); if (li) open(Number(li.dataset.i)); });
list.addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.closest(".issue") && open(Number(e.target.closest(".issue").dataset.i)); });
document.querySelector(".detail-close").addEventListener("click", () => { detail.hidden = true; list.querySelectorAll(".sel").forEach((n) => n.classList.remove("sel")); });
