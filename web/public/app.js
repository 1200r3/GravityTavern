import { cliHelp, escapeHtml, renderMarkdown, createDrawerController, forkErrorText, actionToast } from "/drawer.js?v=4.2.0";
import { SUPPORTED_LANGS, detectDefaultLang, t, tr, relTime, applyStaticI18n, displayTurnLabel, displayCategory, _oc, _nn } from "/i18n.js?v=4.2.0";
import { uiConfirm, uiPrompt, trapFocus, setupCardMenu, setupScrollLatest, renderQuickReplies, rememberSent, setupInputHistory, setupGlobalShortcuts, showShortcutHelp, getQuickReplyMode, setQuickReplyMode, editQuickReplies, isDialogOpen, setupSwipeGestures } from "/ux.js?v=4.2.0";

// Numbers from character files may be missing or malformed; fall back instead of showing NaN.
function finiteOr(value, fallback) {
  const n = Number(value);
  return isFinite(n) ? n : fallback;
}

function svgIcon(id, extraClass) {
  return `<svg class="icon${extraClass ? ` ${extraClass}` : ""}" aria-hidden="true"><use href="#${id}"/></svg>`;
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

const el = {
  appShell: document.getElementById("appShell"),
  topMeta: document.getElementById("topMeta"),
  turnBadge: document.getElementById("turnBadge"),
  locationText: document.getElementById("locationText"),
  timeText: document.getElementById("timeText"),
  homeBtn: document.getElementById("homeBtn"),
  menuBtn: document.getElementById("menuBtn"),
  sideRail: document.getElementById("sideRail"),
  railScrim: document.getElementById("railScrim"),
  railCloseBtn: document.getElementById("railCloseBtn"),
  railCampaignList: document.getElementById("railCampaignList"),
  railChatList: document.getElementById("railChatList"),
  railVersion: document.getElementById("railVersion"),
  railConnectCard: document.getElementById("railConnectCard"),
  connectBtn: document.getElementById("connectBtn"),
  connectDot: document.getElementById("connectDot"),
  settingsBtn: document.getElementById("settingsBtn"),
  settingsMenu: document.getElementById("settingsMenu"),
  settingsScrim: document.getElementById("settingsScrim"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  connectModalBackdrop: document.getElementById("connectModalBackdrop"),
  connectModalBody: document.getElementById("connectModalBody"),
  closeConnectModalBtn: document.getElementById("closeConnectModalBtn"),
  pendingBadgeDot: document.getElementById("pendingBadgeDot"),
  lanPendingBanner: document.getElementById("lanPendingBanner"),
  quickNewSaveBtn: document.getElementById("quickNewSaveBtn"),
  manageSessionsBtn: document.getElementById("manageSessionsBtn"),
  modelSelect: document.getElementById("modelSelect"),
  modelNote: document.getElementById("modelNote"),
  composerWrap: document.getElementById("composerWrap"),
  composerHint: document.getElementById("composerHint"),
  quickMoreBtn: document.getElementById("quickMoreBtn"),
  quickMorePanel: document.getElementById("quickMorePanel"),
  lengthModeLabel: document.getElementById("lengthModeLabel"),
  execModeLabel: document.getElementById("execModeLabel"),
  statusShortcutLabel: document.getElementById("statusShortcutLabel"),
  diceBtnLabel: document.getElementById("diceBtnLabel"),
  storyViewport: document.getElementById("storyViewport"),
  storyContainer: document.getElementById("storyContainer"),
  turnJumpPanel: document.getElementById("turnJumpPanel"),
  statusShortcutPanel: document.getElementById("statusShortcutPanel"),
  dicePanel: document.getElementById("dicePanel"),
  diceTrayBody: document.getElementById("diceTrayBody"),
  diceResultBox: document.getElementById("diceResultBox"),
  oocPanel: document.getElementById("oocPanel"),
  oocInput: document.getElementById("oocInput"),
  statusShortcutBtn: document.getElementById("statusShortcutBtn"),
  turnJumpBtn: document.getElementById("turnJumpBtn"),
  execModeBtn: document.getElementById("execModeBtn"),
  lengthModeBtn: document.getElementById("lengthModeBtn"),
  toggleDiceBtn: document.getElementById("toggleDiceBtn"),
  toggleOocBtn: document.getElementById("toggleOocBtn"),
  quickPresetBtn: document.getElementById("quickPresetBtn"),
  quickCharsBtn: document.getElementById("quickCharsBtn"),
  quickWorldBtn: document.getElementById("quickWorldBtn"),
  archiveBtn: document.getElementById("archiveBtn"),
  loadSampleBtn: document.getElementById("loadSampleBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  tplCharBtn: document.getElementById("tplCharBtn"),
  tplWorldBtn: document.getElementById("tplWorldBtn"),
  tplResetBtn: document.getElementById("tplResetBtn"),
  clearChatBtn: document.getElementById("clearChatBtn"),
  icInput: document.getElementById("icInput"),
  sendBtn: document.getElementById("sendBtn"),
  sheetBackdrop: document.getElementById("sheetBackdrop"),
  closeSheetBtn: document.getElementById("closeSheetBtn"),
  sheetBody: document.getElementById("sheetBody"),
  homeOverlayBackdrop: document.getElementById("homeOverlayBackdrop"),
  closeHomeOverlayBtn: document.getElementById("closeHomeOverlayBtn"),
  homeEntryGrid: document.getElementById("homeEntryGrid"),
  lanAuthModalBackdrop: document.getElementById("lanAuthModalBackdrop"),
  lanAuthModalBody: document.getElementById("lanAuthModalBody"),
  closeLanAuthModalBtn: document.getElementById("closeLanAuthModalBtn"),
  bmModalBackdrop: document.getElementById("bmModalBackdrop"),
  bmModalTitle: document.getElementById("bmModalTitle"),
  bmModalMeta: document.getElementById("bmModalMeta"),
  bmCatChips: document.getElementById("bmCatChips"),
  bmNewCatInput: document.getElementById("bmNewCatInput"),
  bmNoteInput: document.getElementById("bmNoteInput"),
  closeBmModalBtn: document.getElementById("closeBmModalBtn"),
  saveBmModalBtn: document.getElementById("saveBmModalBtn"),
  deleteBmModalBtn: document.getElementById("deleteBmModalBtn"),
  toast: document.getElementById("toast"),
};

const appState = {
  data: null,
  viewMode: lsGet("rp_view_mode", "chat"), // "chat" | "latest"
  visual: lsGet("rp_visual", "study"), // "study" | "vn" | "dossier"
  lang: detectDefaultLang(),
  activeTab: "sessions",
  activeChannel: lsGet("rp_active_channel", "rp:default"),
  isSending: false,
  pendingIcText: "",
  pollTimer: null,
  tickTimer: null,
  syncTimer: null,
  turnStartMs: null,
  lastSignature: null,
  lastDiceTraySig: null,
  fallbackReply: "",
  renderedFavEntries: [],
  bmModalCtx: null,
  dismissedPendingIds: new Set(),
  modelSource: null,
  lastAttempt: null,
  qr: { loading: false, data: null, error: null, status: 0 },
  agyAuthStatus: null,
  qrRowKey: "",
  lastUrlsSig: "",
  overlayReturnFocus: null,
  draftChannel: null,
};

let scrollLatest = null;

// Long messages (snapshot or write errors) need more than 2.5 s to read: about 140 ms per CJK
// character and 55 ms per other character, kept between 2.5 s and 9 s.
function toastDuration(msg) {
  const text = String(msg || "");
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || []).length;
  return Math.min(9000, Math.max(2500, cjk * 140 + (text.length - cjk) * 55));
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), toastDuration(msg));
}

async function apiPost(url, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    });
  } catch (netErr) {
    const err = new Error(t("toastNetLost"));
    err.network = true;
    throw err;
  }
  let json = {};
  try {
    json = await res.json();
  } catch (parseErr) {
    json = { ok: false, error: `HTTP ${res.status}` };
  }
  if (!res.ok || !json.ok) {
    const err = new Error(json.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

function markPressed(selector, attr, value) {
  document.querySelectorAll(selector).forEach((b) => {
    b.setAttribute("aria-pressed", b.getAttribute(attr) === value ? "true" : "false");
  });
}

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  lsSet("rp_theme", next);
  markPressed("[data-set-theme]", "data-set-theme", next);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const bg = window.getComputedStyle(document.body).getPropertyValue("background-color");
    metaTheme.setAttribute("content", bg || (next === "dark" ? "#121117" : "#f6f2ea"));
  }
}

const VISUAL_SKINS = [
  { id: "study", i18nKey: "skinStudy" },
  { id: "vn", i18nKey: "skinVn" },
  { id: "dossier", i18nKey: "skinDossier" },
];

function applyVisual(skin) {
  const valid = VISUAL_SKINS.some((s) => s.id === skin) ? skin : "study";
  appState.visual = valid;
  document.documentElement.setAttribute("data-visual", valid);
  lsSet("rp_visual", valid);
  markPressed("[data-set-skin]", "data-set-skin", valid);
  applyTheme(document.documentElement.getAttribute("data-theme"));
}

function applyLang(langId) {
  const found = SUPPORTED_LANGS.find((l) => l.id === langId) || SUPPORTED_LANGS[0];
  appState.lang = found.id;
  applyStaticI18n(found.id);
  markPressed("[data-set-lang]", "data-set-lang", found.id);
  markPressed("[data-set-view]", "data-set-view", appState.viewMode);
  renderComposerHint();
  appState.qrRowKey = "";
  if (appState.data) renderQuickReplyRow();
  if (scrollLatest) scrollLatest.refresh();
}

function setViewMode(mode) {
  appState.viewMode = mode === "latest" ? "latest" : "chat";
  lsSet("rp_view_mode", appState.viewMode);
  markPressed("[data-set-view]", "data-set-view", appState.viewMode);
  if (appState.data) {
    renderHeader(appState.data);
    renderStory(appState.data);
    scrollToBottom();
  }
}

/* ---------- DIY 阅读与背景（仅保存在本机浏览器） ---------- */
const READING_DEFAULTS = { paragraph: "book", fontScale: 100, lh: "normal", font: "auto", measure: "normal", bg: "default", bgDim: 55 };
let readingPrefs = (function loadReadingPrefs() {
  let saved = null;
  try { saved = JSON.parse(lsGet("rp_reading", "null")); } catch (err) { saved = null; }
  return Object.assign({}, READING_DEFAULTS, saved || {});
})();
let sessionBgImage = "";

function currentBgImage() {
  return sessionBgImage || lsGet("rp_bg_img", "");
}

function applyReadingPrefs() {
  const p = readingPrefs;
  const mode = p.paragraph === "block" ? "block" : "book";
  document.documentElement.setAttribute("data-paragraph", mode);
  markPressed("[data-set-paragraph]", "data-set-paragraph", mode);
  const root = document.documentElement;
  const scale = Math.min(140, Math.max(85, Number(p.fontScale) || 100));
  root.style.setProperty("--prose-scale", String(scale / 100));
  root.style.setProperty("--lh-scale", p.lh === "tight" ? "0.9" : p.lh === "loose" ? "1.12" : "1");
  root.setAttribute("data-font", p.font === "serif" || p.font === "sans" ? p.font : "auto");
  root.setAttribute("data-measure", p.measure === "narrow" || p.measure === "wide" ? p.measure : "normal");
  const img = currentBgImage();
  const bg = p.bg === "image" && !img ? "default" : p.bg;
  root.setAttribute("data-bg", bg || "default");
  root.style.setProperty("--bg-dim", String(Math.min(90, Math.max(0, Number(p.bgDim) || 0)) / 100));
  if (bg === "image" && img) root.style.setProperty("--bg-img", `url("${img}")`);
  else root.style.removeProperty("--bg-img");
  const range = document.getElementById("fontScaleRange");
  const out = document.getElementById("fontScaleValue");
  if (range) range.value = String(scale);
  if (out) out.textContent = `${scale}%`;
  const dim = document.getElementById("bgDimRange");
  const dimOut = document.getElementById("bgDimValue");
  if (dim) dim.value = String(p.bgDim);
  if (dimOut) dimOut.textContent = `${p.bgDim}%`;
  const imgRow = document.getElementById("bgImageRow");
  if (imgRow) imgRow.classList.toggle("hidden", !(bg === "image" && img));
  const sw = document.getElementById("bgImageSwatch");
  if (sw) sw.style.backgroundImage = img ? `url("${img}")` : "";
  markPressed("[data-set-lh]", "data-set-lh", p.lh);
  markPressed("[data-set-font]", "data-set-font", p.font);
  markPressed("[data-set-measure]", "data-set-measure", p.measure);
  markPressed(".bg-swatch[data-set-bg]", "data-set-bg", bg);
  const imgLabel = document.querySelector('label.bg-swatch[for="bgFileInput"]');
  if (imgLabel) imgLabel.setAttribute("aria-pressed", bg === "image" ? "true" : "false");
}

function saveReadingPrefs(patch) {
  readingPrefs = Object.assign({}, readingPrefs, patch || {});
  lsSet("rp_reading", JSON.stringify(readingPrefs));
  applyReadingPrefs();
}

function loadBgImageFile(file) {
  if (!file || !/^image\//.test(file.type || "")) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxSide = 1600;
      const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 1) * ratio));
      const h = Math.max(1, Math.round((img.height || 1) * ratio));
      let url = String(reader.result);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        url = canvas.toDataURL("image/jpeg", 0.82);
        if (url.length > 1800000) url = canvas.toDataURL("image/jpeg", 0.6);
      } catch (err) {
        url = String(reader.result);
      }
      lsSet("rp_bg_img", url);
      if (lsGet("rp_bg_img", "") !== url) {
        sessionBgImage = url;
        showToast(t("bgTooBig"));
      } else {
        sessionBgImage = "";
      }
      saveReadingPrefs({ bg: "image" });
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
}

function isTouchFirst() {
  return Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
}

function renderComposerHint() {
  if (!el.composerHint) return;
  if (isTouchFirst()) {
    el.composerHint.textContent = "";
    return;
  }
  const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || "");
  el.composerHint.innerHTML = escapeHtml(tr("composerHintDesktop", { k: "@@K@@" }))
    .replace("@@K@@", `<kbd>${isMac ? "⌘" : "Ctrl"}</kbd> + <kbd>Enter</kbd>`);
}

/* ---------- 通用浮层：Esc 关闭、焦点回到触发按钮 ---------- */
const OVERLAYS = [];

function focusFirstIn(container) {
  if (!container) return;
  const target = container.querySelector("[autofocus], button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])");
  if (target && typeof target.focus === "function") {
    try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
  }
}

function showOverlay(node, opts) {
  if (!node) return;
  const o = opts || {};
  const already = OVERLAYS.indexOf(node) >= 0;
  node.classList.remove("hidden");
  if (!already) {
    OVERLAYS.push(node);
    node.__returnFocus = document.activeElement;
  }
  if (o.focus !== false) setTimeout(() => focusFirstIn(o.focusWithin || node), 30);
}

function hideOverlay(node) {
  if (!node || node.classList.contains("hidden")) return;
  node.classList.add("hidden");
  const idx = OVERLAYS.indexOf(node);
  if (idx >= 0) OVERLAYS.splice(idx, 1);
  const back = node.__returnFocus;
  node.__returnFocus = null;
  if (back && typeof back.focus === "function" && document.contains(back)) {
    try { back.focus({ preventScroll: true }); } catch (err) { back.focus(); }
  }
}

function closeTopOverlay() {
  if (document.body.classList.contains("rail-open") && !OVERLAYS.length) {
    closeRail();
    return true;
  }
  const top = OVERLAYS[OVERLAYS.length - 1];
  if (!top) return false;
  if (top === el.settingsMenu) closeSettings();
  else if (top === el.lanAuthModalBackdrop) dismissLanModal();
  else hideOverlay(top);
  return true;
}

function openRail() {
  document.body.classList.add("rail-open");
  if (el.railScrim) el.railScrim.classList.remove("hidden");
  if (el.menuBtn) el.menuBtn.setAttribute("aria-expanded", "true");
  el.sideRail.__returnFocus = document.activeElement;
  setTimeout(() => focusFirstIn(el.sideRail.querySelector(".rail-body") || el.sideRail), 40);
}

function closeRail() {
  if (!document.body.classList.contains("rail-open")) return;
  document.body.classList.remove("rail-open");
  if (el.railScrim) el.railScrim.classList.add("hidden");
  if (el.menuBtn) el.menuBtn.setAttribute("aria-expanded", "false");
  const back = el.sideRail.__returnFocus;
  if (back && typeof back.focus === "function" && document.contains(back)) back.focus();
}

function isDesktopRail() {
  return Boolean(window.matchMedia && window.matchMedia("(min-width: 1100px)").matches);
}

function openSettings() {
  markPressed("[data-set-theme]", "data-set-theme", document.documentElement.getAttribute("data-theme"));
  markPressed("[data-set-skin]", "data-set-skin", appState.visual);
  markPressed("[data-set-lang]", "data-set-lang", appState.lang);
  markPressed("[data-set-view]", "data-set-view", appState.viewMode);
  markPressed("[data-set-qr]", "data-set-qr", getQuickReplyMode());
  showOverlay(el.settingsMenu);
  if (el.settingsScrim) el.settingsScrim.classList.remove("hidden");
  if (el.settingsBtn) el.settingsBtn.setAttribute("aria-expanded", "true");
}

function closeSettings() {
  if (el.settingsScrim) el.settingsScrim.classList.add("hidden");
  if (el.settingsBtn) el.settingsBtn.setAttribute("aria-expanded", "false");
  hideOverlay(el.settingsMenu);
}

/* ---------- 草稿：按会话隔离，只在服务端受理后清除 ---------- */
function draftKey(channel) {
  return `rp_draft:${channel || appState.activeChannel || "rp:default"}`;
}

function saveDraftNow() {
  const ch = appState.draftChannel || appState.activeChannel;
  if (!ch) return;
  const ic = el.icInput ? el.icInput.value : "";
  const ooc = el.oocInput ? el.oocInput.value : "";
  lsSet(draftKey(ch), ic || ooc ? JSON.stringify({ ic, ooc, ts: Date.now() }) : "");
}

function restoreDraft(channel) {
  appState.draftChannel = channel;
  let draft = null;
  try {
    draft = JSON.parse(lsGet(draftKey(channel), "null"));
  } catch (err) {
    draft = null;
  }
  if (el.icInput) el.icInput.value = draft && draft.ic ? draft.ic : "";
  if (el.oocInput) el.oocInput.value = draft && draft.ooc ? draft.ooc : "";
  if (draft && draft.ooc && el.oocPanel) {
    el.oocPanel.classList.remove("hidden");
    if (el.toggleOocBtn) el.toggleOocBtn.setAttribute("aria-expanded", "true");
  }
  autoResizeTextarea();
}

function clearDraft(channel) {
  lsSet(draftKey(channel), "");
}

