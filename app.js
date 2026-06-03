/* ================================================================
   Money Counter — app logic
   Vanilla JS, no dependencies. State persisted to localStorage.
   ================================================================ */

(() => {
  "use strict";

  /** @typedef {{ id: string, sign: '+'|'-', amount: number, ts: number }} Entry */

  const STORAGE_KEY = "money-counter.v1";
  const MAX_ENTRIES = 500;

  /** @type {{ entries: Entry[] }} */
  let state = { entries: [] };

  // ----- DOM -----
  const $ = (sel) => document.querySelector(sel);
  const totalEl = $("#total-amount");
  const listEl = $("#history-list");
  const emptyEl = $("#history-empty");
  const amountInput = $("#amount");
  const submitBtn = $("#submit");
  const signAdd = $("#sign-add");
  const signSub = $("#sign-sub");
  const saveBtn = $("#save-btn");
  const loadBtn = $("#load-btn");
  const clearBtn = $("#clear-btn");
  const fileInput = $("#file-input");
  const vcToggle = $("#vc-toggle");
  const vcBody = $("#vc-body");
  const toast = $("#toast");

  // ----- Persistence -----
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.entries)) {
        state.entries = parsed.entries
          .filter(
            (e) =>
              e &&
              typeof e.id === "string" &&
              (e.sign === "+" || e.sign === "-") &&
              Number.isFinite(e.amount) &&
              e.amount >= 0
          )
          .map((e) => ({
            id: e.id,
            sign: e.sign,
            amount: Number(e.amount),
            ts: Number(e.ts) || Date.now(),
          }))
          .slice(-MAX_ENTRIES);
      }
    } catch (err) {
      console.warn("Could not load saved state:", err);
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Could not save state:", err);
      showToast("Couldn't save to this browser", true);
    }
  }

  // ----- Math / formatting -----
  function total() {
    return state.entries.reduce((sum, e) => sum + (e.sign === "+" ? e.amount : -e.amount), 0);
  }

  function formatMoney(n) {
    const sign = n < 0 ? "-" : "";
    const abs = Math.abs(n);
    // kid-friendly: always show 2 decimals, but trim trailing .00
    const fixed = abs.toFixed(2);
    const trimmed = fixed.endsWith(".00") ? fixed.slice(0, -3) : fixed;
    return sign + "$" + trimmed;
  }

  function parseAmount(input) {
    if (typeof input !== "string") return NaN;
    const cleaned = input.replace(/[$,\s]/g, "").trim();
    if (cleaned === "") return NaN;
    if (!/^-?\d*(\.\d{0,2})?$/.test(cleaned)) return NaN;
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n < 0) return NaN;
    return Math.round(n * 100) / 100;
  }

  // ----- Rendering -----
  function renderTotal() {
    const t = total();
    totalEl.textContent = formatMoney(t);
    totalEl.classList.toggle("is-positive", t > 0);
    totalEl.classList.toggle("is-zero", t === 0);
    totalEl.classList.toggle("is-negative", t < 0);
  }

  function renderHistory() {
    listEl.innerHTML = "";
    if (state.entries.length === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    // newest first for readability
    const frag = document.createDocumentFragment();
    [...state.entries].reverse().forEach((e) => {
      const li = document.createElement("li");
      li.className = "entry " + (e.sign === "+" ? "is-add" : "is-sub");
      // tiny random rotation for the wobbly hand-drawn look
      const rot = ((Math.random() - 0.5) * 3).toFixed(2);
      li.style.setProperty("--rot", rot + "deg");
      li.dataset.id = e.id;

      const sign = document.createElement("span");
      sign.className = "sign";
      sign.textContent = e.sign === "+" ? "+" : "−";

      const dollar = document.createElement("span");
      dollar.className = "sign";
      dollar.textContent = "$";

      const amt = document.createElement("span");
      amt.className = "amount";
      amt.textContent = e.amount.toFixed(2).replace(/\.00$/, "");

      li.append(sign, dollar, amt);
      frag.appendChild(li);
    });
    listEl.appendChild(frag);
  }

  function render() {
    renderTotal();
    renderHistory();
  }

  // ----- Actions -----
  function addTransaction(sign, amount) {
    const entry = {
      id:
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2, 8),
      sign,
      amount,
      ts: Date.now(),
    };
    state.entries.push(entry);
    if (state.entries.length > MAX_ENTRIES) {
      state.entries.splice(0, state.entries.length - MAX_ENTRIES);
    }
    persist();
    render();
  }

  function currentSign() {
    return signSub.checked ? "-" : "+";
  }

  function handleSubmit() {
    const amount = parseAmount(amountInput.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Type a number first! 💭", true);
      amountInput.focus();
      return;
    }
    addTransaction(currentSign(), amount);
    amountInput.value = "";
    amountInput.focus();
    showToast(currentSign() === "+" ? "Added! 🟢" : "Subtracted! 🔴");
  }

  // ----- Toast -----
  let toastTimer = 0;
  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.classList.toggle("is-error", isError);
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
  }

  // ----- Save / Load files -----
  function downloadSave() {
    const payload = {
      app: "money-counter",
      version: 1,
      savedAt: new Date().toISOString(),
      entries: state.entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `money-counter-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Saved! ⬇️");
  }

  function triggerLoad() {
    fileInput.value = "";
    fileInput.click();
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ""));
        if (!data || !Array.isArray(data.entries)) {
          throw new Error("Not a money-counter save file");
        }
        const cleaned = data.entries
          .filter(
            (e) =>
              e &&
              (e.sign === "+" || e.sign === "-") &&
              Number.isFinite(Number(e.amount)) &&
              Number(e.amount) >= 0
          )
          .map((e) => ({
            id: String(e.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
            sign: e.sign,
            amount: Math.round(Number(e.amount) * 100) / 100,
            ts: Number(e.ts) || Date.now(),
          }))
          .slice(-MAX_ENTRIES);
        if (cleaned.length === 0) {
          showToast("No valid entries in that file", true);
          return;
        }
        state.entries = cleaned;
        persist();
        render();
        showToast(`Loaded ${cleaned.length} entr${cleaned.length === 1 ? "y" : "ies"}! ⬆️`);
      } catch (err) {
        console.warn(err);
        showToast("That file doesn't look right", true);
      }
    };
    reader.onerror = () => showToast("Couldn't read the file", true);
    reader.readAsText(file);
  }

  function clearAll() {
    if (state.entries.length === 0) {
      showToast("Already empty ✨");
      return;
    }
    const ok = window.confirm("Clear all money and history? This cannot be undone.");
    if (!ok) return;
    state.entries = [];
    persist();
    render();
    showToast("Cleared 🧽");
  }

  // ----- Vibe-code toggle -----
  function toggleVibe() {
    const isOpen = !vcBody.hidden;
    vcBody.hidden = isOpen;
    vcToggle.setAttribute("aria-expanded", String(!isOpen));
  }

  // ----- Events -----
  function bind() {
    submitBtn.addEventListener("click", handleSubmit);
    amountInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      }
    });
    // Keep input tidy: only digits, one dot, max 2 decimals
    amountInput.addEventListener("input", () => {
      let v = amountInput.value;
      v = v.replace(/[^\d.]/g, "");
      const parts = v.split(".");
      if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
      if (v.includes(".")) {
        const [whole, dec = ""] = v.split(".");
        v = whole + "." + dec.slice(0, 2);
      }
      if (v !== amountInput.value) amountInput.value = v;
    });

    saveBtn.addEventListener("click", downloadSave);
    loadBtn.addEventListener("click", triggerLoad);
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      handleFile(file);
    });
    clearBtn.addEventListener("click", clearAll);
    vcToggle.addEventListener("click", toggleVibe);

    // Drag-and-drop a save file anywhere on the board
    const board = $("#board");
    ["dragenter", "dragover"].forEach((evt) =>
      board.addEventListener(evt, (e) => {
        e.preventDefault();
      })
    );
    board.addEventListener("drop", (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFile(file);
    });
  }

  // ----- Init -----
  load();
  render();
  bind();
  amountInput.focus();
})();
