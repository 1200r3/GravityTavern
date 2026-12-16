import { escapeHtml, renderMarkdown, createDrawerController } from "/drawer.js?v=4.2";
import { SUPPORTED_LANGS, detectDefaultLang, t, applyStaticI18n, _oc, _nn } from "/i18n.js?v=4.2";

const el = {
  topMeta: document.getElementById("topMeta"),
  turnBadge: document.getElementById("turnBadge"),
  locationText: document.getElementById("locationText"),
  timeText: document.getElementById("timeText"),
  homeBtn: document.getElementById("homeBtn"),
  langCycleBtn: document.getElementById("langCycleBtn"),
  skinCycleBtn: document.getElementById("skinCycleBtn"),
  skinLabel: document.getElementById("skinLabel"),
  viewModeBtn: document.getElementById("viewModeBtn"),
  viewModeLabel: document.getElementById("viewModeLabel"),
  themeBtn: document.getElementById("themeBtn"),
  drawerBtn: document.getElementById("drawerBtn"),
  pendingBadgeDot: document.getElementById("pendingBadgeDot"),
  lanPendingBanner: document.getElementById("lanPendingBanner"),
  channelSelect: document.getElementById("channelSelect"),
  quickNewSaveBtn: document.getElementById("quickNewSaveBtn"),
  manageSessionsBtn: document.getElementById("manageSessionsBtn"),
  modelSelect: document.getElementById("modelSelect"),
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
  viewMode: localStorage.getItem("rp_view_mode") || "chat", // "chat" | "latest"
  visual: localStorage.getItem("rp_visual") || "study", // "study" | "vn" | "dossier"
  lang: detectDefaultLang(),
  activeTab: "sessions",
  activeChannel: localStorage.getItem("rp_active_channel") || "rp:default",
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
};

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), 2500);
}

async function apiPost(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "请求失败");
  }
  return json;
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("rp_theme", theme);
  if (el.themeBtn) el.themeBtn.textContent = theme === "dark" ? "☀️" : "🌙";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#141318" : "#f6f3ed");
}

const VISUAL_SKINS = [
  { id: "study", i18nKey: "skinStudy", name: "书房阅读" },
  { id: "vn", i18nKey: "skinVn", name: "轻视觉小说" },
  { id: "dossier", i18nKey: "skinDossier", name: "TRPG 卷宗" },
];

function applyVisual(skin) {
  const valid = VISUAL_SKINS.some((s) => s.id === skin) ? skin : "study";
  appState.visual = valid;
  document.documentElement.setAttribute("data-visual", valid);
  localStorage.setItem("rp_visual", valid);
  const found = VISUAL_SKINS.find((s) => s.id === valid);
  if (el.skinLabel && found) el.skinLabel.textContent = t(found.i18nKey, appState.lang);
}

function applyLang(langId) {
  const found = SUPPORTED_LANGS.find((l) => l.id === langId) || SUPPORTED_LANGS[0];
  appState.lang = found.id;
  applyStaticI18n(found.id);
  if (el.langCycleBtn) el.langCycleBtn.textContent = `🌐 ${found.label}`;
  applyVisual(appState.visual);
  if (el.viewModeLabel) {
    el.viewModeLabel.textContent = appState.viewMode === "chat" ? t("viewChat", found.id) : t("viewLatest", found.id);
  }
}