function pendingCardHtml(p, attrPrefix) {
  const reqNo = p.number != null ? `<span class="module-tag">${escapeHtml(tr("cpReqNo", { n: p.number }))}</span>` : "";
  const code = p.pairCode
    ? `<div class="pair-code"><b>${escapeHtml(p.pairCode)}</b><small>${escapeHtml(t("cpPairCode"))}</small></div>`
    : "";
  return `
    <div class="pair-card">
      <div class="pair-top">
        <div class="pair-who">
          ${svgIcon("i-phone")}
          <div><strong>${escapeHtml(p.name || t("unknown"))} ${reqNo}</strong><span>${escapeHtml(p.ip || "")}${p.createdAt ? ` · ${escapeHtml(relTime(p.createdAt))}` : ""}</span></div>
        </div>
        ${code}
      </div>
      <div class="pair-hint">${escapeHtml(t("cpPairHint"))}</div>
      <div class="pair-terminal">${escapeHtml(t("cpCommands"))}<div>${[["o","cpAllowOnce"],["y","cpAllowAlways"],["n","cpDeny"]].map(([cmd,key]) => "<span><code>" + cmd + " " + Number(p.number) + "</code> " + escapeHtml(t(key)) + "</span>").join("")}</div></div>
      <div class="pair-actions">
        <button class="btn-xs solid" type="button" data-${attrPrefix}-perm="${escapeHtml(p.id)}">${svgIcon("i-check")}${escapeHtml(t("cpAllowAlways"))}</button>
        <button class="btn-xs" type="button" data-${attrPrefix}-once="${escapeHtml(p.id)}">${escapeHtml(t("cpAllowOnce"))}</button>
        <button class="btn-xs danger" type="button" data-${attrPrefix}-deny="${escapeHtml(p.id)}">${escapeHtml(t("cpDeny"))}</button>
      </div>
    </div>`;
}

async function runDeviceDecision(url, payload) {
  try {
    const json = await apiPost(url, payload);
    appState.data = Object.assign({}, appState.data || {}, json);
    appState.lastSignature = _oc(json.server, (s) => s.stateTag) || appState.lastSignature;
    renderHeader(appState.data);
    if (el.connectModalBackdrop && !el.connectModalBackdrop.classList.contains("hidden")) renderConnectPanel();
    if (!el.sheetBackdrop.classList.contains("hidden")) drawer.render(appState.activeTab);
    if (json.message) showToast(json.message);
  } catch (err) {
    showToast(err.message);
    refreshState(false).catch(() => {});
  }
}

function bindDeviceButtons(root, attrPrefix) {
  if (!root) return;
  root.querySelectorAll(`[data-${attrPrefix}-perm]`).forEach((b) => {
    b.addEventListener("click", () => runDeviceDecision("/api/devices/approve", { id: b.getAttribute(`data-${attrPrefix}-perm`), permanent: true }));
  });
  root.querySelectorAll(`[data-${attrPrefix}-once]`).forEach((b) => {
    b.addEventListener("click", () => runDeviceDecision("/api/devices/approve", { id: b.getAttribute(`data-${attrPrefix}-once`), permanent: false }));
  });
  root.querySelectorAll(`[data-${attrPrefix}-deny]`).forEach((b) => {
    b.addEventListener("click", () => runDeviceDecision("/api/devices/deny", { id: b.getAttribute(`data-${attrPrefix}-deny`) }));
  });
}

function openLanAuthModal(pendingList) {
  if (!el.lanAuthModalBackdrop || !el.lanAuthModalBody || !_oc(pendingList, (_v9) => _v9.length)) return;
  const html = pendingList.map((p) => pendingCardHtml(p, "modal")).join("")
    + `<div class="info-sub" style="margin:4px 0 0;">${escapeHtml(t("cpTrustNote"))}</div>`;
  const body = el.lanAuthModalBody;
  const isOpen = !el.lanAuthModalBackdrop.classList.contains("hidden");
  /* 状态轮询每隔几秒都会走到这里：内容没变就不重绘，否则按钮会在点击或键盘切换时被替换掉 */
  if (isOpen && body.__gtHtml === html) return;
  const hadFocus = isOpen && body.contains(document.activeElement);
  body.__gtHtml = html;
  body.innerHTML = html;
  bindDeviceButtons(body, "modal");
  if (!isOpen) {
    showOverlay(el.lanAuthModalBackdrop, { focusWithin: body });
  } else if (hadFocus || !el.lanAuthModalBackdrop.contains(document.activeElement)) {
    const first = body.querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }
}

function dismissLanModal() {
  hideOverlay(el.lanAuthModalBackdrop);
  const pending = _oc(appState.data, (_v233) => _oc(_v233.devices, (_v234) => _v234.pending)) || [];
  for (const p of pending) appState.dismissedPendingIds.add(p.id);
  if (appState.data) renderLanBanner(appState.data);
}

function getPendingDevices(data) {
  return _oc(data, (d) => _oc(d.server, (s) => s.isLocalAdmin)) && Array.isArray(_oc(data, (d) => _oc(d.devices, (v) => v.pending)))
    ? data.devices.pending
    : [];
}

let deviceEvents = null;
let pendingIds = [];
let desktopAlert = null;
function watchDevices() {
  if (deviceEvents || !window.EventSource) return;
  deviceEvents = new EventSource("/api/devices/events");
  deviceEvents.onmessage = event => {
    if (!appState.data || !appState.data.server.isLocalAdmin) return;
    appState.data.devices = JSON.parse(event.data);
    renderLanBanner(appState.data);
  };
}
function updateDeviceAlerts(pending) {
  const fresh = pending.find(p => pendingIds.indexOf(p.id) < 0);
  const changed = fresh || pending.length !== pendingIds.length;
  pendingIds = pending.map(p => p.id);
  const base = el.locationText.textContent + " · " + t("appName");
  if (!hidingWindow) document.title = pending.length ? "(" + pending.length + ") " + t("cpPending") + " · " + base : base;
  if (!changed) return;
  if (desktopAlert) { desktopAlert.close(); desktopAlert = null; }
  if (fresh && window.Notification && Notification.permission === "granted") {
    try {
      desktopAlert = new Notification(t("cpPending"), {
        body: tr("cpReqNo", { n: fresh.number }) + " · " + t("pendingOpen"), tag: "gt-pair"
      });
      desktopAlert.onclick = () => { window.focus(); openConnectPanel(); };
    } catch (err) { /* Local alerts remain available. */ }
  }
  if (el.connectModalBackdrop && !el.connectModalBackdrop.classList.contains("hidden")) {
    renderConnectPanel();
    if (fresh) el.connectModalBody.scrollTop = 0;
  }
}

function renderLanBanner(data) {
  const pending = getPendingDevices(data);
  if (data.server.isLocalAdmin) { watchDevices(); watchDesktop(); updateDeviceAlerts(pending); }
  if (el.pendingBadgeDot) el.pendingBadgeDot.classList.toggle("hidden", pending.length === 0);
  renderConnectEntry(data);
  if (pending.length === 0) {
    if (el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden")) hideOverlay(el.lanAuthModalBackdrop);
    if (el.lanPendingBanner) {
      el.lanPendingBanner.classList.add("hidden");
      el.lanPendingBanner.innerHTML = "";
    }
    return;
  }

  const connectOpen = el.connectModalBackdrop && !el.connectModalBackdrop.classList.contains("hidden");
  const hasNewPending = pending.some((p) => !appState.dismissedPendingIds.has(p.id));
  const modalOpen = el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden");
  if (!connectOpen && (hasNewPending || modalOpen)) openLanAuthModal(pending);

  if (!el.lanPendingBanner) return;
  const isModalNowOpen = el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden");
  if (isModalNowOpen || connectOpen) {
    el.lanPendingBanner.classList.add("hidden");
    return;
  }
  const first = pending[0];
  el.lanPendingBanner.innerHTML = `
    <div class="lab-text">${svgIcon("i-shield")}<span><strong>${escapeHtml(tr("pendingBanner", { name: first.name }))}</strong>${first.pairCode ? ` · ${escapeHtml(t("cpPairCode"))} <b>${escapeHtml(first.pairCode)}</b>` : ""}${pending.length > 1 ? ` · ${escapeHtml(tr("pendingMore", { n: pending.length - 1 }))}` : ""}</span></div>
    <div class="lab-actions"><button class="btn-xs solid" type="button" id="reopenAuthModalBtn">${escapeHtml(t("pendingOpen"))}</button></div>
  `;
  el.lanPendingBanner.classList.remove("hidden");
  _oc(document.getElementById("reopenAuthModalBtn"), (b) => b.addEventListener("click", () => openLanAuthModal(getPendingDevices(appState.data))));
}

/* ---------- 连接手机：入口、面板、二维码 ---------- */
function renderConnectEntry(data) {
  const isAdmin = Boolean(_oc(data, (d) => _oc(d.server, (s) => s.isLocalAdmin)));
  const pending = getPendingDevices(data);
  const authorized = isAdmin ? (_oc(data.devices, (d) => d.authorized) || []) : [];
  if (el.connectBtn) el.connectBtn.classList.toggle("hidden", !isAdmin);
  if (el.connectDot) {
    el.connectDot.classList.toggle("is-wait", pending.length > 0);
    el.connectDot.classList.toggle("is-on", pending.length === 0 && authorized.length > 0);
  }
  if (!el.railConnectCard) return;
  if (!isAdmin) {
    el.railConnectCard.innerHTML = `<div class="connect-card" style="cursor:default;"><span class="cc-icon">${svgIcon("i-wifi")}</span><span class="cc-text"><strong>${escapeHtml(t("remoteConn"))}</strong><span>${escapeHtml(location.host)}</span></span></div>`;
    return;
  }
  const sub = pending.length ? tr("rcPending", { n: pending.length }) : tr("rcIdle", { n: authorized.length });
  el.railConnectCard.innerHTML = `
    <button class="connect-card" type="button" id="railConnectBtn">
      <span class="cc-icon">${svgIcon("i-qr")}</span>
      <span class="cc-text"><strong>${escapeHtml(t("connectPhone"))}</strong><span>${escapeHtml(sub)}</span></span>
      ${pending.length ? '<span class="status-dot is-wait" style="position:static;box-shadow:none;"></span>' : svgIcon("i-chev-right")}
    </button>`;
  _oc(document.getElementById("railConnectBtn"), (b) => b.addEventListener("click", () => {
    if (!isDesktopRail()) closeRail();
    openConnectPanel();
  }));
}

async function fetchQr(address) {
  if (typeof address === "string") appState.qr.address = address;
  appState.qr.loading = true;
  appState.qr.error = null;
  renderConnectPanel();
  try {
    const res = await fetch("/api/qr" + (appState.qr.address ? "?address=" + encodeURIComponent(appState.qr.address) : ""), { cache: "no-store" });
    let json = {};
    try { json = await res.json(); } catch (err) { json = { ok: false }; }
    if (res.status === 503 && appState.qr.address) { appState.qr.address = ""; return fetchQr(); }
    appState.qr.status = res.status;
    if (res.ok && json.ok) {
      appState.qr.data = json;
    } else {
      appState.qr.data = null;
      appState.qr.error = json.error || `HTTP ${res.status}`;
    }
  } catch (err) {
    appState.qr.status = 0;
    appState.qr.data = null;
    appState.qr.error = err.message || "network";
  } finally {
    appState.qr.loading = false;
    renderConnectPanel();
  }
}

/* CLI 排查卡片里的一键复制：命令行（data-copy-cmd）和给 Agent 的说明（data-copy-cli） */
document.addEventListener("click", (event) => {
  const button = event.target.closest(".cli-help [data-copy-cli], .cli-help [data-copy-cmd]");
  if (!button) return;
  const source = button.hasAttribute("data-copy-cmd") ? button.previousElementSibling : button.parentElement.querySelector("p");
  if (source) copyText(source.textContent, "copiedText");
});

function copyText(text, okKey) {
  const okMsg = t(okKey || "cpCopied");
  const done = () => showToast(okMsg);
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    showToast(ok ? okMsg : t("cpCopyFail"));
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else {
    fallback();
  }
}

let hostDesktop = null;
let desktopTimer = null;
let hidingWindow = false;
function paintDesktop() {
  const box = document.getElementById("hostTools");
  const tray = document.getElementById("trayBtn");
  if (tray) {
    tray.classList.toggle("hidden", !hostDesktop || location.hash !== "#gt-app");
    tray.title = t("toTray");
    tray.setAttribute("aria-label", t("toTray"));
    tray.onclick = hideDesktop;
  }
  if (!box) return;
  if (!hostDesktop) { box.hidden = true; return; }
  box.hidden = false;
  const until = hostDesktop.until;
  const status = until ? tr("awakeUntil", { time: new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }) : t("allowSleep");
  if (box.dataset.status === status) return;
  box.dataset.status = status;
  box.innerHTML = "<strong>" + escapeHtml(status) + "</strong><div class='info-sub'>" + escapeHtml(t("awakeNote")) + "</div><div class='host-actions'>" +
    [1,2,4,0].map(h => '<button type="button" class="btn-xs" data-wake="' + h + '">' + escapeHtml(h ? h + " h" : t("allowSleep")) + "</button>").join("") + "</div>";
  box.querySelectorAll("[data-wake]").forEach(b => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await apiPost("/api/desktop", {action:"wake", hours:Number(b.dataset.wake)});
        hostDesktop = r.desktop;
        paintDesktop();
      } catch (err) { showToast(t("hostFailed")); }
      finally { b.disabled = false; }
    };
  });
}
async function checkDesktop() {
  try {
    const res = await fetch("/api/desktop", {cache:"no-store"});
    hostDesktop = res.ok ? (await res.json()).desktop : null;
  } catch (err) { hostDesktop = null; }
  paintDesktop();
}
function watchDesktop() {
  if (desktopTimer || !/Win/i.test(navigator.platform)) return;
  checkDesktop();
  desktopTimer = setInterval(() => {
    if (!document.hidden && (!hostDesktop || !el.connectModalBackdrop.classList.contains("hidden"))) checkDesktop();
  }, 3000);
  window.addEventListener("focus", checkDesktop);
}
async function hideDesktop() {
  if (hidingWindow || !hostDesktop || location.hash !== "#gt-app") return;
  hidingWindow = true;
  const previous = document.title;
  try {
    saveDraftNow();
    saveReading();
    document.title = hostDesktop.marker;
    await new Promise(resolve => setTimeout(resolve, 250));
    await apiPost("/api/desktop", {action:"hide"});
  } catch (err) { showToast(t("hostFailed")); }
  finally { document.title = previous; hidingWindow = false; }
}

function renderConnectPanel() {
  if (!el.connectModalBody) return;
  const data = appState.data || {};
  const qr = appState.qr;
  const pending = getPendingDevices(data);
  const authorized = _oc(data.devices, (d) => d.authorized) || [];
  let qrHtml = "";
  if (qr.loading && !qr.data) {
    qrHtml = `<div class="qr-skeleton"><span class="spinner"></span></div><div class="info-sub">${escapeHtml(t("cpLoading"))}</div>`;
  } else if (qr.data && qr.data.svg) {
    qrHtml = `
      <div class="qr-svg-wrap" role="img" aria-label="QR ${escapeHtml(qr.data.primaryUrl || "")}">${qr.data.svg}</div>
      <div class="url-copy"><code title="${escapeHtml(qr.data.primaryUrl || "")}">${escapeHtml(qr.data.primaryUrl || "")}</code>
        <button class="btn-xs accent" type="button" data-copy-url="${escapeHtml(qr.data.primaryUrl || "")}" aria-label="${escapeHtml(t("cpCopy"))}" title="${escapeHtml(t("cpCopy"))}">${svgIcon("i-copy")}</button></div>`;
  } else {
    const noNet = qr.status === 503;
    qrHtml = `
      <div class="qr-skeleton">${svgIcon(noNet ? "i-wifi" : "i-alert")}</div>
      <div class="notice is-warn" style="width:100%;">
        <div class="notice-title">${svgIcon("i-alert")}${escapeHtml(noNet ? t("cpNoNet") : t("cpLoadFail"))}</div>
        <div class="notice-body">${escapeHtml(noNet ? t("cpNoNetSub") : (qr.error || ""))}</div>
      </div>`;
  }
  const urls = (_oc(qr.data, (q) => q.urls) || []).slice().sort((a, b) => Number(Boolean(b.isHotspot)) - Number(Boolean(a.isHotspot)));
  const others = urls.filter((u) => !qr.data || u.url !== qr.data.primaryUrl);
  const otherHtml = others.length
    ? `<div class="section-title">${escapeHtml(t("cpOtherAddr"))}</div><div class="net-list">${others.map((u) => `
        <div class="net-row">${svgIcon(u.isHotspot ? "i-wifi" : "i-link")}<code>${escapeHtml(u.url)}</code>${u.isHotspot ? `<span class="module-tag ok">${escapeHtml(t("cpHotspot"))}</span>` : `<span class="module-tag">${escapeHtml(u.iface || "")}</span>`}
        <button class="btn-xs" type="button" data-choose-url="${escapeHtml(u.url)}">${escapeHtml(t("cpChoose"))}</button>
        <button class="btn-xs" type="button" data-copy-url="${escapeHtml(u.url)}" aria-label="${escapeHtml(t("cpCopy"))} ${escapeHtml(u.url)}">${svgIcon("i-copy")}</button></div>`).join("")}</div>`
    : "";

  const pendingHtml = pending.length
    ? `<div class="section-title">${escapeHtml(t("cpPending"))} · ${pending.length}</div>${pending.map((p) => pendingCardHtml(p, "cp")).join("")}`
    : "";
  const authHtml = `<div class="section-title">${escapeHtml(t("cpAuthorized"))} · ${authorized.length}</div>${
    authorized.length
      ? authorized.map((d) => `
        <div class="dev-row">
          <div class="dev-info">${svgIcon("i-phone")}<div><strong>${escapeHtml(d.name)}</strong><span>${escapeHtml(d.ip || "")} · ${escapeHtml(d.permanent ? t("cpPermanent") : t("cpSession"))}${d.lastSeenAt ? ` · ${escapeHtml(tr("cpLastSeen", { t: relTime(d.lastSeenAt) }))}` : ""}</span></div></div>
          <div class="dev-actions">
            <button class="btn-xs" type="button" data-cp-rename="${escapeHtml(d.id)}" data-cp-cur="${escapeHtml(d.name)}">${escapeHtml(t("cpRename"))}</button>
            <button class="btn-xs danger" type="button" data-cp-revoke="${escapeHtml(d.id)}" data-cp-cur="${escapeHtml(d.name)}">${escapeHtml(t("cpRevoke"))}</button>
          </div>
        </div>`).join("")
      : `<div class="info-sub">${escapeHtml(t("cpNoDevices"))}</div>`
  }`;

  el.connectModalBody.innerHTML = `
    <div role="status">${pendingHtml}</div>
    <div class="connect-grid">
      <div class="qr-panel">${qrHtml}
        <button class="btn-xs" type="button" id="cpRefreshBtn">${qr.loading ? '<span class="spinner"></span>' : svgIcon("i-refresh")}${escapeHtml(t("cpRefresh"))}</button>
      </div>
      <div>
        <ol class="steps">
          <li><div>${escapeHtml(t("cpStep1"))}<span>${escapeHtml(t("cpStep1Sub"))}</span></div></li>
          <li><div>${escapeHtml(t("cpStep2"))}<span>${escapeHtml(t("cpStep2Sub"))}</span></div></li>
          <li><div>${escapeHtml(t("cpStep3"))}<span>${escapeHtml(t("cpStep3Sub"))}</span></div></li>
        </ol>
        ${otherHtml}
        <div class="info-sub" style="margin-top:12px;">${escapeHtml(t("cpTerminalNote"))}</div>
      </div>
    </div>
    <div id="hostTools" hidden></div>
    ${window.Notification && Notification.permission === "default" ? '<button type="button" class="btn-xs" id="notifyBtn">' + escapeHtml(t("cpNotify")) + "</button>" : ""}
    ${authHtml}
    <div class="info-sub" style="margin:12px 0 0;">${svgIcon("i-shield")} ${escapeHtml(t("cpTrustNote"))}</div>
  `;
  paintDesktop();
  const notify = document.getElementById("notifyBtn");
  if (notify) notify.onclick = async () => {
    try { await Notification.requestPermission(); } catch (err) { /* local alerts stay active */ }
    renderConnectPanel();
  };
  el.connectModalBody.querySelectorAll("[data-choose-url]").forEach(b => {
    b.onclick = () => fetchQr(b.getAttribute("data-choose-url"));
  });
  el.connectModalBody.querySelectorAll("[data-copy-url]").forEach((b) => b.addEventListener("click", () => copyText(b.getAttribute("data-copy-url"))));
  _oc(document.getElementById("cpRefreshBtn"), (b) => b.addEventListener("click", () => fetchQr()));
  bindDeviceButtons(el.connectModalBody, "cp");
  el.connectModalBody.querySelectorAll("[data-cp-rename]").forEach((b) => b.addEventListener("click", async () => {
    const next = await uiPrompt({ title: t("deviceRenameTitle"), body: t("cpRenamePrompt"), value: b.getAttribute("data-cp-cur") || "", okText: t("dlgSave") });
    if (!next || !next.trim()) return;
    runDeviceDecision("/api/devices/rename", { id: b.getAttribute("data-cp-rename"), name: next.trim() });
  }));
  el.connectModalBody.querySelectorAll("[data-cp-revoke]").forEach((b) => b.addEventListener("click", async () => {
    const ok = await uiConfirm({ body: tr("cpRevokeConfirm", { name: b.getAttribute("data-cp-cur") || "" }), danger: true });
    if (!ok) return;
    runDeviceDecision("/api/devices/revoke", { id: b.getAttribute("data-cp-revoke") });
  }));
}

