/* GravityTavern interaction helpers.
 * In-app dialogs (native confirm and prompt are blocked inside IDE webviews),
 * card action menus, quick replies, scroll-to-latest and keyboard shortcuts.
 * Kept apart from app.js so later features can plug in here. Strict ES2018. */
import { t } from "/i18n.js?v=4.2.0";

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function icon(id) {
  return '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>';
}

function lsGet(key, fallback) {
  try {
    const v = window.localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch (err) {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    if (value == null || value === "") window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch (err) {
    /* storage unavailable */
  }
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* Keep Tab inside an open overlay. */
export function trapFocus(e, container) {
  if (!container) return;
  const nodes = Array.prototype.filter.call(container.querySelectorAll(FOCUSABLE), (n) => n.offsetParent !== null && !n.classList.contains("hidden"));
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  const active = document.activeElement;
  if (!container.contains(active)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

function focusSafely(node) {
  if (!node || typeof node.focus !== "function" || !document.contains(node)) return;
  try {
    node.focus({ preventScroll: true });
  } catch (err) {
    node.focus();
  }
}

/* ---------- dialogs ---------- */
let dlg = null;
let dlgQueue = Promise.resolve();

function ensureDialog() {
  if (dlg) return dlg;
  const backdrop = document.createElement("div");
  backdrop.className = "ui-dialog-backdrop hidden";
  backdrop.id = "uiDialogBackdrop";
  backdrop.innerHTML =
    '<div class="ui-dialog" role="dialog" aria-modal="true" aria-labelledby="uiDialogTitle">' +
    '<h2 class="ui-dialog-title" id="uiDialogTitle"></h2>' +
    '<div class="ui-dialog-body" id="uiDialogBody"></div>' +
    '<input class="ui-dialog-input" id="uiDialogInput" type="text" autocomplete="off" />' +
    '<textarea class="ui-dialog-input ui-dialog-area" id="uiDialogArea" rows="6"></textarea>' +
    '<div class="ui-dialog-extra" id="uiDialogExtra"></div>' +
    '<div class="ui-dialog-actions">' +
    '<button class="btn-sm" type="button" id="uiDialogCancel"></button>' +
    '<button class="btn-sm primary" type="button" id="uiDialogOk"></button>' +
    "</div></div>";
  document.body.appendChild(backdrop);
  dlg = {
    backdrop,
    box: backdrop.querySelector(".ui-dialog"),
    title: backdrop.querySelector("#uiDialogTitle"),
    body: backdrop.querySelector("#uiDialogBody"),
    input: backdrop.querySelector("#uiDialogInput"),
    area: backdrop.querySelector("#uiDialogArea"),
    extra: backdrop.querySelector("#uiDialogExtra"),
    ok: backdrop.querySelector("#uiDialogOk"),
    cancel: backdrop.querySelector("#uiDialogCancel"),
  };
  return dlg;
}

function runDialog(opts) {
  return new Promise((resolve) => {
    const d = ensureDialog();
    const mode = opts.mode || "confirm";
    const isPrompt = mode === "prompt";
    const field = opts.multiline ? d.area : d.input;
    d.title.textContent = opts.title || "";
    d.title.classList.toggle("hidden", !opts.title);
    d.body.textContent = opts.body || "";
    d.body.classList.toggle("hidden", !opts.body);
    d.input.classList.toggle("hidden", !isPrompt || Boolean(opts.multiline));
    d.area.classList.toggle("hidden", !isPrompt || !opts.multiline);
    d.extra.innerHTML = opts.extraHtml || "";
    d.extra.classList.toggle("hidden", !opts.extraHtml);
    if (isPrompt) {
      field.value = opts.value == null ? "" : String(opts.value);
      field.placeholder = opts.placeholder || "";
      if (!opts.multiline) {
        d.input.type = opts.inputType || "text";
        ["min", "max", "inputmode"].forEach((k) => {
          if (opts[k] != null) d.input.setAttribute(k, String(opts[k]));
          else d.input.removeAttribute(k);
        });
      }
      field.setAttribute("aria-label", opts.title || opts.body || "");
    }
    d.ok.textContent = opts.okText || t("dlgOk");
    d.cancel.textContent = opts.cancelText || t("dlgCancel");
    d.cancel.classList.toggle("hidden", mode === "alert");
    d.ok.classList.toggle("danger", Boolean(opts.danger));
    d.box.setAttribute("role", mode === "alert" || opts.danger ? "alertdialog" : "dialog");
    const returnFocus = document.activeElement;
    let done = false;

    function finish(value) {
      if (done) return;
      done = true;
      document.removeEventListener("keydown", onKey, true);
      d.backdrop.removeEventListener("mousedown", onBackdrop);
      d.ok.removeEventListener("click", onOk);
      d.cancel.removeEventListener("click", onCancel);
      d.backdrop.classList.add("hidden");
      document.body.classList.remove("ui-dialog-open");
      focusSafely(returnFocus);
      resolve(value);
    }
    function collect() {
      if (!isPrompt) return true;
      if (typeof opts.collect === "function") return opts.collect(field.value, d.extra);
      return field.value;
    }
    function onOk() {
      finish(collect());
    }
    function onCancel() {
      finish(isPrompt ? null : false);
    }
    function onBackdrop(e) {
      if (e.target === d.backdrop && mode !== "alert") onCancel();
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (mode === "alert") onOk();
        else onCancel();
        return;
      }
      if (e.key === "Tab") {
        trapFocus(e, d.box);
        return;
      }
      if (e.key === "Enter" && isPrompt && !opts.multiline && e.target === d.input && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        onOk();
      }
      if (e.key === "Enter" && isPrompt && opts.multiline && e.target === d.area && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onOk();
      }
    }
    document.addEventListener("keydown", onKey, true);
    d.backdrop.addEventListener("mousedown", onBackdrop);
    d.ok.addEventListener("click", onOk);
    d.cancel.addEventListener("click", onCancel);
    d.backdrop.classList.remove("hidden");
    document.body.classList.add("ui-dialog-open");
    requestAnimationFrame(() => {
      if (isPrompt) {
        focusSafely(field);
        if (!opts.multiline && typeof field.select === "function") field.select();
      } else {
        focusSafely(opts.danger ? d.cancel : d.ok);
      }
    });
  });
}

function openDialog(opts) {
  const p = dlgQueue.then(() => runDialog(opts));
  dlgQueue = p.then(() => undefined, () => undefined);
  return p;
}

export function uiConfirm(opts) {
  return openDialog(Object.assign({ mode: "confirm" }, typeof opts === "string" ? { body: opts } : opts));
}

export function uiPrompt(opts) {
  return openDialog(Object.assign({ mode: "prompt" }, opts));
}

export function uiAlert(opts) {
  return openDialog(Object.assign({ mode: "alert" }, typeof opts === "string" ? { body: opts } : opts));
}

export function isDialogOpen() {
  return Boolean(dlg && !dlg.backdrop.classList.contains("hidden"));
}

/* ---------- card action menu ---------- */
/* Every button inside a story card that carries one of these selectors is
 * mirrored into the menu, so new per-card actions show up automatically. */
const CARD_ACTION_SELECTOR = "[data-card-action], [data-fork-turn], [data-fav-idx], [data-turn-rollback], [data-turn-rewrite], [data-launch-world]";

function cardText(card) {
  const parts = [];
  Array.prototype.forEach.call(card.children, (node) => {
    if (node.classList.contains("card-label") || node.classList.contains("files-badge-row") || node.classList.contains("turn-footer")) return;
    const txt = node.innerText != null ? node.innerText : node.textContent;
    if (txt && txt.trim()) parts.push(txt.trim());
  });
  return parts.join("\n\n");
}

function actionLabel(btn) {
  const span = btn.querySelector("span");
  const text = (span && span.textContent.trim()) || btn.getAttribute("title") || btn.textContent.trim();
  return text;
}

function actionIcon(btn) {
  const use = btn.querySelector("use");
  const href = use ? use.getAttribute("href") || "" : "";
  return href ? href.replace(/^#/, "") : "i-chev-right";
}

export function setupCardMenu(container, opts) {
  const options = opts || {};
  let sheet = null;
  let lastTrigger = null;

  function close() {
    if (!sheet) return;
    document.removeEventListener("keydown", onKey, true);
    sheet.remove();
    sheet = null;
    focusSafely(lastTrigger);
  }

  function onKey(e) {
    if (!sheet) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      trapFocus(e, sheet.querySelector(".card-menu"));
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const items = Array.prototype.slice.call(sheet.querySelectorAll(".card-menu-item"));
      const i = items.indexOf(document.activeElement);
      const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      if (items[next]) {
        e.preventDefault();
        items[next].focus();
      }
    }
  }

  function open(card, trigger) {
    close();
    lastTrigger = trigger || null;
    const isPlayer = card.classList.contains("player-bubble");
    const items = [{ id: "copy", icon: "i-copy", label: t("cardCopy") }];
    if (isPlayer && typeof options.reuseText === "function") items.push({ id: "reuse", icon: "i-rewrite", label: t("cardReuse") });
    const mirrored = Array.prototype.filter.call(card.querySelectorAll(CARD_ACTION_SELECTOR), (b) => !b.disabled);
    mirrored.forEach((btn, i) => items.push({ id: "m" + i, icon: actionIcon(btn), label: actionLabel(btn), btn }));

    sheet = document.createElement("div");
    sheet.className = "card-menu-backdrop";
    sheet.innerHTML =
      '<div class="card-menu" role="menu" aria-label="' + esc(t("cardMore")) + '">' +
      items.map((it) => '<button class="card-menu-item" type="button" role="menuitem" data-menu-id="' + it.id + '">' + icon(it.icon) + "<span>" + esc(it.label) + "</span></button>").join("") +
      "</div>";
    document.body.appendChild(sheet);
    const menu = sheet.querySelector(".card-menu");
    const narrow = window.innerWidth < 600;
    sheet.classList.toggle("is-sheet", narrow);
    if (!narrow && trigger) {
      const r = trigger.getBoundingClientRect();
      const mw = menu.offsetWidth;
      const mh = menu.offsetHeight;
      let left = Math.min(window.innerWidth - mw - 8, Math.max(8, r.right - mw));
      let top = r.bottom + 6;
      if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
      menu.style.left = left + "px";
      menu.style.top = top + "px";
    }
    sheet.addEventListener("mousedown", (e) => {
      if (e.target === sheet) close();
    });
    menu.addEventListener("click", (e) => {
      const b = e.target.closest(".card-menu-item");
      if (!b) return;
      const it = items.find((x) => x.id === b.dataset.menuId);
      close();
      if (!it) return;
      if (it.id === "copy") {
        if (typeof options.copyText === "function") options.copyText(cardText(card));
      } else if (it.id === "reuse") {
        options.reuseText(cardText(card));
      } else if (it.btn && document.contains(it.btn)) {
        it.btn.click();
      }
    });
    document.addEventListener("keydown", onKey, true);
    const first = menu.querySelector(".card-menu-item");
    requestAnimationFrame(() => focusSafely(first));
  }

  container.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-card-more]");
    if (!trigger || !container.contains(trigger)) return;
    const card = trigger.closest(".story-card");
    if (card) open(card, trigger);
  });

  return { open, close, isOpen: () => Boolean(sheet) };
}

/* ---------- scroll to latest ---------- */
export function setupScrollLatest(viewport, host) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tb-btn scroll-latest hidden";
  btn.id = "scrollLatestBtn";
  btn.innerHTML = icon("i-chev-down") + '<span class="sl-text"></span><span class="sl-dot" aria-hidden="true"></span>';
  const parent = host || viewport.parentNode;
  parent.insertBefore(btn, parent.firstChild);
  const state = { away: false, unseen: false };

  function distance() {
    return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
  }
  function render() {
    btn.classList.toggle("hidden", !state.away);
    btn.classList.toggle("has-new", state.unseen);
    const label = state.unseen ? t("newContent") : t("backToLatest");
    btn.querySelector(".sl-text").textContent = label;
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  function update() {
    const away = distance() > (state.unseen ? 8 : Math.max(200, viewport.clientHeight * 0.75));
    if (away !== state.away) {
      state.away = away;
      if (!away) state.unseen = false;
      render();
    }
  }
  let ticking = false;
  viewport.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      update();
    });
  }, { passive: true });
  btn.addEventListener("click", () => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof viewport.scrollTo === "function") viewport.scrollTo({ top: viewport.scrollHeight, behavior: reduce ? "auto" : "smooth" });
    else viewport.scrollTop = viewport.scrollHeight;
    state.unseen = false;
    render();
  });
  render();
  return {
    markNew() {
      state.unseen = distance() > 8;
      update();
      render();
    },
    refresh() {
      update();
      render();
    },
  };
}