function openLanAuthModal(pendingList) {
  if (!el.lanAuthModalBackdrop || !el.lanAuthModalBody || !_oc(pendingList, (_v9) => _v9.length)) return;
  el.lanAuthModalBody.innerHTML = pendingList.map((p) => `
    <div class="device-req-card">
      <div style="margin-bottom:6px;">
        <strong>📱 ${escapeHtml(p.name)}</strong>
        <div class="info-sub" style="margin:2px 0 0;">来源 IP：${escapeHtml(p.ip)} · 首次扫码/访问请求接入</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn-xs accent" type="button" data-modal-perm="${escapeHtml(p.id)}">⭐ 永久授权此设备</button>
        <button class="btn-xs" type="button" data-modal-once="${escapeHtml(p.id)}">仅本次允许</button>
        <button class="btn-xs danger" type="button" data-modal-deny="${escapeHtml(p.id)}">拒绝</button>
      </div>
    </div>
  `).join("");
  el.lanAuthModalBackdrop.classList.remove("hidden");

  const runDecision = async (url, payload) => {
    try {
      const json = await apiPost(url, payload);
      appState.data = json;
      if ((_oc(json.devices, (_v10) => _v10.pending) || []).length === 0) {
        el.lanAuthModalBackdrop.classList.add("hidden");
      }
      renderHeader(json);
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  };

  el.lanAuthModalBody.querySelectorAll("[data-modal-perm]").forEach((b) => {
    b.addEventListener("click", () => runDecision("/api/devices/approve", { id: b.dataset.modalPerm, permanent: true }));
  });
  el.lanAuthModalBody.querySelectorAll("[data-modal-once]").forEach((b) => {
    b.addEventListener("click", () => runDecision("/api/devices/approve", { id: b.dataset.modalOnce, permanent: false }));
  });
  el.lanAuthModalBody.querySelectorAll("[data-modal-deny]").forEach((b) => {
    b.addEventListener("click", () => runDecision("/api/devices/deny", { id: b.dataset.modalDeny }));
  });
}

function renderLanBanner(data) {
  const pending = _oc(data, (_v11) => _oc(_v11.server, (_v12) => _v12.isLocalAdmin)) && Array.isArray(_oc(data, (_v13) => _oc(_v13.devices, (_v14) => _v14.pending)))
    ? data.devices.pending
    : [];
  if (el.pendingBadgeDot) {
    el.pendingBadgeDot.classList.toggle("hidden", pending.length === 0);
  }
  if (pending.length === 0) {
    _oc(el.lanAuthModalBackdrop, (_v15) => _v15.classList.add("hidden"));
    if (el.lanPendingBanner) {
      el.lanPendingBanner.classList.add("hidden");
      el.lanPendingBanner.innerHTML = "";
    }
    return;
  }

  // Auto-open or live-refresh centered Desktop Authorization Window for pending requests
  const hasNewPending = pending.some((p) => !appState.dismissedPendingIds.has(p.id));
  const modalOpen = el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden");
  if (hasNewPending || modalOpen) {
    openLanAuthModal(pending);
  }

  if (!el.lanPendingBanner) return;
  const isModalNowOpen = el.lanAuthModalBackdrop && !el.lanAuthModalBackdrop.classList.contains("hidden");
  if (isModalNowOpen) {
    // Avoid duplicating the modal & top banner at the same time
    el.lanPendingBanner.classList.add("hidden");
    return;
  }
  const first = pending[0];
  el.lanPendingBanner.innerHTML = `
    <div>
      <strong>📱 新设备请求连入酒馆：</strong>
      <span>${escapeHtml(first.name)} (${escapeHtml(first.ip)})</span>
      ${pending.length > 1 ? `<span style="opacity:0.75;">等 ${pending.length} 台</span>` : ""}
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button class="btn-xs accent" type="button" id="reopenAuthModalBtn">🔐 在窗口授权</button>
      <button class="btn-xs" type="button" data-banner-perm="${escapeHtml(first.id)}">⭐ 永久授权</button>
      <button class="btn-xs danger" type="button" data-banner-deny="${escapeHtml(first.id)}">拒绝</button>
    </div>
  `;
  el.lanPendingBanner.classList.remove("hidden");

  _oc(document.getElementById("reopenAuthModalBtn"), (_v16) => _v16.addEventListener("click", () => openLanAuthModal(pending)));
  _oc(el.lanPendingBanner.querySelector("[data-banner-perm]"), (_v17) => _v17.addEventListener("click", async (e) => {
    try {
      const json = await apiPost("/api/devices/approve", { id: e.currentTarget.dataset.bannerPerm, permanent: true });
      appState.data = json;
      renderHeader(json);
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  }));
  _oc(el.lanPendingBanner.querySelector("[data-banner-deny]"), (_v18) => _v18.addEventListener("click", async (e) => {
    try {
      const json = await apiPost("/api/devices/deny", { id: e.currentTarget.dataset.bannerDeny });
      appState.data = json;
      renderHeader(json);
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  }));
}

function jumpToTurn(targetTurn) {
  const data = appState.data;
  if (!data || !isRpChannel()) return;
  const maxTurn = Number(_nn(_nn(_oc(data.dmOutput, (_v19) => _oc(_v19.frontmatter, (_v20) => _v20.turn)), () => _oc(data.currentState, (_v21) => _oc(_v21.frontmatter, (_v22) => _v22.turn))), () => 0));
  const clamped = Math.max(0, Math.min(maxTurn, Math.round(Number(targetTurn) || 0)));

  if (appState.viewMode !== "chat") {
    appState.viewMode = "chat";
    localStorage.setItem("rp_view_mode", "chat");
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
    showToast("已定位到第 0 轮（序幕开场）");
    return;
  }

  const targetEl = el.storyContainer.querySelector(`[data-turn-num="${clamped}"]`);
  if (targetEl) {
    targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    targetEl.classList.remove("turn-jump-flash");
    void targetEl.offsetWidth;
    targetEl.classList.add("turn-jump-flash");
    showToast(`已定位到第 ${clamped} 轮`);
    return;
  }

  // Not in current live log (likely archived into sessions/logs/archive-*.md)
  _oc(el.turnJumpPanel, (_v23) => _v23.classList.add("hidden"));
  _oc(el.turnJumpBtn, (_v24) => _v24.classList.remove("active"));
  openDrawerTab("archives");
  drawer.jumpToArchivedTurn(clamped);
  showToast(`第 ${clamped} 轮已归档，正在历史章节中定位…`);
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
      <span class="trpg-label">📍 快速跳轮（当前 0 ~ ${maxTurn} 轮${minLive > 1 ? `，实录含 T${minLive}~T${maxTurn}` : ""}）</span>
      <span class="turn-badge" id="turnJumpPreviewBadge">T${maxTurn}</span>
    </div>
    <div class="turn-jump-row" style="margin-top:6px;">
      <input class="turn-jump-slider" id="turnJumpSlider" type="range" min="0" max="${Math.max(1, maxTurn)}" value="${maxTurn}" ${maxTurn < 1 ? "disabled" : ""} />
      <input class="trpg-mini-input" id="turnJumpInput" type="number" min="0" max="${maxTurn}" value="${maxTurn}" style="width:66px;" aria-label="输入轮次" />
      <button class="chip-btn accent" id="turnJumpGoBtn" type="button">直达</button>
      <button class="chip-btn" id="turnJumpStartBtn" type="button">开头</button>
      <button class="chip-btn" id="turnJumpEndBtn" type="button">最新</button>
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
  el.homeEntryGrid.innerHTML = `
    <button class="home-entry-btn primary" type="button" id="homeContinueBtn">
      <strong>▶ 继续当前剧情</strong>
      <span>${escapeHtml(_oc(camp, (_v0) => _v0.title) || "当前跑团存档")} · 无缝接续上一轮现场</span>
    </button>
    <button class="home-entry-btn" type="button" id="homeNewSaveBtn">
      <strong>🗂️ 会话管理 / 开新档</strong>
      <span>切换多线存档、CoC/D&D 单人模组或新建直接对话</span>
    </button>
    <button class="home-entry-btn" type="button" id="homeImportBtn">
      <strong>🎭 导入酒馆角色卡</strong>
      <span>直接解析 SillyTavern PNG/JSON 角色卡、世界书与预设</span>
    </button>
    <button class="home-entry-btn" type="button" id="homeMobileBtn">
      <strong>📱 手机扫码 / 窗口授权</strong>
      <span>查看局域网二维码、授权手机与 CLI 环境体检</span>
    </button>
  `;
  el.homeOverlayBackdrop.classList.remove("hidden");

  _oc(document.getElementById("homeContinueBtn"), (_v38) => _v38.addEventListener("click", () => {
    el.homeOverlayBackdrop.classList.add("hidden");
  }));
  _oc(document.getElementById("homeNewSaveBtn"), (_v39) => _v39.addEventListener("click", () => {
    el.homeOverlayBackdrop.classList.add("hidden");
    openDrawerTab("sessions");
  }));
  _oc(document.getElementById("homeImportBtn"), (_v40) => _v40.addEventListener("click", () => {
    el.homeOverlayBackdrop.classList.add("hidden");
    openDrawerTab("chars");
  }));
  _oc(document.getElementById("homeMobileBtn"), (_v41) => _v41.addEventListener("click", () => {
    el.homeOverlayBackdrop.classList.add("hidden");
    openDrawerTab("system");
  }));
}

function autoResizeTextarea() {
  el.icInput.style.height = "auto";
  el.icInput.style.height = `${Math.min(el.icInput.scrollHeight, 132)}px`;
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

function renderSwitchers(data) {
  const camps = data.campaigns || [];
  const chats = data.chats || [];
  const validIds = new Set([...camps.map((c) => c.id), ...chats.map((c) => c.id)]);
  if (!validIds.has(appState.activeChannel)) {
    appState.activeChannel = _oc(data.server, (_v53) => _v53.activeChannel) && validIds.has(data.server.activeChannel)
      ? data.server.activeChannel
      : (_oc(camps[0], (_v54) => _v54.id) || "rp:default");
  }

  const rpGroup = `<optgroup label="🎭 跑团剧情存档">${camps.map((c) => `<option value="${escapeHtml(c.id)}">🎭 ${escapeHtml(c.title)}</option>`).join("")}</optgroup>`;
  const chatGroup = `<optgroup label="🐱 直接对话 / 建卡世界书">${chats.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join("")}</optgroup>`;

  el.channelSelect.innerHTML = rpGroup + chatGroup;
  el.channelSelect.value = appState.activeChannel;

  // Group models cleanly (Gemini 4 / Claude / Orchestrator)
  const models = data.models || [];
  const selectedModel = _oc(data.server, (_v55) => _v55.selectedModel) || "";
  const grouped = new Map();
  for (const m of models) {
    const g = m.group || "其他模型";
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g).push(m);
  }

  let modelHtml = '<option value="">🤖 模型：自动默认</option>';
  for (const [groupName, items] of grouped.entries()) {
    modelHtml += `<optgroup label="${escapeHtml(groupName)}">${items
      .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label || m.id)}</option>`)
      .join("")}</optgroup>`;
  }
  el.modelSelect.innerHTML = modelHtml;
  el.modelSelect.value = selectedModel;
}

function renderComposerMode(data) {
  const inRp = isRpChannel();
  document.querySelectorAll(".rp-only").forEach((n) => n.classList.toggle("hidden", !inRp));
  document.querySelectorAll(".chat-only").forEach((n) => n.classList.toggle("hidden", inRp));
  el.viewModeBtn.classList.toggle("hidden", !inRp);

  const execMode = _oc(data.server, (_v56) => _v56.executionMode) || "tavern";
  const lengthMode = _oc(data.server, (_v57) => _v57.lengthMode) || "epic";
  el.execModeBtn.textContent = execMode === "agent" ? "🔧 工具联网" : "⚡ 单次直出";
  el.execModeBtn.classList.toggle("active", execMode !== "agent");
  const lengthMap = { rich: "📖 细腻", epic: "📚 长卷", standard: "📜 适中" };
  el.lengthModeBtn.textContent = lengthMap[lengthMode] || "📚 长卷";
  el.lengthModeBtn.classList.toggle("active", lengthMode !== "standard");

  if (!inRp) {
    _oc(el.statusShortcutBtn, (_v58) => _v58.classList.add("hidden"));
    _oc(el.statusShortcutPanel, (_v59) => _v59.classList.add("hidden"));
    _oc(el.turnJumpPanel, (_v60) => _v60.classList.add("hidden"));
    _oc(el.turnJumpBtn, (_v61) => _v61.classList.remove("active"));
    el.dicePanel.classList.add("hidden");
    el.oocPanel.classList.add("hidden");
    el.toggleDiceBtn.classList.remove("active");
    el.toggleOocBtn.classList.remove("active");
    el.icInput.placeholder = execMode === "agent"
      ? "直接对话（工具模式：可联网/改多文件）…"
      : "直接和基米奈对话（单次直出：省流高速，可建卡/世界书）…";
  } else {
    el.icInput.placeholder = "写下你的行动与台词…";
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
        <span class="trpg-label">🕵️ ${escapeHtml(pc.name || "调查员")} · 幸运 ${_nn(pc.luck, () => "--")} · 护甲 ${_nn(pc.armor, () => 0)}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">完整卡 ↗</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">HP ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")}</span>
        ${adjBtn("hp", -1, "-1")}${adjBtn("hp", 1, "+1")}
        <span class="trpg-label">SAN ${_nn(pc.san, () => "--")}/${_nn(pc.max_san, () => 99)}</span>
        ${adjBtn("san", -1, "-1")}${adjBtn("san", 1, "+1")}
        <span class="trpg-label">MP ${_nn(pc.mp, () => "--")}/${_nn(pc.max_mp, () => "--")}</span>
        ${adjBtn("mp", -1, "-1")}${adjBtn("mp", 1, "+1")}
        <button class="chip-btn" type="button" id="quickShortRestBtn">⛺ 短休</button>
      </div>
    `;
  } else if (sys === "dnd5e") {
    const slots = Number(pc.spell_slots_lv1_max) > 0
      ? `1环 ${_nn(pc.spell_slots_lv1, () => 0)}/${pc.spell_slots_lv1_max}`
      : "无";
    rowsHtml = `
      <div class="trpg-row" style="justify-content:space-between;">
        <span class="trpg-label">⚔️ ${escapeHtml(pc.name || "冒险者")} · AC ${_nn(pc.ac, () => "--")} · 生命骰 ${_nn(pc.hit_dice_left, () => "--")} · 法术位 ${escapeHtml(slots)}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">完整卡 ↗</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">HP ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")}</span>
        ${adjBtn("hp", -1, "-1")}${adjBtn("hp", 1, "+1")}${adjBtn("hp", -5, "-5")}${adjBtn("hp", 5, "+5")}
        <button class="chip-btn" type="button" id="quickShortRestBtn">⛺ 短休</button>
        <button class="chip-btn" type="button" id="quickLongRestBtn">🛌 长休</button>
      </div>
    `;
  } else {
    rowsHtml = `
      <div class="trpg-row" style="justify-content:space-between;">
        <span class="trpg-label">🎭 ${escapeHtml(pc.name || "主角")} · 精力 ${_nn(pc.energy, () => "--")}/${_nn(pc.max_energy, () => "--")}</span>
        <button class="btn-xs" type="button" id="quickPanelToFullBtn">完整档案 ↗</button>
      </div>
      <div class="trpg-row">
        ${adjBtn("energy", -1, "精力 -1")}${adjBtn("energy", 1, "精力 +1")}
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
  const fm = _oc(data.currentState, (_v82) => _v82.frontmatter) || {};
  const dmFm = _oc(data.dmOutput, (_v83) => _v83.frontmatter) || {};
  const pcObj = getActivePc(data);
  const pc = _oc(pcObj, (_v84) => _v84.frontmatter) || {};

  const turn = _nn(_nn(dmFm.turn, () => fm.turn), () => 0);
  const location = fm.location || dmFm.location || "本地酒馆";
  const day = fm.day ? `第 ${fm.day} 天` : "";
  const time = fm.time || "";
  const weather = fm.weather || "";
  const camp = getActiveCampaign(data);
  const sys = _oc(camp, (_v85) => _v85.rulesystem) || _oc(data.server, (_v86) => _v86.rulesystem) || fm.rulesystem || "narrative";

  if (isRpChannel()) {
    const prefix = sys === "coc7" ? "CoC·" : sys === "dnd5e" ? "5e·" : "";
    el.turnBadge.textContent = `${prefix}T${turn}`;
    el.locationText.textContent = _oc(camp, (_v87) => _v87.title) ? `${camp.title} · ${location}` : location;
    el.timeText.textContent = [day, time, weather].filter(Boolean).join(" · ") || "待命中";
  } else {
    const thread = getActiveChatThread(data);
    el.turnBadge.textContent = "对话";
    el.locationText.textContent = _oc(thread, (_v88) => _v88.title) || "基米奈 · 设定助手";
    el.timeText.textContent = `角色 ${(_oc(data.characters, (_v1) => _oc(_v1.pcs, (_v2) => _v2.length)) || 0) + (_oc(data.characters, (_v3) => _oc(_v3.npcs, (_v4) => _v4.length)) || 0)} · 世界书 ${_oc(data.world, (_v5) => _v5.length) || 0}`;
  }

  if (isRpChannel() && pcObj && el.statusShortcutBtn) {
    el.statusShortcutBtn.classList.remove("hidden");
    if (sys === "coc7") {
      el.statusShortcutBtn.textContent = `❤️ ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")} · SAN ${_nn(pc.san, () => "--")} · MP ${_nn(pc.mp, () => "--")} ▾`;
      el.toggleDiceBtn.textContent = "🎲 CoC骰盘";
    } else if (sys === "dnd5e") {
      el.statusShortcutBtn.textContent = `❤️ ${_nn(pc.hp, () => "--")}/${_nn(pc.max_hp, () => "--")} · AC ${_nn(pc.ac, () => "--")} · 骰 ${_nn(pc.hit_dice_left, () => "--")} ▾`;
      el.toggleDiceBtn.textContent = "🎲 5e骰盘";
    } else {
      el.statusShortcutBtn.textContent = `❤️ 精力 ${_nn(pc.energy, () => "--")}/${_nn(pc.max_energy, () => "--")} ▾`;
      el.toggleDiceBtn.textContent = "🎲 掷骰";
    }
    if (!_oc(el.statusShortcutPanel, (_v89) => _v89.classList.contains("hidden"))) {
      renderStatusShortcutPanel(data);
    }
  } else {
    _oc(el.statusShortcutBtn, (_v90) => _v90.classList.add("hidden"));
    _oc(el.statusShortcutPanel, (_v91) => _v91.classList.add("hidden"));
    el.toggleDiceBtn.textContent = "🎲 掷骰";
  }

  el.viewModeLabel.textContent = appState.viewMode === "chat" ? t("viewChat", appState.lang) : t("viewLatest", appState.lang);

  renderLanBanner(data);
  renderSwitchers(data);
  renderComposerMode(data);
  renderDiceTray(data);
}