function openConnectPanel() {
  if (!_oc(appState.data, (d) => _oc(d.server, (s) => s.isLocalAdmin))) {
    openDrawerTab("system");
    return;
  }
  if (el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden")) hideOverlay(el.lanAuthModalBackdrop);
  if (desktopTimer) checkDesktop();
  renderConnectPanel();
  showOverlay(el.connectModalBackdrop, { focusWithin: el.connectModalBody });
  if (el.lanPendingBanner) el.lanPendingBanner.classList.add("hidden");
  fetchQr();
}

function jumpToTurn(targetTurn) {
  const data = appState.data;
  if (!data || !isRpChannel()) return;
  const maxTurn = Number(_nn(_nn(_oc(data.dmOutput, (_v19) => _oc(_v19.frontmatter, (_v20) => _v20.turn)), () => _oc(data.currentState, (_v21) => _oc(_v21.frontmatter, (_v22) => _v22.turn))), () => 0));
  const clamped = Math.max(0, Math.min(maxTurn, Math.round(Number(targetTurn) || 0)));

  if (appState.viewMode !== "chat") {
    appState.viewMode = "chat";
    lsSet("rp_view_mode", "chat");
    renderHeader(data);
    renderStory(data);
  }

  if (clamped === 0) {
    const firstEl = el.storyContainer.querySelector('[data-turn-num="0"]') || el.storyContainer.firstElementChild;
    if (firstEl) {
      firstEl.scrollIntoView({ behavior: "smooth", block: "start" });
      firstEl.classList.remove("turn-jump-flash");
      void firstEl.offsetWidth;
      firstEl.classList.add("turn-jump-flash");
    } else {
      el.storyViewport.scrollTop = 0;
    }
    showToast(t("tjToast0"));
    return;
  }

  const targetEl = el.storyContainer.querySelector(`[data-turn-num="${clamped}"]`);
  if (targetEl) {
    targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    targetEl.classList.remove("turn-jump-flash");
    void targetEl.offsetWidth;
    targetEl.classList.add("turn-jump-flash");
    showToast(tr("tjToastN", { n: clamped }));
    return;
  }

  // Not in current live log (likely archived into sessions/logs/archive-*.md)
  _oc(el.turnJumpPanel, (_v23) => _v23.classList.add("hidden"));
  _oc(el.turnJumpBtn, (_v24) => _v24.classList.remove("active"));
  openDrawerTab("archives");
  drawer.jumpToArchivedTurn(clamped);
  showToast(tr("tjToastArchived", { n: clamped }));
}

function renderTurnJumpPanel(data) {
  if (!el.turnJumpPanel) return;
  if (!isRpChannel()) {
    el.turnJumpPanel.classList.add("hidden");
    return;
  }
  const maxTurn = Number(_nn(_nn(_oc(data, (_v25) => _oc(_v25.dmOutput, (_v26) => _oc(_v26.frontmatter, (_v27) => _v27.turn))), () => _oc(data, (_v28) => _oc(_v28.currentState, (_v29) => _oc(_v29.frontmatter, (_v30) => _v30.turn)))), () => 0));
  const domTurns = [...el.storyContainer.querySelectorAll("[data-turn-num]")]
    .map((n) => Number(n.dataset.turnNum))
    .filter((n) => Number.isFinite(n));
  const minLive = domTurns.length ? Math.min(...domTurns) : 0;

  el.turnJumpPanel.innerHTML = `
    <div class="turn-jump-row">
      <span class="trpg-label">${svgIcon("i-pin")}${escapeHtml(t("tjTitle"))} · ${escapeHtml(tr("tjRange", { max: maxTurn }))}${minLive > 1 ? ` · ${escapeHtml(tr("tjLive", { min: minLive, max: maxTurn }))}` : ""}</span>
      <span class="turn-badge" id="turnJumpPreviewBadge">T${maxTurn}</span>
    </div>
    <div class="turn-jump-row" style="margin-top:6px;">
      <input class="turn-jump-slider" id="turnJumpSlider" type="range" min="0" max="${Math.max(1, maxTurn)}" value="${maxTurn}" ${maxTurn < 1 ? "disabled" : ""} />
      <input class="trpg-mini-input" id="turnJumpInput" type="number" min="0" max="${maxTurn}" value="${maxTurn}" style="width:66px;" aria-label="${escapeHtml(t("tjInput"))}" />
      <button class="chip-btn accent" id="turnJumpGoBtn" type="button">${escapeHtml(t("tjGo"))}</button>
      <button class="chip-btn" id="turnJumpStartBtn" type="button">${escapeHtml(t("tjStart"))}</button>
      <button class="chip-btn" id="turnJumpEndBtn" type="button">${escapeHtml(t("tjEnd"))}</button>
    </div>
  `;

  const slider = document.getElementById("turnJumpSlider");
  const numInput = document.getElementById("turnJumpInput");
  const badge = document.getElementById("turnJumpPreviewBadge");

  _oc(slider, (_v31) => _v31.addEventListener("input", () => {
    if (numInput) numInput.value = slider.value;
    if (badge) badge.textContent = `T${slider.value}`;
  }));
  _oc(slider, (_v32) => _v32.addEventListener("change", () => jumpToTurn(slider.value)));
  _oc(numInput, (_v33) => _v33.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      jumpToTurn(numInput.value);
    }
  }));
  _oc(document.getElementById("turnJumpGoBtn"), (_v34) => _v34.addEventListener("click", () => jumpToTurn(_nn(_oc(numInput, (_v35) => _v35.value), () => maxTurn))));
  _oc(document.getElementById("turnJumpStartBtn"), (_v36) => _v36.addEventListener("click", () => {
    if (slider) slider.value = "0";
    if (numInput) numInput.value = "0";
    if (badge) badge.textContent = "T0";
    jumpToTurn(0);
  }));
  _oc(document.getElementById("turnJumpEndBtn"), (_v37) => _v37.addEventListener("click", () => {
    if (slider) slider.value = String(maxTurn);
    if (numInput) numInput.value = String(maxTurn);
    if (badge) badge.textContent = `T${maxTurn}`;
    jumpToTurn(maxTurn);
  }));
}

function openHomeOverlay() {
  if (!el.homeOverlayBackdrop || !el.homeEntryGrid) return;
  const camp = getActiveCampaign(appState.data);
  const isAdmin = Boolean(_oc(appState.data, (d) => _oc(d.server, (s) => s.isLocalAdmin)));
  const entry = (id, icon, title, sub, primary) => `
    <button class="home-entry-btn${primary ? " primary" : ""}" type="button" id="${id}">
      <span class="he-icon">${svgIcon(icon)}</span>
      <span><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></span>
    </button>`;
  const subtitle = el.homeOverlayBackdrop.querySelector('[data-i18n="homeSub"]');
  const engine = appState.data && appState.data.server.engine;
  if (subtitle) subtitle.textContent = engine && engine.id === "api" ? "API · " + appState.data.server.selectedModel : t("homeSub");
  const stepsBox = document.getElementById("homeSteps");
  if (stepsBox) {
    if (isAdmin && appState.data) paintHomeSteps(stepsBox, appState.data);
    else { stepsBox.__gtHtml = ""; stepsBox.innerHTML = ""; }
    stepsBox.classList.toggle("hidden", !(isAdmin && appState.data));
  }
  el.homeEntryGrid.innerHTML = [
    entry("homeContinueBtn", "i-book", t("homeContinue"), tr("homeContinueSub", { title: _oc(camp, (c) => c.title) || t("railCampaigns") }), true),
    entry("homeNewSaveBtn", "i-folder", t("homeSessions"), t("homeSessionsSub")),
    entry("homeImportBtn", "i-masks", t("homeImport"), t("homeImportSub")),
    isAdmin ? entry("homeMobileBtn", "i-qr", t("homeConnect"), t("homeConnectSub")) : "",
  ].join("");
  showOverlay(el.homeOverlayBackdrop, { focusWithin: el.homeEntryGrid });

  _oc(document.getElementById("homeContinueBtn"), (b) => b.addEventListener("click", () => hideOverlay(el.homeOverlayBackdrop)));
  _oc(document.getElementById("homeNewSaveBtn"), (b) => b.addEventListener("click", () => {
    hideOverlay(el.homeOverlayBackdrop);
    openDrawerTab("sessions");
  }));
  _oc(document.getElementById("homeImportBtn"), (b) => b.addEventListener("click", () => {
    hideOverlay(el.homeOverlayBackdrop);
    openDrawerTab("chars");
    if (!document.getElementById("stImportFile")) document.getElementById("toggleImportBtn").click();
  }));
  _oc(document.getElementById("homeMobileBtn"), (b) => b.addEventListener("click", () => {
    hideOverlay(el.homeOverlayBackdrop);
    openConnectPanel();
  }));
}

/* 三步上手的按钮用事件委托：状态轮询会重绘这一块，逐个绑定会在重绘后失效 */
function setupHomeSteps() {
  const box = document.getElementById("homeSteps");
  if (!box) return;
  box.addEventListener("click", (event) => {
    const b = event.target.closest("[data-home-step]");
    if (!b) return;
    const step = b.getAttribute("data-home-step");
    hideOverlay(el.homeOverlayBackdrop);
    if (step === "agy") {
      el.storyViewport.scrollTop = 0;
      const target = document.getElementById("recheckAgyAuthBtn") || el.storyContainer.querySelector(".notice .btn-xs.solid");
      if (target) setTimeout(() => target.focus({ preventScroll: true }), 60);
    } else if (step === "phone") {
      openConnectPanel();
    } else {
      setTimeout(() => el.icInput.focus(), 60);
    }
  });
}

/* 只在内容真的变化时重绘，避免轮询打断键盘焦点 */
function paintHomeSteps(box, data) {
  const html = homeStepsHtml(data);
  if (box.__gtHtml === html) return;
  box.__gtHtml = html;
  box.innerHTML = html;
}

/* 首页“三步上手”：agy 就绪 → 连接手机（可选）→ 写下第一步，状态实时读取 */
function homeStepsHtml(data) {
  const kind = agyProblemKind(data);
  const authorized = (_oc(data.devices, (d) => d.authorized) || []).length;
  const turn = Number(_nn(_oc(data.currentState, (s) => _oc(s.frontmatter, (f) => f.turn)), () => 0)) || 0;
  const started = isRpChannel() ? turn > 0 : ((_oc(getActiveChatThread(data), (th) => th.messages) || []).length > 0);
  const step = (n, done, title, sub, action, label) => `
    <li class="home-step${done ? " done" : ""}">
      <span class="hs-num" aria-hidden="true">${done ? svgIcon("i-check") : n}</span>
      <span class="hs-text"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></span>
      ${done ? "" : `<button class="btn-xs${n === 1 ? " solid" : ""}" type="button" data-home-step="${action}">${escapeHtml(label)}</button>`}
    </li>`;
  return `<h4>${escapeHtml(t("hsTitle"))}</h4><ol>${[
    data.server.engine && data.server.engine.id === "api" ? step(1, true, "Chat Completions API", data.server.selectedModel) : step(1, !kind, t("hsAgy"), kind === "CLI_NOT_FOUND" ? t("cliFind") : kind ? t("hsAgyTodo") : t("hsAgyOk"), "agy", t("hsFix")),
    step(2, authorized > 0, t("hsPhone"), authorized > 0 ? tr("hsPhoneOk", { n: authorized }) : t("hsPhoneTodo"), "phone", t("hsPhoneBtn")),
    step(3, started, t("hsStory"), started ? t("hsStoryOk") : t("hsStoryTodo"), "story", t("hsStoryBtn")),
  ].join("")}</ol>`;
}

/* 第一次在电脑上打开时自动展示首页一次 */
function maybeShowOnboarding(data) {
  if (!data || !_oc(data.server, (s) => s.isLocalAdmin)) return;
  if (lsGet("rp_onboarded", "")) return;
  lsSet("rp_onboarded", "1");
  openHomeOverlay();
}

function autoResizeTextarea() {
  if (!el.icInput) return;
  const maxH = Math.max(96, Math.round(window.innerHeight * 0.38));
  el.icInput.style.height = "auto";
  el.icInput.style.height = `${Math.min(el.icInput.scrollHeight + 2, maxH)}px`;
}

function attemptFor(channel, value) {
  const key = "rp_attempt:" + channel;
  try {
    if (value === undefined) return JSON.parse(sessionStorage.getItem(key));
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch (err) { return appState.lastAttempt; }
}

function readingKey() {
  return "rp_read:" + appState.activeChannel + ":" + appState.viewMode;
}

function saveReading() {
  if (!appState.data) return;
  try { sessionStorage.setItem(readingKey(), String(el.storyViewport.scrollTop)); } catch (err) {}
}
window.addEventListener("pagehide", saveReading);
document.addEventListener("visibilitychange", () => { if (document.hidden) saveReading(); });

function resumeReading() {
  let top = null;
  try { top = sessionStorage.getItem(readingKey()); } catch (err) {}
  const key = readingKey();
  requestAnimationFrame(() => {
    if (key === readingKey()) el.storyViewport.scrollTop = top === null ? el.storyViewport.scrollHeight : Number(top);
  });
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    el.storyViewport.scrollTop = el.storyViewport.scrollHeight;
  });
}

function isRpChannel() {
  return String(appState.activeChannel || "").startsWith("rp:");
}

function getActiveChatThread(data) {
  const chats = _oc(data, (_v42) => _v42.chats) || [];
  return chats.find((c) => c.id === appState.activeChannel) || chats[0] || null;
}

function getActiveCampaign(data) {
  const camps = _oc(data, (_v43) => _v43.campaigns) || [];
  return camps.find((c) => c.id === appState.activeChannel)
    || camps.find((c) => c.id === _oc(data, (_v44) => _oc(_v44.server, (_v45) => _v45.activeCampaignId)))
    || camps[0]
    || null;
}

function getActivePc(data) {
  const pcs = _oc(data, (_v46) => _oc(_v46.characters, (_v47) => _v47.pcs)) || [];
  const activeKey = _oc(data, (_v48) => _oc(_v48.server, (_v49) => _v49.activePcKey));
  if (activeKey) {
    const found = pcs.find((c) => c.key === activeKey);
    if (found) return found;
  }
  const sys = _oc(data, (_v50) => _oc(_v50.server, (_v51) => _v51.rulesystem)) || "narrative";
  return pcs.find((c) => (_oc(c.frontmatter, (_v52) => _v52.system) || "narrative") === sys) || pcs[0] || null;
}

function shortModelLabel(m) {
  if (!m) return t("modelAuto");
  const raw = String(m.label || m.id || "");
  return raw
    .replace(/\s*·\s*常用推荐\s*$/, "")
    .replace(/^Gemini 4\s+/i, "")
    .replace(/^Gemini\s+/i, "")
    .replace(/^Claude\s+/i, "")
    .trim() || raw;
}

function getModelSource(data) {
  const src = appState.modelSource || _oc(data, (d) => d.modelSource) || _oc(data, (d) => _oc(d.server, (s) => s.modelSource));
  return src || null;
}

function renderModelNote(data) {
  if (!el.modelNote) return;
  const src = getModelSource(data);
  if (src === "fallback") {
    el.modelNote.textContent = t("modelSrcFallbackShort");
    el.modelNote.title = t("modelSrcFallback");
    el.modelNote.classList.remove("hidden");
  } else {
    el.modelNote.classList.add("hidden");
  }
}

function railItemHtml(item, kind, isActive, meta) {
  const icon = kind === "chat" ? "i-chat" : item.forkedFrom ? "i-branch" : "i-masks";
  return `
    <button class="rail-item${isActive ? " is-active" : ""}" type="button" role="listitem" data-rail-channel="${escapeHtml(item.id)}" ${isActive ? 'aria-current="true"' : ""}>
      <span class="ri-icon">${svgIcon(icon)}</span>
      <span class="ri-text"><span class="ri-title">${escapeHtml(item.title || item.id)}</span>${meta ? `<span class="ri-meta">${escapeHtml(meta)}</span>` : ""}</span>
    </button>`;
}

function renderRail(data) {
  if (!el.railCampaignList || !el.railChatList) return;
  const camps = data.campaigns || [];
  const chats = data.chats || [];
  const sysName = (s) => (s === "coc7" ? "CoC 7e" : s === "dnd5e" ? "D&D 5e" : "");
  el.railCampaignList.innerHTML = camps.map((c) => {
    const parts = [];
    if (c.jobStatus === "running") parts.push("◌ " + t("thinkingRp"));
    if (c.jobStatus === "failed") parts.push("⚠ " + t("errTitle"));
    if (c.jobStatus === "done") {
      const key = "rp_seen:" + c.id;
      if (c.id === appState.activeChannel) lsSet(key, String(c.updatedAt));
      else if (lsGet(key, "") !== String(c.updatedAt)) parts.push("✓ " + t("newContent"));
    }
    if (sysName(c.rulesystem)) parts.push(sysName(c.rulesystem));
    if (c.forkedFrom && c.forkedFrom.turn != null) parts.push(`${t("fork")} · T${c.forkedFrom.turn}`);
    if (c.id === appState.activeChannel) {
      const turn = _nn(_oc(data.dmOutput, (d) => _oc(d.frontmatter, (f) => f.turn)), () => null);
      if (turn != null) parts.push(tr("turnN", { n: turn }));
    }
    return railItemHtml(c, "rp", c.id === appState.activeChannel, parts.join(" · "));
  }).join("") || `<div class="rail-empty">—</div>`;
  el.railChatList.innerHTML = chats.map((c) => {
    const n = _oc(c.messages, (m) => m.length) || 0;
    return railItemHtml(c, "chat", c.id === appState.activeChannel, n ? tr("msgCount", { n }) : "");
  }).join("") || `<div class="rail-empty">${escapeHtml(t("railNoChats"))}</div>`;
  const ver = _oc(data.server, (s) => s.manifestVersion || s.version);
  if (el.railVersion) el.railVersion.textContent = `GravityTavern${ver ? ` · v${ver}` : ""}`;
  el.sideRail.querySelectorAll("[data-rail-channel]").forEach((b) => {
    b.addEventListener("click", () => {
      const next = b.getAttribute("data-rail-channel");
      if (!isDesktopRail()) closeRail();
      if (next && next !== appState.activeChannel) switchChannel(next);
    });
  });
}

