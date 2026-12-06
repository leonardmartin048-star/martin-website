// Change this to your own currency code, e.g. "EUR", "KES", "TZS"
const CURRENCY = "USD";

const INCOME_CATS = ["Salary", "Freelance", "Business", "Gift", "Other"];
const EXPENSE_CATS = ["Food", "Transport", "Housing", "Bills", "Health", "Fun", "Other"];

const $ = (sel) => document.querySelector(sel);
const money = (n) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: CURRENCY }).format(n);

// ---------- storage (safe if the browser blocks it) ----------
const KEY = "pocketwise-data";
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
}
let state = load() || { income: [], expenses: [], budget: 0 };

// ---------- pop-ups ----------
document.querySelectorAll("dialog").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // click outside to close
  d.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => d.close()));
});

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function confirmBox(title, text, yesLabel, onYes) {
  $("#confirm-title").textContent = title;
  $("#confirm-text").textContent = text;
  $("#confirm-yes").textContent = yesLabel;
  $("#confirm-yes").onclick = () => { $("#confirm-dialog").close(); onYes(); };
  $("#confirm-dialog").showModal();
}

function showError(id, msg, formEl) {
  $(id).textContent = msg;
  formEl.classList.remove("shake");
  void formEl.offsetWidth; // restart animation
  formEl.classList.add("shake");
}

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// ---------- login ----------
$("#toggle-pw").addEventListener("click", () => {
  const pw = $("#password");
  const hidden = pw.type === "password";
  pw.type = hidden ? "text" : "password";
  $("#toggle-pw").textContent = hidden ? "Hide" : "Show";
});

$("#login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#email").value.trim();
  const pass = $("#password").value;
  if (!validEmail(email)) return showError("#login-error", "Enter a valid email address.", $("#login-form"));
  if (pass.length < 6) return showError("#login-error", "Your password needs at least 6 characters.", $("#login-form"));

  $("#login-error").textContent = "";
  const name = email.split("@")[0].replace(/[._-]+/g, " ");
  $("#greeting").textContent = "Hello, " + name.charAt(0).toUpperCase() + name.slice(1);
  $("#login-view").hidden = true;
  $("#app-view").hidden = false;
  $("#password").value = "";
  render();
  toast("Signed in");
});

$("#logout-btn").addEventListener("click", () =>
  confirmBox("Log out?", "Your entries stay saved on this device.", "Log out", () => {
    $("#app-view").hidden = true;
    $("#login-view").hidden = false;
    toast("Logged out");
  })
);

// forgot password
$("#forgot-btn").addEventListener("click", () => {
  $("#forgot-email").value = $("#email").value;
  $("#forgot-error").textContent = "";
  $("#forgot-dialog").showModal();
});
$("#forgot-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#forgot-email").value.trim();
  if (!validEmail(email)) return showError("#forgot-error", "Enter a valid email address.", $("#forgot-form"));
  $("#forgot-dialog").close();
  toast("Reset link sent to " + email + " (demo)");
});

// ---------- add income / expense ----------
let entryType = "income";

function openEntry(type) {
  entryType = type;
  $("#entry-title").textContent = type === "income" ? "Add income" : "Add expense";
  const cats = type === "income" ? INCOME_CATS : EXPENSE_CATS;
  $("#entry-cat").innerHTML = cats.map((c) => `<option>${c}</option>`).join("");
  $("#entry-desc").value = "";
  $("#entry-amount").value = "";
  $("#entry-date").value = new Date().toISOString().slice(0, 10);
  $("#entry-error").textContent = "";
  $("#entry-dialog").showModal();
  $("#entry-desc").focus();
}
$("#add-income").addEventListener("click", () => openEntry("income"));
$("#add-expense").addEventListener("click", () => openEntry("expense"));