function cleanDisplayMarkdown(md) {
  if (!md) return "";
  return String(md)
    .replace(/\r\n/g, "\n")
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
      current = { role: "dm", label: "🎭 DM", turnLabel: turnHeader[1], turnNum: parsedNum, lines: [] };
      continue;
    }

    if (/^(?:\*\*)?\[?Player\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      pushCurrent();
      current = { role: "player", label: "你", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [] };
      continue;
    }

    if (/^(?:\*\*)?\[?DM\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      pushCurrent();
      current = { role: "dm", label: "🎭 DM", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [] };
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
      current = { role: "dm", label: "🎭 DM", turnLabel: current.turnLabel, turnNum: current.turnNum, lines: [inlineDm[1]] };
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

  el.bmModalTitle.textContent = ctx.id ? "✏️ 编辑精选分类与备注" : "⭐ 收藏到精选";
  el.bmModalMeta.textContent = `${ctx.campaignTitle || "当前会话"} · ${ctx.turnLabel || "精彩片段"}`;
  el.bmNewCatInput.value = "";
  el.bmNoteInput.value = ctx.note || "";
  el.deleteBmModalBtn.classList.toggle("hidden", !ctx.id);

  const renderModalChips = () => {
    const curCat = _oc(appState.bmModalCtx, (_v96) => _v96.selectedCategory) || cats[0];
    el.bmCatChips.innerHTML = cats
      .map((c) => `<button class="cat-pill ${curCat === c ? "active" : ""}" type="button" data-bm-pick-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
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
  el.bmModalBackdrop.classList.remove("hidden");
}

function resolveSpeakerAvatar(data, role, label) {
  if (role === "player") return { text: "你", avatar: "" };
  if (role === "prologue") return { text: "序", avatar: "" };
  const cleanLabel = String(label || "").replace(/^🎭\s*/, "").replace(/^🐱\s*/, "").trim();
  const npcs = _oc(data, (_v97) => _oc(_v97.characters, (_v98) => _v98.npcs)) || [];
  const matched = npcs.find((n) => cleanLabel && (_oc(n.frontmatter, (_v99) => _v99.name) === cleanLabel || cleanLabel.includes(_oc(n.frontmatter, (_v100) => _v100.name) || "___")));
  if (_oc(matched, (_v101) => _oc(_v101.frontmatter, (_v102) => _v102.avatar))) {
    return { text: cleanLabel.slice(0, 1) || "D", avatar: matched.frontmatter.avatar };
  }
  return { text: _oc(label, (_v103) => _v103.includes("基米")) ? "🐱" : (cleanLabel.slice(0, 1) || "D"), avatar: "" };
}

function renderMessageCard(item, extraMeta = "", favCtx = null, footerHtml = "") {
  const turnAttr = Number.isFinite(item.turnNum) ? ` data-turn-num="${item.turnNum}"` : "";
  if (item.role === "divider") {
    return `<div class="turn-divider"${turnAttr}><span>${escapeHtml(item.label)}</span></div>`;
  }
  const av = resolveSpeakerAvatar(appState.data, item.role, item.label);
  const avatarHtml = av.avatar
    ? `<img class="card-avatar" src="${escapeHtml(av.avatar)}" alt="" />`
    : `<span class="card-avatar">${escapeHtml(av.text)}</span>`;

  if (item.role === "player") {
    return `<article class="story-card player-bubble"><div class="card-label"><span class="card-speaker-wrap">${avatarHtml}<span>${escapeHtml(item.label)}</span></span><span>${escapeHtml(extraMeta)}</span></div>${renderMarkdown(item.text)}</article>`;
  }
  const extraClass = item.role === "prologue" ? " prologue-card" : "";
  const prologueAttr = item.role === "prologue" && !turnAttr ? ' data-turn-num="0"' : turnAttr;
  const worldFile = Array.isArray(item.filesChanged)
    ? item.filesChanged.find((f) => f.startsWith("world/") && f.endsWith(".md"))
    : null;
  const worldQuickId = worldFile ? worldFile.replace(/^world\//, "").replace(/\.md$/i, "") : "";
  const filesHtml = Array.isArray(item.filesChanged) && item.filesChanged.length > 0
    ? `<div class="files-badge-row">${item.filesChanged.map((f) => `<span class="file-badge">📝 ${escapeHtml(f)}</span>`).join("")}${worldQuickId ? `<button class="btn-xs accent" type="button" data-launch-world="${escapeHtml(worldQuickId)}">🚀 用此世界书开新档</button>` : ""}</div>`
    : "";

  let favBtnHtml = "";
  let forkBtnHtml = "";
  if (favCtx) {
    const idx = appState.renderedFavEntries.length;
    appState.renderedFavEntries.push(favCtx);
    const existing = favCtx.existingBm;
    favBtnHtml = `<button class="fav-btn ${existing ? "active" : ""}" type="button" data-fav-idx="${idx}">${existing ? `★ ${escapeHtml(existing.category)}` : "☆ 精选"}</button>`;
    if (favCtx.sourceFile !== "direct_chat" && Number.isFinite(item.turnNum)) {
      forkBtnHtml = `<button class="fav-btn" type="button" data-fork-turn="${item.turnNum}" data-camp-id="${escapeHtml(favCtx.campaignId)}" title="从本轮开一个平行分叉新档">🌿 分叉</button>`;
    }
  }

  return `<article class="story-card${extraClass}"${prologueAttr}><div class="card-label"><span class="card-speaker-wrap">${avatarHtml}<span>${escapeHtml(item.label)}</span></span><span class="card-meta-right">${extraMeta ? `<span>${escapeHtml(extraMeta)}</span>` : ""}${forkBtnHtml}${favBtnHtml}</span></div>${renderMarkdown(item.text)}${filesHtml}${footerHtml}</article>`;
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
          label: "🐱 基米奈 · 设定与建卡助手",
          text: [
            "这里是**直接对话窗口**，不会推进跑团回合。你可以直接跟我聊：",
            "- **新建 / 修改人物卡**（写进 `characters/`）",
            "- **新建 / 修改世界书**（写进 `world/`）",
            "- **一键换题材重开**或讨论剧情走向",
            "",
            "顶部右侧可以直接切换 **Gemini 4 / Claude Opus / Sonnet** 模型，点右上角 `📋` 也能打开表单快速新建角色和世界书 ✨",
          ].join("\n"),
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
            { role: "dm", label: "🐱 基米奈", text: m.text, filesChanged: m.filesChanged },
            meta,
            {
              id: _oc(existingBm, (_v108) => _v108.id) || null,
              campaignId: _oc(thread, (_v109) => _v109.id) || "chat:default",
              campaignTitle: _oc(thread, (_v110) => _v110.title) || "直接对话",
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
  if (turn < 1 || appState.isSending || _oc(data.server, (_v113) => _v113.isRunning)) return "";
  const st = _oc(data.server, (_v114) => _v114.lastTurnStats);
  let statText = `第 ${turn} 轮完成`;
  if (st && st.turn === turn) {
    const badge = formatMetaBadge(st.model, st.elapsedMs, st.usage);
    const parts = [badge];
    if (st.quotaHint) parts.push(st.quotaHint);
    if (st.stateApplied === false) parts.push("⚠️ 状态块未写入");
    statText = parts.filter(Boolean).join(" · ") || statText;
  }
  return `
    <div class="turn-footer">
      <span>${escapeHtml(statText)}</span>
      <div style="display:flex;gap:6px;">
        <button class="btn-xs" type="button" data-turn-rollback="${turn - 1}" data-camp-id="${escapeHtml(campId)}">↺ 回退至此轮前</button>
        <button class="btn-xs accent" type="button" data-turn-rewrite="${turn}" data-camp-id="${escapeHtml(campId)}">🔄 重写本轮</button>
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
    name: _oc(multiNpc.frontmatter, (_v118) => _v118.name) || "角色",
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
  const campTitle = _oc(camp, (_v124) => _v124.title) || "默认跑团";

  const greetCtx = turn === 0 ? getGreetingCtx(data) : null;
  if (greetCtx) {
    appState.greetingCtx = greetCtx;
    blocks.push(`
      <div class="greeting-bar">
        <span>👋 ${escapeHtml(greetCtx.name)} · 多开场白 (${greetCtx.curIdx + 1} / ${greetCtx.greetings.length})</span>
        <div style="display:flex;gap:6px;">
          <button class="btn-xs" type="button" data-greet-dir="-1">‹ 上一个</button>
          <button class="btn-xs" type="button" data-greet-dir="1">下一个 ›</button>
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
          renderMessageCard({ role: "dm", label: "🎭 DM", text: dmBodyClean }, dmFm.timestamp || "", {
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
      blocks.push(renderMessageCard({ role: "prologue", label: "序幕", text: "故事即将开始，写下你的第一轮行动吧。" }));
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
          renderMessageCard({ role: "dm", label: "🎭 DM", text: dmBodyClean }, dmFm.timestamp || "", {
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
    blocks.push(renderMessageCard({ role: "dm", label: "🎭 DM", text: appState.fallbackReply }));
  }
}

function renderStory(data) {
  appState.renderedFavEntries = [];
  const blocks = [];
  if (!_oc(data.server, (_v138) => _oc(_v138.agy, (_v139) => _v139.available))) {
    const authActions = _oc(data.server, (_v140) => _v140.isLocalAdmin)
      ? `<div class="error-actions">
          <button class="btn-xs accent" id="launchAgyAuthBtn" type="button">🔑 在独立窗口启动 agy 授权 / 安装</button>
          <button class="btn-xs" id="recheckAgyAuthBtn" type="button">🔄 重新检测</button>
        </div>`
      : "";
    blocks.push(
      `<div class="error-banner">⚠️ 暂未检测到可用的 agy CLI（请先完成一次 Google Antigravity 登录授权）。${authActions}</div>`
    );
  }

  if (isRpChannel()) renderRpStream(data, blocks);
  else renderDirectChatStream(data, blocks);

  const serverRunning = Boolean(_oc(data.server, (_v141) => _v141.isRunning));
  if (serverRunning && _oc(data.server, (_v142) => _v142.turnPurpose) === "rp" && _oc(data.server, (_v143) => _v143.pendingText) && isRpChannel()) {
    blocks.push(renderMessageCard({ role: "player", label: "你", text: data.server.pendingText }, "已提交"));
  } else if (appState.isSending && !serverRunning && appState.pendingIcText) {
    blocks.push(renderMessageCard({ role: "player", label: "你", text: appState.pendingIcText }, "发送中"));
  }

  if (appState.isSending || serverRunning) {
    const startMs = appState.turnStartMs || _oc(data.server, (_v144) => _v144.turnStartedAt) || Date.now();
    const sec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const purpose = _oc(data.server, (_v145) => _v145.turnPurpose) === "archive"
      ? "📦 正在备份旧实录并浓缩记忆进 summary.md…"
      : _oc(data.server, (_v146) => _v146.turnPurpose) === "chat" || !isRpChannel()
      ? "基米奈正在后台处理（锁屏/切屏也不丢消息）…"
      : "DM 正在后台推演（锁屏/切屏也不丢消息）…";
    blocks.push(
      `<div class="thinking-card" id="thinkingCard"><span class="pulse-dot"></span><span>${purpose} <strong id="elapsedSec">${sec}s</strong></span></div>`
    );
    if (_oc(data.server, (_v147) => _v147.liveStreamText)) {
      blocks.push(
        renderMessageCard({ role: "dm", label: "⚡ 实时输出中…", text: data.server.liveStreamText })
      );
    }
  }

  if (_oc(data.server, (_v148) => _v148.lastError)) {
    const failed = _oc(data.server, (_v149) => _v149.lastFailedJob);
    const actionsHtml = failed
      ? `<div class="error-actions">
          <button class="btn-xs accent" id="retryFailedBtn" type="button">🔄 重新发送</button>
          <button class="btn-xs" id="editFailedBtn" type="button">✏️ 放回输入框</button>
          <button class="btn-xs" id="clearErrBtn" type="button">✕ 关闭</button>
        </div>`
      : `<div class="error-actions"><button class="btn-xs" id="clearErrBtn" type="button">✕ 关闭</button></div>`;
    blocks.push(`<div class="error-banner">${escapeHtml(data.server.lastError)}${actionsHtml}</div>`);
  }

  el.storyContainer.innerHTML = blocks.join("");

  _oc(document.getElementById("launchAgyAuthBtn"), (_v150) => _v150.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/setup/agy-login", {});
      showToast(json.message);
    } catch (err) { showToast(err.message); }
  }));
  _oc(document.getElementById("recheckAgyAuthBtn"), (_v151) => _v151.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/models/refresh", {});
      appState.data = json;
      renderHeader(json);
      renderStory(json);
      showToast(_oc(json.server, (_v152) => _oc(_v152.agy, (_v153) => _v153.available)) ? "✅ agy CLI 已就绪！" : "暂未检测到登录状态，请在弹出的终端中完成登录后重试。");
    } catch (err) { showToast(err.message); }
  }));

  el.storyContainer.querySelectorAll("[data-launch-world]").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.activeTab = "sessions";
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "sessions"));
      el.sheetBackdrop.classList.remove("hidden");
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
      const defaultTitle = `${_oc(camp, (_v7) => _v7.title) || "跑团线"} · T${targetTurn}分叉`;
      const nextTitle = window.prompt(`从第 ${targetTurn} 轮开出平行分叉新档，请填写分叉名称：`, defaultTitle);
      if (nextTitle === null) return;
      try {
        const json = await apiPost("/api/sessions/fork", {
          sourceCampaignId,
          targetTurn,
          title: nextTitle.trim() || defaultTitle,
        });
        appState.activeChannel = _oc(json.session, (_v155) => _v155.id) || appState.activeChannel;
        localStorage.setItem("rp_active_channel", appState.activeChannel);
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v156) => _v156.stateTag) || "";
        renderHeader(json);
        renderStory(json);
        scrollToBottom();
        showToast(json.message || "已开启分叉新档");
      } catch (err) {
        showToast(err.message);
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
        showToast(`已切换至开场白 ${nextIdx + 1}/${ctx.greetings.length}`);
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  el.storyContainer.querySelectorAll("[data-turn-rollback]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetTurn = Number(btn.dataset.turnRollback);
      const campId = btn.dataset.campId;
      if (!window.confirm(`确定无损回退至第 ${targetTurn} 轮结束时的状态吗？（之后那一轮的新增记忆与状态变动将被还原）`)) return;
      try {
        const json = await apiPost("/api/turn/rollback", { campaignId: campId, targetTurn });
        appState.data = json;
        appState.lastSignature = _oc(json.server, (_v159) => _v159.stateTag) || "";
        renderHeader(json);
        renderStory(json);
        showToast(json.message || "已无损回退");
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  el.storyContainer.querySelectorAll("[data-turn-rewrite]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const turnNum = Number(btn.dataset.turnRewrite);
      const campId = btn.dataset.campId;
      if (!window.confirm(`确定回退状态并重新演绎第 ${turnNum} 轮吗？`)) return;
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
        showToast(json.message || "正在重写本轮…");
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  _oc(document.getElementById("retryFailedBtn"), (_v163) => _v163.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/retry", {});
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
  apiPost,
  showToast,
  onArchive: () => triggerArchive(),
  openBookmarkModal,
  onStateUpdate: (json, nextChannel, shouldScroll) => {
    if (nextChannel) {
      appState.activeChannel = nextChannel;
      localStorage.setItem("rp_active_channel", nextChannel);
    }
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
    appState.activeChannel = target;
    localStorage.setItem("rp_active_channel", target);
    el.sheetBackdrop.classList.add("hidden");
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
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  el.sheetBackdrop.classList.remove("hidden");
  drawer.render(tabName);
}

async function refreshState(shouldScroll = false, onlyIfChanged = false) {
  const sigParam = onlyIfChanged && appState.lastSignature ? `?sig=${encodeURIComponent(appState.lastSignature)}` : "";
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
  if (!json.ok) throw new Error(json.error || "读取状态失败");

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

  renderHeader(json);
  renderStory(json);
  if (!_oc(el.turnJumpPanel, (_v182) => _v182.classList.contains("hidden"))) {
    renderTurnJumpPanel(json);
  }
  if (!el.sheetBackdrop.classList.contains("hidden")) {
    drawer.render(appState.activeTab);
  }
  if (shouldScroll || (wasRunning && !nowRunning)) {
    scrollToBottom();
  }
}

function startProgressLoops() {
  stopProgressLoops();
  appState.tickTimer = setInterval(() => {
    const span = document.getElementById("elapsedSec");
    if (span && appState.turnStartMs) {
      span.textContent = `${Math.max(0, Math.floor((Date.now() - appState.turnStartMs) / 1000))}s`;
    }
  }, 1000);
  appState.pollTimer = setInterval(() => {
    refreshState(false, true).catch(() => {});
  }, 1200);
}

function stopProgressLoops() {
  clearInterval(appState.tickTimer);
  clearInterval(appState.pollTimer);
  appState.tickTimer = null;
  appState.pollTimer = null;
}

async function submitMessage() {
  if (appState.isSending || _oc(appState.data, (_v183) => _oc(_v183.server, (_v184) => _v184.isRunning))) return;
  const icText = el.icInput.value.trim();
  const oocText = el.oocInput.value.trim();

  if (isRpChannel()) {
    if (!icText && !oocText) return showToast("请先输入行动或 OOC 指令");
  } else if (!icText) {
    return showToast("请先输入你想说的内容");
  }

  const clientMsgId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  appState.isSending = true;
  appState.pendingIcText = isRpChannel() ? (icText || (oocText ? `(OOC) ${oocText}` : "")) : icText;
  appState.turnStartMs = Date.now();
  el.sendBtn.disabled = true;
  renderStory(appState.data);
  scrollToBottom();

  try {
    const endpoint = isRpChannel() ? "/api/turn" : "/api/chat";
    const camp = getActiveCampaign(appState.data);
    const payload = isRpChannel()
      ? { campaignId: _oc(camp, (_v185) => _v185.id), icText, oocText, clientMsgId }
      : { threadId: appState.activeChannel, text: icText, clientMsgId };
    const json = await apiPost(endpoint, payload);

    // Clear inputs immediately once the server accepted the async job (prevents duplicate sends)
    el.icInput.value = "";
    el.oocInput.value = "";
    autoResizeTextarea();
    appState.data = json;
    appState.lastSignature = _oc(json.server, (_v186) => _v186.stateTag) || "";
    appState.turnStartMs = _oc(json.server, (_v187) => _v187.turnStartedAt) || appState.turnStartMs;
    renderHeader(json);
    renderStory(json);
    scrollToBottom();
    if (_oc(json.server, (_v188) => _v188.isRunning)) {
      startProgressLoops();
    } else {
      appState.isSending = false;
      appState.pendingIcText = "";
      el.sendBtn.disabled = false;
    }
  } catch (err) {
    showToast(err.message);
    appState.isSending = false;
    appState.pendingIcText = "";
    appState.turnStartMs = null;
    el.sendBtn.disabled = false;
    await refreshState(false).catch(() => {});
  }
}

async function triggerArchive() {
  if (appState.isSending || _oc(appState.data, (_v189) => _oc(_v189.server, (_v190) => _v190.isRunning))) {
    return showToast("当前有任务正在进行中，请稍后再归档");
  }
  const ok = window.confirm("将把较早的回合完整备份到 sessions/logs/archive-*.md，并浓缩重点到 summary.md（保留最近几轮原文）。确认归档？");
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
    showToast(json.message || "正在归档…");
    if (appState.isSending) startProgressLoops();
  } catch (err) {
    showToast(err.message);
  }
}

function showDiceResult(text, attachText = "") {
  if (!el.diceResultBox) return;
  const attachBtn = attachText
    ? `<button class="btn-xs accent" id="attachDiceBtn" type="button">📎 填入行动框</button>`
    : "";
  el.diceResultBox.innerHTML = `<span>🎲 ${escapeHtml(text)}</span>${attachBtn}`;
  el.diceResultBox.classList.remove("hidden");
  _oc(document.getElementById("attachDiceBtn"), (_v194) => _v194.addEventListener("click", () => {
    const cur = el.icInput.value.trim();
    el.icInput.value = cur ? `${cur}\n${attachText}` : attachText;
    autoResizeTextarea();
    el.icInput.focus();
    showToast("已将真实骰点填入行动框");
  }));
}

async function runDice(expr) {
  try {
    const json = await apiPost("/api/roll", { expr, mode: "normal" });
    showDiceResult(json.result, `[自由骰点] ${json.result}`);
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
  const sig = `${sys}|${_oc(pcObj, (_v8) => _v8.key) || ""}|${_nn(fm.san, () => "")}|${_nn(fm.luck, () => "")}|${_nn(fm.hp, () => "")}|${JSON.stringify(fm.skills || {})}`;
  if (appState.lastDiceTraySig === sig) return;
  appState.lastDiceTraySig = sig;

  if (sys === "coc7") {
    const pcSkillsObj = fm.skills && typeof fm.skills === "object"
      ? fm.skills
      : { "侦查": 65, "图书馆使用": 65, "聆听": 55, "潜行": 55, "话术": 55, "心理学": 50, "闪避": 45 };
    const skills = Object.entries(pcSkillsObj);
    const defaultSkills = data.cocDefaultSkills || {};
    const allKnownSkillNames = Array.from(new Set([...Object.keys(pcSkillsObj), ...Object.keys(defaultSkills)]));
    const luckVal = Number(_nn(fm.luck, () => 50));
    const sanVal = Number(_nn(fm.san, () => 55));
    el.diceTrayBody.innerHTML = `
      <div class="trpg-row">
        <span class="trpg-label">CoC 技能检定:</span>
        <select class="trpg-select" id="cocBpSelect" aria-label="奖惩骰">
          <option value="0">正常 (1d100)</option>
          <option value="1">+1 奖励骰</option>
          <option value="2">+2 奖励骰</option>
          <option value="-1">-1 惩罚骰</option>
          <option value="-2">-2 惩罚骰</option>
        </select>
        <button class="chip-btn" type="button" data-coc-skill="幸运" data-coc-target="${luckVal}">幸运(${luckVal})</button>
        ${skills.slice(0, 7).map(([k, v]) => `<button class="chip-btn" type="button" data-coc-skill="${escapeHtml(k)}" data-coc-target="${Number(v) || 50}">${escapeHtml(k)}(${Number(v) || 50})</button>`).join("")}
      </div>
      <div class="trpg-row">
        <input class="trpg-mini-input wide" id="cocCustomSkill" list="cocDefaultSkillList" type="text" value="侦查" placeholder="输入未点技能名(如 游泳/医学/说服)" />
        <datalist id="cocDefaultSkillList">
          ${allKnownSkillNames.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("")}
        </datalist>
        <input class="trpg-mini-input" id="cocCustomTarget" type="number" value="${Number(_nn(_nn(pcSkillsObj["侦查"], () => defaultSkills["侦查"]), () => 25))}" min="0" max="100" title="目标成功率" />
        <span class="trpg-label" id="cocSkillMatchHint" style="font-size:11px;">卡面值</span>
        <button class="chip-btn accent" id="cocCustomRollBtn" type="button">检定 d100</button>
      </div>
      <div class="trpg-row">
        <span class="trpg-label">SAN(${sanVal}):</span>
        <input class="trpg-mini-input" id="sanSuccInput" type="text" value="0" title="成功损失" />
        <span class="trpg-label">/</span>
        <input class="trpg-mini-input" id="sanFailInput" type="text" value="1d6" title="失败损失" />
        <button class="chip-btn accent" id="cocSanBtn" type="button">🧠 SAN 检定</button>
        <input class="trpg-mini-input" id="customDiceInput" type="text" value="1d6" placeholder="1d6" />
        <button class="chip-btn" id="rollCustomBtn" type="button">掷骰</button>
      </div>
    `;

    const customSkillEl = document.getElementById("cocCustomSkill");
    const customTargetEl = document.getElementById("cocCustomTarget");
    const matchHintEl = document.getElementById("cocSkillMatchHint");
    const syncCustomSkillTarget = () => {
      const typed = String(_oc(customSkillEl, (_v198) => _v198.value) || "").trim();
      if (!typed) {
        if (matchHintEl) matchHintEl.textContent = "自定义";
        return;
      }
      if (Object.prototype.hasOwnProperty.call(pcSkillsObj, typed)) {
        if (customTargetEl) customTargetEl.value = String(Number(pcSkillsObj[typed]));
        if (matchHintEl) matchHintEl.textContent = "调查员卡值";
        return;
      }
      if (typed === "幸运" || typed === "运气") {
        if (customTargetEl) customTargetEl.value = String(luckVal);
        if (matchHintEl) matchHintEl.textContent = "调查员幸运";
        return;
      }
      if (typed === "理智" || typed.toUpperCase() === "SAN") {
        if (customTargetEl) customTargetEl.value = String(sanVal);
        if (matchHintEl) matchHintEl.textContent = "当前理智";
        return;
      }
      if (Object.prototype.hasOwnProperty.call(defaultSkills, typed)) {
        if (customTargetEl) customTargetEl.value = String(Number(defaultSkills[typed]));
        if (matchHintEl) matchHintEl.textContent = "CoC 7版基础值";
        return;
      }
      if (matchHintEl) matchHintEl.textContent = "手动值";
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
      const s = _oc(customSkillEl, (_v204) => _v204.value.trim()) || "技能";
      const t = Number(_nn(_oc(customTargetEl, (_v205) => _v205.value), () => 50));
      doCocSkill(s, t);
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
        if (json.result.tempInsanity) showToast("⚠️ 触发临时性疯狂条件！");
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
    const initMod = Number(_nn(_nn(fm.initiative_mod, () => fm.initiative), () => 2));
    el.diceTrayBody.innerHTML = `
      <div class="trpg-row">
        <span class="trpg-label">5e 检定:</span>
        <select class="trpg-select" id="dndModeSelect">
          <option value="normal">正常 d20</option>
          <option value="adv">优势 (取高)</option>
          <option value="dis">劣势 (取低)</option>
        </select>
        <input class="trpg-mini-input" id="dndDcInput" type="number" placeholder="DC(可选)" />
        <button class="chip-btn" type="button" data-dnd-label="先攻" data-dnd-mod="${initMod}">先攻(${initMod >= 0 ? "+" : ""}${initMod})</button>
        ${skills.slice(0, 6).map(([k, v]) => {
          const m = Number(v) || 0;
          return `<button class="chip-btn" type="button" data-dnd-label="${escapeHtml(k)}" data-dnd-mod="${m}">${escapeHtml(k)}(${m >= 0 ? "+" : ""}${m})</button>`;
        }).join("")}
      </div>
      <div class="trpg-row">
        <input class="trpg-mini-input wide" id="dndCustomLabel" type="text" value="攻击检定" placeholder="项目" />
        <input class="trpg-mini-input" id="dndCustomMod" type="number" value="5" />
        <button class="chip-btn accent" id="dndCustomRollBtn" type="button">掷 d20</button>
        <button class="chip-btn" id="dndShortRestBtn" type="button">⛺ 短休</button>
        <button class="chip-btn" id="dndLongRestBtn" type="button">🛌 长休</button>
        <input class="trpg-mini-input" id="customDiceInput" type="text" value="1d8+3" placeholder="伤害骰" />
        <button class="chip-btn" id="rollCustomBtn" type="button">掷骰</button>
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
      const label = _oc(document.getElementById("dndCustomLabel"), (_v216) => _v216.value.trim()) || "检定";
      const mod = Number(_oc(document.getElementById("dndCustomMod"), (_v217) => _v217.value) || 0);
      doDndRoll(label, mod);
    }));
    const doRest = async (restType) => {
      try {
        const json = await apiPost("/api/trpg/rest", { campaignId: _oc(camp, (_v218) => _v218.id), pcKey: _oc(pcObj, (_v219) => _v219.key), restType });
        appState.data = json;
        renderHeader(json);
        showDiceResult(json.message, `[${restType === "long" ? "长休" : "短休"}] ${json.message}`);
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
      <input class="dice-input" id="customDiceInput" type="text" value="1d20+3" placeholder="1d20+3" aria-label="自定义骰子表达式" />
      <button class="chip-btn accent" id="rollCustomBtn" type="button">掷骰</button>
    </div>
  `;
  el.diceTrayBody.querySelectorAll("[data-dice]").forEach((btn) => {
    btn.addEventListener("click", () => runDice(btn.dataset.dice));
  });
  _oc(document.getElementById("rollCustomBtn"), (_v224) => _v224.addEventListener("click", () => {
    runDice(_oc(document.getElementById("customDiceInput"), (_v225) => _v225.value) || "1d20+3");
  }));
}

function bindEvents() {
  el.themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });

  _oc(el.skinCycleBtn, (_v226) => _v226.addEventListener("click", () => {
    const idx = VISUAL_SKINS.findIndex((s) => s.id === appState.visual);
    const next = VISUAL_SKINS[(idx + 1 + VISUAL_SKINS.length) % VISUAL_SKINS.length];
    applyVisual(next.id);
    showToast(`${t(next.i18nKey, appState.lang)}`);
  }));

  _oc(el.langCycleBtn, (_v227) => _v227.addEventListener("click", () => {
    const idx = SUPPORTED_LANGS.findIndex((l) => l.id === appState.lang);
    const next = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length];
    applyLang(next.id);
    if (appState.data) {
      renderHeader(appState.data);
      renderStory(appState.data);
    }
    showToast(`🌐 ${next.id}`);
  }));

  _oc(el.homeBtn, (_v228) => _v228.addEventListener("click", openHomeOverlay));
  _oc(el.closeHomeOverlayBtn, (_v229) => _v229.addEventListener("click", () => _oc(el.homeOverlayBackdrop, (_v230) => _v230.classList.add("hidden"))));
  _oc(el.homeOverlayBackdrop, (_v231) => _v231.addEventListener("click", (e) => {
    if (e.target === el.homeOverlayBackdrop) el.homeOverlayBackdrop.classList.add("hidden");
  }));

  const dismissLanModal = () => {
    _oc(el.lanAuthModalBackdrop, (_v232) => _v232.classList.add("hidden"));
    const pending = _oc(appState.data, (_v233) => _oc(_v233.devices, (_v234) => _v234.pending)) || [];
    for (const p of pending) appState.dismissedPendingIds.add(p.id);
    if (appState.data) renderLanBanner(appState.data);
  };
  _oc(el.closeLanAuthModalBtn, (_v235) => _v235.addEventListener("click", dismissLanModal));
  _oc(el.lanAuthModalBackdrop, (_v236) => _v236.addEventListener("click", (e) => {
    if (e.target === el.lanAuthModalBackdrop) dismissLanModal();
  }));

  _oc(el.turnJumpBtn, (_v237) => _v237.addEventListener("click", () => {
    if (!el.turnJumpPanel) return;
    el.turnJumpPanel.classList.toggle("hidden");
    const open = !el.turnJumpPanel.classList.contains("hidden");
    el.turnJumpBtn.classList.toggle("active", open);
    if (open && appState.data) {
      renderTurnJumpPanel(appState.data);
    }
  }));

  _oc(el.turnBadge, (_v238) => _v238.addEventListener("click", (e) => {
    if (!isRpChannel()) return;
    e.stopPropagation();
    _oc(el.turnJumpBtn, (_v239) => _v239.click());
  }));

  _oc(el.statusShortcutBtn, (_v240) => _v240.addEventListener("click", () => {
    if (!el.statusShortcutPanel) return;
    el.statusShortcutPanel.classList.toggle("hidden");
    const open = !el.statusShortcutPanel.classList.contains("hidden");
    el.statusShortcutBtn.classList.toggle("active", open);
    if (open && appState.data) {
      renderStatusShortcutPanel(appState.data);
    }
  }));

  _oc(el.quickPresetBtn, (_v241) => _v241.addEventListener("click", () => openDrawerTab("presets")));

  el.viewModeBtn.addEventListener("click", () => {
    appState.viewMode = appState.viewMode === "chat" ? "latest" : "chat";
    localStorage.setItem("rp_view_mode", appState.viewMode);
    if (appState.data) {
      renderHeader(appState.data);
      renderStory(appState.data);
      scrollToBottom();
    }
  });

  el.channelSelect.addEventListener("change", async () => {
    const next = el.channelSelect.value;
    try {
      const json = await apiPost("/api/channel", { channel: next });
      appState.activeChannel = next;
      localStorage.setItem("rp_active_channel", next);
      appState.data = json;
      renderHeader(json);
      renderStory(json);
      scrollToBottom();
    } catch (err) {
      showToast(err.message);
      el.channelSelect.value = appState.activeChannel;
    }
  });

  el.quickNewSaveBtn.addEventListener("click", () => {
    appState.activeTab = "sessions";
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "sessions"));
    el.sheetBackdrop.classList.remove("hidden");
    drawer.openNewRpWizard(null);
  });
  el.manageSessionsBtn.addEventListener("click", () => openDrawerTab("sessions"));
  el.drawerBtn.addEventListener("click", () => openDrawerTab(appState.activeTab || "sessions"));
  el.topMeta.addEventListener("click", () => openDrawerTab("state"));
  el.quickCharsBtn.addEventListener("click", () => openDrawerTab("chars"));
  el.quickWorldBtn.addEventListener("click", () => openDrawerTab("world"));
  el.archiveBtn.addEventListener("click", () => triggerArchive());

  el.modelSelect.addEventListener("change", async () => {
    try {
      const json = await apiPost("/api/model", { model: el.modelSelect.value });
      appState.data = json;
      showToast(json.message || "已切换模型");
    } catch (err) {
      showToast(err.message);
    }
  });

  el.execModeBtn.addEventListener("click", async () => {
    const cur = _oc(appState.data, (_v242) => _oc(_v242.server, (_v243) => _v243.executionMode)) || "tavern";
    const next = cur === "tavern" ? "agent" : "tavern";
    try {
      const json = await apiPost("/api/mode", { executionMode: next });
      appState.data = json;
      renderComposerMode(json);
      showToast(next === "tavern" ? "已切回：原生酒馆单次直出（最省额度）" : "已切到：Agent 工具模式（可联网/改复杂文件）");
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
      const label = {
        epic: "畅写长卷（2500~6000+ 字自由铺陈，不设上限）",
        rich: "细腻长文（1500~3500+ 字）",
        standard: "适中紧凑（700~1200 字）",
      }[next];
      showToast(`篇幅已切为：${label}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  el.closeSheetBtn.addEventListener("click", () => el.sheetBackdrop.classList.add("hidden"));
  el.sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === el.sheetBackdrop) el.sheetBackdrop.classList.add("hidden");
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => openDrawerTab(btn.dataset.tab));
  });

  _oc(el.closeBmModalBtn, (_v246) => _v246.addEventListener("click", () => el.bmModalBackdrop.classList.add("hidden")));
  _oc(el.bmModalBackdrop, (_v247) => _v247.addEventListener("click", (e) => {
    if (e.target === el.bmModalBackdrop) el.bmModalBackdrop.classList.add("hidden");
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
      el.bmModalBackdrop.classList.add("hidden");
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v249) => _v249.stateTag) || "";
      renderHeader(json);
      renderStory(json);
      if (!el.sheetBackdrop.classList.contains("hidden")) {
        drawer.render(appState.activeTab);
      }
      showToast(json.message || "已保存到精选");
    } catch (err) {
      showToast(err.message);
    }
  }));
  _oc(el.deleteBmModalBtn, (_v250) => _v250.addEventListener("click", async () => {
    const ctx = appState.bmModalCtx;
    if (!_oc(ctx, (_v251) => _v251.id)) return;
    try {
      const json = await apiPost("/api/bookmarks/delete", { id: ctx.id });
      el.bmModalBackdrop.classList.add("hidden");
      appState.data = json;
      appState.lastSignature = _oc(json.server, (_v252) => _v252.stateTag) || "";
      renderHeader(json);
      renderStory(json);
      if (!el.sheetBackdrop.classList.contains("hidden")) {
        drawer.render(appState.activeTab);
      }
      showToast(json.message || "已移出精选");
    } catch (err) {
      showToast(err.message);
    }
  }));

  el.toggleDiceBtn.addEventListener("click", () => {
    el.dicePanel.classList.toggle("hidden");
    el.toggleDiceBtn.classList.toggle("active", !el.dicePanel.classList.contains("hidden"));
  });

  el.toggleOocBtn.addEventListener("click", () => {
    el.oocPanel.classList.toggle("hidden");
    el.toggleOocBtn.classList.toggle("active", !el.oocPanel.classList.contains("hidden"));
    if (!el.oocPanel.classList.contains("hidden")) el.oocInput.focus();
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
    showToast("已同步最新档案");
  });

  el.tplCharBtn.addEventListener("click", () => {
    el.icInput.value = "帮我新建一个NPC人物卡：\n名字：\n身份与外貌：\n性格与说话习惯：\n核心秘密：";
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.tplWorldBtn.addEventListener("click", () => {
    el.icInput.value = "帮我新增/修改世界书设定：\n";
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.tplResetBtn.addEventListener("click", () => {
    el.icInput.value = "帮我把当前题材、世界观、主角与NPC档案、开局状态和序幕全部改写为：\n【目标题材】：";
    autoResizeTextarea();
    el.icInput.focus();
  });
  el.clearChatBtn.addEventListener("click", async () => {
    try {
      const json = await apiPost("/api/reset-chat", { target: appState.activeChannel });
      appState.data = json;
      renderHeader(json);
      renderStory(json);
      showToast(json.message || "已清空");
    } catch (err) {
      showToast(err.message);
    }
  });

  el.icInput.addEventListener("input", () => {
    autoResizeTextarea();
    if (appState.data) renderComposerMode(appState.data);
  });

  el.sendBtn.addEventListener("click", submitMessage);
}

// Init & reconnect listeners for mobile hotspot / screen lock recovery
applyTheme(localStorage.getItem("rp_theme") || "dark");
applyLang(appState.lang);
applyVisual(localStorage.getItem("rp_visual") || "study");
bindEvents();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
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
      const msg = _oc(err, (_v256) => _v256.name) === "AbortError" ? "请求超时（热点/局域网连接较慢）" : (_oc(err, (_v257) => _v257.message) || "连接失败");
      el.storyContainer.innerHTML = `
        <div class="error-banner">
          <div>连接本地服务失败：${escapeHtml(msg)}</div>
          <div class="error-actions">
            <button class="btn-xs accent" id="bootRetryBtn" type="button">🔄 立即重连</button>
            <button class="btn-xs" id="bootReloadBtn" type="button">↻ 清理缓存刷新</button>
          </div>
        </div>
      `;
      _oc(document.getElementById("bootRetryBtn"), (_v258) => _v258.addEventListener("click", () => startSyncBoot(1)));
      _oc(document.getElementById("bootReloadBtn"), (_v259) => _v259.addEventListener("click", () => location.replace(`/?t=${Date.now()}`)));
    });
}
startSyncBoot(1);