function switchChannelLocal(next) {
  if (!next) return;
  saveReading();
  saveDraftNow();
  appState.activeChannel = next;
  lsSet("rp_active_channel", next);
  restoreDraft(next);
}

function syncStoryJob(data) {
  stopProgressLoops();
  appState.isSending = Boolean(data.server.isRunning);
  appState.pendingIcText = "";
  appState.turnStartMs = data.server.turnStartedAt || null;
  el.sendBtn.disabled = appState.isSending;
  if (appState.isSending) startProgressLoops();
}

async function switchChannel(next) {
  const prev = appState.activeChannel;
  try {
    const json = await apiPost("/api/channel", { channel: next });
    switchChannelLocal(next);
    syncStoryJob(json);
    appState.data = json;
    appState.lastSignature = _oc(json.server, (s) => s.stateTag) || appState.lastSignature;
    renderHeader(json);
    renderStory(json);
    resumeReading();
  } catch (err) {
    showToast(err.message);
    appState.activeChannel = prev;
    if (appState.data) renderRail(appState.data);
  }
}

function renderSwitchers(data) {
  const camps = data.campaigns || [];
  const chats = data.chats || [];
  const validIds = new Set([...camps.map((c) => c.id), ...chats.map((c) => c.id)]);
  if (!validIds.has(appState.activeChannel)) {
    const fallbackCh = _oc(data.server, (_v53) => _v53.activeChannel) && validIds.has(data.server.activeChannel)
      ? data.server.activeChannel
      : (_oc(camps[0], (_v54) => _v54.id) || "rp:default");
    switchChannelLocal(fallbackCh);
  }
  if (appState.draftChannel !== appState.activeChannel) restoreDraft(appState.activeChannel);

  renderRail(data);

  const models = data.models || [];
  const selectedModel = _oc(data.server, (_v55) => _v55.selectedModel) || "";
  const grouped = new Map();
  for (const m of models) {
    const g = m.group || "Other";
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g).push(m);
  }
  let modelHtml = `<option value="">${escapeHtml(t("modelAuto"))}</option>`;
  for (const [groupName, items] of grouped.entries()) {
    modelHtml += `<optgroup label="${escapeHtml(groupName)}">${items
      .map((m) => `<option value="${escapeHtml(m.id)}" title="${escapeHtml(m.label || m.id)}">${escapeHtml(shortModelLabel(m))}</option>`)
      .join("")}</optgroup>`;
  }
  if (el.modelSelect.__lastHtml !== modelHtml) {
    el.modelSelect.innerHTML = modelHtml;
    el.modelSelect.__lastHtml = modelHtml;
  }
  el.modelSelect.disabled = Boolean(data.server && data.server.engine && data.server.engine.fixedModel);
  el.modelSelect.value = selectedModel;
  if (el.modelSelect.value !== selectedModel) el.modelSelect.value = "";
  const curModel = models.find((m) => m.id === selectedModel);
  const pill = el.modelSelect.closest(".model-pill");
  if (pill) pill.title = curModel ? (curModel.label || curModel.id) : t("modelAuto");
  renderModelNote(data);
}

function renderQuickReplyRow() {
  const row = document.getElementById("quickReplyRow");
  if (!row) return;
  const kind = isRpChannel() ? "rp" : "chat";
  const key = `${kind}|${appState.lang}`;
  if (appState.qrRowKey === key) return;
  appState.qrRowKey = key;
  renderQuickReplies(row, kind, {
    insert: (txt) => insertIntoInput(txt, false),
    send: (txt) => {
      if (el.icInput.value.trim() || appState.isSending) {
        insertIntoInput(txt, false);
        return;
      }
      el.icInput.value = txt;
      el.icInput.dispatchEvent(new Event("input", { bubbles: true }));
      submitMessage();
    },
  });
}

function insertIntoInput(text, replace) {
  const input = el.icInput;
  const cur = input.value;
  if (replace || !cur.trim()) {
    input.value = text;
  } else if (document.activeElement === input && typeof input.selectionStart === "number") {
    const s = input.selectionStart;
    const e = input.selectionEnd;
    input.value = cur.slice(0, s) + text + cur.slice(e);
  } else {
    input.value = `${cur.replace(/\s+$/, "")} ${text}`;
  }
  input.dispatchEvent(new Event("input", { bubbles: true }));
  try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); }
  const end = input.value.length;
  try { input.setSelectionRange(end, end); } catch (err) { /* ignore */ }
}

function renderComposerMode(data) {
  renderQuickReplyRow();
  const inRp = isRpChannel();
  document.querySelectorAll(".rp-only").forEach((n) => n.classList.toggle("hidden", !inRp));
  document.querySelectorAll(".chat-only").forEach((n) => n.classList.toggle("hidden", inRp));

  const execMode = _oc(data.server, (_v56) => _v56.executionMode) || "tavern";
  const lengthMode = _oc(data.server, (_v57) => _v57.lengthMode) || "epic";
  if (el.execModeLabel) el.execModeLabel.textContent = execMode === "agent" ? t("execAgent") : t("execTavern");
  el.execModeBtn.classList.toggle("active", execMode === "agent");
  // 契约：远端设备不能把自己升级为 Agent 工具模式，入口只在电脑本机显示
  el.execModeBtn.classList.toggle("hidden", !_oc(data.server, (s) => s.isLocalAdmin) || _oc(data.server, (s) => s.engine && !s.engine.supportsAgent));
  el.execModeBtn.setAttribute("aria-pressed", execMode === "agent" ? "true" : "false");
  const lengthKey = { rich: "lengthRich", epic: "lengthEpic", standard: "lengthStandard" }[lengthMode] || "lengthEpic";
  if (el.lengthModeLabel) el.lengthModeLabel.textContent = t(lengthKey);

  if (!inRp) {
    _oc(el.statusShortcutBtn, (_v58) => _v58.classList.add("hidden"));
    _oc(el.statusShortcutPanel, (_v59) => _v59.classList.add("hidden"));
    _oc(el.turnJumpPanel, (_v60) => _v60.classList.add("hidden"));
    _oc(el.turnJumpBtn, (_v61) => _v61.setAttribute("aria-expanded", "false"));
    el.dicePanel.classList.add("hidden");
    el.oocPanel.classList.add("hidden");
    el.toggleDiceBtn.setAttribute("aria-expanded", "false");
    el.toggleOocBtn.setAttribute("aria-expanded", "false");
    el.icInput.placeholder = execMode === "agent" ? t("inputPlaceholderAgent") : t("inputPlaceholderChat");
  } else {
    el.icInput.placeholder = t("inputPlaceholderRp");
    const turn = _nn(_nn(_oc(data.dmOutput, (_v62) => _oc(_v62.frontmatter, (_v63) => _v63.turn)), () => _oc(data.currentState, (_v64) => _oc(_v64.frontmatter, (_v65) => _v65.turn))), () => 0);
    const sampleIc = _oc(data.playerInput, (_v66) => _oc(_v66.sections, (_v67) => _v67.ic)) || "";
    const showSample = turn === 0 && sampleIc && !el.icInput.value.trim();
    el.loadSampleBtn.classList.toggle("hidden", !showSample);
  }
}

function renderStatusShortcutPanel(data) {
  if (!el.statusShortcutPanel) return;
  const camp = getActiveCampaign(data);
  const sys = _oc(camp, (_v68) => _v68.rulesystem) || _oc(data.server, (_v69) => _v69.rulesystem) || "narrative";
  const pcObj = getActivePc(data);
  const pc = _oc(pcObj, (_v70) => _v70.frontmatter) || {};
  if (!pcObj || !isRpChannel()) {
    el.statusShortcutPanel.innerHTML = "";
    el.statusShortcutPanel.classList.add("hidden");
    return;
  }

  const adjBtn = (field, delta, label) =>
    `<button class="chip-btn" type="button" data-quick-adj="${field}" data-quick-delta="${delta}">${label}</button>`;

  let rowsHtml = "";
  if (sys === "coc7") {
    rowsHtml = `
      <div class="trpg-row" style="justify-content:space-between;">
        <span class="trpg-label">${svgIcon("i-user")}${escapeHtml(pc.name || t("qsInvestigator"))} · ${escapeHtml(t("qsLuck"))} ${_nn(pc.luck, () => "--")} · ${escapeHtml(t("qsArmor"))} ${_nn(pc.armor, () => 0)}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">${escapeHtml(t("qsFullCard"))}${svgIcon("i-chev-right")}</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">HP ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")}</span>
        ${adjBtn("hp", -1, "-1")}${adjBtn("hp", 1, "+1")}
        <span class="trpg-label">SAN ${_nn(pc.san, () => "--")}/${_nn(pc.max_san, () => 99)}</span>
        ${adjBtn("san", -1, "-1")}${adjBtn("san", 1, "+1")}
        <span class="trpg-label">MP ${_nn(pc.mp, () => "--")}/${_nn(pc.max_mp, () => "--")}</span>
        ${adjBtn("mp", -1, "-1")}${adjBtn("mp", 1, "+1")}
        <button class="chip-btn" type="button" id="quickShortRestBtn">${svgIcon("i-clock")}${escapeHtml(t("qsShortRest"))}</button>
      </div>
    `;
  } else if (sys === "dnd5e") {
    const slots = Number(pc.spell_slots_lv1_max) > 0
      ? tr("qsSlotLv1", { a: _nn(pc.spell_slots_lv1, () => 0), b: pc.spell_slots_lv1_max })
      : t("qsNone");
    rowsHtml = `
      <div class="trpg-row" style="justify-content:space-between;">
        <span class="trpg-label">${svgIcon("i-shield")}${escapeHtml(pc.name || t("qsAdventurer"))} · AC ${_nn(pc.ac, () => "--")} · ${escapeHtml(t("qsHitDice"))} ${_nn(pc.hit_dice_left, () => "--")} · ${escapeHtml(t("qsSlots"))} ${escapeHtml(slots)}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">${escapeHtml(t("qsFullCard"))}${svgIcon("i-chev-right")}</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">HP ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")}</span>
        ${adjBtn("hp", -1, "-1")}${adjBtn("hp", 1, "+1")}${adjBtn("hp", -5, "-5")}${adjBtn("hp", 5, "+5")}
        <button class="chip-btn" type="button" id="quickShortRestBtn">${svgIcon("i-clock")}${escapeHtml(t("qsShortRest"))}</button>
        <button class="chip-btn" type="button" id="quickLongRestBtn">${svgIcon("i-moon")}${escapeHtml(t("qsLongRest"))}</button>
      </div>
    `;
  } else {
    rowsHtml = `
      <div class="trpg-row" style="justify-content:space-between;">
        <span class="trpg-label">${svgIcon("i-masks")}${escapeHtml(pc.name || t("qsProtagonist"))} · ${escapeHtml(t("qsEnergy"))} ${_nn(pc.energy, () => "--")}/${_nn(pc.max_energy, () => "--")}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">${escapeHtml(t("qsFullProfile"))}${svgIcon("i-chev-right")}</button>
      </div>
      <div class="trpg-row">
        ${adjBtn("energy", -1, escapeHtml(t("qsEnergy")) + " -1")}${adjBtn("energy", 1, escapeHtml(t("qsEnergy")) + " +1")}
      </div>
    `;
  }

  el.statusShortcutPanel.innerHTML = rowsHtml;

  el.statusShortcutPanel.querySelectorAll("[data-quick-adj]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const field = btn.dataset.quickAdj;
        const delta = Number(btn.dataset.quickDelta);
        const curPc = getActivePc(appState.data);
        const curVal = Number(_nn(_oc(curPc, (_v71) => _oc(_v71.frontmatter, (_v72) => _v72[field])), () => 0));
        const nextVal = Math.max(0, curVal + delta);
        const json = await apiPost("/api/trpg/adjust", {
          campaignId: _oc(camp, (_v73) => _v73.id),
          pcKey: _oc(curPc, (_v74) => _v74.key),
          patch: { [field]: nextVal },
        });
        appState.data = json;
        renderHeader(json);
      } catch (err) { showToast(err.message); }
    });
  });
  _oc(document.getElementById("quickShortRestBtn"), (_v75) => _v75.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/trpg/rest", { campaignId: _oc(camp, (_v76) => _v76.id), pcKey: _oc(pcObj, (_v77) => _v77.key), restType: "short" });
      appState.data = json;
      renderHeader(json);
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  }));
  _oc(document.getElementById("quickLongRestBtn"), (_v78) => _v78.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/trpg/rest", { campaignId: _oc(camp, (_v79) => _v79.id), pcKey: _oc(pcObj, (_v80) => _v80.key), restType: "long" });
      appState.data = json;
      renderHeader(json);
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  }));
  _oc(document.getElementById("quickPanelToFullBtn"), (_v81) => _v81.addEventListener("click", () => {
    openDrawerTab("state");
  }));
}

function renderHeader(data) {
  // The server exposes one live RP workspace. Local chats stay independent.
  const liveId = data.server.activeCampaignId;
  if (isRpChannel() && liveId && appState.activeChannel !== liveId &&
      (data.campaigns || []).some(c => c.id === liveId)) {
    switchChannelLocal(liveId);
  }
  const fm = _oc(data.currentState, (_v82) => _v82.frontmatter) || {};
  const dmFm = _oc(data.dmOutput, (_v83) => _v83.frontmatter) || {};
  const pcObj = getActivePc(data);
  const pc = _oc(pcObj, (_v84) => _v84.frontmatter) || {};

  const turn = _nn(_nn(dmFm.turn, () => fm.turn), () => 0);
  const location = fm.location || dmFm.location || "";
  const day = fm.day ? tr("dayN", { n: fm.day }) : "";
  const time = fm.time || "";
  const weather = fm.weather || "";
  const camp = getActiveCampaign(data);
  const sys = _oc(camp, (_v85) => _v85.rulesystem) || _oc(data.server, (_v86) => _v86.rulesystem) || fm.rulesystem || "narrative";

  if (isRpChannel()) {
    const prefix = sys === "coc7" ? "CoC · " : sys === "dnd5e" ? "5e · " : "";
    el.turnBadge.textContent = `${prefix}T${turn}`;
    el.turnBadge.classList.remove("hidden");
    el.locationText.textContent = _oc(camp, (c) => c.title) || location || t("appName");
    el.timeText.textContent = [location && _oc(camp, (c) => c.title) ? location : "", day, time, weather].filter(Boolean).join(" · ") || "—";
  } else {
    const thread = getActiveChatThread(data);
    el.turnBadge.textContent = t("railChats");
    el.locationText.textContent = String(_oc(thread, (_v88) => _v88.title) || t("railChats")).replace(/^\S+\s+(?=\S)/, (m) => (/[☀-➿\uD83C-\uDBFF]/.test(m) ? "" : m));
    const charCount = (_oc(data.characters, (_v1) => _oc(_v1.pcs, (_v2) => _v2.length)) || 0) + (_oc(data.characters, (_v3) => _oc(_v3.npcs, (_v4) => _v4.length)) || 0);
    el.timeText.textContent = `${t("tabChars")} ${charCount} · ${t("tabWorld")} ${_oc(data.world, (_v5) => _v5.length) || 0}`;
  }
  if (!hidingWindow) document.title = `${el.locationText.textContent} · ${t("appName")}`;

  if (isRpChannel() && pcObj && el.statusShortcutBtn) {
    el.statusShortcutBtn.classList.remove("hidden");
    let label;
    if (sys === "coc7") {
      label = `${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")} · SAN ${_nn(pc.san, () => "--")} · MP ${_nn(pc.mp, () => "--")}`;
      if (el.diceBtnLabel) el.diceBtnLabel.textContent = t("diceCoc");
    } else if (sys === "dnd5e") {
      label = `${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")} · AC ${_nn(pc.ac, () => "--")}`;
      if (el.diceBtnLabel) el.diceBtnLabel.textContent = t("diceDnd");
    } else {
      label = `${_nn(pc.energy, () => "--")}/${_nn(pc.max_energy, () => "--")}`;
      if (el.diceBtnLabel) el.diceBtnLabel.textContent = t("diceBtn");
    }
    if (el.statusShortcutLabel) el.statusShortcutLabel.textContent = label;
    el.statusShortcutBtn.setAttribute("aria-label", `HP ${label}`);
    if (!_oc(el.statusShortcutPanel, (_v89) => _v89.classList.contains("hidden"))) {
      renderStatusShortcutPanel(data);
    }
  } else {
    _oc(el.statusShortcutBtn, (_v90) => _v90.classList.add("hidden"));
    _oc(el.statusShortcutPanel, (_v91) => _v91.classList.add("hidden"));
    if (el.diceBtnLabel) el.diceBtnLabel.textContent = t("diceBtn");
  }

  renderLanBanner(data);
  renderSwitchers(data);
  renderComposerMode(data);
  renderDiceTray(data);
}