/* ---------- quick replies (DIY, stored only in this browser) ---------- */
const QR_KEY = "rp_quick_replies";
const QR_MAX = 12;

function readQr() {
  try {
    const parsed = JSON.parse(lsGet(QR_KEY, "") || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    return {};
  }
}

export function getQuickReplyMode() {
  return readQr().mode === "send" ? "send" : "insert";
}

export function setQuickReplyMode(mode) {
  const cur = readQr();
  cur.mode = mode === "send" ? "send" : "insert";
  lsSet(QR_KEY, JSON.stringify(cur));
}

export function getQuickReplies(kind) {
  const cur = readQr();
  const list = Array.isArray(cur[kind]) ? cur[kind] : null;
  if (list && list.length) return list.slice(0, QR_MAX);
  return String(t(kind === "chat" ? "qrDefaultsChat" : "qrDefaultsRp")).split("\n").filter(Boolean);
}

function saveQuickReplies(kind, lines) {
  const cur = readQr();
  if (lines && lines.length) cur[kind] = lines.slice(0, QR_MAX);
  else delete cur[kind];
  lsSet(QR_KEY, JSON.stringify(cur));
}

export async function editQuickReplies(kind) {
  const text = await uiPrompt({
    title: t("qrEditTitle"),
    body: t("qrEditBody"),
    value: getQuickReplies(kind).join("\n"),
    multiline: true,
    okText: t("dlgSave"),
  });
  if (text === null) return false;
  const lines = String(text).split("\n").map((s) => s.trim()).filter(Boolean).map((s) => s.slice(0, 200));
  saveQuickReplies(kind, lines);
  return true;
}

export function renderQuickReplies(row, kind, handlers) {
  if (!row) return;
  const list = getQuickReplies(kind);
  row.innerHTML =
    list.map((txt, i) => '<button class="qr-chip" type="button" data-qr-idx="' + i + '" title="' + esc(txt) + '">' + esc(txt) + "</button>").join("") +
    '<button class="qr-chip qr-edit" type="button" data-qr-edit="1" aria-label="' + esc(t("qrEditTitle")) + '" title="' + esc(t("qrEditTitle")) + '">' + icon("i-sliders") + "</button>";
  row.classList.remove("hidden");
  row.onclick = async (e) => {
    const chip = e.target.closest(".qr-chip");
    if (!chip) return;
    if (chip.dataset.qrEdit) {
      if (await editQuickReplies(kind)) renderQuickReplies(row, kind, handlers);
      return;
    }
    const txt = list[Number(chip.dataset.qrIdx)];
    if (!txt) return;
    if (getQuickReplyMode() === "send" && handlers && typeof handlers.send === "function") handlers.send(txt);
    else if (handlers && typeof handlers.insert === "function") handlers.insert(txt);
  };
}

/* ---------- input history (Up arrow in an empty box) ---------- */
const HIST_MAX = 20;

function histKey(channel) {
  return "rp_sent_hist:" + String(channel || "default");
}

export function rememberSent(channel, text) {
  const v = String(text || "").trim();
  if (!v) return;
  let list = [];
  try {
    list = JSON.parse(lsGet(histKey(channel), "[]")) || [];
  } catch (err) {
    list = [];
  }
  list = list.filter((x) => x !== v);
  list.push(v.slice(0, 4000));
  if (list.length > HIST_MAX) list = list.slice(list.length - HIST_MAX);
  lsSet(histKey(channel), JSON.stringify(list));
}

export function setupInputHistory(input, getChannel) {
  let idx = -1;
  let shown = "";
  input.addEventListener("input", () => {
    if (input.value !== shown) idx = -1;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    const browsing = idx >= 0 && input.value === shown;
    if (!browsing && input.value.trim() !== "") return;
    if (!browsing && e.key === "ArrowDown") return;
    let list = [];
    try {
      list = JSON.parse(lsGet(histKey(getChannel()), "[]")) || [];
    } catch (err) {
      list = [];
    }
    if (!list.length) return;
    e.preventDefault();
    if (e.key === "ArrowUp") idx = browsing ? Math.min(list.length - 1, idx + 1) : 0;
    else idx = idx - 1;
    if (idx < 0) {
      shown = "";
      input.value = "";
    } else {
      shown = list[list.length - 1 - idx];
      input.value = shown;
      const end = input.value.length;
      try {
        input.setSelectionRange(end, end);
      } catch (err) {
        /* some inputs refuse selection */
      }
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/* ---------- keyboard shortcut help ---------- */
function isTypingTarget(node) {
  if (!node) return false;
  const tag = node.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable;
}

export function showShortcutHelp() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
  const mod = mac ? "⌘" : "Ctrl";
  const rows = [
    [mod + " + Enter", t("kbSend")],
    ["Enter", t("kbNewline")],
    ["↑ / ↓", t("kbRecall")],
    ["/", t("kbFocus")],
    ["Esc", t("kbClose")],
    ["?", t("kbHelp")],
  ];
  return uiAlert({
    title: t("kbTitle"),
    extraHtml: '<dl class="kb-list">' + rows.map((r) => "<dt><kbd>" + esc(r[0]) + "</kbd></dt><dd>" + esc(r[1]) + "</dd>").join("") + "</dl>",
    okText: t("dlgOk"),
  });
}

export function setupGlobalShortcuts(opts) {
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isDialogOpen() || isTypingTarget(e.target)) return;
    if (typeof opts.isBlocked === "function" && opts.isBlocked()) return;
    if (e.key === "?") {
      e.preventDefault();
      showShortcutHelp();
    } else if (e.key === "/" && opts.input) {
      e.preventDefault();
      focusSafely(opts.input);
    }
  });
}

/* ---------- touch gestures ----------
 * Swipe left on the open side rail closes it; swipe down on the sheet handle
 * or header closes the bottom sheet. No edge swipe to open the rail: the left
 * screen edge belongs to the system back gesture on iOS and Android. */
export function setupSwipeGestures(opts) {
  let sx = 0;
  let sy = 0;
  let mode = "";
  document.addEventListener("touchstart", (e) => {
    mode = "";
    if (!e.touches || e.touches.length !== 1) return;
    const tp = e.touches[0];
    sx = tp.clientX;
    sy = tp.clientY;
    if (opts.isRailOpen() && opts.rail && opts.rail.contains(e.target)) mode = "rail";
    else if (opts.isSheetOpen() && opts.isNarrow() && opts.sheetGrip && opts.sheetGrip.some((n) => n && n.contains(e.target))) mode = "sheet";
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!mode || !e.changedTouches || !e.changedTouches.length) return;
    const tp = e.changedTouches[0];
    const dx = tp.clientX - sx;
    const dy = tp.clientY - sy;
    if (mode === "rail" && dx < -60 && Math.abs(dy) < 50) opts.closeRail();
    else if (mode === "sheet" && dy > 70 && Math.abs(dx) < 60) opts.closeSheet();
    mode = "";
  }, { passive: true });
}