$("#entry-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const desc = $("#entry-desc").value.trim();
  const amount = parseFloat($("#entry-amount").value);
  if (!desc) return showError("#entry-error", "Add a short description.", $("#entry-form"));
  if (!(amount > 0)) return showError("#entry-error", "Enter an amount greater than 0.", $("#entry-form"));

  const item = {
    id: Date.now(),
    desc,
    amount,
    cat: $("#entry-cat").value,
    date: $("#entry-date").value || new Date().toISOString().slice(0, 10),
  };
  (entryType === "income" ? state.income : state.expenses).unshift(item);
  save();
  $("#entry-dialog").close();
  render();

  if (entryType === "income") return toast("Income added");
  toast("Expense added");
  const spent = sum(state.expenses);
  if (state.budget > 0 && spent > state.budget) toast("You're over your monthly budget");
});

// ---------- budget ----------
$("#budget-btn").addEventListener("click", () => {
  $("#budget-input").value = state.budget || "";
  $("#budget-error").textContent = "";
  $("#budget-dialog").showModal();
});
$("#budget-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = parseFloat($("#budget-input").value);
  if (!(v >= 0)) return showError("#budget-error", "Enter a budget of 0 or more.", $("#budget-form"));
  state.budget = v;
  save();
  $("#budget-dialog").close();
  render();
  toast("Budget saved");
});

// ---------- rendering ----------
const sum = (list) => list.reduce((t, i) => t + i.amount, 0);

function deleteItem(type, id) {
  confirmBox("Delete this entry?", "This can't be undone.", "Delete", () => {
    state[type] = state[type].filter((i) => i.id !== id);
    save();
    render();
    toast("Entry deleted");
  });
}

function renderList(el, items, type, cls) {
  el.innerHTML = "";
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = type === "income" ? "No income yet. Add your first one." : "No expenses yet. Add what you spend.";
    el.appendChild(li);
    return;
  }
  items.forEach((i) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = i.desc;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = i.cat + " · " + i.date;
    name.appendChild(meta);

    const amt = document.createElement("span");
    amt.className = "amt " + cls;
    amt.textContent = (type === "income" ? "+" : "−") + money(i.amount);

    const del = document.createElement("button");
    del.className = "del";
    del.setAttribute("aria-label", "Delete " + i.desc);
    del.textContent = "×";
    del.addEventListener("click", () => deleteItem(type === "income" ? "income" : "expenses", i.id));

    li.append(name, amt, del);
    el.appendChild(li);
  });
}

function render() {
  const inc = sum(state.income);
  const exp = sum(state.expenses);
  $("#total-income").textContent = money(inc);
  $("#total-expense").textContent = money(exp);
  $("#balance").textContent = money(inc - exp);
  $("#month-label").textContent = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });

  // budget bar
  const bar = $("#budget-bar");
  if (state.budget > 0) {
    const pct = (exp / state.budget) * 100;
    bar.style.width = Math.min(pct, 100) + "%";
    bar.className = "fill" + (pct > 100 ? " over" : pct >= 80 ? " warn" : "");
    const left = state.budget - exp;
    $("#budget-text").textContent =
      left >= 0 ? money(exp) + " of " + money(state.budget) + " spent · " + money(left) + " left"
                : money(-left) + " over your " + money(state.budget) + " budget";
  } else {
    bar.style.width = "0";
    $("#budget-text").textContent = "No budget set. Choose “Set monthly budget”.";
  }

  renderList($("#income-list"), state.income, "income", "pos");
  renderList($("#expense-list"), state.expenses, "expense", "neg");

  // category breakdown
  const box = $("#categories");
  box.innerHTML = "";
  if (!state.expenses.length) {
    box.innerHTML = '<p class="muted">Your spending breakdown appears here after you add an expense.</p>';
    return;
  }
  const totals = {};
  state.expenses.forEach((i) => (totals[i.cat] = (totals[i.cat] || 0) + i.amount));
  Object.entries(totals).sort((a, b) => b[1] - a[1]).forEach(([cat, amt]) => {
    const row = document.createElement("div");
    row.className = "cat-row";
    row.innerHTML = '<span></span><div class="track"><div class="fill"></div></div><span></span>';
    row.children[0].textContent = cat;
    row.querySelector(".fill").style.width = (amt / exp) * 100 + "%";
    row.children[2].textContent = money(amt);
    box.appendChild(row);
  });
}