function cleanDisplayMarkdown(md) {
  if (!md) return "";
  return String(md)
    .replace(/\r\n/g, "\n")
    .replace(/^# 📜 (?:Active Session Log|セッション記録)\n+((?:Workspace shell initialized \(Turn 0\)\. Import your character cards or start a new session to begin writing\.|準備ができました。キャラクターカードを読み込むか、新しいセッションを始めましょう。))(?=\n|$)/, t("storyStart"))
    .replace(/^#\s*📜\s*当前章节实录[^\n]*\n*/gm, "")
    .replace(/^#\s*🎭\s*DM\s*回合输出[^\n]*\n*/gm, "")
    .replace(/^>\s*无论你使用聊天窗交流[^\n]*\n?/gm, "")
    .replace(/^>\s*本文件用于接收 AI 每一轮[^\n]*\n?/gm, "")
    .replace(/^（等待第\s*\d+\s*轮玩家行动[….]*）\s*$/gm, "")
    .replace(/^（等待玩家提交第一轮[^\n]*）\s*$/gm, "")
    .replace(/^\s*---\s*\n+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseSessionBlocks(activeSessionRaw) {
  const cleaned = (activeSessionRaw || "")
    .replace(/\r\n/g, "\n")
    .replace(/^#\s*📜\s*当前章节实录[^\n]*\n*/gm, "")
    .replace(/^>\s*无论你使用聊天窗交流[^\n]*\n?/gm, "")
    .replace(/^（等待第\s*\d+\s*轮玩家行动[….]*）\s*$/gm, "")
    .trim();

  if (!cleaned) return [];

  const lines = cleaned.split("\n");
  const blocks = [];
  let current = { role: "prologue", label: "序幕", turnLabel: "", turnNum: 0, lines: [] };

  const pushCurrent = () => {
    const text = cleanDisplayMarkdown(current.lines.join("\n"));
    if (text) blocks.push({ ...current, text });
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const turnHeader = /^###\s*(第\s*(\d+)\s*轮.*|Turn\s*(\d+).*)$/i.exec(trimmed);
    if (turnHeader) {
      pushCurrent();
      const parsedNum = Number(turnHeader[2] || turnHeader[3]);
      blocks.push({ role: "divider", label: turnHeader[1], turnNum: parsedNum, text: "" });
      current = { role: "dm", label: "DM", turnLabel: turnHeader[1], turnNum: parsedNum, lines: [] };
      continue;
    }

    if (/^(?:\*\*)?\[?Player\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      pushCurrent();
      current = { role: "player", label: "你", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [] };
      continue;
    }

    if (/^(?:\*\*)?\[?DM\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      pushCurrent();
      current = { role: "dm", label: "DM", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [] };
      continue;
    }

    const inlinePlayer = /^(?:\*\*)?\[Player\](?:\*\*)?[:：]\s*(.+)$/i.exec(trimmed);
    if (inlinePlayer) {
      pushCurrent();
      current = { role: "player", label: "你", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [inlinePlayer[1]] };
      continue;
    }

    const inlineDm = /^(?:\*\*)?\[DM\](?:\*\*)?[:：]\s*(.+)$/i.exec(trimmed);
    if (inlineDm) {
      pushCurrent();
      current = { role: "dm", label: "DM", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [inlineDm[1]] };
      continue;
    }

    current.lines.push(line);
  }
  pushCurrent();

  return blocks;
}

function findBookmarkForStream(data, campaignId, turnLabel) {
  const items = _oc(data, (_v92) => _oc(_v92.bookmarks, (_v93) => _v93.items)) || [];
  if (!turnLabel || !campaignId) return null;
  return items.find((b) => b.campaignId === campaignId && b.turnLabel === turnLabel) || null;
}

function openBookmarkModal(ctx) {
  const data = appState.data;
  const cats = _oc(data, (_v94) => _oc(_v94.bookmarks, (_v95) => _v95.categories)) || ["名场面", "情感高光", "推理线索", "战斗名局", "设定伏笔"];
  const selectedCat = ctx.category && cats.includes(ctx.category) ? ctx.category : cats[0];
  appState.bmModalCtx = {
    ...ctx,
    selectedCategory: ctx.category || selectedCat,
  };

  el.bmModalTitle.textContent = ctx.id ? t("bmEditTitle") : t("bmAddTitle");
  el.bmModalMeta.textContent = `${ctx.campaignTitle || t("bmDefaultCampaign")} · ${displayTurnLabel(ctx.turnLabel) || t("bmDefaultLabel")}`;
  el.bmNewCatInput.value = "";
  el.bmNoteInput.value = ctx.note || "";
  el.deleteBmModalBtn.classList.toggle("hidden", !ctx.id);

  const renderModalChips = () => {
    const curCat = _oc(appState.bmModalCtx, (_v96) => _v96.selectedCategory) || cats[0];
    el.bmCatChips.innerHTML = cats
      .map((c) => `<button class="cat-pill ${curCat === c ? "active" : ""}" type="button" data-bm-pick-cat="${escapeHtml(c)}">${escapeHtml(displayCategory(c))}</button>`)
      .join("");
    el.bmCatChips.querySelectorAll("[data-bm-pick-cat]").forEach((b) => {
      b.addEventListener("click", () => {
        if (!appState.bmModalCtx) return;
        appState.bmModalCtx.selectedCategory = b.dataset.bmPickCat;
        renderModalChips();
      });
    });
  };
  renderModalChips();
  showOverlay(el.bmModalBackdrop);
}

function firstGlyph(text) {
  return Array.from(String(text || "").trim())[0] || "";
}

function resolveSpeakerAvatar(data, role, label) {
  if (role === "player") return { text: t("avatarYou"), avatar: "" };
  if (role === "prologue") return { text: t("avatarPrologue"), avatar: "" };
  const rawLabel = String(label || "");
  const cleanLabel = rawLabel.replace(/^🎭\s*/, "").replace(/^🐱\s*/, "").trim();
  const npcs = _oc(data, (_v97) => _oc(_v97.characters, (_v98) => _v98.npcs)) || [];
  const matched = npcs.find((n) => cleanLabel && (_oc(n.frontmatter, (_v99) => _v99.name) === cleanLabel || cleanLabel.includes(_oc(n.frontmatter, (_v100) => _v100.name) || "___")));
  if (_oc(matched, (_v101) => _oc(_v101.frontmatter, (_v102) => _v102.avatar))) {
    return { text: firstGlyph(cleanLabel) || "D", avatar: matched.frontmatter.avatar };
  }
  // The helper's name differs by language, so it is recognised by its 🐱 prefix.
  const isHelper = /^🐱/.test(rawLabel) || rawLabel.indexOf("基米") >= 0;
  return { text: isHelper ? "🐱" : (firstGlyph(cleanLabel) || "D"), avatar: "" };
}

function displayLabel(item) {
  const raw = String(item.label || "");
  if (item.role === "player") return t("youLabel");
  if (item.role === "prologue" && (raw === "序幕" || !raw)) return t("prologueLabel");
  return raw.replace(/^(?:🎭|🐱|⚡)\s*/, "");
}

function renderMessageCard(item, extraMeta = "", favCtx = null, footerHtml = "") {
  const turnAttr = Number.isFinite(item.turnNum) ? ` data-turn-num="${item.turnNum}"` : "";
  if (item.role === "divider") {
    return `<div class="turn-divider"${turnAttr}><span>${escapeHtml(displayTurnLabel(item.label))}</span></div>`;
  }
  const av = resolveSpeakerAvatar(appState.data, item.role, item.label);
  const avatarHtml = av.avatar
    ? `<img class="card-avatar" src="${escapeHtml(av.avatar)}" alt="" />`
    : `<span class="card-avatar" aria-hidden="true">${escapeHtml(av.text)}</span>`;
  const label = displayLabel(item);

  if (item.role === "player") {
    const pendingCls = extraMeta === t("sending") || extraMeta === t("submitted") ? " is-pending" : "";
    const moreBtn = pendingCls ? "" : cardMoreBtnHtml();
    return `<article class="story-card player-bubble${pendingCls}"><div class="card-label"><span class="card-speaker-wrap">${avatarHtml}<span>${escapeHtml(label)}</span></span><span class="card-meta-right">${extraMeta ? `<span>${escapeHtml(extraMeta)}</span>` : ""}${moreBtn}</span></div>${renderMarkdown(item.text)}</article>`;
  }
  const extraClass = item.role === "prologue" ? " prologue-card" : item.live ? " live-card" : "";
  const prologueAttr = item.role === "prologue" && !turnAttr ? ' data-turn-num="0"' : turnAttr;
  const worldFile = Array.isArray(item.filesChanged)
    ? item.filesChanged.find((f) => f.startsWith("world/") && f.endsWith(".md"))
    : null;
  const worldQuickId = worldFile ? worldFile.replace(/^world\//, "").replace(/\.md$/i, "") : "";
  const filesHtml = Array.isArray(item.filesChanged) && item.filesChanged.length > 0
    ? `<div class="files-badge-row">${item.filesChanged.map((f) => `<span class="file-badge">${escapeHtml(f)}</span>`).join("")}${worldQuickId ? `<button class="btn-xs accent" type="button" data-launch-world="${escapeHtml(worldQuickId)}">${svgIcon("i-plus")}${escapeHtml(t("newSave"))}</button>` : ""}</div>`
    : "";

  let favBtnHtml = "";
  let forkBtnHtml = "";
  if (favCtx) {
    const idx = appState.renderedFavEntries.length;
    appState.renderedFavEntries.push(favCtx);
    const existing = favCtx.existingBm;
    favBtnHtml = `<button class="fav-btn ${existing ? "active" : ""}" type="button" data-fav-idx="${idx}" aria-pressed="${existing ? "true" : "false"}" title="${escapeHtml(t("bookmark"))}">${svgIcon("i-star")}<span>${existing ? escapeHtml(existing.category) : escapeHtml(t("bookmark"))}</span></button>`;
    if (favCtx.sourceFile !== "direct_chat" && Number.isFinite(item.turnNum)) {
      forkBtnHtml = `<button class="card-act" type="button" data-fork-turn="${item.turnNum}" data-camp-id="${escapeHtml(favCtx.campaignId)}" title="${escapeHtml(t("fork"))}">${svgIcon("i-branch")}<span>${escapeHtml(t("fork"))}</span></button>`;
    }
  }

  const moreBtn = item.live ? "" : cardMoreBtnHtml();
  return `<article class="story-card${extraClass}"${prologueAttr}><div class="card-label"><span class="card-speaker-wrap">${avatarHtml}<span>${escapeHtml(label)}</span></span><span class="card-meta-right">${extraMeta ? `<span>${escapeHtml(extraMeta)}</span>` : ""}${forkBtnHtml}${favBtnHtml}${moreBtn}</span></div>${renderMarkdown(item.text)}${filesHtml}${footerHtml}</article>`;
}

function cardMoreBtnHtml() {
  const label = escapeHtml(t("cardMore"));
  return `<button class="card-act card-more" type="button" data-card-more="1" aria-haspopup="menu" aria-label="${label}" title="${label}">${svgIcon("i-more")}</button>`;
}

function formatMetaBadge(model, elapsedMs, usage) {
  const parts = [];
  if (model) parts.push(model.replace(/^claude-/, "").replace(/^gemini-/, "g-"));
  if (Number.isFinite(elapsedMs) && elapsedMs > 0) parts.push(`${(elapsedMs / 1000).toFixed(1)}s`);
  if (_oc(usage, (_v104) => _v104.total_tokens)) {
    const k = usage.total_tokens >= 1000 ? `${(usage.total_tokens / 1000).toFixed(1)}k` : `${usage.total_tokens}`;
    parts.push(`${k} tok`);
  }
  return parts.join(" · ");
}

function renderDirectChatStream(data, blocks) {
  const thread = getActiveChatThread(data);
  const messages = _oc(thread, (_v105) => _v105.messages) || [];

  if (messages.length === 0 && !appState.isSending) {
    blocks.push(
      renderMessageCard(
        {
          role: "prologue",
          label: t("chatWelcomeLabel"),
          text: t("chatWelcomeBody"),
        },
        _oc(thread, (_v106) => _v106.title) || ""
      )
    );
  } else {
    let prevUserMsg = "";
    for (let i = 0; i < messages.length; i += 1) {
      const m = messages[i];
      if (m.role === "user") {
        prevUserMsg = m.text || "";
        blocks.push(renderMessageCard({ role: "player", label: "你", text: m.text }));
      } else {
        const meta = formatMetaBadge(m.model, m.elapsedMs, m.usage);
        const turnLabel = `对话 #${i + 1}`;
        const existingBm = findBookmarkForStream(data, _oc(thread, (_v107) => _v107.id) || "chat:default", turnLabel);
        blocks.push(
          renderMessageCard(
            { role: "dm", label: "🐱 " + t("assistantName"), text: m.text, filesChanged: m.filesChanged },
            meta,
            {
              id: _oc(existingBm, (_v108) => _v108.id) || null,
              campaignId: _oc(thread, (_v109) => _v109.id) || "chat:default",
              campaignTitle: _oc(thread, (_v110) => _v110.title) || t("directChatTitle"),
              turnLabel,
              sourceFile: "direct_chat",
              playerText: prevUserMsg,
              dmText: m.text,
              category: _oc(existingBm, (_v111) => _v111.category) || "",
              note: _oc(existingBm, (_v112) => _v112.note) || "",
              existingBm,
            }
          )
        );
      }
    }
  }
}

function buildTurnFooterHtml(data, campId, turn) {
  if (turn < 1 || data.server.lastError || appState.isSending || _oc(data.server, (_v113) => _v113.isRunning)) return "";
  const st = _oc(data.server, (_v114) => _v114.lastTurnStats);
  let statText = tr("turnDone", { n: turn });
  if (st && st.turn === turn) {
    const badge = formatMetaBadge(st.model, st.elapsedMs, st.usage);
    const parts = [badge];
    if (st.quotaHint) parts.push(st.quotaHint);
    if (st.stateApplied === false) parts.push(t("stateNotApplied"));
    statText = parts.filter(Boolean).join(" · ") || statText;
  }
  return `
    <div class="turn-footer">
      <span class="tf-stats">${escapeHtml(statText)}</span>
      <div class="tf-actions">
        <button class="btn-xs" type="button" data-turn-rollback="${turn - 1}" data-camp-id="${escapeHtml(campId)}">${svgIcon("i-undo")}${escapeHtml(t("rollback"))}</button>
        <button class="btn-xs accent" type="button" data-turn-rewrite="${turn}" data-camp-id="${escapeHtml(campId)}">${svgIcon("i-rewrite")}${escapeHtml(t("rewrite"))}</button>
      </div>
    </div>
  `;
}

function getGreetingCtx(data) {
  const npcs = _oc(data, (_v115) => _oc(_v115.characters, (_v116) => _v116.npcs)) || [];
  const multiNpc = npcs.find((n) => Array.isArray(_oc(n.frontmatter, (_v117) => _v117.greetings)) && n.frontmatter.greetings.length > 1);
  if (!multiNpc) return null;
  const greetings = multiNpc.frontmatter.greetings;
  const sessionTxt = String(data.activeSession || "").trim();
  let curIdx = greetings.findIndex((g) => sessionTxt && sessionTxt.includes(String(g).trim().slice(0, 36)));
  if (curIdx < 0) curIdx = 0;
  return {
    name: _oc(multiNpc.frontmatter, (_v118) => _v118.name) || t("greetDefaultName"),
    greetings,
    curIdx,
  };
}

function renderRpStream(data, blocks) {
  const dmFm = _oc(data.dmOutput, (_v119) => _v119.frontmatter) || {};
  const dmBodyClean = cleanDisplayMarkdown(_oc(data.dmOutput, (_v120) => _v120.body) || "");
  const turn = _nn(_nn(dmFm.turn, () => _oc(data.currentState, (_v121) => _oc(_v121.frontmatter, (_v122) => _v122.turn))), () => 0);
  const camp = getActiveCampaign(data);
  const campId = _oc(camp, (_v123) => _v123.id) || "rp:default";
  const campTitle = _oc(camp, (_v124) => _v124.title) || t("defaultCampaign");

  const greetCtx = turn === 0 ? getGreetingCtx(data) : null;
  if (greetCtx) {
    appState.greetingCtx = greetCtx;
    blocks.push(`
      <div class="greeting-bar">
        <span>${svgIcon("i-chat")}${escapeHtml(tr("greetTitle", { name: greetCtx.name, i: greetCtx.curIdx + 1, n: greetCtx.greetings.length }))}</span>
        <div style="display:flex;gap:6px;">
          <button class="btn-xs" type="button" data-greet-dir="-1">${escapeHtml(t("greetPrev"))}</button>
          <button class="btn-xs" type="button" data-greet-dir="1">${escapeHtml(t("greetNext"))}</button>
        </div>
      </div>
    `);
  } else {
    appState.greetingCtx = null;
  }

  if (appState.viewMode === "chat") {
    const parsed = parseSessionBlocks(data.activeSession);
    const dmIndices = [];
    for (let idx = 0; idx < parsed.length; idx += 1) {
      if (parsed[idx].role === "dm") dmIndices.push(idx);
    }
    const lastDmIdx = dmIndices.length > 0 ? dmIndices[dmIndices.length - 1] : -1;

    let lastTurnPlayerText = "";
    let lastTurnLabel = "";
    for (let idx = 0; idx < parsed.length; idx += 1) {
      const item = parsed[idx];
      if (item.role === "divider") {
        lastTurnLabel = item.label || "";
        lastTurnPlayerText = "";
        blocks.push(renderMessageCard(item));
      } else if (item.role === "player") {
        lastTurnPlayerText = item.text || "";
        blocks.push(renderMessageCard(item));
      } else if (item.role === "dm") {
        const tLabel = item.turnLabel || lastTurnLabel || `第 ${turn} 轮`;
        const existingBm = findBookmarkForStream(data, campId, tLabel);
        const footerHtml = idx === lastDmIdx ? buildTurnFooterHtml(data, campId, turn) : "";
        blocks.push(
          renderMessageCard(item, "", {
            id: _oc(existingBm, (_v125) => _v125.id) || null,
            campaignId: campId,
            campaignTitle: campTitle,
            turnLabel: tLabel,
            sourceFile: "active_session.md",
            playerText: lastTurnPlayerText,
            dmText: item.text,
            category: _oc(existingBm, (_v126) => _v126.category) || "",
            note: _oc(existingBm, (_v127) => _v127.note) || "",
            existingBm,
          }, footerHtml)
        );
      } else {
        blocks.push(renderMessageCard(item, dmFm.timestamp || ""));
      }
    }

    const hasDmTurnInSession = dmIndices.length > 0;
    if (turn > 0 && !hasDmTurnInSession) {
      const pIc = _oc(data.playerInput, (_v128) => _oc(_v128.sections, (_v129) => _v129.ic)) || "";
      if (pIc) {
        blocks.push(renderMessageCard({ role: "player", label: "你", text: pIc }));
      }
      if (dmBodyClean) {
        const tLabel = `第 ${turn} 轮`;
        const existingBm = findBookmarkForStream(data, campId, tLabel);
        blocks.push(
          renderMessageCard({ role: "dm", label: "DM", text: dmBodyClean }, dmFm.timestamp || "", {
            id: _oc(existingBm, (_v130) => _v130.id) || null,
            campaignId: campId,
            campaignTitle: campTitle,
            turnLabel: tLabel,
            sourceFile: "dm_output.md",
            playerText: pIc,
            dmText: dmBodyClean,
            category: _oc(existingBm, (_v131) => _v131.category) || "",
            note: _oc(existingBm, (_v132) => _v132.note) || "",
            existingBm,
          }, buildTurnFooterHtml(data, campId, turn))
        );
      }
    }

    if (blocks.length === 0) {
      blocks.push(renderMessageCard({ role: "prologue", label: "序幕", text: t("storyStart") }));
    }
  } else {
    if (turn === 0) {
      const parsed = parseSessionBlocks(data.activeSession);
      for (const item of parsed) blocks.push(renderMessageCard(item, dmFm.timestamp || ""));
    } else {
      const pIc = _oc(data.playerInput, (_v133) => _oc(_v133.sections, (_v134) => _v134.ic)) || "";
      if (pIc) {
        blocks.push(
          renderMessageCard(
            { role: "player", label: "你", text: pIc },
            `第 ${_nn(_oc(data.playerInput.frontmatter, (_v6) => _v6.turn), () => turn)} 轮`
          )
        );
      }
      if (dmBodyClean) {
        const tLabel = `第 ${turn} 轮`;
        const existingBm = findBookmarkForStream(data, campId, tLabel);
        blocks.push(
          renderMessageCard({ role: "dm", label: "DM", text: dmBodyClean }, dmFm.timestamp || "", {
            id: _oc(existingBm, (_v135) => _v135.id) || null,
            campaignId: campId,
            campaignTitle: campTitle,
            turnLabel: tLabel,
            sourceFile: "active_session.md",
            playerText: pIc,
            dmText: dmBodyClean,
            category: _oc(existingBm, (_v136) => _v136.category) || "",
            note: _oc(existingBm, (_v137) => _v137.note) || "",
            existingBm,
          }, buildTurnFooterHtml(data, campId, turn))
        );
      }
    }
  }

  if (appState.fallbackReply && !dmBodyClean) {
    blocks.push(renderMessageCard({ role: "dm", label: "DM", text: appState.fallbackReply }));
  }
}

function agyProblemKind(data) {
  const server = data.server || {};
  const agy = server.agy || {};
  if (!server.isLocalAdmin) return agy.available ? "" : "remote";
  if (Object.prototype.hasOwnProperty.call(agy, "issue")) return agy.issue || "";
  if (!agy.available) return agy.bin ? "CLI_PROBE_FAILED" : "CLI_NOT_FOUND";
  return appState.agyAuthStatus === "required" ? "LOGIN_REQUIRED" : "";
}

function setAgyAuthStatus(status) {
  const next = status || null;
  if (appState.agyAuthStatus === next) return;
  appState.agyAuthStatus = next;
  if (appState.data) renderStory(appState.data);
}

function noticeHtml(kind, icon, title, body, actions) {
  return `<div class="notice ${kind}"><div class="notice-title">${svgIcon(icon)}${escapeHtml(title)}</div>${body ? `<div class="notice-body">${escapeHtml(body)}</div>` : ""}${actions ? `<div class="error-actions">${actions}</div>` : ""}</div>`;
}

function renderStory(data) {
  appState.renderedFavEntries = [];
  const blocks = [];
  const recheckHtml = `<button class="btn-xs" id="recheckAgyAuthBtn" type="button">${svgIcon("i-refresh")}${escapeHtml(t("agyRecheck"))}</button><span class="cli-feedback" id="cliFeedback" role="status"></span>`;
  const help = cliHelp({ ...data.server.agy, issue: agyProblemKind(data) }, data.server.isLocalAdmin, data.server.isLocalAdmin ? recheckHtml : "");
  if (help) blocks.push(help);

  if (isRpChannel()) renderRpStream(data, blocks);
  else renderDirectChatStream(data, blocks);

  const serverRunning = Boolean(_oc(data.server, (_v141) => _v141.isRunning));
  if (serverRunning && _oc(data.server, (_v142) => _v142.turnPurpose) === "rp" && _oc(data.server, (_v143) => _v143.pendingText) && isRpChannel()) {
    blocks.push(renderMessageCard({ role: "player", label: "你", text: data.server.pendingText }, t("submitted")));
  } else if (appState.isSending && !serverRunning && appState.pendingIcText) {
    blocks.push(renderMessageCard({ role: "player", label: "你", text: appState.pendingIcText }, t("sending")));
  }

  if (appState.isSending || serverRunning) {
    const startMs = appState.turnStartMs || _oc(data.server, (_v144) => _v144.turnStartedAt) || Date.now();
    const sec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const purposeKey = _oc(data.server, (_v145) => _v145.turnPurpose) === "archive"
      ? "thinkingArchive"
      : _oc(data.server, (_v146) => _v146.turnPurpose) === "chat" || !isRpChannel()
      ? "thinkingChat"
      : "thinkingRp";
    blocks.push(
      `<div class="thinking-card" id="thinkingCard" role="status"><span class="pulse-dot"></span><span class="tc-text"><span>${escapeHtml(t(purposeKey))} · <strong id="elapsedSec">${sec}s</strong></span><span class="tc-sub">${escapeHtml(t("thinkingSub"))}</span></span></div>`
    );
    if (_oc(data.server, (_v147) => _v147.liveStreamText)) {
      blocks.push(renderMessageCard({ role: "dm", label: t("liveOutput"), text: data.server.liveStreamText, live: true }));
    }
  }

  if (_oc(data.server, (_v148) => _v148.lastError)) {
    const failed = _oc(data.server, (_v149) => _v149.lastFailedJob);
    const actionsHtml = failed
      ? `<button class="btn-xs solid" id="retryFailedBtn" type="button">${svgIcon("i-refresh")}${escapeHtml(t("errRetry"))}</button>
         <button class="btn-xs" id="editFailedBtn" type="button">${escapeHtml(t("errEdit"))}</button>
         <button class="btn-xs" id="clearErrBtn" type="button">${escapeHtml(t("errDismiss"))}</button>`
      : `<button class="btn-xs" id="clearErrBtn" type="button">${escapeHtml(t("errDismiss"))}</button>`;
    blocks.push(`<div class="error-banner" role="alert"><div>${svgIcon("i-alert")}${escapeHtml(t("errTitle"))}</div><div class="notice-body">${escapeHtml(data.server.lastError)}</div><div class="error-actions">${actionsHtml}</div></div>`);
  }

  el.storyContainer.innerHTML = blocks.join("");

  const recheck = document.getElementById("recheckAgyAuthBtn");
  if (recheck) recheck.addEventListener("click", async () => {
    recheck.disabled = true;
    const feedback = document.getElementById("cliFeedback");
    feedback.textContent = t("cliChecking");
    try {
      const json = await apiPost("/api/models/refresh", {});
      appState.data = json;
      renderHeader(json);
      renderStory(json);
      showToast(cliHelp(json.server.agy, true) ? t("cliRetry") : t("agyReady"));
    } catch (err) {
      feedback.textContent = err.message + " · " + t("cliNetwork");
    } finally {
      recheck.disabled = false;
    }
  });

  el.storyContainer.querySelectorAll("[data-launch-world]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openDrawerTab("sessions");
      drawer.openNewRpWizard(btn.dataset.launchWorld);
    });
  });

  el.storyContainer.querySelectorAll("[data-fav-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ctx = appState.renderedFavEntries[Number(btn.dataset.favIdx)];
      if (ctx) openBookmarkModal(ctx);
    });
  });

  el.storyContainer.querySelectorAll("[data-fork-turn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetTurn = Number(btn.dataset.forkTurn);
      const sourceCampaignId = btn.dataset.campId;
      const camp = (_oc(appState.data, (_v154) => _v154.campaigns) || []).find((c) => c.id === sourceCampaignId);
      const defaultTitle = tr("forkDefaultName", { title: _oc(camp, (_v7) => _v7.title) || t("defaultCampaign"), n: targetTurn });
      const nextTitle = await uiPrompt({ title: tr("forkTitle", { n: targetTurn }), body: t("forkBody"), value: defaultTitle, okText: t("forkOk") });
      if (nextTitle === null) return;
      try {
        const json = await apiPost("/api/sessions/fork", {
          sourceCampaignId,
          targetTurn,
          title: nextTitle.trim() || defaultTitle,
        });
        switchChannelLocal(_oc(json.session, (_v155) => _v155.id) || appState.activeChannel);
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v156) => _v156.stateTag) || "";
        renderHeader(json);
        renderStory(json);
        scrollToBottom();
        showToast(tr("forkDoneNamed", { n: targetTurn, title: nextTitle.trim() || defaultTitle }));
      } catch (err) {
        showToast(forkErrorText(err));
      }
    });
  });

  el.storyContainer.querySelectorAll("[data-greet-dir]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ctx = appState.greetingCtx;
      if (!ctx || !_oc(ctx.greetings, (_v157) => _v157.length)) return;
      const dir = Number(btn.dataset.greetDir) || 1;
      const nextIdx = (ctx.curIdx + dir + ctx.greetings.length) % ctx.greetings.length;
      try {
        const json = await apiPost("/api/greeting", { greetingText: ctx.greetings[nextIdx] });
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v158) => _v158.stateTag) || "";
        renderHeader(json);
        renderStory(json);
        showToast(tr("greetSwitched", { i: nextIdx + 1, n: ctx.greetings.length }));
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  el.storyContainer.querySelectorAll("[data-turn-rollback]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetTurn = Number(btn.dataset.turnRollback);
      const campId = btn.dataset.campId;
      const okRb = await uiConfirm({ title: tr("rollbackTitle", { n: targetTurn }), body: t("rollbackBody"), okText: t("rollbackOk"), danger: true });
      if (!okRb) return;
      try {
        const json = await apiPost("/api/turn/rollback", { campaignId: campId, targetTurn });
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v159) => _v159.stateTag) || "";
        renderHeader(json);
        renderStory(json);
        showToast(actionToast(json, "rollbackDone"));
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  el.storyContainer.querySelectorAll("[data-turn-rewrite]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const turnNum = Number(btn.dataset.turnRewrite);
      const campId = btn.dataset.campId;
      const okRw = await uiConfirm({ title: tr("rewriteTitle", { n: turnNum }), body: t("rewriteBody"), okText: t("rewriteOk") });
      if (!okRw) return;
      try {
        const json = await apiPost("/api/turn/rewrite", { campaignId: campId });
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v160) => _v160.stateTag) || "";
        appState.isSending = Boolean(_oc(json.server, (_v161) => _v161.isRunning));
        appState.turnStartMs = _oc(json.server, (_v162) => _v162.turnStartedAt) || Date.now();
        el.sendBtn.disabled = appState.isSending;
        renderHeader(json);
        renderStory(json);
        if (appState.isSending) startProgressLoops();
        showToast(actionToast(json, "rewriteStarted"));
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  _oc(document.getElementById("retryFailedBtn"), (_v163) => _v163.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/retry", { jobId: data.server.lastFailedJob && data.server.lastFailedJob.id });
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v164) => _v164.stateTag) || "";
      appState.isSending = Boolean(_oc(json.server, (_v165) => _v165.isRunning));
      appState.turnStartMs = _oc(json.server, (_v166) => _v166.turnStartedAt) || Date.now();
      el.sendBtn.disabled = appState.isSending;
      renderHeader(json);
      renderStory(json);
      if (appState.isSending) startProgressLoops();
    } catch (err) {
      showToast(err.message);
    }
  }));

  _oc(document.getElementById("editFailedBtn"), (_v167) => _v167.addEventListener("click", async () => {
    const failed = _oc(appState.data, (_v168) => _oc(_v168.server, (_v169) => _v169.lastFailedJob));
    if (failed) {
      el.icInput.value = failed.purpose === "chat" ? (failed.text || "") : (failed.icText || "");
      if (failed.purpose === "rp" && failed.oocText) {
        el.oocInput.value = failed.oocText;
        el.oocPanel.classList.remove("hidden");
      }
      autoResizeTextarea();
      el.icInput.focus();
    }
    try {
      const json = await apiPost("/api/error/clear", { popUserMsg: _oc(failed, (_v170) => _v170.purpose) === "chat" });
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v171) => _v171.stateTag) || "";
      renderHeader(json);
      renderStory(json);
    } catch (err) {
      showToast(err.message);
    }
  }));

  _oc(document.getElementById("clearErrBtn"), (_v172) => _v172.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/error/clear", { popUserMsg: false });
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v173) => _v173.stateTag) || "";
      renderStory(json);
    } catch (err) {
      showToast(err.message);
    }
  }));
}

const drawer = createDrawerController({
  sheetBody: el.sheetBody,
  appState,
  onAuthStatus: (status) => setAgyAuthStatus(status),
  apiPost,
  showToast,
  onArchive: () => triggerArchive(),
  openBookmarkModal,
  openConnectPanel: () => openConnectPanel(),
  setModelSource: (src) => {
    appState.modelSource = src || "unknown";
    if (appState.data) renderModelNote(appState.data);
  },
  getModelSource: () => getModelSource(appState.data),
  onStateUpdate: (json, nextChannel, shouldScroll) => {
    if (nextChannel) { switchChannelLocal(nextChannel); syncStoryJob(json); }
    appState.data = json;
    appState.lastSignature = _oc(json.server, (_v174) => _v174.stateTag) || "";
    renderHeader(json);
    renderStory(json);
    if (!el.sheetBackdrop.classList.contains("hidden")) {
      drawer.render(appState.activeTab);
    }
    if (shouldScroll) scrollToBottom();
  },
  switchToBuilder: (prefillText) => {
    const chats = _oc(appState.data, (_v175) => _v175.chats) || [];
    const target = _oc(chats[0], (_v176) => _v176.id) || "chat:default";
    switchChannelLocal(target);
    hideOverlay(el.sheetBackdrop);
    renderHeader(appState.data);
    renderStory(appState.data);
    el.icInput.value = prefillText;
    autoResizeTextarea();
    el.icInput.focus();
  },
});

function openDrawerTab(tabName) {
  appState.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const on = b.dataset.tab === tabName;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
    b.setAttribute("tabindex", on ? "0" : "-1");
  });
  if (!isDesktopRail()) closeRail();
  const wasHidden = el.sheetBackdrop.classList.contains("hidden");
  showOverlay(el.sheetBackdrop, { focus: wasHidden, focusWithin: el.sheetBackdrop.querySelector(".tab-btn.active") });
  drawer.render(tabName);
  const activeTabBtn = el.sheetBackdrop.querySelector(".tab-btn.active");
  if (activeTabBtn && activeTabBtn.scrollIntoView) activeTabBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
}

async function refreshState(shouldScroll = false, onlyIfChanged = false) {
  const channelAtStart = appState.activeChannel;
  const receipt = attemptFor(channelAtStart);
  const sigParam = receipt ? "?receipt=" + encodeURIComponent(receipt.id) : onlyIfChanged && appState.lastSignature ? `?sig=${encodeURIComponent(appState.lastSignature)}` : "";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    res = await fetch(`/api/state${sigParam}`, { cache: "no-store", signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json();
  if (res.status === 401 || json.authRequired) {
    window.__gtBootDone = true;
    location.replace("/");
    return;
  }
  if (!json.ok) throw new Error(json.error || t("stateLoadFailed"));

  if (channelAtStart !== appState.activeChannel) return;
  if (json.accepted && receipt && (attemptFor(channelAtStart) || {}).id === receipt.id) {
    attemptFor(channelAtStart, null);
    appState.lastAttempt = null;
    const current = [channelAtStart, el.icInput.value.trim(), isRpChannel() ? el.oocInput.value.trim() : ""].join("\u0000");
    if (current === receipt.fingerprint) {
      clearDraft(channelAtStart);
      el.icInput.value = el.oocInput.value = "";
      autoResizeTextarea();
    }
  }
  if (json.unchanged) {
    if (_oc(json.server, (_v177) => _v177.isRunning) && !appState.pollTimer) {
      appState.isSending = true;
      appState.turnStartMs = json.server.turnStartedAt || Date.now();
      el.sendBtn.disabled = true;
      startProgressLoops();
    }
    return;
  }

  const nextSig = _oc(json.server, (_v178) => _v178.stateTag) || "";
  if (onlyIfChanged && nextSig && nextSig === appState.lastSignature) return;

  const wasRunning = Boolean(_oc(appState.data, (_v179) => _oc(_v179.server, (_v180) => _v180.isRunning)) || appState.isSending);
  appState.lastSignature = nextSig;
  appState.data = json;
  const nowRunning = Boolean(_oc(json.server, (_v181) => _v181.isRunning));

  if (nowRunning) {
    appState.isSending = true;
    appState.turnStartMs = json.server.turnStartedAt || appState.turnStartMs || Date.now();
    el.sendBtn.disabled = true;
    if (!appState.pollTimer) startProgressLoops();
  } else {
    stopProgressLoops();
    appState.isSending = false;
    appState.pendingIcText = "";
    appState.turnStartMs = null;
    el.sendBtn.disabled = false;
  }

  const readingTop = el.storyViewport.scrollTop;
  const live = wasRunning && !nowRunning && el.storyContainer.querySelector(".live-card");
  const liveTop = live && live.getBoundingClientRect().top;
  renderHeader(json);
  renderStory(json);
  if (el.homeOverlayBackdrop && !el.homeOverlayBackdrop.classList.contains("hidden")) {
    const steps = document.getElementById("homeSteps");
    if (steps && json.server.isLocalAdmin) paintHomeSteps(steps, json);
  }
  if (!_oc(el.turnJumpPanel, (_v182) => _v182.classList.contains("hidden"))) {
    renderTurnJumpPanel(json);
  }
  if (!el.sheetBackdrop.classList.contains("hidden")) {
    drawer.render(appState.activeTab);
  }
  if (shouldScroll) {
    resumeReading();
  } else {
    // Replacing live output with the final card must not move the reader.
    let target = readingTop;
    // Latest-only replaces the previous turn. If the old offset disappeared,
    // keep the visible passage at the same height relative to the live card.
    if (live && appState.viewMode === "latest" && !json.server.lastError &&
        readingTop > el.storyViewport.scrollHeight - el.storyViewport.clientHeight) {
      const card = el.storyContainer.querySelector(".story-card:not(.player-bubble):not(.prologue-card)");
      if (card) target = el.storyViewport.scrollTop + card.getBoundingClientRect().top - liveTop;
    }
    el.storyViewport.scrollTop = target;
    if (scrollLatest && (wasRunning || nowRunning)) scrollLatest.markNew();
  }
  const urlsSig = JSON.stringify(_oc(json.server, (s) => s.urls) || []);
  if (appState.lastUrlsSig && urlsSig !== appState.lastUrlsSig && el.connectModalBackdrop && !el.connectModalBackdrop.classList.contains("hidden")) {
    fetchQr();
  }
  appState.lastUrlsSig = urlsSig;
}

let progressPending = false;
let reconnecting = false;
async function pollProgress() {
  if (progressPending) return;
  const timer = appState.pollTimer;
  progressPending = true;
  try {
    await refreshState(false, true);
    if (timer === appState.pollTimer) reconnecting = false;
  } catch (err) {
    if (timer === appState.pollTimer) reconnecting = true;
  } finally {
    progressPending = false;
  }
}

function startProgressLoops() {
  stopProgressLoops();
  appState.tickTimer = setInterval(() => {
    const span = document.getElementById("elapsedSec");
    const sub = document.querySelector("#thinkingCard .tc-sub");
    if (sub) sub.textContent = t(reconnecting ? "reconnecting" : "thinkingSub");
    if (span && reconnecting) span.textContent = "…";
    else if (span && appState.turnStartMs) {
      span.textContent = `${Math.max(0, Math.floor((Date.now() - appState.turnStartMs) / 1000))}s`;
    }
  }, 1000);
  reconnecting = false;
  appState.pollTimer = setInterval(pollProgress, 1200);
}

function stopProgressLoops() {
  clearInterval(appState.tickTimer);
  clearInterval(appState.pollTimer);
  appState.tickTimer = null;
  appState.pollTimer = null;
}

function newClientMsgId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function submitMessage() {
  if (appState.isSending || _oc(appState.data, (_v183) => _oc(_v183.server, (_v184) => _v184.isRunning))) return;
  const icText = el.icInput.value.trim();
  const oocText = el.oocInput.value.trim();

  if (isRpChannel()) {
    if (!icText && !oocText) return showToast(t("toastNeedInput"));
  } else if (!icText) {
    return showToast(t("toastNeedInput"));
  }

  const channel = appState.activeChannel;
  const fingerprint = `${channel}\u0000${icText}\u0000${isRpChannel() ? oocText : ""}`;
  // 同一条内容重试时沿用原 clientMsgId，服务端据此去重，不会重复生成
  const last = attemptFor(channel) || appState.lastAttempt;
  const clientMsgId = last && last.fingerprint === fingerprint ? last.id : newClientMsgId();
  appState.lastAttempt = { id: clientMsgId, fingerprint };
  attemptFor(channel, appState.lastAttempt);

  appState.isSending = true;
  appState.pendingIcText = isRpChannel() ? (icText || (oocText ? `(OOC) ${oocText}` : "")) : icText;
  appState.turnStartMs = Date.now();
  el.sendBtn.disabled = true;
  renderStory(appState.data);

  try {
    const endpoint = isRpChannel() ? "/api/turn" : "/api/chat";
    const camp = getActiveCampaign(appState.data);
    const payload = isRpChannel()
      ? { campaignId: _oc(camp, (_v185) => _v185.id), icText, oocText, clientMsgId }
      : { threadId: channel, text: icText, clientMsgId };
    const json = await apiPost(endpoint, payload);

    // 受理成功才清空本会话草稿
    appState.lastAttempt = null;
    attemptFor(channel, null);
    rememberSent(channel, icText);
    if (appState.activeChannel === channel) {
      el.icInput.value = "";
      el.oocInput.value = "";
      autoResizeTextarea();
    }
    clearDraft(channel);
    if (json.duplicate) showToast(t("toastDuplicate"));
    if (json.duplicate && !json.campaigns) {
      await refreshState(false).catch(() => {});
      return;
    }
    appState.data = json;
    appState.lastSignature = _oc(json.server, (_v186) => _v186.stateTag) || "";
    appState.turnStartMs = _oc(json.server, (_v187) => _v187.turnStartedAt) || appState.turnStartMs;
    const running = Boolean(json.server && json.server.isRunning);
    if (running) startProgressLoops();
    else {
      stopProgressLoops();
      appState.isSending = false;
      appState.pendingIcText = "";
      appState.turnStartMs = null;
      el.sendBtn.disabled = false;
    }
    renderHeader(json);
    renderStory(json);
    if (scrollLatest) scrollLatest.markNew();
  } catch (err) {
    showToast(err.network ? t("toastNetLost") : err.message);
    appState.isSending = false;
    appState.pendingIcText = "";
    appState.turnStartMs = null;
    el.sendBtn.disabled = false;
    // 响应丢失时先同步状态：若服务端其实已受理，会显示进行中而不是让用户重发
    await refreshState(false).catch(() => {});
  }
}

async function triggerArchive() {
  if (appState.isSending || _oc(appState.data, (_v189) => _oc(_v189.server, (_v190) => _v190.isRunning))) {
    return showToast(t("archiveBusy"));
  }
  const ok = await uiConfirm({ title: t("archiveTitle"), body: t("archiveBody"), okText: t("archiveOk") });
  if (!ok) return;
  try {
    const json = await apiPost("/api/archive", {});
    el.sheetBackdrop.classList.add("hidden");
    appState.data = json;
    appState.lastSignature = _oc(json.server, (_v191) => _v191.stateTag) || "";
    appState.isSending = Boolean(_oc(json.server, (_v192) => _v192.isRunning));
    appState.turnStartMs = _oc(json.server, (_v193) => _v193.turnStartedAt) || Date.now();
    el.sendBtn.disabled = appState.isSending;
    renderHeader(json);
    renderStory(json);
    showToast(actionToast(json, "archiveStarted"));
    if (appState.isSending) startProgressLoops();
  } catch (err) {
    showToast(err.message);
  }
}

function showDiceResult(text, attachText = "") {
  if (!el.diceResultBox) return;
  const attachBtn = attachText
    ? `<button class="btn-xs accent" id="attachDiceBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dtAttach"))}</button>`
    : "";
  el.diceResultBox.innerHTML = `<span class="dice-result-text">${svgIcon("i-dice")}${escapeHtml(text)}</span>${attachBtn}`;
  el.diceResultBox.classList.remove("hidden");
  _oc(document.getElementById("attachDiceBtn"), (_v194) => _v194.addEventListener("click", () => {
    const cur = el.icInput.value.trim();
    el.icInput.value = cur ? `${cur}\n${attachText}` : attachText;
    autoResizeTextarea();
    el.icInput.focus();
    showToast(t("dtAttached"));
  }));
}

async function runDice(expr) {
  try {
    const json = await apiPost("/api/roll", { expr, mode: "normal" });
    showDiceResult(json.result, `[${t("dtFreeTag")}] ${json.result}`);
  } catch (err) {
    showToast(err.message);
  }
}

function renderDiceTray(data) {
  if (!el.diceTrayBody) return;
  const camp = getActiveCampaign(data);
  const sys = _oc(camp, (_v195) => _v195.rulesystem) || _oc(data.server, (_v196) => _v196.rulesystem) || "narrative";
  const pcObj = getActivePc(data);
  const fm = _oc(pcObj, (_v197) => _v197.frontmatter) || {};
  const sig = `${appState.lang}|${sys}|${_oc(pcObj, (_v8) => _v8.key) || ""}|${_nn(fm.san, () => "")}|${_nn(fm.luck, () => "")}|${_nn(fm.hp, () => "")}|${JSON.stringify(fm.skills || {})}`;
  if (appState.lastDiceTraySig === sig) return;
  appState.lastDiceTraySig = sig;

  if (sys === "coc7") {
    const pcSkillsObj = fm.skills && typeof fm.skills === "object"
      ? fm.skills
      : { "侦查": 65, "图书馆使用": 65, "聆听": 55, "潜行": 55, "话术": 55, "心理学": 50, "闪避": 45 };
    const skills = Object.entries(pcSkillsObj);
    const defaultSkills = data.cocDefaultSkills || {};
    const allKnownSkillNames = Array.from(new Set([...Object.keys(pcSkillsObj), ...Object.keys(defaultSkills)]));
    const luckVal = finiteOr(_nn(fm.luck, () => 50), 50);
    const sanVal = finiteOr(_nn(fm.san, () => 55), 55);
    el.diceTrayBody.innerHTML = `
      <div class="trpg-row">
        <span class="trpg-label">${escapeHtml(t("dtCoc"))}</span>
        <select class="trpg-select" id="cocBpSelect" aria-label="${escapeHtml(t("dtBp"))}">
          <option value="0">${escapeHtml(t("dtBpNormal"))}</option>
          <option value="1">${escapeHtml(tr("dtBonus", { n: 1 }))}</option>
          <option value="2">${escapeHtml(tr("dtBonus", { n: 2 }))}</option>
          <option value="-1">${escapeHtml(tr("dtPenalty", { n: 1 }))}</option>
          <option value="-2">${escapeHtml(tr("dtPenalty", { n: 2 }))}</option>
        </select>
        <button class="chip-btn" type="button" data-coc-skill="幸运" data-coc-target="${luckVal}">${escapeHtml(t("qsLuck"))}(${luckVal})</button>
        ${skills.slice(0, 7).map(([k, v]) => `<button class="chip-btn" type="button" data-coc-skill="${escapeHtml(k)}" data-coc-target="${Number(v) || 50}">${escapeHtml(k)}(${Number(v) || 50})</button>`).join("")}
      </div>
      <div class="trpg-row">
        <input class="trpg-mini-input wide" id="cocCustomSkill" list="cocDefaultSkillList" type="text" value="侦查" placeholder="${escapeHtml(t("dtSkillPh"))}" aria-label="${escapeHtml(t("dtSkill"))}" />
        <datalist id="cocDefaultSkillList">
          ${allKnownSkillNames.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("")}
        </datalist>
        <input class="trpg-mini-input" id="cocCustomTarget" type="number" value="${Number(_nn(_nn(pcSkillsObj["侦查"], () => defaultSkills["侦查"]), () => 25))}" min="0" max="100" title="${escapeHtml(t("dtTarget"))}" aria-label="${escapeHtml(t("dtTarget"))}" />
        <span class="trpg-label" id="cocSkillMatchHint" style="font-size:11px;">${escapeHtml(t("dtHintCard"))}</span>
        <button class="chip-btn accent" id="cocCustomRollBtn" type="button">${escapeHtml(t("dtRollD100"))}</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">SAN(${sanVal}):</span>
        <input class="trpg-mini-input" id="sanSuccInput" type="text" value="0" title="${escapeHtml(t("dtSanSucc"))}" aria-label="${escapeHtml(t("dtSanSucc"))}" />
        <span class="trpg-label">/</span>
        <input class="trpg-mini-input" id="sanFailInput" type="text" value="1d6" title="${escapeHtml(t("dtSanFail"))}" aria-label="${escapeHtml(t("dtSanFail"))}" />
        <button class="chip-btn accent" id="cocSanBtn" type="button">${svgIcon("i-eye")}${escapeHtml(t("dtSanCheck"))}</button>
        <input class="trpg-mini-input" id="customDiceInput" type="text" value="1d6" placeholder="1d6" aria-label="${escapeHtml(t("dtExpr"))}" />
        <button class="chip-btn" id="rollCustomBtn" type="button">${svgIcon("i-dice")}${escapeHtml(t("dtRoll"))}</button>
      </div>
    `;

    const customSkillEl = document.getElementById("cocCustomSkill");
    const customTargetEl = document.getElementById("cocCustomTarget");
    const matchHintEl = document.getElementById("cocSkillMatchHint");
    const syncCustomSkillTarget = () => {
      const typed = String(_oc(customSkillEl, (_v198) => _v198.value) || "").trim();
      if (!typed) {
        if (matchHintEl) matchHintEl.textContent = t("dtHintCustom");
        return;
      }
      if (Object.prototype.hasOwnProperty.call(pcSkillsObj, typed)) {
        if (customTargetEl) customTargetEl.value = String(Number(pcSkillsObj[typed]));
        if (matchHintEl) matchHintEl.textContent = t("dtHintCard");
        return;
      }
      if (typed === "幸运" || typed === "运气") {
        if (customTargetEl) customTargetEl.value = String(luckVal);
        if (matchHintEl) matchHintEl.textContent = t("dtHintLuck");
        return;
      }
      if (typed === "理智" || typed.toUpperCase() === "SAN") {
        if (customTargetEl) customTargetEl.value = String(sanVal);
        if (matchHintEl) matchHintEl.textContent = t("dtHintSan");
        return;
      }
      if (Object.prototype.hasOwnProperty.call(defaultSkills, typed)) {
        if (customTargetEl) customTargetEl.value = String(Number(defaultSkills[typed]));
        if (matchHintEl) matchHintEl.textContent = t("dtHintBase");
        return;
      }
      if (matchHintEl) matchHintEl.textContent = t("dtHintManual");
    };
    _oc(customSkillEl, (_v199) => _v199.addEventListener("input", syncCustomSkillTarget));
    syncCustomSkillTarget();

    const doCocSkill = async (skillName, target) => {
      try {
        const bp = Number(_oc(document.getElementById("cocBpSelect"), (_v200) => _v200.value) || 0);
        const json = await apiPost("/api/trpg/roll-coc", {
          campaignId: _oc(camp, (_v201) => _v201.id),
          skillName,
          target,
          bonusPenalty: bp,
          pcKey: _oc(pcObj, (_v202) => _v202.key),
        });
        showDiceResult(json.result.summary, json.result.summary);
      } catch (err) {
        showToast(err.message);
      }
    };
    el.diceTrayBody.querySelectorAll("[data-coc-skill]").forEach((b) => {
      b.addEventListener("click", () => doCocSkill(b.dataset.cocSkill, Number(b.dataset.cocTarget)));
    });
    _oc(document.getElementById("cocCustomRollBtn"), (_v203) => _v203.addEventListener("click", () => {
      const skill = _oc(customSkillEl, (_v204) => _v204.value.trim()) || t("dtSkill");
      const target = Number(_nn(_oc(customTargetEl, (_v205) => _v205.value), () => 50));
      doCocSkill(skill, target);
    }));
    _oc(document.getElementById("cocSanBtn"), (_v206) => _v206.addEventListener("click", async () => {
      try {
        const successLoss = _oc(document.getElementById("sanSuccInput"), (_v207) => _v207.value.trim()) || "0";
        const failLoss = _oc(document.getElementById("sanFailInput"), (_v208) => _v208.value.trim()) || "1d6";
        const json = await apiPost("/api/trpg/san-check", {
          campaignId: _oc(camp, (_v209) => _v209.id),
          pcKey: _oc(pcObj, (_v210) => _v210.key),
          successLoss,
          failLoss,
          applyToPc: true,
        });
        appState.data = json;
        renderHeader(json);
        showDiceResult(json.result.summary, json.result.summary);
        if (json.result.tempInsanity) showToast(t("dtTempInsanity"));
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("rollCustomBtn"), (_v211) => _v211.addEventListener("click", () => {
      runDice(_oc(document.getElementById("customDiceInput"), (_v212) => _v212.value) || "1d6");
    }));
    return;
  }

  if (sys === "dnd5e") {
    const skills = Object.entries(fm.skills && typeof fm.skills === "object" ? fm.skills : {
      "察觉": 3, "隐匿": 5, "巧手": 5, "游说": 3, "运动": 2,
    });
    const initMod = finiteOr(_nn(_nn(fm.initiative_mod, () => fm.initiative), () => 2), 2);
    el.diceTrayBody.innerHTML = `
      <div class="trpg-row">
        <span class="trpg-label">${escapeHtml(t("dtDnd"))}</span>
        <select class="trpg-select" id="dndModeSelect" aria-label="${escapeHtml(t("dtDnd"))}">
          <option value="normal">${escapeHtml(t("dtDndNormal"))}</option>
          <option value="adv">${escapeHtml(t("dtDndAdv"))}</option>
          <option value="dis">${escapeHtml(t("dtDndDis"))}</option>
        </select>
        <input class="trpg-mini-input" id="dndDcInput" type="number" placeholder="${escapeHtml(t("dtDc"))}" aria-label="${escapeHtml(t("dtDc"))}" />
        <button class="chip-btn" type="button" data-dnd-label="${escapeHtml(t("dInit"))}" data-dnd-mod="${initMod}">${escapeHtml(t("dInit"))}(${initMod >= 0 ? "+" : ""}${initMod})</button>
        ${skills.slice(0, 6).map(([k, v]) => {
          const m = Number(v) || 0;
          return `<button class="chip-btn" type="button" data-dnd-label="${escapeHtml(k)}" data-dnd-mod="${m}">${escapeHtml(k)}(${m >= 0 ? "+" : ""}${m})</button>`;
        }).join("")}
      </div>
      <div class="trpg-row">
        <input class="trpg-mini-input wide" id="dndCustomLabel" type="text" value="${escapeHtml(t("dtAttack"))}" placeholder="${escapeHtml(t("dtLabel"))}" aria-label="${escapeHtml(t("dtLabel"))}" />
        <input class="trpg-mini-input" id="dndCustomMod" type="number" value="5" aria-label="${escapeHtml(t("dtMod"))}" title="${escapeHtml(t("dtMod"))}" />
        <button class="chip-btn accent" id="dndCustomRollBtn" type="button">${escapeHtml(t("dtRollD20"))}</button>
        <button class="chip-btn" id="dndShortRestBtn" type="button">${svgIcon("i-clock")}${escapeHtml(t("dtShortRest"))}</button>
        <button class="chip-btn" id="dndLongRestBtn" type="button">${svgIcon("i-moon")}${escapeHtml(t("dtLongRest"))}</button>
        <input class="trpg-mini-input" id="customDiceInput" type="text" value="1d8+3" placeholder="${escapeHtml(t("dtDamage"))}" aria-label="${escapeHtml(t("dtDamage"))}" />
        <button class="chip-btn" id="rollCustomBtn" type="button">${svgIcon("i-dice")}${escapeHtml(t("dtRoll"))}</button>
      </div>
    `;

    const doDndRoll = async (label, mod) => {
      try {
        const mode = _oc(document.getElementById("dndModeSelect"), (_v213) => _v213.value) || "normal";
        const dcRaw = _oc(document.getElementById("dndDcInput"), (_v214) => _v214.value.trim());
        const dc = dcRaw ? Number(dcRaw) : null;
        const json = await apiPost("/api/trpg/roll-dnd", { label, mod, dc, mode });
        showDiceResult(json.result.summary, json.result.summary);
      } catch (err) {
        showToast(err.message);
      }
    };
    el.diceTrayBody.querySelectorAll("[data-dnd-label]").forEach((b) => {
      b.addEventListener("click", () => doDndRoll(b.dataset.dndLabel, Number(b.dataset.dndMod)));
    });
    _oc(document.getElementById("dndCustomRollBtn"), (_v215) => _v215.addEventListener("click", () => {
      const label = _oc(document.getElementById("dndCustomLabel"), (_v216) => _v216.value.trim()) || t("dtCheck");
      const mod = Number(_oc(document.getElementById("dndCustomMod"), (_v217) => _v217.value) || 0);
      doDndRoll(label, mod);
    }));
    const doRest = async (restType) => {
      try {
        const json = await apiPost("/api/trpg/rest", { campaignId: _oc(camp, (_v218) => _v218.id), pcKey: _oc(pcObj, (_v219) => _v219.key), restType });
        appState.data = json;
        renderHeader(json);
        showDiceResult(json.message, `[${t(restType === "long" ? "dtLongRest" : "dtShortRest")}] ${json.message}`);
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    };
    _oc(document.getElementById("dndShortRestBtn"), (_v220) => _v220.addEventListener("click", () => doRest("short")));
    _oc(document.getElementById("dndLongRestBtn"), (_v221) => _v221.addEventListener("click", () => doRest("long")));
    _oc(document.getElementById("rollCustomBtn"), (_v222) => _v222.addEventListener("click", () => {
      runDice(_oc(document.getElementById("customDiceInput"), (_v223) => _v223.value) || "1d8+3");
    }));
    return;
  }

  // Narrative default dice tray
  el.diceTrayBody.innerHTML = `
    <div class="dice-row">
      <button class="chip-btn" type="button" data-dice="1d20">1d20</button>
      <button class="chip-btn" type="button" data-dice="1d100">1d100</button>
      <button class="chip-btn" type="button" data-dice="2d6">2d6</button>
      <input class="dice-input" id="customDiceInput" type="text" value="1d20+3" placeholder="1d20+3" aria-label="${escapeHtml(t("dtExpr"))}" />
      <button class="chip-btn accent" id="rollCustomBtn" type="button">${svgIcon("i-dice")}${escapeHtml(t("dtRoll"))}</button>
    </div>
  `;
  el.diceTrayBody.querySelectorAll("[data-dice]").forEach((btn) => {
    btn.addEventListener("click", () => runDice(btn.dataset.dice));
  });
  _oc(document.getElementById("rollCustomBtn"), (_v224) => _v224.addEventListener("click", () => {
    runDice(_oc(document.getElementById("customDiceInput"), (_v225) => _v225.value) || "1d20+3");
  }));
}

function togglePanel(panel, btn, onOpen) {
  if (!panel) return false;
  const willOpen = panel.classList.contains("hidden");
  [el.turnJumpPanel, el.statusShortcutPanel, el.dicePanel, el.oocPanel, el.quickMorePanel].forEach((p) => {
    if (p && p !== panel && !p.classList.contains("hidden") && window.innerHeight < 700) {
      p.classList.add("hidden");
      const owner = document.querySelector(`[aria-controls="${p.id}"]`) || ({
        turnJumpPanel: el.turnJumpBtn, statusShortcutPanel: el.statusShortcutBtn, dicePanel: el.toggleDiceBtn, oocPanel: el.toggleOocBtn,
      })[p.id];
      if (owner) owner.setAttribute("aria-expanded", "false");
    }
  });
  panel.classList.toggle("hidden", !willOpen);
  if (btn) btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  if (willOpen && onOpen) onOpen();
  return willOpen;
}

function bindEvents() {
  document.querySelectorAll("[data-set-theme]").forEach((b) => b.addEventListener("click", () => applyTheme(b.getAttribute("data-set-theme"))));
  document.querySelectorAll("[data-set-skin]").forEach((b) => b.addEventListener("click", () => {
    applyVisual(b.getAttribute("data-set-skin"));
    if (appState.data) renderStory(appState.data);
  }));
  document.querySelectorAll("[data-set-lang]").forEach((b) => b.addEventListener("click", () => {
    applyLang(b.getAttribute("data-set-lang"));
    if (appState.data) {
      renderHeader(appState.data);
      renderStory(appState.data);
      if (!el.sheetBackdrop.classList.contains("hidden")) drawer.render(appState.activeTab);
      if (el.connectModalBackdrop && !el.connectModalBackdrop.classList.contains("hidden")) renderConnectPanel();
    }
  }));
  document.querySelectorAll("[data-set-view]").forEach((b) => b.addEventListener("click", () => setViewMode(b.getAttribute("data-set-view"))));
  _oc(document.getElementById("fontScaleRange"), (r) => r.addEventListener("input", () => saveReadingPrefs({ fontScale: Number(r.value) || 100 })));
  document.querySelectorAll("[data-set-paragraph]").forEach((b) => b.addEventListener("click", () => saveReadingPrefs({ paragraph: b.getAttribute("data-set-paragraph") })));
  document.querySelectorAll("[data-set-lh]").forEach((b) => b.addEventListener("click", () => saveReadingPrefs({ lh: b.getAttribute("data-set-lh") })));
  document.querySelectorAll("[data-set-font]").forEach((b) => b.addEventListener("click", () => saveReadingPrefs({ font: b.getAttribute("data-set-font") })));
  document.querySelectorAll("[data-set-measure]").forEach((b) => b.addEventListener("click", () => saveReadingPrefs({ measure: b.getAttribute("data-set-measure") })));
  document.querySelectorAll(".bg-swatch[data-set-bg]").forEach((b) => b.addEventListener("click", () => saveReadingPrefs({ bg: b.getAttribute("data-set-bg") })));
  _oc(document.getElementById("bgFileInput"), (inp) => inp.addEventListener("change", () => {
    const f = inp.files && inp.files[0];
    if (f) loadBgImageFile(f);
    inp.value = "";
  }));
  _oc(document.getElementById("bgDimRange"), (r) => r.addEventListener("input", () => saveReadingPrefs({ bgDim: Number(r.value) || 0 })));
  _oc(document.getElementById("bgRemoveBtn"), (b) => b.addEventListener("click", () => {
    lsSet("rp_bg_img", "");
    sessionBgImage = "";
    saveReadingPrefs({ bg: "default" });
  }));
  _oc(document.getElementById("resetReadingBtn"), (b) => b.addEventListener("click", () => {
    readingPrefs = Object.assign({}, READING_DEFAULTS);
    lsSet("rp_reading", "");
    applyReadingPrefs();
  }));

  _oc(el.settingsBtn, (b) => b.addEventListener("click", () => {
    if (el.settingsMenu.classList.contains("hidden")) openSettings();
    else closeSettings();
  }));
  _oc(el.closeSettingsBtn, (b) => b.addEventListener("click", closeSettings));
  _oc(el.settingsScrim, (s) => s.addEventListener("click", closeSettings));

  _oc(el.menuBtn, (b) => b.addEventListener("click", () => {
    if (document.body.classList.contains("rail-open")) closeRail();
    else openRail();
  }));
  _oc(el.railCloseBtn, (b) => b.addEventListener("click", closeRail));
  _oc(el.railScrim, (s) => s.addEventListener("click", closeRail));
  document.querySelectorAll("[data-open-tab]").forEach((b) => b.addEventListener("click", () => openDrawerTab(b.getAttribute("data-open-tab"))));

  _oc(el.connectBtn, (b) => b.addEventListener("click", openConnectPanel));
  _oc(el.closeConnectModalBtn, (b) => b.addEventListener("click", () => {
    hideOverlay(el.connectModalBackdrop);
    if (appState.data) renderLanBanner(appState.data);
  }));
  _oc(el.connectModalBackdrop, (m) => m.addEventListener("click", (e) => {
    if (e.target === el.connectModalBackdrop) {
      hideOverlay(el.connectModalBackdrop);
      if (appState.data) renderLanBanner(appState.data);
    }
  }));

  _oc(el.homeBtn, (b) => b.addEventListener("click", () => {
    closeSettings();
    openHomeOverlay();
  }));
  _oc(el.closeHomeOverlayBtn, (b) => b.addEventListener("click", () => hideOverlay(el.homeOverlayBackdrop)));
  _oc(el.homeOverlayBackdrop, (m) => m.addEventListener("click", (e) => {
    if (e.target === el.homeOverlayBackdrop) hideOverlay(el.homeOverlayBackdrop);
  }));

  _oc(el.closeLanAuthModalBtn, (b) => b.addEventListener("click", dismissLanModal));
  _oc(el.lanAuthModalBackdrop, (m) => m.addEventListener("click", (e) => {
    if (e.target === el.lanAuthModalBackdrop) dismissLanModal();
  }));

  _oc(el.quickMoreBtn, (b) => b.addEventListener("click", () => togglePanel(el.quickMorePanel, el.quickMoreBtn)));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === "Esc") {
      if (closeTopOverlay()) e.preventDefault();
    }
  });

  _oc(el.turnJumpBtn, (_v237) => _v237.addEventListener("click", () => {
    togglePanel(el.turnJumpPanel, el.turnJumpBtn, () => {
      if (appState.data) renderTurnJumpPanel(appState.data);
    });
  }));

  _oc(el.turnBadge, (_v238) => _v238.addEventListener("click", (e) => {
    if (!isRpChannel()) return;
    e.stopPropagation();
    _oc(el.turnJumpBtn, (_v239) => _v239.click());
  }));

  _oc(el.statusShortcutBtn, (_v240) => _v240.addEventListener("click", () => {
    togglePanel(el.statusShortcutPanel, el.statusShortcutBtn, () => {
      if (appState.data) renderStatusShortcutPanel(appState.data);
    });
  }));

  _oc(el.quickPresetBtn, (_v241) => _v241.addEventListener("click", () => openDrawerTab("presets")));

  el.quickNewSaveBtn.addEventListener("click", () => {
    openDrawerTab("sessions");
    drawer.openNewRpWizard(null);
  });
  el.manageSessionsBtn.addEventListener("click", () => openDrawerTab("sessions"));
  el.topMeta.addEventListener("click", () => openDrawerTab(isRpChannel() ? "state" : "sessions"));
  el.topMeta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openDrawerTab(isRpChannel() ? "state" : "sessions");
    }
  });
  el.quickCharsBtn.addEventListener("click", () => openDrawerTab("chars"));
  el.quickWorldBtn.addEventListener("click", () => openDrawerTab("world"));
  el.archiveBtn.addEventListener("click", () => triggerArchive());

  el.modelSelect.addEventListener("change", async () => {
    const picked = el.modelSelect.value;
    try {
      const json = await apiPost("/api/model", { model: picked });
      appState.data = Object.assign({}, appState.data || {}, json);
      appState.lastSignature = _oc(json.server, (s) => s.stateTag) || appState.lastSignature;
      const m = (appState.data.models || []).find((x) => x.id === picked);
      showToast(tr("toastModel", { m: m ? (m.label || m.id) : t("modelAuto") }));
      renderSwitchers(appState.data);
    } catch (err) {
      showToast(err.message);
      if (appState.data) renderSwitchers(appState.data);
    }
  });

  el.execModeBtn.addEventListener("click", async () => {
    const cur = _oc(appState.data, (_v242) => _oc(_v242.server, (_v243) => _v243.executionMode)) || "tavern";
    const next = cur === "tavern" ? "agent" : "tavern";
    try {
      const json = await apiPost("/api/mode", { executionMode: next });
      appState.data = json;
      renderComposerMode(json);
      showToast(t(next === "tavern" ? "toastModeTavern" : "toastModeAgent"));
    } catch (err) {
      showToast(err.message);
    }
  });

  el.lengthModeBtn.addEventListener("click", async () => {
    const order = ["epic", "rich", "standard"];
    const cur = _oc(appState.data, (_v244) => _oc(_v244.server, (_v245) => _v245.lengthMode)) || "epic";
    const next = order[(order.indexOf(cur) + 1) % order.length];
    try {
      const json = await apiPost("/api/mode", { lengthMode: next });
      appState.data = json;
      renderComposerMode(json);
      const label = t({ epic: "lengthEpicFull", rich: "lengthRichFull", standard: "lengthStandardFull" }[next] || "lengthStandardFull");
      showToast(tr("toastLength", { l: label }));
    } catch (err) {
      showToast(err.message);
    }
  });

  el.closeSheetBtn.addEventListener("click", () => hideOverlay(el.sheetBackdrop));
  el.sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === el.sheetBackdrop) hideOverlay(el.sheetBackdrop);
  });

  const tabBtns = Array.prototype.slice.call(document.querySelectorAll(".tab-btn"));
  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => openDrawerTab(btn.dataset.tab));
    btn.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      let next = i + (e.key === "ArrowRight" ? 1 : -1);
      if (e.key === "Home") next = 0;
      if (e.key === "End") next = tabBtns.length - 1;
      const target = tabBtns[(next + tabBtns.length) % tabBtns.length];
      openDrawerTab(target.dataset.tab);
      target.focus();
    });
  });

  _oc(el.closeBmModalBtn, (_v246) => _v246.addEventListener("click", () => hideOverlay(el.bmModalBackdrop)));
  _oc(el.bmModalBackdrop, (_v247) => _v247.addEventListener("click", (e) => {
    if (e.target === el.bmModalBackdrop) hideOverlay(el.bmModalBackdrop);
  }));
  _oc(el.saveBmModalBtn, (_v248) => _v248.addEventListener("click", async () => {
    const ctx = appState.bmModalCtx;
    if (!ctx) return;
    try {
      const customCat = el.bmNewCatInput.value.trim();
      const category = customCat || ctx.selectedCategory || "名场面";
      const note = el.bmNoteInput.value.trim();
      const json = await apiPost("/api/bookmarks/add", {
        id: ctx.id || undefined,
        campaignId: ctx.campaignId,
        campaignTitle: ctx.campaignTitle,
        turnLabel: ctx.turnLabel,
        sourceFile: ctx.sourceFile,
        category,
        note,
        playerText: ctx.playerText || "",
        dmText: ctx.dmText || "",
      });
      hideOverlay(el.bmModalBackdrop);
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v249) => _v249.stateTag) || "";
      renderHeader(json);
      renderStory(json);
      if (!el.sheetBackdrop.classList.contains("hidden")) {
        drawer.render(appState.activeTab);
      }
      showToast(t("favSaved"));
    } catch (err) {
      showToast(err.message);
    }
  }));
  _oc(el.deleteBmModalBtn, (_v250) => _v250.addEventListener("click", async () => {
    const ctx = appState.bmModalCtx;
    if (!_oc(ctx, (_v251) => _v251.id)) return;
    try {
      const json = await apiPost("/api/bookmarks/delete", { id: ctx.id });
      hideOverlay(el.bmModalBackdrop);
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v252) => _v252.stateTag) || "";
      renderHeader(json);
      renderStory(json);
      if (!el.sheetBackdrop.classList.contains("hidden")) {
        drawer.render(appState.activeTab);
      }
      showToast(t("favRemoved"));
    } catch (err) {
      showToast(err.message);
    }
  }));

  el.toggleDiceBtn.addEventListener("click", () => togglePanel(el.dicePanel, el.toggleDiceBtn));

  el.toggleOocBtn.addEventListener("click", () => {
    togglePanel(el.oocPanel, el.toggleOocBtn, () => el.oocInput.focus());
  });

  el.loadSampleBtn.addEventListener("click", () => {
    const sample = _oc(appState.data, (_v253) => _oc(_v253.playerInput, (_v254) => _oc(_v254.sections, (_v255) => _v255.ic))) || "";
    if (!sample) return;
    el.icInput.value = sample;
    autoResizeTextarea();
    el.loadSampleBtn.classList.add("hidden");
    el.icInput.focus();
  });

  el.refreshBtn.addEventListener("click", async () => {
    await refreshState(false);
    showToast(t("toastSynced"));
  });

  el.tplCharBtn.addEventListener("click", () => {
    el.icInput.value = t("tplCharPrompt");
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.tplWorldBtn.addEventListener("click", () => {
    el.icInput.value = t("tplWorldPrompt");
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.tplResetBtn.addEventListener("click", () => {
    el.icInput.value = t("tplResetPrompt");
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.clearChatBtn.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/reset-chat", { target: appState.activeChannel });
      appState.data = json;
      renderHeader(json);
      renderStory(json);
      showToast(t("toastCleared"));
    } catch (err) {
      showToast(err.message);
    }
  });

  let draftTimer = null;
  const queueDraftSave = () => {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 400);
  };
  el.icInput.addEventListener("input", () => {
    autoResizeTextarea();
    queueDraftSave();
    if (appState.data && isRpChannel()) {
      const showSampleBefore = !el.loadSampleBtn.classList.contains("hidden");
      if (showSampleBefore && el.icInput.value.trim()) el.loadSampleBtn.classList.add("hidden");
    }
  });
  el.oocInput.addEventListener("input", queueDraftSave);
  el.icInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitMessage();
    }
  });
  el.oocInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      el.icInput.focus();
    }
  });
  window.addEventListener("pagehide", saveDraftNow);

  el.sendBtn.addEventListener("click", submitMessage);

  // 交互增强（ux.js）：回到最新、卡片操作菜单、输入历史、快捷键、焦点不跑出弹窗
  scrollLatest = setupScrollLatest(el.storyViewport, document.querySelector(".top-actions"));
  setupCardMenu(el.storyContainer, {
    copyText: (txt) => copyText(txt, "copiedText"),
    reuseText: (txt) => insertIntoInput(txt, true),
  });
  setupInputHistory(el.icInput, () => appState.activeChannel);
  setupHomeSteps();
  setupGlobalShortcuts({ input: el.icInput, isBlocked: () => OVERLAYS.length > 0 || document.body.classList.contains("rail-open") });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || isDialogOpen()) return;
    const top = OVERLAYS[OVERLAYS.length - 1];
    if (!top || top === el.settingsMenu) return;
    trapFocus(e, top);
  });
  document.querySelectorAll("[data-set-qr]").forEach((b) => b.addEventListener("click", () => {
    setQuickReplyMode(b.getAttribute("data-set-qr"));
    markPressed("[data-set-qr]", "data-set-qr", getQuickReplyMode());
  }));
  _oc(document.getElementById("editQuickRepliesBtn"), (b) => b.addEventListener("click", async () => {
    closeSettings();
    if (await editQuickReplies(isRpChannel() ? "rp" : "chat")) {
      appState.qrRowKey = "";
      renderQuickReplyRow();
    }
  }));
  _oc(document.getElementById("shortcutHelpBtn"), (b) => b.addEventListener("click", () => {
    closeSettings();
    showShortcutHelp();
  }));
  const sheetBox = el.sheetBackdrop ? el.sheetBackdrop.querySelector(".bottom-sheet") : null;
  setupSwipeGestures({
    rail: el.sideRail,
    isRailOpen: () => document.body.classList.contains("rail-open"),
    closeRail,
    sheetGrip: sheetBox ? [sheetBox.querySelector(".sheet-handle"), sheetBox.querySelector(".sheet-header")] : [],
    isSheetOpen: () => !el.sheetBackdrop.classList.contains("hidden"),
    isNarrow: () => window.innerWidth < 900,
    closeSheet: () => hideOverlay(el.sheetBackdrop),
  });
}

// Init & reconnect listeners for mobile hotspot / screen lock recovery
(function detectEmbedding() {
  let embedded = false;
  try { embedded = window.self !== window.top; } catch (err) { embedded = true; }
  if (embedded) document.documentElement.classList.add("is-embedded");
})();

// 手机软键盘：用可视区域高度撑满外壳，输入框始终在键盘上方
function syncViewportHeight() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty("--app-h", `${Math.round(h)}px`);
  const kb = vv ? Math.max(0, window.innerHeight - vv.height - (vv.offsetTop || 0)) : 0;
  document.body.classList.toggle("kb-open", kb > 120);
  if (vv && vv.offsetTop) window.scrollTo(0, 0);
}
syncViewportHeight();
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncViewportHeight);
  window.visualViewport.addEventListener("scroll", syncViewportHeight);
}
window.addEventListener("resize", () => {
  syncViewportHeight();
  if (isDesktopRail()) closeRail();
});
window.addEventListener("orientationchange", () => setTimeout(syncViewportHeight, 250));

applyTheme(lsGet("rp_theme", "dark"));
applyLang(appState.lang);
applyReadingPrefs();
applyVisual(lsGet("rp_visual", "study"));
bindEvents();
restoreDraft(appState.activeChannel);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    saveDraftNow();
  } else {
    refreshState(false, true).catch(() => {});
  }
});
window.addEventListener("online", () => {
  refreshState(false, true).catch(() => {});
});
function startSyncBoot(attempt = 1) {
  refreshState(true)
    .then(() => {
      window.__gtBootDone = true;
      maybeShowOnboarding(appState.data);
      if (!appState.syncTimer) {
        appState.syncTimer = setInterval(() => {
          if (!appState.isSending && !document.hidden) {
            refreshState(false, true).catch(() => {});
          }
        }, 4000);
      }
    })
    .catch((err) => {
      if (attempt < 3) {
        setTimeout(() => startSyncBoot(attempt + 1), 1000);
        return;
      }
      window.__gtBootDone = true;
      const msg = _oc(err, (_v256) => _v256.name) === "AbortError" ? t("bootTimeout") : (_oc(err, (_v257) => _v257.message) || t("bootFailed"));
      el.storyContainer.innerHTML = `
        <div class="error-banner" role="alert">
          <div>${svgIcon("i-alert")}${escapeHtml(tr("bootFailTitle", { msg }))}</div>
          <div class="notice-body">${escapeHtml(t("bootFailSub"))}</div>
          <div class="error-actions">
            <button class="btn-xs solid" id="bootRetryBtn" type="button">${svgIcon("i-refresh")}${escapeHtml(t("bootRetry"))}</button>
            <button class="btn-xs" id="bootReloadBtn" type="button">${escapeHtml(t("bootReload"))}</button>
          </div>
        </div>
      `;
      _oc(document.getElementById("bootRetryBtn"), (_v258) => _v258.addEventListener("click", () => startSyncBoot(1)));
      _oc(document.getElementById("bootReloadBtn"), (_v259) => _v259.addEventListener("click", () => location.replace(`/?t=${Date.now()}`)));
    });
}
startSyncBoot(1);
