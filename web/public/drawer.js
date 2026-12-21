import { _oc, _nn, t, tr, relTime, getLang, displayTurnLabel, displayCategory } from "/i18n.js?v=4.2.0";
import { uiConfirm, uiPrompt } from "/ux.js?v=4.2.0";

/* CLI 排查卡片：首页与控制台共用。错误码只放进“复制给 Agent”的文字里，标题只写人能看懂的话；
   每条命令旁边有一键复制；actions 是调用方追加的按钮（如重新检测），放在卡片内部 */
export function cliHelp(agy, admin, actions) {
  const code = agy.issue || (!agy.available ? (agy.bin ? "CLI_PROBE_FAILED" : "CLI_NOT_FOUND") : "");
  if (!code) return "";
  if (!admin) return `<div class="notice is-warn" role="status"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("agyRemoteTitle"))}</div><div class="notice-body">${escapeHtml(t("agyMissingRemoteSub"))}</div></div>`;
  const missing = code === "CLI_NOT_FOUND";
  const login = code === "LOGIN_REQUIRED";
  const key = missing ? "cliFind" : login ? "cliLogin" : code === "CLI_TIMEOUT" ? "cliSlow" :
    code === "AGY_BIN_INVALID" ? "cliPath" : code === "MODELS_UNAVAILABLE" ? "cliModels" : "cliFail";
  const command = login ? "agy login" : code === "MODELS_UNAVAILABLE" ? "agy models" : "agy --version";
  const local = agy.windows ? '& "$env:LOCALAPPDATA\\agy\\bin\\agy.exe" ' + command.slice(4) : "";
  const cmd = (text) => `<div class="cli-cmd"><code>${escapeHtml(text)}</code><button type="button" class="btn-xs" data-copy-cmd aria-label="${escapeHtml(t("cpCopy"))}" title="${escapeHtml(t("cpCopy"))}">${svgIcon("i-copy")}</button></div>`;
  const install = missing ? `<a class="btn-xs solid" href="https://antigravity.google/docs/getting-started/?tab=cli" target="_blank" rel="noopener noreferrer">${svgIcon("i-link")}${escapeHtml(t("cliInstall"))}</a>` : "";
  return `<section class="notice is-warn cli-help" role="status">
    <div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t(key))}</div>
    <div class="notice-body">${escapeHtml(t(key + "Sub"))}</div>
    ${cmd(command)}
    ${local ? `<div class="notice-body">${escapeHtml(t("cliPowerShell"))}</div>${cmd(local)}` : ""}
    ${install || actions ? `<div class="error-actions">${install}${actions || ""}</div>` : ""}
    <details><summary>${escapeHtml(t("cliAgent"))}</summary><p>GravityTavern · ${escapeHtml(code)} · ${escapeHtml(t("cliPrompt"))}</p><button type="button" class="btn-xs" data-copy-cli>${svgIcon("i-copy")}${escapeHtml(t("cpCopy"))}</button></details>
  </section>`;
}

function svgIcon(id) {
  return `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
}

/**
 * Management Drawer UI: Sessions (RP Campaigns + Direct Chats), Characters, Worldbooks, State, System.
 */

// The fork API answers in Chinese. Chinese users see the server text as is;
// English and Japanese users get the same meaning in their language.
// Server confirmations are Chinese. Chinese users keep the server text (it can carry details);
// English and Japanese users get a local line for the same action.
export function actionToast(json, key, vars) {
  const raw = json && json.message;
  if (raw && getLang() === "zh-CN") return raw;
  return vars ? tr(key, vars) : t(key);
}

export function forkErrorText(err) {
  const raw = (err && err.message) || "";
  if (!err || err.network || (raw && getLang() === "zh-CN")) return raw || t("forkErrSnapshot");
  if (err.status === 409) return t("forkErrBusy");
  if (err.status === 500) return t(raw.indexOf("恢复未完成") >= 0 ? "forkErrUnsafe" : "forkErrWrite");
  if (err.status === 404 && raw.indexOf("原存档") >= 0) return t("forkErrSource");
  if (err.status === 400 || err.status === 404) return t("forkErrSnapshot");
  return raw || t("forkErrSnapshot");
}

export function escapeHtml(str) {
  return String(_nn(str, () => ""))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInlineMarkdown(raw) {
  let s = escapeHtml(raw);
  s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '<span class="wiki-pill">$2</span>');
  s = s.replace(/\[\[([^\]]+)\]\]/g, '<span class="wiki-pill">$1</span>');
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(“[^”]+”)/g, '<span class="dialogue-quote">$1</span>');
  return s;
}

export function renderMarkdown(md) {
  if (!md) return "";
  const lines = String(md).replace(/\r\n/g, "\n").split("\n");
  const html = [];
  let inCode = false;
  let codeLines = [];
  let inList = false;
  let listTag = "ul";
  let quoteLines = [];
  let tableLines = [];

  const flushList = () => {
    if (inList) {
      html.push(`</${listTag}>`);
      inList = false;
    }
  };
  const splitRow = (row) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  const flushTable = () => {
    if (tableLines.length === 0) return;
    const rows = tableLines;
    tableLines = [];
    const isSep = (r) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(r.trim());
    if (rows.length === 1 && !isSep(rows[0])) {
      html.push(`<p>${formatInlineMarkdown(rows[0].trim())}</p>`);
      return;
    }
    let head = null;
    let body = rows;
    if (rows.length >= 2 && isSep(rows[1])) {
      head = splitRow(rows[0]);
      body = rows.slice(2);
    }
    body = body.filter((r) => !isSep(r));
    const th = head ? `<thead><tr>${head.map((c) => `<th>${formatInlineMarkdown(c)}</th>`).join("")}</tr></thead>` : "";
    const tb = `<tbody>${body.map((r) => `<tr>${splitRow(r).map((c) => `<td>${formatInlineMarkdown(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
    html.push(`<div class="md-table-wrap"><table class="md-table">${th}${tb}</table></div>`);
  };
  const flushQuote = () => {
    if (quoteLines.length > 0) {
      html.push(`<blockquote>${quoteLines.map((q) => formatInlineMarkdown(q)).join("<br>")}</blockquote>`);
      quoteLines = [];
    }
  };

  for (const line of lines) {
    const tline = line.trim();
    if (!inCode && tline.charAt(0) === "|" && tline.indexOf("|", 1) > 0) {
      flushList();
      flushQuote();
      tableLines.push(tline);
      continue;
    }
    flushTable();
    if (line.trim().startsWith("```")) {
      flushList();
      flushQuote();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        html.push(`<pre>${escapeHtml(codeLines.join("\n"))}</pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      flushQuote();
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      flushList();
      flushQuote();
      html.push("<hr>");
      continue;
    }
    if (trimmed.startsWith(">")) {
      flushList();
      quoteLines.push(trimmed.replace(/^>\s?/, ""));
      continue;
    }
    flushQuote();

    const hMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (hMatch) {
      flushList();
      const level = hMatch[1].length;
      html.push(`<h${level}>${formatInlineMarkdown(hMatch[2])}</h${level}>`);
      continue;
    }

    const liMatch = /^[-*]\s+(.*)$/.exec(trimmed);
    const olMatch = liMatch ? null : /^\d{1,3}[.)、]\s+(.*)$/.exec(trimmed);
    if (liMatch || olMatch) {
      const wantTag = liMatch ? "ul" : "ol";
      if (inList && listTag !== wantTag) flushList();
      if (!inList) {
        listTag = wantTag;
        html.push(`<${listTag}>`);
        inList = true;
      }
      html.push(`<li>${formatInlineMarkdown((liMatch || olMatch)[1])}</li>`);
      continue;
    }

    flushList();
    const opening = /^(?:\*\*|__)?[「『]/.test(trimmed) ? ' class="dialogue"' : "";
    html.push("<p" + opening + ">" + formatInlineMarkdown(trimmed) + "</p>");
  }

  flushTable();
  flushList();
  flushQuote();
  if (inCode) html.push(`<pre>${escapeHtml(codeLines.join("\n"))}</pre>`);
  return html.join("");
}

export function createDrawerController({ sheetBody, appState, apiPost, onStateUpdate, showToast, switchToBuilder, onArchive, openBookmarkModal, openConnectPanel, setModelSource, getModelSource, onAuthStatus }) {
  const uiState = {
    creatingSessionType: null, // null | "rp" | "chat"
    preselectedWorldId: null,
    preselectedModuleId: null,
    trpgGen: null, // null | { system: "coc7"|"dnd5e", preview: null | { character, markdown } }
    editingChar: null, // null | { isNew, roleType, id, ... }
    editingWorld: null, // null | { isNew, id, ... }
    expandedIds: new Set(),
    usageRows: null,
    usage: { status: "idle", rows: null, source: null, checkedAt: null, usageStatus: null, authStatus: null, error: null, httpStatus: 0, startedAt: 0, ctrl: null },
    doctor: { status: "idle", report: null, error: null, httpStatus: 0, startedAt: 0 },
    loadingTimer: null,
    qrData: null,
    doctorData: null,
    updateInfo: null,
    importOpen: false,
    lastImportReport: null,
    archiveView: {
      file: null,
      offset: 0,
      limit: 8,
      query: "",
      loading: false,
      result: null,
      error: null,
    },
    bookmarkView: {
      category: "ALL",
      query: "",
      managingCats: false,
    },
  };

  function getActiveCampaign(data) {
    const camps = data.campaigns || [];
    return camps.find((c) => c.id === _oc(data.server, (_v292) => _v292.activeCampaignId)) || camps[0] || null;
  }

  function getActivePc(data) {
    const pcs = _oc(data.characters, (_v293) => _v293.pcs) || [];
    const activeKey = _oc(data.server, (_v294) => _v294.activePcKey);
    if (activeKey) {
      const found = pcs.find((c) => c.key === activeKey);
      if (found) return found;
    }
    const sys = _oc(data.server, (_v295) => _v295.rulesystem) || "narrative";
    return pcs.find((c) => (_oc(c.frontmatter, (_v296) => _v296.system) || "narrative") === sys) || pcs[0] || null;
  }

  function renderSessionsTab(data) {
    const camps = data.campaigns || [];
    const chats = data.chats || [];
    const pcs = _oc(data.characters, (_v297) => _v297.pcs) || [];
    const npcs = _oc(data.characters, (_v298) => _v298.npcs) || [];
    const allChars = [...pcs, ...npcs];
    const worldList = data.world || [];
    const modules = data.modules || [];

    const selectedMod = uiState.preselectedModuleId
      ? modules.find((m) => m.id === uiState.preselectedModuleId) || null
      : null;

    const createFormHtml = uiState.creatingSessionType === "rp"
      ? `
        <div class="form-card">
          <div class="info-head"><h3>${svgIcon("i-masks")}${escapeHtml(t("dNewRpTitle"))}</h3><button class="btn-xs" id="cancelCreateSess">${escapeHtml(t("dlgCancel"))}</button></div>
          <div class="form-field">
            <label>${escapeHtml(t("dRuleSystem"))}</label>
            <select id="newRpRuleSystem">
              <option value="narrative" ${(!selectedMod || selectedMod.system === "narrative") && !uiState.preselectedModuleId ? "selected" : ""}>${escapeHtml(t("dSysNarrative"))}</option>
              <option value="coc7" ${_oc(selectedMod, (_v260) => _v260.system) === "coc7" ? "selected" : ""}>${escapeHtml(t("dSysCoc"))}</option>
              <option value="dnd5e" ${_oc(selectedMod, (_v261) => _v261.system) === "dnd5e" ? "selected" : ""}>${escapeHtml(t("dSysDnd"))}</option>
            </select>
          </div>
          ${modules.length > 0 ? `
            <div class="form-field">
              <label>${escapeHtml(t("dModuleLabel"))}</label>
              <select id="newRpModuleSelect">
                <option value="">${escapeHtml(t("dNoModule"))}</option>
                ${modules.map((m) => `<option value="${escapeHtml(m.id)}" ${uiState.preselectedModuleId === m.id ? "selected" : ""}>[${m.system === "coc7" ? "CoC 7e" : "D&D 5e"}] ${escapeHtml(m.title)}</option>`).join("")}
              </select>
            </div>
          ` : ""}
          <div class="form-field"><label>${escapeHtml(t("dSaveNameLabel"))}</label><input id="newRpTitle" value="${escapeHtml(_oc(selectedMod, (_v262) => _v262.title) || "")}" placeholder="${escapeHtml(t("dSaveNamePh"))}" /></div>
          <div class="form-field">
            <label>${escapeHtml(t("dCastLabel"))}</label>
            <div class="check-grid" id="newRpCharChecks">
              ${allChars.map((c) => {
                const sysTag = _oc(c.frontmatter, (_v264) => _v264.system) ? `·${escapeHtml(c.frontmatter.system)}` : "";
                const checked = selectedMod ? (c.roleType === "pc" && _oc(c.frontmatter, (_v265) => _v265.system) === selectedMod.system) : true;
                return `<label class="check-pill"><input type="checkbox" value="${escapeHtml(c.key)}" ${checked ? "checked" : ""} />${escapeHtml(_oc(c.frontmatter, (_v263) => _v263.name) || c.id)} (${escapeHtml(String(c.roleType || "").toUpperCase())}${sysTag})</label>`;
              }).join("")}
            </div>
          </div>
          <div class="form-field">
            <label>${escapeHtml(t("dWorldLabel"))}</label>
            <div class="check-grid" id="newRpWorldChecks">
              ${worldList.map((w) => {
                const checked = uiState.preselectedWorldId ? w.id === uiState.preselectedWorldId : (!selectedMod && w.enabled);
                const tag = w.enabled ? "" : ` [${t("dDraftTag")}]`;
                return `<label class="check-pill"><input type="checkbox" value="${escapeHtml(w.id)}" ${checked ? "checked" : ""} />${escapeHtml(w.title)}${tag}</label>`;
              }).join("")}
            </div>
          </div>
          <div class="form-field"><label>${escapeHtml(t("dOpeningLabel"))}</label><textarea id="newRpOpening" placeholder="${escapeHtml(t("dOpeningPh"))}">${escapeHtml(_oc(selectedMod, (_v266) => _v266.openingPrompt) || "")}</textarea></div>
          <label class="check-pill" style="margin-bottom:6px;width:100%;justify-content:flex-start;">
            <input type="checkbox" id="newRpAutoPc" checked /> ${escapeHtml(t("dAutoPc"))}
          </label>
          <label class="check-pill" style="margin-bottom:10px;width:100%;justify-content:flex-start;">
            <input type="checkbox" id="newRpAutoGen" checked /> ${escapeHtml(t("dAutoGen"))}
          </label>
          <button class="btn-sm primary" id="submitCreateRp" type="button" style="width:100%;">${svgIcon("i-bolt")}${escapeHtml(t("dCreateRp"))}</button>
        </div>
      `
      : uiState.creatingSessionType === "chat"
      ? `
        <div class="form-card">
          <div class="info-head"><h3>${svgIcon("i-chat")}${escapeHtml(t("dNewChat"))}</h3><button class="btn-xs" id="cancelCreateSess">${escapeHtml(t("dlgCancel"))}</button></div>
          <div class="form-field"><label>${escapeHtml(t("dChatTitleLabel"))}</label><input id="newChatTitle" placeholder="${escapeHtml(t("dChatTitlePh"))}" /></div>
          <button class="btn-sm primary" id="submitCreateChat" type="button" style="width:100%;">${escapeHtml(t("dCreateChat"))}</button>
        </div>
      `
      : "";

    const modulesHtml = modules.map((m) => {
      const sysLabel = m.system === "coc7" ? "CoC 7e" : m.system === "dnd5e" ? "D&D 5e" : t("dSysNarrShort");
      const expanded = uiState.expandedIds.has(`mod:${m.id}`);
      return `
        <div class="info-block">
          <div class="info-head">
            <h3>${svgIcon("i-scroll")}${escapeHtml(m.title)}</h3>
            <span class="module-tag ${escapeHtml(m.system)}">${escapeHtml(sysLabel)}</span>
          </div>
          <div class="module-meta">
            ${m.era ? `<span class="module-tag">${escapeHtml(m.era)}</span>` : ""}
            ${m.difficulty ? `<span class="module-tag">${escapeHtml(m.difficulty)}</span>` : ""}
            ${m.duration ? `<span class="module-tag">${escapeHtml(m.duration)}</span>` : ""}
          </div>
          <div class="info-sub" style="margin-bottom:6px;">${escapeHtml(m.summary || "")}</div>
          ${expanded ? `<div class="story-card" style="padding:10px;margin:8px 0;">${renderMarkdown(m.playerBody)}</div>` : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="mod:${escapeHtml(m.id)}">${escapeHtml(expanded ? t("dHideIntro") : t("dShowIntro"))}</button>
            <button class="btn-xs" data-wizard-module="${escapeHtml(m.id)}">${escapeHtml(t("dCustomStart"))}</button>
            <button class="btn-xs accent" data-quick-module="${escapeHtml(m.id)}">${svgIcon("i-bolt")}${escapeHtml(t("dQuickStart"))}</button>
          </div>
        </div>
      `;
    }).join("");

    const campsHtml = camps.map((c) => {
      const isActive = appState.activeChannel === c.id;
      const isCurrentCamp = _oc(data.server, (_v299) => _v299.activeCampaignId) === c.id;
      const charCount = Array.isArray(c.selectedCharacters) && c.selectedCharacters.length > 0 ? c.selectedCharacters.length : t("dAll");
      const worldCount = Array.isArray(c.selectedWorldbooks) && c.selectedWorldbooks.length > 0 ? c.selectedWorldbooks.length : t("dDefault");
      const sysBadge = c.rulesystem === "coc7" ? '<span class="module-tag coc7">CoC 7e</span>' : c.rulesystem === "dnd5e" ? '<span class="module-tag dnd5e">D&D 5e</span>' : "";
      return `
        <div class="info-block ${isActive ? "active-card" : ""}">
          <div class="info-head">
            <h3>${svgIcon("i-masks")}${escapeHtml(c.title)} ${sysBadge} ${c.jobStatus === "running" ? escapeHtml(t("thinkingRp")) : c.jobStatus === "failed" ? escapeHtml(t("errTitle")) : ""} ${isActive ? `<small style="color:var(--success)">${escapeHtml(t("dCurrent"))}</small>` : isCurrentCamp ? `<small style="color:var(--text-muted)">${escapeHtml(t("dActiveSave"))}</small>` : ""}</h3>
          </div>
          <div class="info-sub">${escapeHtml(tr("dSaveMeta", { c: charCount, w: worldCount }))}${c.moduleId ? ` · ${escapeHtml(t("dModule"))}${escapeHtml(c.moduleId)}` : ""}</div>
          <div class="card-actions">
            <button class="btn-xs accent" data-switch-sess="${escapeHtml(c.id)}">${escapeHtml(isActive ? t("dInCurrent") : t("dSwitchTo"))}</button>
            <button class="btn-xs" data-fork-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">${svgIcon("i-branch")}${escapeHtml(t("fork"))}</button>
            <button class="btn-xs" data-rename-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">${escapeHtml(t("dRename"))}</button>
            ${camps.length > 1 ? `<button class="btn-xs danger" data-delete-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">${escapeHtml(t("deleteOk"))}</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    const chatsHtml = chats.map((c) => {
      const isActive = appState.activeChannel === c.id;
      return `
        <div class="info-block ${isActive ? "active-card" : ""}">
          <div class="info-head">
            <h3>${escapeHtml(c.title)} ${isActive ? `<small style="color:var(--success)">${escapeHtml(t("dCurrent"))}</small>` : ""}</h3>
          </div>
          <div class="info-sub">${escapeHtml(tr("dMsgCount", { n: _oc(c.messages, (_v267) => _v267.length) || 0 }))}</div>
          <div class="card-actions">
            <button class="btn-xs accent" data-switch-sess="${escapeHtml(c.id)}">${escapeHtml(isActive ? t("dInCurrent") : t("dEnterChat"))}</button>
            <button class="btn-xs" data-rename-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">${escapeHtml(t("dRename"))}</button>
            <button class="btn-xs danger" data-delete-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">${escapeHtml(c.id === "chat:default" ? t("dClear") : t("deleteOk"))}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="openNewRpBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dNewRpBtn"))}</button>
        <button class="btn-sm" id="openNewChatBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dNewChat"))}</button>
      </div>
      ${createFormHtml}
      ${modulesHtml ? `<div class="info-sub" style="margin:6px 0;">${svgIcon("i-dice")}${escapeHtml(t("dModulesIntro"))}</div>${modulesHtml}` : ""}
      <div class="info-sub" style="margin:10px 0 6px;">${svgIcon("i-masks")}${escapeHtml(t("dSavesIntro"))}</div>
      ${campsHtml}
      <div class="info-sub" style="margin:12px 0 6px;">${svgIcon("i-chat")}${escapeHtml(t("dChatsIntro"))}</div>
      ${chatsHtml}
    `;

    _oc(document.getElementById("openNewRpBtn"), (_v300) => _v300.addEventListener("click", () => {
      uiState.preselectedModuleId = null;
      uiState.creatingSessionType = uiState.creatingSessionType === "rp" ? null : "rp";
      render("sessions");
    }));
    _oc(document.getElementById("openNewChatBtn"), (_v301) => _v301.addEventListener("click", () => {
      uiState.creatingSessionType = uiState.creatingSessionType === "chat" ? null : "chat";
      render("sessions");
    }));
    _oc(document.getElementById("cancelCreateSess"), (_v302) => _v302.addEventListener("click", () => {
      uiState.creatingSessionType = null;
      uiState.preselectedModuleId = null;
      render("sessions");
    }));
    _oc(document.getElementById("newRpModuleSelect"), (_v303) => _v303.addEventListener("change", (ev) => {
      uiState.preselectedModuleId = ev.target.value || null;
      render("sessions");
    }));

    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        render("sessions");
      });
    });

    sheetBody.querySelectorAll("[data-wizard-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.creatingSessionType = "rp";
        uiState.preselectedModuleId = btn.dataset.wizardModule;
        render("sessions");
      });
    });

    sheetBody.querySelectorAll("[data-quick-module]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const modId = btn.dataset.quickModule;
          showToast(t("dRolling"));
          const json = await apiPost("/api/sessions/create", {
            type: "rp",
            moduleId: modId,
            autoCreatePc: true,
            autoGenerateOpening: true,
          });
          uiState.creatingSessionType = null;
          uiState.preselectedModuleId = null;
          onStateUpdate(json, json.session.id, true);
          _oc(document.getElementById("sheetBackdrop"), (_v304) => _v304.classList.add("hidden"));
          showToast(json.openingSkipped ? t("openingSkipped") : actionToast(json, "dStarted"));
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    _oc(document.getElementById("submitCreateRp"), (_v305) => _v305.addEventListener("click", async () => {
      try {
        const title = _oc(document.getElementById("newRpTitle"), (_v306) => _v306.value.trim());
        const rulesystem = _oc(document.getElementById("newRpRuleSystem"), (_v307) => _v307.value) || "narrative";
        const moduleId = _oc(document.getElementById("newRpModuleSelect"), (_v308) => _v308.value) || null;
        const openingPrompt = _oc(document.getElementById("newRpOpening"), (_v309) => _v309.value.trim());
        const autoCreatePc = Boolean(_oc(document.getElementById("newRpAutoPc"), (_v310) => _v310.checked));
        const autoGenerateOpening = Boolean(_oc(document.getElementById("newRpAutoGen"), (_v311) => _v311.checked));
        const selectedCharacters = [...document.querySelectorAll("#newRpCharChecks input:checked")].map((i) => i.value);
        const selectedWorldbooks = [...document.querySelectorAll("#newRpWorldChecks input:checked")].map((i) => i.value);
        const json = await apiPost("/api/sessions/create", {
          type: "rp",
          title,
          rulesystem,
          moduleId,
          autoCreatePc,
          selectedCharacters,
          selectedWorldbooks,
          openingPrompt,
          autoGenerateOpening,
        });
        uiState.creatingSessionType = null;
        uiState.preselectedWorldId = null;
        uiState.preselectedModuleId = null;
        onStateUpdate(json, json.session.id, true);
        if (autoGenerateOpening) {
          _oc(document.getElementById("sheetBackdrop"), (_v312) => _v312.classList.add("hidden"));
        }
        showToast(json.openingSkipped ? t("openingSkipped") : actionToast(json, "msgSaveCreated"));
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("submitCreateChat"), (_v313) => _v313.addEventListener("click", async () => {
      const title = _oc(document.getElementById("newChatTitle"), (_v314) => _v314.value.trim());
      const json = await apiPost("/api/sessions/create", { type: "chat", title });
      uiState.creatingSessionType = null;
      onStateUpdate(json, json.session.id, true);
      showToast(actionToast(json, "msgChatCreated"));
    }));

    sheetBody.querySelectorAll("[data-switch-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.switchSess;
        const json = await apiPost("/api/channel", { channel: id });
        onStateUpdate(json, id, true);
        showToast(t("dSwitched"));
      });
    });

    sheetBody.querySelectorAll("[data-fork-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.forkSess;
        const baseTitle = btn.dataset.curTitle || t("defaultCampaign");
        const turnInput = await uiPrompt({ title: t("forkPickTitle"), body: tr("forkPickBody", { title: baseTitle }), value: "0", inputType: "number", min: 0, inputmode: "numeric" });
        if (turnInput === null) return;
        const targetTurn = Math.max(0, Math.round(Number(turnInput) || 0));
        const forkTitle = await uiPrompt({ title: tr("forkTitle", { n: targetTurn }), body: t("forkBody"), value: tr("forkDefaultName", { title: baseTitle, n: targetTurn }), okText: t("forkOk") });
        if (forkTitle === null) return;
        try {
          const json = await apiPost("/api/sessions/fork", { sourceCampaignId: id, targetTurn, title: forkTitle.trim() });
          onStateUpdate(json, _oc(json.session, (_v315) => _v315.id) || null, true);
          showToast(tr("forkDoneNamed", { n: targetTurn, title: forkTitle.trim() || _oc(json.session, (s) => s.title) || baseTitle }));
        } catch (err) { showToast(forkErrorText(err)); }
      });
    });

    sheetBody.querySelectorAll("[data-rename-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.renameSess;
        const nextTitle = await uiPrompt({ title: t("renameSessTitle"), value: btn.dataset.curTitle || "", okText: t("dlgSave") });
        if (!nextTitle || !nextTitle.trim()) return;
        const json = await apiPost("/api/sessions/rename", { id, title: nextTitle.trim() });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgRenamed", { title: nextTitle.trim() }));
      });
    });

    sheetBody.querySelectorAll("[data-delete-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.deleteSess;
        const okDel = await uiConfirm({ title: t("deleteSessTitle"), body: tr("deleteSessBody", { title: btn.dataset.curTitle || id }), okText: t("deleteOk"), danger: true });
        if (!okDel) return;
        const json = await apiPost("/api/sessions/delete", { id });
        onStateUpdate(json, _oc(json.server, (_v316) => _v316.activeChannel), true);
        showToast(actionToast(json, "msgDeleted"));
      });
    });
  }

  function renderCharsTab(data) {
    const pcs = _oc(data.characters, (_v317) => _v317.pcs) || [];
    const npcs = _oc(data.characters, (_v318) => _v318.npcs) || [];
    const allChars = [...pcs, ...npcs];
    const camp = getActiveCampaign(data);
    const attachedSet = new Set(_oc(camp, (_v319) => _v319.selectedCharacters) || []);
    const cocOccs = data.cocOccupations || [];
    const dndClasses = data.dndClasses || [];

    const trpgGenHtml = uiState.trpgGen
      ? (() => {
          const g = uiState.trpgGen;
          const isDnd = g.system === "dnd5e";
          const preview = g.preview;
          const previewSummary = _oc(preview, (_v320) => _v320.character)
            ? (isDnd
                ? `<div class="story-card" style="padding:10px;margin:8px 0;font-size:13px;">
                    <strong>${escapeHtml(preview.character.name)}</strong>（${escapeHtml(preview.character.race)} ${escapeHtml(preview.character.class_name || preview.character.className || "")} Lv.1）<br/>
                    HP ${escapeHtml(preview.character.hp)}/${escapeHtml(preview.character.max_hp)} · AC ${escapeHtml(preview.character.ac)} · ${escapeHtml(t("dInit"))} ${escapeHtml((_nn(preview.character.initiative_mod, () => 0)) >= 0 ? "+" : "")}${escapeHtml(_nn(preview.character.initiative_mod, () => 0))}<br/>
                    ${escapeHtml(t("dStr"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v268) => _v268.STR), () => 10))} ${escapeHtml(t("dDex"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v269) => _v269.DEX), () => 10))} ${escapeHtml(t("dCon"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v270) => _v270.CON), () => 10))} ${escapeHtml(t("dInt"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v271) => _v271.INT), () => 10))} ${escapeHtml(t("dWis"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v272) => _v272.WIS), () => 10))} ${escapeHtml(t("dCha"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v273) => _v273.CHA), () => 10))}
                  </div>`
                : `<div class="story-card" style="padding:10px;margin:8px 0;font-size:13px;">
                    <strong>${escapeHtml(preview.character.name)}</strong>（${escapeHtml(preview.character.occupation)} · ${escapeHtml(tr("dAgeYears", { n: preview.character.age }))}）<br/>
                    HP ${escapeHtml(preview.character.hp)}/${escapeHtml(preview.character.max_hp)} · SAN ${escapeHtml(preview.character.san)}/99 · MP ${escapeHtml(preview.character.mp)} · ${escapeHtml(t("qsLuck"))} ${escapeHtml(preview.character.luck)}<br/>
                    ${escapeHtml(t("cStr"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v274) => _v274.STR), () => 50))} ${escapeHtml(t("cCon"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v275) => _v275.CON), () => 50))} ${escapeHtml(t("cDex"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v276) => _v276.DEX), () => 50))} ${escapeHtml(t("cPow"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v277) => _v277.POW), () => 50))} ${escapeHtml(t("cInt"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v278) => _v278.INT), () => 50))} ${escapeHtml(t("cEdu"))} ${escapeHtml(_nn(_oc(preview.character.stats, (_v279) => _v279.EDU), () => 50))}
                  </div>`)
            : "";
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>${svgIcon("i-dice")}${escapeHtml(t("dTrpgGenTitle"))}</h3>
                <button class="btn-xs" id="cancelTrpgGen">${escapeHtml(t("dClose"))}</button>
              </div>
              <div class="toolbar-row" style="margin-bottom:8px;">
                <button class="btn-sm ${!isDnd ? "primary" : ""}" id="trpgSysCoc" type="button">${svgIcon("i-user")}CoC 7e · ${escapeHtml(t("qsInvestigator"))}</button>
                <button class="btn-sm ${isDnd ? "primary" : ""}" id="trpgSysDnd" type="button">${svgIcon("i-shield")}D&amp;D 5e · ${escapeHtml(t("qsAdventurer"))}</button>
              </div>
              <div class="form-field"><label>${escapeHtml(t("dCharNameLabel"))}</label><input id="trpgCharName" value="${escapeHtml(g.name || "")}" placeholder="${escapeHtml(isDnd ? t("dCharNamePhDnd") : t("dCharNamePhCoc"))}" /></div>
              ${isDnd
                ? `
                  <div class="form-field">
                    <label>${escapeHtml(t("dClassLabel"))}</label>
                    <select id="trpgDndClass">
                      ${dndClasses.map((c) => `<option value="${escapeHtml(c.key)}" ${g.classKey === c.key ? "selected" : ""}>${escapeHtml(c.name || c.label)} (HP d${c.hitDie})</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-field"><label>${escapeHtml(t("dRaceLabel"))}</label><input id="trpgDndRace" value="${escapeHtml(g.race || t("dRaceHuman"))}" /></div>
                `
                : `
                  <div class="form-field">
                    <label>${escapeHtml(t("dOccLabel"))}</label>
                    <select id="trpgCocOcc">
                      ${cocOccs.map((o) => `<option value="${escapeHtml(o.key)}" ${g.occupationKey === o.key ? "selected" : ""}>${escapeHtml(o.name || o.label)}</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-field"><label>${escapeHtml(t("dAgeLabel"))}</label><input id="trpgCocAge" type="number" min="15" max="80" value="${escapeHtml(_nn(g.age, () => 26))}" /></div>
                `}
              <div class="toolbar-row" style="margin-bottom:6px;">
                <button class="btn-sm" id="trpgRollPreviewBtn" type="button">${svgIcon("i-dice")}${escapeHtml(t("dRollPreview"))}</button>
                <button class="btn-sm primary" id="trpgSaveCharBtn" type="button">${svgIcon("i-check")}${escapeHtml(t("dSaveGenChar"))}</button>
              </div>
              ${previewSummary}
            </div>
          `;
        })()
      : "";

    const formHtml = uiState.editingChar
      ? (() => {
          const e = uiState.editingChar;
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>${e.isNew ? `${svgIcon("i-plus")}${escapeHtml(t("dNewCharTitle"))}` : `${svgIcon("i-rewrite")}${escapeHtml(tr("dEditNamed", { name: e.name || e.id }))}`}</h3>
                <button class="btn-xs" id="cancelCharEdit">${escapeHtml(t("dlgCancel"))}</button>
              </div>
              <div class="form-field">
                <label>${escapeHtml(t("dCharType"))}</label>
                <select id="charRoleType" ${e.isNew ? "" : "disabled"}>
                  <option value="npc" ${e.roleType === "npc" ? "selected" : ""}>${escapeHtml(t("dTypeNpc"))}</option>
                  <option value="pc" ${e.roleType === "pc" ? "selected" : ""}>${escapeHtml(t("dTypePc"))}</option>
                </select>
              </div>
              <div class="form-field"><label>${escapeHtml(t("dNameLabel"))}</label><input id="charName" value="${escapeHtml(e.name || "")}" placeholder="${escapeHtml(t("dNamePh"))}" /></div>
              <div class="form-field"><label>${escapeHtml(t("dFileIdLabel"))}</label><input id="charId" value="${escapeHtml(e.id || "")}" ${e.isNew ? "" : "disabled"} placeholder="${escapeHtml(t("dEgPrefix"))}lin-xi" /></div>
              ${e.rawOverride !== undefined
                ? `<div class="form-field"><label>${escapeHtml(t("dRawMd"))}</label><textarea id="charRawOverride" style="min-height:180px;">${escapeHtml(e.rawOverride)}</textarea></div>`
                : `
                  <div class="form-field"><label>${escapeHtml(t("dRoleLabel"))}</label><input id="charOccupation" value="${escapeHtml(e.occupation || "")}" placeholder="${escapeHtml(t("dRolePh"))}" /></div>
                  <div class="form-field"><label>${escapeHtml(t("dWhereLabel"))}</label><input id="charLocation" value="${escapeHtml(e.location || "")}" placeholder="${escapeHtml(t("dWherePh"))}" /></div>
                  <div class="form-field"><label>${escapeHtml(t("dLookLabel"))}</label><input id="charAppearance" value="${escapeHtml(e.appearance || "")}" placeholder="${escapeHtml(t("dLookPh"))}" /></div>
                  <div class="form-field"><label>${escapeHtml(t("dPersonaLabel"))}</label><textarea id="charPersonality" placeholder="${escapeHtml(t("dPersonaPh"))}">${escapeHtml(e.personality || "")}</textarea></div>
                  <div class="form-field"><label>${escapeHtml(t("dSpeechLabel"))}</label><textarea id="charSpeech" placeholder="${escapeHtml(t("dSpeechPh"))}">${escapeHtml(e.speech || "")}</textarea></div>
                  <div class="form-field"><label>${escapeHtml(t("dSecretLabel"))}</label><textarea id="charSecrets" placeholder="${escapeHtml(t("dSecretPh"))}">${escapeHtml(e.secrets || "")}</textarea></div>
                `
              }
              <button class="btn-sm primary" id="submitCharSave" type="button" style="width:100%;">${svgIcon("i-check")}${escapeHtml(t("dSaveCharTo"))} <code>characters/</code></button>
            </div>
          `;
        })()
      : "";

    const cardsHtml = allChars.map((c) => {
      const fm = c.frontmatter || {};
      const isAttached = attachedSet.size === 0 || attachedSet.has(c.key);
      const isActivePc = c.roleType === "pc" && _oc(data.server, (_v321) => _v321.activePcKey) === c.key;
      const expanded = uiState.expandedIds.has(`char:${c.key}`);
      let subText;
      if (c.roleType === "pc" && fm.system === "coc7") {
        subText = `CoC 7e ${t("qsProtagonist")} · ${fm.occupation || ""} · HP ${_nn(fm.hp, () => "--")}/${_nn(fm.max_hp, () => "--")} · SAN ${_nn(fm.san, () => "--")} · ${t("qsLuck")} ${_nn(fm.luck, () => "--")}`;
      } else if (c.roleType === "pc" && fm.system === "dnd5e") {
        subText = `D&D 5e ${t("qsProtagonist")} · ${fm.class_name || fm.class || fm.occupation || ""} Lv.${_nn(fm.level, () => 1)} · HP ${_nn(fm.hp, () => "--")}/${_nn(fm.max_hp, () => "--")} · AC ${_nn(fm.ac, () => "--")}`;
      } else {
        subText = c.roleType === "pc"
          ? `${t("qsProtagonist")} · ${fm.occupation || ""} · ${t("qsEnergy")} ${_nn(fm.energy, () => "--")}/${_nn(fm.max_energy, () => 100)}`
          : `NPC · ${fm.occupation || ""} · ${t("dAffinity")} ${_nn(fm.affinity, () => 0)}`;
      }

      return `
        <div class="info-block ${isAttached ? "active-card" : ""}">
          <div class="info-head">
            <h3>${svgIcon(c.roleType === "pc" ? "i-user" : "i-masks")}${escapeHtml(fm.name || c.id)} ${isActivePc ? `<small style="color:var(--success)">${escapeHtml(t("dActivePc"))}</small>` : ""}</h3>
            <span class="btn-xs">${escapeHtml(isAttached ? t("dAttached") : t("dNotAttached"))}</span>
          </div>
          <div class="info-sub">${escapeHtml(subText)} · ${escapeHtml(c.filename)}</div>
          ${expanded ? `<div class="story-card" style="padding:10px;margin:8px 0;">${renderMarkdown(c.body)}</div>` : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="char:${escapeHtml(c.key)}">${escapeHtml(expanded ? t("dHideDetail") : t("dViewProfile"))}</button>
            <button class="btn-xs accent" data-toggle-char="${escapeHtml(c.key)}">${escapeHtml(isAttached && attachedSet.size > 0 ? t("dDetach") : t("dAttach"))}</button>
            ${c.roleType === "pc" && !isActivePc ? `<button class="btn-xs accent" data-set-active-pc="${escapeHtml(c.key)}">${escapeHtml(t("dSetActivePc"))}</button>` : ""}
            <button class="btn-xs" data-solo-start="${escapeHtml(c.key)}" data-char-name="${escapeHtml(fm.name || c.id)}">${escapeHtml(t("dSoloStart"))}</button>
            <button class="btn-xs" data-edit-char="${escapeHtml(c.key)}">${escapeHtml(t("dEdit"))}</button>
            <button class="btn-xs danger" data-del-char="${escapeHtml(c.roleType)}:${escapeHtml(c.id)}">${escapeHtml(t("deleteOk"))}</button>
          </div>
        </div>
      `;
    }).join("");

    const importBoxHtml = uiState.importOpen || uiState.lastImportReport
      ? (() => {
          const rep = uiState.lastImportReport;
          const repHtml = rep
            ? `
              <div class="story-card" style="padding:10px;margin-top:8px;font-size:12.5px;">
                <div><strong>${svgIcon("i-check")}${escapeHtml(tr("dImportReport", { title: rep.title }))}</strong> (${escapeHtml(rep.sourceSpec)})</div>
                ${(rep.outputs || []).map((o) => `<div style="color:var(--success)">${escapeHtml(tr("dWritten", { f: o.filename }))}</div>`).join("")}
                ${(rep.warnings || []).map((w) => `<div style="color:var(--accent)">${svgIcon("i-alert")}${escapeHtml(w)}</div>`).join("")}
                ${(rep.unsupported || []).map((u) => `<div style="color:var(--accent)">${svgIcon("i-info")}${escapeHtml(t("dUnsupported"))}${escapeHtml(u)}</div>`).join("")}
              </div>
            `
            : "";
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>${svgIcon("i-folder")}${escapeHtml(t("dImportTitle"))}</h3>
                <button class="btn-xs" id="closeImportBox">${escapeHtml(t("dClose"))}</button>
              </div>
              <div class="info-sub">${escapeHtml(t("dImportSub"))} <code>imports/</code></div>
              <div class="form-field">
                <input type="file" id="stImportFile" accept=".png,.json" />
              </div>
              <div class="toolbar-row" style="margin-bottom:0;">
                <button class="btn-sm primary" id="submitStImportBtn" type="button">${svgIcon("i-bolt")}${escapeHtml(t("dImportGo"))}</button>
                <button class="btn-sm" id="agentImportGuideBtn" type="button">${svgIcon("i-chat")}${escapeHtml(t("dImportAgent"))}</button>
              </div>
              ${repHtml}
            </div>
          `;
        })()
      : "";

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="trpgGenBtn" type="button">${svgIcon("i-dice")}${escapeHtml(t("dRollChar"))}</button>
        <button class="btn-sm" id="toggleImportBtn" type="button">${svgIcon("i-folder")}${escapeHtml(t("dImportBtnShort"))}</button>
        <button class="btn-sm" id="newCharFormBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dManualNew"))}</button>
        <button class="btn-sm" id="aiCharBtn" type="button">${svgIcon("i-spark")}${escapeHtml(t("dAiChar"))}</button>
      </div>
      ${importBoxHtml}
      ${trpgGenHtml}
      ${formHtml}
      ${cardsHtml || `<div class="info-block">${escapeHtml(t("dNoChars"))}</div>`}
    `;

    _oc(document.getElementById("toggleImportBtn"), (_v322) => _v322.addEventListener("click", () => {
      uiState.importOpen = !uiState.importOpen;
      render("chars");
    }));
    _oc(document.getElementById("closeImportBox"), (_v323) => _v323.addEventListener("click", () => {
      uiState.importOpen = false;
      uiState.lastImportReport = null;
      render("chars");
    }));
    _oc(document.getElementById("agentImportGuideBtn"), (_v324) => _v324.addEventListener("click", () => {
      switchToBuilder(t("dBuilderImport"));
    }));
    _oc(document.getElementById("submitStImportBtn"), (_v325) => _v325.addEventListener("click", async () => {
      const inp = document.getElementById("stImportFile");
      const file = _oc(inp, (_v326) => _oc(_v326.files, (_v327) => _v327[0]));
      if (!file) return showToast(t("dPickPngJson"));
      try {
        showToast(t("dImporting"));
        const b64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error(t("dLocalReadFail")));
          reader.readAsDataURL(file);
        });
        const json = await apiPost("/api/import", {
          filename: file.name,
          base64: b64,
          kindHint: "auto",
        });
        uiState.lastImportReport = json.report;
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgImported"));
      } catch (err) {
        showToast(err.message);
      }
    }));

    _oc(document.getElementById("trpgGenBtn"), (_v328) => _v328.addEventListener("click", () => {
      const curSys = _oc(data.server, (_v329) => _v329.rulesystem) === "dnd5e" ? "dnd5e" : "coc7";
      uiState.trpgGen = uiState.trpgGen ? null : { system: curSys, occupationKey: "detective", classKey: "rogue", age: 26, race: t("dRaceHuman"), name: "", preview: null };
      render("chars");
    }));
    _oc(document.getElementById("cancelTrpgGen"), (_v330) => _v330.addEventListener("click", () => {
      uiState.trpgGen = null;
      render("chars");
    }));
    _oc(document.getElementById("trpgSysCoc"), (_v331) => _v331.addEventListener("click", () => {
      if (uiState.trpgGen) {
        uiState.trpgGen.system = "coc7";
        uiState.trpgGen.preview = null;
        render("chars");
      }
    }));
    _oc(document.getElementById("trpgSysDnd"), (_v332) => _v332.addEventListener("click", () => {
      if (uiState.trpgGen) {
        uiState.trpgGen.system = "dnd5e";
        uiState.trpgGen.preview = null;
        render("chars");
      }
    }));
    const collectTrpgForm = (save) => ({
      system: _oc(uiState.trpgGen, (_v333) => _v333.system) || "coc7",
      name: _oc(document.getElementById("trpgCharName"), (_v334) => _v334.value.trim()),
      occupationKey: _oc(document.getElementById("trpgCocOcc"), (_v335) => _v335.value) || "detective",
      age: Number(_oc(document.getElementById("trpgCocAge"), (_v336) => _v336.value) || 26),
      classKey: _oc(document.getElementById("trpgDndClass"), (_v337) => _v337.value) || "rogue",
      race: _oc(document.getElementById("trpgDndRace"), (_v338) => _v338.value.trim()) || t("dRaceHuman"),
      useStandardArray: true,
      save,
      bindToActiveCampaign: true,
    });
    _oc(document.getElementById("trpgRollPreviewBtn"), (_v339) => _v339.addEventListener("click", async () => {
      try {
        const payload = collectTrpgForm(false);
        uiState.trpgGen = { ...uiState.trpgGen, ...payload };
        const json = await apiPost("/api/trpg/generate-char", payload);
        uiState.trpgGen.preview = { character: json.character, markdown: json.markdown };
        render("chars");
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("trpgSaveCharBtn"), (_v340) => _v340.addEventListener("click", async () => {
      try {
        const payload = collectTrpgForm(true);
        if (_oc(uiState.trpgGen, (_v341) => _oc(_v341.preview, (_v342) => _v342.character))) {
          payload.characterOverride = uiState.trpgGen.preview.character;
          payload.markdownOverride = uiState.trpgGen.preview.markdown;
        }
        const json = await apiPost("/api/trpg/generate-char", payload);
        uiState.trpgGen = null;
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgCharGenerated"));
      } catch (err) {
        showToast(err.message);
      }
    }));

    sheetBody.querySelectorAll("[data-set-active-pc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!camp) return;
        const key = btn.dataset.setActivePc;
        const cur = Array.isArray(camp.selectedCharacters) ? [...camp.selectedCharacters] : [];
        if (!cur.includes(key) && cur.length > 0) cur.unshift(key);
        const json = await apiPost("/api/sessions/bindings", {
          id: camp.id,
          activePcKey: key,
          ...(cur.length > 0 ? { selectedCharacters: cur } : {}),
        });
        onStateUpdate(json, null, false);
        showToast(t("dPcSwitched"));
      });
    });

    _oc(document.getElementById("newCharFormBtn"), (_v343) => _v343.addEventListener("click", () => {
      uiState.editingChar = { isNew: true, roleType: "npc", id: "", name: "" };
      render("chars");
    }));
    _oc(document.getElementById("aiCharBtn"), (_v344) => _v344.addEventListener("click", () => {
      switchToBuilder(t("dBuilderNewChar"));
    }));
    _oc(document.getElementById("cancelCharEdit"), (_v345) => _v345.addEventListener("click", () => {
      uiState.editingChar = null;
      render("chars");
    }));
    _oc(document.getElementById("submitCharSave"), (_v346) => _v346.addEventListener("click", async () => {
      const e = uiState.editingChar;
      const payload = e.rawOverride !== undefined
        ? {
            id: e.id,
            roleType: e.roleType,
            rawOverride: _oc(document.getElementById("charRawOverride"), (_v347) => _v347.value) || "",
            attachToActive: e.isNew,
          }
        : {
            id: _oc(document.getElementById("charId"), (_v348) => _v348.value.trim()) || e.id,
            roleType: _oc(document.getElementById("charRoleType"), (_v349) => _v349.value) || e.roleType,
            name: _oc(document.getElementById("charName"), (_v350) => _v350.value.trim()),
            occupation: _oc(document.getElementById("charOccupation"), (_v351) => _v351.value.trim()),
            location: _oc(document.getElementById("charLocation"), (_v352) => _v352.value.trim()),
            appearance: _oc(document.getElementById("charAppearance"), (_v353) => _v353.value.trim()),
            personality: _oc(document.getElementById("charPersonality"), (_v354) => _v354.value.trim()),
            speech: _oc(document.getElementById("charSpeech"), (_v355) => _v355.value.trim()),
            secrets: _oc(document.getElementById("charSecrets"), (_v356) => _v356.value.trim()),
            attachToActive: true,
          };
      const json = await apiPost("/api/characters/save", payload);
      uiState.editingChar = null;
      onStateUpdate(json, null, false);
      showToast(actionToast(json, "msgCharSaved"));
    }));

    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        render("chars");
      });
    });

    sheetBody.querySelectorAll("[data-toggle-char]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!camp) return;
        const key = btn.dataset.toggleChar;
        const cur = Array.isArray(camp.selectedCharacters) && camp.selectedCharacters.length > 0
          ? [...camp.selectedCharacters]
          : allChars.map((c) => c.key);
        const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
        const json = await apiPost("/api/sessions/bindings", { id: camp.id, selectedCharacters: next });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgBindingsSaved"));
      });
    });

    sheetBody.querySelectorAll("[data-solo-start]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.soloStart;
        const name = btn.dataset.charName || key;
        const pcsKeys = pcs.map((p) => p.key);
        const selected = [...new Set([...pcsKeys, key])];
        const target = allChars.find(c => c.key === key);
        const greetings = target && target.frontmatter && target.frontmatter.greetings;
        btn.disabled = true;
        try {
          const json = await apiPost("/api/sessions/create", {
            type: "rp",
            title: tr("dSoloTitle", { name }),
            openingPrompt: Array.isArray(greetings) ? greetings[0] : "",
            selectedCharacters: selected,
            selectedWorldbooks: (data.world || []).filter((w) => w.enabled).map((w) => w.id),
          });
          onStateUpdate(json, json.session.id, false);
          document.getElementById("closeSheetBtn").click();
          document.getElementById("storyViewport").scrollTop = 0;
          showToast(actionToast(json, "msgSaveCreated"));
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
        }
      });
    });

    sheetBody.querySelectorAll("[data-edit-char]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = allChars.find((c) => c.key === btn.dataset.editChar);
        if (!target) return;
        uiState.editingChar = {
          isNew: false,
          roleType: target.roleType,
          id: target.id,
          name: _oc(target.frontmatter, (_v357) => _v357.name) || target.id,
          rawOverride: target.raw,
        };
        render("chars");
      });
    });

    sheetBody.querySelectorAll("[data-del-char]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const [roleType, id] = btn.dataset.delChar.split(":");
        const json = await apiPost("/api/characters/delete", { roleType, id });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgDeleted"));
      });
    });
  }

  function renderWorldTab(data) {
    const worldList = data.world || [];
    const formHtml = uiState.editingWorld
      ? (() => {
          const w = uiState.editingWorld;
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>${w.isNew ? `${svgIcon("i-plus")}${escapeHtml(t("dNewWorldTitle"))}` : `${svgIcon("i-rewrite")}${escapeHtml(tr("dEditNamed", { name: w.title || w.id }))}`}</h3>
                <button class="btn-xs" id="cancelWorldEdit">${escapeHtml(t("dlgCancel"))}</button>
              </div>
              <div class="form-field"><label>${escapeHtml(t("dEntryTitle"))}</label><input id="worldTitle" value="${escapeHtml(w.title || "")}" placeholder="${escapeHtml(t("dEntryTitlePh"))}" /></div>
              <div class="form-field"><label>${escapeHtml(t("dFileIdLabel"))}</label><input id="worldId" value="${escapeHtml(w.id || "")}" ${w.isNew ? "" : "disabled"} placeholder="${escapeHtml(t("dEgPrefix"))}magic-rules" /></div>
              <div class="form-field">
                <label>${escapeHtml(t("dTriggerLabel"))}</label>
                <select id="worldTriggerMode">
                  <option value="constant" ${w.triggerMode !== "keyword" ? "selected" : ""}>${escapeHtml(t("dTriggerConstant"))}</option>
                  <option value="keyword" ${w.triggerMode === "keyword" ? "selected" : ""}>${escapeHtml(t("dTriggerKeyword"))}</option>
                </select>
              </div>
              <div class="form-field"><label>${escapeHtml(t("dKeywordsLabel"))}</label><input id="worldKeywords" value="${escapeHtml((w.keywords || []).join(", "))}" placeholder="${escapeHtml(t("dKeywordsPh"))}" /></div>
              <div class="form-field"><label>${escapeHtml(t("dWorldBodyLabel"))}</label><textarea id="worldBody" style="min-height:140px;" placeholder="${escapeHtml(t("dWorldBodyPh"))}">${escapeHtml(w.body || "")}</textarea></div>
              <button class="btn-sm primary" id="submitWorldSave" type="button" style="width:100%;">${svgIcon("i-check")}${escapeHtml(t("dSaveWorldTo"))} <code>world/</code></button>
            </div>
          `;
        })()
      : "";

    const cardsHtml = worldList.map((w) => {
      const expanded = uiState.expandedIds.has(`world:${w.id}`);
      const modeTag = w.triggerMode === "keyword" && _oc(w.keywords, (_v358) => _v358.length)
        ? `${t("dKeywordsPrefix")}${w.keywords.join(t("dListSep"))}`
        : t("dAlwaysOn");
      return `
        <div class="info-block ${w.enabled ? "active-card" : ""}">
          <div class="info-head">
            <h3>${svgIcon("i-book")}${escapeHtml(w.title)}</h3>
            <button class="btn-xs ${w.enabled ? "accent" : ""}" data-toggle-world="${escapeHtml(w.id)}" data-next-enabled="${!w.enabled}">${escapeHtml(w.enabled ? t("dEnabled") : t("dStopped"))}</button>
          </div>
          <div class="info-sub">${escapeHtml(modeTag)} · ${escapeHtml(w.filename)}</div>
          ${expanded ? `<div class="story-card" style="padding:10px;margin:8px 0;">${renderMarkdown(w.body)}</div>` : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="world:${escapeHtml(w.id)}">${escapeHtml(expanded ? t("dHideContent") : t("dViewFull"))}</button>
            <button class="btn-xs" data-edit-world="${escapeHtml(w.id)}">${escapeHtml(t("dEdit"))}</button>
            <button class="btn-xs danger" data-del-world="${escapeHtml(w.id)}">${escapeHtml(t("deleteOk"))}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="newWorldFormBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dNewWorldTitle"))}</button>
        <button class="btn-sm" id="aiWorldBtn" type="button">${svgIcon("i-spark")}${escapeHtml(t("dAiWorld"))}</button>
      </div>
      ${formHtml}
      ${cardsHtml || `<div class="info-block">${escapeHtml(t("dNoWorlds"))}</div>`}
    `;

    _oc(document.getElementById("newWorldFormBtn"), (_v359) => _v359.addEventListener("click", () => {
      uiState.editingWorld = { isNew: true, id: "", title: "", enabled: true, triggerMode: "constant", keywords: [], body: "" };
      render("world");
    }));
    _oc(document.getElementById("aiWorldBtn"), (_v360) => _v360.addEventListener("click", () => {
      switchToBuilder(t("dBuilderNewWorld"));
    }));
    _oc(document.getElementById("cancelWorldEdit"), (_v361) => _v361.addEventListener("click", () => {
      uiState.editingWorld = null;
      render("world");
    }));
    _oc(document.getElementById("submitWorldSave"), (_v362) => _v362.addEventListener("click", async () => {
      const w = uiState.editingWorld;
      const json = await apiPost("/api/world/save", {
        id: _oc(document.getElementById("worldId"), (_v363) => _v363.value.trim()) || w.id,
        title: _oc(document.getElementById("worldTitle"), (_v364) => _v364.value.trim()),
        enabled: w.enabled !== false,
        triggerMode: _oc(document.getElementById("worldTriggerMode"), (_v365) => _v365.value) || "constant",
        keywords: _oc(document.getElementById("worldKeywords"), (_v366) => _v366.value) || "",
        body: _oc(document.getElementById("worldBody"), (_v367) => _v367.value) || "",
      });
      uiState.editingWorld = null;
      onStateUpdate(json, null, false);
      showToast(actionToast(json, "msgWorldSaved"));
    }));

    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        render("world");
      });
    });

    sheetBody.querySelectorAll("[data-toggle-world]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.toggleWorld;
        const enabled = btn.dataset.nextEnabled === "true";
        const json = await apiPost("/api/world/toggle", { id, enabled });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, enabled ? "msgWorldOn" : "msgWorldOff"));
      });
    });

    sheetBody.querySelectorAll("[data-edit-world]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = worldList.find((w) => w.id === btn.dataset.editWorld);
        if (!item) return;
        uiState.editingWorld = {
          isNew: false,
          id: item.id,
          title: item.title,
          enabled: item.enabled,
          triggerMode: item.triggerMode,
          keywords: item.keywords || [],
          body: item.body.replace(/^#\s+[^\n]+\n*/m, "").trim(),
        };
        render("world");
      });
    });

    sheetBody.querySelectorAll("[data-del-world]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const json = await apiPost("/api/world/delete", { id: btn.dataset.delWorld });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgDeleted"));
      });
    });
  }

  function renderStateTab(data) {
    const fm = _oc(data.currentState, (_v368) => _v368.frontmatter) || {};
    const pcObj = getActivePc(data);
    const pc = _oc(pcObj, (_v369) => _v369.frontmatter) || {};
    const quests = Array.isArray(fm.quests) ? fm.quests : [];
    const sys = pc.system || _oc(data.server, (_v370) => _v370.rulesystem) || "narrative";

    let trpgPanelHtml = "";
    if (pcObj && sys === "coc7") {
      trpgPanelHtml = `
        <div class="info-block active-card">
          <h3>${svgIcon("i-user")}${escapeHtml(t("dCocPanel"))} · ${escapeHtml(pc.name || pcObj.id)}</h3>
          <div class="stat-grid-trpg">
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dHp"))}</span><span class="stat-card-val">${_nn(pc.hp, () => 10)} / ${_nn(pc.max_hp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dSan"))}</span><span class="stat-card-val">${_nn(pc.san, () => 55)} / ${_nn(pc.max_san, () => 99)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) - 5}">-5</button>
                <button class="btn-xs danger" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dMp"))}</span><span class="stat-card-val">${_nn(pc.mp, () => 10)} / ${_nn(pc.max_mp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="mp" data-adj-val="${(Number(pc.mp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="mp" data-adj-val="${(Number(pc.mp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dLuck"))}</span><span class="stat-card-val">${_nn(pc.luck, () => 50)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) - 5}">-5</button>
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) + 1}">+1</button>
              </div>
            </div>
          </div>
          <div class="toolbar-row" style="margin-top:8px;margin-bottom:0;">
            <button class="btn-sm" id="stateShortRestBtn" type="button">${svgIcon("i-clock")}${escapeHtml(t("dCocShortRest"))}</button>
            <button class="btn-sm primary" id="stateLongRestBtn" type="button">${svgIcon("i-moon")}${escapeHtml(t("dCocLongRest"))}</button>
          </div>
        </div>
      `;
    } else if (pcObj && sys === "dnd5e") {
      trpgPanelHtml = `
        <div class="info-block active-card">
          <h3>${svgIcon("i-shield")}${escapeHtml(t("dDndPanel"))} · ${escapeHtml(pc.name || pcObj.id)}</h3>
          <div class="stat-grid-trpg">
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dHp"))}</span><span class="stat-card-val">${_nn(pc.hp, () => 10)} / ${_nn(pc.max_hp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 5}">-5</button>
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>${escapeHtml(t("dAcHd"))}</span><span class="stat-card-val">AC ${_nn(pc.ac, () => 13)} · ${_nn(pc.hit_dice_left, () => 1)}/${_nn(pc.hit_dice_max, () => 1)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="gold" data-adj-val="${(Number(pc.gold) || 0) - 1}">${escapeHtml(t("dGold"))} ${_nn(pc.gold, () => 0)} -1</button>
                <button class="btn-xs" data-adj-field="gold" data-adj-val="${(Number(pc.gold) || 0) + 5}">+5 GP</button>
              </div>
            </div>
            ${Number(pc.spell_slots_lv1_max) > 0 ? `
              <div class="stat-card-trpg" style="grid-column:1 / -1;">
                <div class="stat-card-head"><span>${escapeHtml(t("dSlotsLv1"))}</span><span class="stat-card-val">${_nn(pc.spell_slots_lv1, () => 0)} / ${_nn(pc.spell_slots_lv1_max, () => 0)}</span></div>
                <div class="stat-adj-row">
                  <button class="btn-xs danger" data-adj-field="spell_slots_lv1" data-adj-val="${(Number(pc.spell_slots_lv1) || 0) - 1}">${escapeHtml(t("dUse1"))}</button>
                  <button class="btn-xs" data-adj-field="spell_slots_lv1" data-adj-val="${(Number(pc.spell_slots_lv1) || 0) + 1}">${escapeHtml(t("dRecover1"))}</button>
                </div>
              </div>
            ` : ""}
          </div>
          <div class="toolbar-row" style="margin-top:8px;margin-bottom:0;">
            <button class="btn-sm" id="stateShortRestBtn" type="button">${svgIcon("i-clock")}${escapeHtml(t("dDndShortRest"))}</button>
            <button class="btn-sm primary" id="stateLongRestBtn" type="button">${svgIcon("i-moon")}${escapeHtml(t("dDndLongRest"))}</button>
          </div>
        </div>
      `;
    }

    sheetBody.innerHTML = `
      ${trpgPanelHtml}
      <div class="info-block">
        <h3>${escapeHtml(t("dSituation"))}</h3>
        <div class="kv-grid">
          <div class="kv-item"><span>${escapeHtml(t("dTimeWeather"))}</span>${escapeHtml([fm.day ? tr("dDayN", { n: fm.day }) : "", fm.time, fm.weather].filter(Boolean).join(" · "))}</div>
          <div class="kv-item"><span>${escapeHtml(t("dLocation"))}</span>${escapeHtml(fm.location || "-")}</div>
          <div class="kv-item"><span>${escapeHtml(t("qsProtagonist"))}</span>${escapeHtml(pc.name || "-")}</div>
          <div class="kv-item"><span>${escapeHtml(t("dStatus"))}</span>${escapeHtml(pc.status || "-")}</div>
        </div>
      </div>
      ${quests.length ? `<div class="info-block"><h3>${escapeHtml(t("dQuests"))}</h3><ul>${quests.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ul></div>` : ""}
      <div class="info-block">
        <h3>${escapeHtml(t("dDetailState"))}</h3>
        <div class="story-card" style="padding:12px;">${renderMarkdown(_oc(data.currentState, (_v280) => _v280.body) || "")}</div>
        <button class="action-btn" id="drawerArchiveBtn" type="button" style="border-color:var(--accent);color:var(--accent);">${svgIcon("i-archive")}${escapeHtml(t("dArchiveBtn"))}</button>
      </div>
    `;
    sheetBody.querySelectorAll("[data-adj-field]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const field = btn.dataset.adjField;
          const val = Number(btn.dataset.adjVal);
          const json = await apiPost("/api/trpg/adjust", {
            pcKey: _oc(pcObj, (_v371) => _v371.key),
            patch: { [field]: val },
          });
          onStateUpdate(json, null, false);
        } catch (err) {
          showToast(err.message);
        }
      });
    });
    _oc(document.getElementById("stateShortRestBtn"), (_v372) => _v372.addEventListener("click", async () => {
      try {
        const json = await apiPost("/api/trpg/rest", { pcKey: _oc(pcObj, (_v373) => _v373.key), restType: "short" });
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("stateLongRestBtn"), (_v374) => _v374.addEventListener("click", async () => {
      try {
        const json = await apiPost("/api/trpg/rest", { pcKey: _oc(pcObj, (_v375) => _v375.key), restType: "long" });
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("drawerArchiveBtn"), (_v376) => _v376.addEventListener("click", () => {
      if (typeof onArchive === "function") onArchive();
    }));
  }

  function renderPresetsTab(data) {
    const presets = data.presets || [];
    const cardsHtml = presets.map((p) => {
      const expanded = uiState.expandedIds.has(`preset:${p.id}`);
      const activeCount = (p.blocks || []).filter((b) => b.enabled).length;
      const detailsHtml = `
        <div class="story-card" style="padding:10px;margin:8px 0;font-size:12.5px;">
          ${p.systemPrompt ? `<p><strong>${escapeHtml(t("dSysConstraint"))}</strong>${escapeHtml(p.systemPrompt)}</p>` : ""}
          ${(p.blocks || []).map((b) => `<p>• <strong>${escapeHtml(b.name)}</strong>${b.enabled ? "" : escapeHtml(t("dDisabled"))}${escapeHtml(t("dColon"))}${escapeHtml(b.content)}</p>`).join("")}
          ${p.postHistoryInstructions ? `<p><strong>${escapeHtml(t("dPostConstraint"))}</strong>${escapeHtml(p.postHistoryInstructions)}</p>` : ""}
          ${(p.unsupported || []).length ? `<p class="notice-inline">${svgIcon("i-info")}${escapeHtml(t("dUnsupported"))}${escapeHtml(p.unsupported.join(t("dListSep")))}</p>` : ""}
        </div>
      `;
      return `
        <div class="info-block ${p.enabled ? "active-card" : ""}">
          <div class="info-head">
            <h3>${svgIcon("i-sliders")}${escapeHtml(p.name)}</h3>
            <button class="btn-xs ${p.enabled ? "accent" : ""}" data-toggle-preset="${escapeHtml(p.id)}" data-next-enabled="${!p.enabled}">${escapeHtml(p.enabled ? t("dEnabled") : t("dStopped"))}</button>
          </div>
          <div class="info-sub">${escapeHtml(tr("dActiveBlocks", { n: activeCount }))} · ${escapeHtml(p.filename)}</div>
          ${expanded ? detailsHtml : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="preset:${escapeHtml(p.id)}">${escapeHtml(expanded ? t("dHideContent") : t("dShowPreset"))}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="info-block">
        <h3>${svgIcon("i-folder")}${escapeHtml(t("dImportPreset"))}</h3>
        <div class="info-sub">${escapeHtml(t("dImportPresetSub"))} <code>presets/</code></div>
        <div class="trpg-row" style="margin-bottom:0;">
          <input type="file" id="presetFileInput" accept=".json" style="flex:1;min-width:0;font-size:12px;" />
          <button class="btn-xs accent" id="uploadPresetBtn" type="button">${escapeHtml(t("dImportBtn"))}</button>
        </div>
      </div>
      ${cardsHtml || `<div class="info-block">${escapeHtml(t("dNoPresets"))}</div>`}
    `;

    _oc(document.getElementById("uploadPresetBtn"), (_v377) => _v377.addEventListener("click", async () => {
      const file = _oc(document.getElementById("presetFileInput"), (_v378) => _oc(_v378.files, (_v379) => _v379[0]));
      if (!file) return showToast(t("dPickPreset"));
      try {
        const b64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ""));
          r.onerror = () => reject(new Error(t("dReadFail")));
          r.readAsDataURL(file);
        });
        const json = await apiPost("/api/import", { filename: file.name, base64: b64, kindHint: "preset" });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgImported"));
      } catch (err) {
        showToast(err.message);
      }
    }));
    sheetBody.querySelectorAll("[data-toggle-preset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const json = await apiPost("/api/presets/toggle", {
            id: btn.dataset.togglePreset,
            enabled: btn.dataset.nextEnabled === "true",
          });
          onStateUpdate(json, null, false);
          showToast(actionToast(json, btn.dataset.nextEnabled === "true" ? "msgPresetOn" : "msgPresetOff"));
        } catch (err) {
          showToast(err.message);
        }
      });
    });
    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        renderPresetsTab(data);
      });
    });
  }

  function rerenderSystem() {
    if (appState.activeTab === "system" && appState.data) renderSystemTab(appState.data);
  }

  function ensureLoadingTicker() {
    const busy = uiState.usage.status === "loading" || uiState.doctor.status === "loading";
    if (busy && !uiState.loadingTimer) {
      uiState.loadingTimer = setInterval(() => {
        const now = Date.now();
        const u = document.getElementById("usageElapsed");
        if (u && uiState.usage.startedAt) u.textContent = `${Math.floor((now - uiState.usage.startedAt) / 1000)}s`;
        const d = document.getElementById("doctorElapsed");
        if (d && uiState.doctor.startedAt) d.textContent = `${Math.floor((now - uiState.doctor.startedAt) / 1000)}s`;
      }, 1000);
    } else if (!busy && uiState.loadingTimer) {
      clearInterval(uiState.loadingTimer);
      uiState.loadingTimer = null;
    }
  }

  function startUsageQuery() {
    const u = uiState.usage;
    if (u.status === "loading") return;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    u.status = "loading";
    u.startedAt = Date.now();
    u.ctrl = ctrl || {};
    u.error = null;
    const token = u.ctrl;
    rerenderSystem();
    ensureLoadingTicker();
    fetch("/api/usage", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then((res) => res.json().then((json) => ({ res, json }), () => ({ res, json: { ok: false } })))
      .then(({ res, json }) => {
        if (u.ctrl !== token) return;
        u.httpStatus = res.status;
        u.authStatus = json.authStatus || null;
        if (u.authStatus && typeof onAuthStatus === "function") onAuthStatus(u.authStatus);
        if (res.ok && json.ok) {
          u.status = "ok";
          u.rows = Array.isArray(json.rows) ? json.rows : [];
          u.source = json.source || null;
          u.checkedAt = json.checkedAt || null;
          u.usageStatus = json.usageStatus || null;
          uiState.usageRows = u.rows;
        } else {
          u.status = "error";
          u.usageStatus = json.usageStatus || (res.status === 504 ? "timeout" : null);
          u.error = json.error || `HTTP ${res.status}`;
        }
      })
      .catch((err) => {
        if (u.ctrl !== token) return;
        u.status = "error";
        u.httpStatus = 0;
        u.error = err && err.name === "AbortError" ? null : ((err && err.message) || "network");
      })
      .then(() => {
        if (u.ctrl !== token) return;
        u.ctrl = null;
        ensureLoadingTicker();
        rerenderSystem();
      });
  }

  function stopUsageQuery() {
    const u = uiState.usage;
    if (u.ctrl && typeof u.ctrl.abort === "function") u.ctrl.abort();
    u.ctrl = null;
    u.status = u.rows ? "ok" : "idle";
    ensureLoadingTicker();
    rerenderSystem();
    showToast(t("usageStopped"));
  }

  function startDoctor() {
    const d = uiState.doctor;
    if (d.status === "loading") return;
    d.status = "loading";
    d.startedAt = Date.now();
    d.error = null;
    rerenderSystem();
    ensureLoadingTicker();
    fetch("/api/doctor", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json }), () => ({ res, json: { ok: false } })))
      .then(({ res, json }) => {
        d.httpStatus = res.status;
        if (res.ok && json.ok && json.report) {
          d.status = "ok";
          d.report = json.report;
          if (json.report && json.report.authStatus && typeof onAuthStatus === "function") onAuthStatus(json.report.authStatus);
          uiState.doctorData = json.report;
        } else {
          d.status = "error";
          d.error = res.status === 403 ? t("doctorRemote") : (json.error || `HTTP ${res.status}`);
        }
      })
      .catch((err) => {
        d.status = "error";
        d.error = (err && err.message) || "network";
      })
      .then(() => {
        ensureLoadingTicker();
        rerenderSystem();
      });
  }

  function sourceTag(src) {
    if (src === "live") return `<span class="module-tag ok">${escapeHtml(t("modelSrcLive"))}</span>`;
    if (src === "cache") return `<span class="module-tag warn">${escapeHtml(t("modelSrcCache"))}</span>`;
    if (src === "fallback") return `<span class="module-tag warn">${escapeHtml(t("modelSrcFallback"))}</span>`;
    return `<span class="module-tag">${escapeHtml(t("modelSrcUnknown"))}</span>`;
  }

  function usageRowsHtml(rows, dim) {
    if (!Array.isArray(rows)) return "";
    if (rows.length === 0) return `<div class="state-line">${svgIcon("i-info")}${escapeHtml(t("usageEmpty"))}</div>`;
    return `<div class="usage-table"${dim ? ' style="opacity:.55"' : ""}>${rows.map((r) => {
      const known = r.pool && r.remaining !== undefined && r.remaining !== null && String(r.remaining).trim() !== "";
      const metric = r.metric && r.metric !== "quota" ? ` · ${escapeHtml(r.metric)}` : "";
      const reset = r.resetAt ? `<span class="u-reset">${escapeHtml(tr("usageReset", { t: r.resetAt }))}</span>` : "";
      return `<div class="usage-row"><span>${escapeHtml(r.pool || t("usageUnknown"))}${metric} ${reset}</span><strong>${escapeHtml(known ? r.remaining : t("usageUnknown"))}</strong></div>`;
    }).join("")}</div>`;
  }

  function usageSectionHtml(isLocalAdmin) {
    const u = uiState.usage;
    const queryBtn = (label) => `<button class="action-btn" id="checkUsageBtn" type="button">${svgIcon("i-gauge")}${escapeHtml(label)}</button>`;
    if (u.status === "loading") {
      const sec = Math.floor((Date.now() - u.startedAt) / 1000);
      return `
        <div class="state-line"><span class="spinner"></span><strong>${escapeHtml(t("usageLoading"))}</strong><span id="usageElapsed">${sec}s</span></div>
        <div class="info-sub" style="margin:4px 0 0;">${escapeHtml(t("usageLoadingSub"))}</div>
        <div class="card-actions"><button class="btn-xs" id="stopUsageBtn" type="button">${escapeHtml(t("usageStop"))}</button></div>
        ${usageRowsHtml(u.rows, true)}`;
    }
    if (u.status === "ok") {
      const timeoutCached = u.usageStatus === "timeout" && u.source === "cache";
      const srcTag = u.source === "cache" ? `<span class="module-tag warn">${escapeHtml(t("usageCache"))}</span>` : `<span class="module-tag ok">${escapeHtml(t("usageLive"))}</span>`;
      return `
        ${timeoutCached ? `<div class="notice is-warn" style="margin-top:10px;"><div class="notice-title">${svgIcon("i-clock")}${escapeHtml(tr("usageTimeoutCached", { t: relTime(u.checkedAt) }))}</div><div class="notice-body">${escapeHtml(t("usageTimeoutSub"))}</div></div>` : ""}
        <div class="state-line">${srcTag}<span>${escapeHtml(tr("usageCheckedAt", { t: relTime(u.checkedAt) }))}</span></div>
        ${usageRowsHtml(u.rows, false)}
        ${queryBtn(t("usageRetry"))}`;
    }
    if (u.status === "error") {
      let box;
      if (u.authStatus === "required") {
        /* 电脑端直接给可复制的登录命令，与首页排查卡片一致 */
        box = isLocalAdmin
          ? cliHelp({ available: true, issue: "LOGIN_REQUIRED" }, true)
          : `<div class="notice"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("doctorAuthRequired"))}</div></div>`;
      } else if (u.usageStatus === "timeout" || u.httpStatus === 504) {
        box = `<div class="notice is-warn"><div class="notice-title">${svgIcon("i-clock")}${escapeHtml(t("usageTimeout"))}</div><div class="notice-body">${escapeHtml(t("usageTimeoutSub"))}</div></div>`;
      } else if (u.httpStatus === 503) {
        box = `<div class="notice is-warn"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("usageNotReady"))}</div>${isLocalAdmin ? `<div class="notice-body">${escapeHtml(t("doctorRun"))} ↓</div>` : ""}</div>`;
      } else {
        box = `<div class="notice"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("usageTimeout"))}</div><div class="notice-body">${escapeHtml(u.error || "")}</div></div>`;
      }
      return `<div style="margin-top:10px;">${box}</div>${usageRowsHtml(u.rows, true)}${queryBtn(t("usageRetry"))}`;
    }
    return `${usageRowsHtml(u.rows, false)}${queryBtn(t("usageQuery"))}`;
  }

  function checkItem(state, title, sub) {
    const icon = state === "ok" ? "i-check" : state === "bad" ? "i-x" : "i-info";
    return `<div class="check-item ${state}"><span class="ci-mark">${svgIcon(icon)}</span><div class="ci-text">${escapeHtml(title)}${sub ? `<span>${sub}</span>` : ""}</div></div>`;
  }

  function doctorSectionHtml() {
    const d = uiState.doctor;
    if (d.status === "loading") {
      const sec = Math.floor((Date.now() - d.startedAt) / 1000);
      return `
        <div class="state-line"><span class="spinner"></span><strong>${escapeHtml(t("doctorLoading"))}</strong><span id="doctorElapsed">${sec}s</span></div>
        <div class="info-sub" style="margin:4px 0 0;">${escapeHtml(t("doctorLoadingSub"))}</div>`;
    }
    const runBtn = `<button class="action-btn" id="runDoctorBtn" type="button">${svgIcon("i-shield")}${escapeHtml(t("doctorRun"))}</button>`;
    if (d.status === "error") {
      return `<div class="notice" style="margin-top:10px;"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("doctorFail"))}</div><div class="notice-body">${escapeHtml(d.error || "")}</div></div>${runBtn}`;
    }
    if (d.status !== "ok" || !d.report) return runBtn;
    const r = d.report;
    const items = [];
    items.push(checkItem(_oc(r.node, (n) => n.ok) ? "ok" : "bad", t("doctorNode"), escapeHtml([_oc(r.node, (n) => n.version), _oc(r.node, (n) => n.platform)].filter(Boolean).join(" · "))));
    if (r.engine === "api") items.push(checkItem("ok", "API", "GT_API_MODEL"));
    else {
      items.push(checkItem(_oc(r.agy, (a) => a.ok) ? "ok" : "bad", t("doctorAgy"), escapeHtml(_oc(r.agy, (a) => a.error) || "")));
      const authStatus = r.authStatus;
      const loginCmd = _oc(r.auth, (a) => a.loginCommand) || "agy login";
      if (!_oc(r.agy, (a) => a.ok) && !_oc(r.agy, (a) => a.bin)) items.push(checkItem("warn", t("doctorAuth"), escapeHtml(t("doctorAuthNeedsCli"))));
      else if (authStatus === "verified") items.push(checkItem("ok", t("doctorAuth"), escapeHtml(t("doctorAuthVerified"))));
      else if (authStatus === "required") items.push(checkItem("bad", t("doctorAuth"), `${escapeHtml(t("doctorAuthRequired"))} <code>${escapeHtml(loginCmd)}</code>`));
      else if (authStatus === "unknown") items.push(checkItem("warn", t("doctorAuth"), escapeHtml(t("doctorAuthUnknown"))));
      else items.push(checkItem("warn", t("doctorAuth"), escapeHtml(t("modelSrcUnknown"))));
    }
    items.push(checkItem(_oc(r.models, (m) => m.ok) ? "ok" : "warn", tr("doctorModels", { n: _nn(_oc(r.models, (m) => m.count), () => 0) }), ""));
    if (r.usageStatus === "ok") items.push(checkItem("ok", t("doctorUsageOk"), ""));
    else if (r.usageStatus === "timeout") items.push(checkItem("warn", t("doctorUsageTimeout"), escapeHtml(t("usageTimeoutSub"))));
    else if (r.engine !== "api" && r.usageStatus === "unavailable") items.push(checkItem("warn", t("doctorUsageUnavailable"), ""));
    const lan = _oc(r.network, (n) => n.lanUrls) || [];
    items.push(checkItem(lan.length ? "ok" : "warn", t("doctorNet"), lan.length ? lan.map((x) => `<code>${escapeHtml(typeof x === "string" ? x : (x.url || ""))}</code>`).join(" ") : escapeHtml(t("doctorNoLan"))));
    return `<div class="check-list">${items.join("")}</div>
      <div class="state-line" style="font-size:12px;">${svgIcon("i-clock")}${escapeHtml(tr("usageCheckedAt", { t: relTime(r.checkedAt) }))}</div>
      ${runBtn}`;
  }

  function renderSystemTab(data) {
    const server = data.server || {};
    const urls = server.urls || [];
    const apiMode = server.engine && server.engine.id === "api";
    const agy = server.agy || {};
    const isLocalAdmin = Boolean(server.isLocalAdmin);
    const devices = data.devices || { pending: [], authorized: [] };
    const modelSrc = getModelSource ? getModelSource() : null;

    const phoneHtml = isLocalAdmin
      ? `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-qr")}${escapeHtml(t("phoneSummary"))}</h3>
            ${(devices.pending || []).length ? `<span class="module-tag warn">${escapeHtml(tr("rcPending", { n: devices.pending.length }))}</span>` : ""}</div>
          <div class="info-sub">${escapeHtml(tr("phoneSummarySub", { a: (devices.authorized || []).length, p: (devices.pending || []).length }))}</div>
          <button class="btn-sm primary" id="openConnectFromSys" type="button" style="width:100%;">${svgIcon("i-phone")}${escapeHtml(t("openConnect"))}</button>
        </div>`
      : `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-wifi")}${escapeHtml(t("remoteConn"))}</h3></div>
          <div class="url-box">${escapeHtml(location.origin)}</div>
        </div>`;

    sheetBody.innerHTML = `
      <div class="info-block">
        <div class="info-head">
          <h3>${svgIcon("i-console")}${escapeHtml(t("sysStatus"))}</h3>
          <span class="module-tag ${agy.available && !agy.issue ? "ok" : "bad"}">${escapeHtml(agy.available && !agy.issue ? t("statusReady") : t("statusNotReady"))}</span>
        </div>
        <div class="info-sub">GravityTavern v${escapeHtml(server.manifestVersion || server.version || "4.x")} · ${escapeHtml(tr("modelsCount", { n: (data.models || []).length }))} ${sourceTag(modelSrc)}</div>
        ${cliHelp(agy, isLocalAdmin)}
        <button class="action-btn" id="refreshModelsBtn" ${apiMode ? "hidden" : ""} type="button">${svgIcon("i-refresh")}${escapeHtml(t("modelRefresh"))}</button>
        <button class="action-btn" id="resetConvBtn" ${apiMode ? "hidden" : ""} type="button">${svgIcon("i-rewrite")}${escapeHtml(t("dResetConv"))}</button>
      </div>
      <div class="info-block">
        <div class="info-head"><h3>${svgIcon("i-gauge")}${escapeHtml(t("usageTitle"))}</h3></div>
        ${apiMode ? "API · " + escapeHtml(server.selectedModel) : usageSectionHtml(isLocalAdmin)}
      </div>
      ${isLocalAdmin ? `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-shield")}${escapeHtml(t("doctorTitle"))}</h3></div>
          ${doctorSectionHtml()}
        </div>` : ""}
      ${phoneHtml}
      ${isLocalAdmin ? `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-archive")}${escapeHtml(t("dSafeUpdate"))}</h3></div>
          <div class="info-sub">${escapeHtml(t("dSafeUpdateSub"))} <code>characters/</code> <code>world/</code> <code>sessions/</code> <code>state/</code></div>
          <div class="trpg-row" style="margin-top:8px;">
            <input class="trpg-mini-input wide" id="updateRepoInput" type="text" value="${escapeHtml(_oc(uiState.updateInfo, (_v291) => _v291.githubRepo) || server.updateRepo || "")}" placeholder="owner/repo" aria-label="GitHub repo" />
            <button class="btn-xs" id="checkUpdateBtn" type="button">${escapeHtml(t("dCheckUpdate"))}</button>
            <button class="btn-xs accent" id="applyUpdateBtn" type="button">${escapeHtml(t("dApplyUpdate"))}</button>
          </div>
          ${uiState.updateInfo ? `<div class="info-sub" style="margin-top:6px;">${escapeHtml(tr("dVersionLine", { local: uiState.updateInfo.localVersion || server.manifestVersion || "4.0.0", remote: uiState.updateInfo.remoteVersion || "?" }))}${uiState.updateInfo.message ? ` · ${escapeHtml(uiState.updateInfo.message)}` : ""}</div>` : ""}
        </div>
      ` : ""}
      <div class="info-block">
        <div class="info-head"><h3>${svgIcon("i-scroll")}${escapeHtml(t("dSummary"))}</h3></div>
        <div class="story-card" style="padding:12px;">${renderMarkdown(data.summary || t("dNoSummary"))}</div>
      </div>
      ${urls.length && !isLocalAdmin ? "" : ""}
    `;

    _oc(document.getElementById("openConnectFromSys"), (b) => b.addEventListener("click", () => {
      if (openConnectPanel) openConnectPanel();
    }));
    _oc(document.getElementById("runDoctorBtn"), (b) => b.addEventListener("click", startDoctor));
    _oc(document.getElementById("checkUsageBtn"), (b) => b.addEventListener("click", startUsageQuery));
    _oc(document.getElementById("stopUsageBtn"), (b) => b.addEventListener("click", stopUsageQuery));
    _oc(document.getElementById("refreshModelsBtn"), (b) => b.addEventListener("click", async () => {
      b.disabled = true;
      b.innerHTML = `<span class="spinner"></span>${escapeHtml(t("modelRefresh"))}`;
      try {
        const json = await apiPost("/api/models/refresh", {});
        if (setModelSource) setModelSource(json.modelSource || "unknown");
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgModelsRefreshed"));
      } catch (err) {
        b.disabled = false;
        b.innerHTML = `${svgIcon("i-refresh")}${escapeHtml(t("modelRefresh"))}`;
        showToast(err.message + " · " + t("cliNetwork"));
      }
    }));
    _oc(document.getElementById("resetConvBtn"), (b) => b.addEventListener("click", async () => {
      try {
        const json = await apiPost("/api/reset-chat", { target: server.activeCampaignId || "rp:default" });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "toastCleared"));
      } catch (err) { showToast(err.message); }
    }));
    _oc(document.getElementById("checkUpdateBtn"), (b) => b.addEventListener("click", async () => {
      try {
        const repo = _oc(document.getElementById("updateRepoInput"), (_v386) => _v386.value.trim()) || "";
        const qs = repo ? `?repo=${encodeURIComponent(repo)}` : "";
        const res = await fetch(`/api/update/check${qs}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || t("dCheckFail"));
        uiState.updateInfo = json.info;
        render("system");
        showToast(_oc(json.info, (_v387) => _v387.hasUpdate) ? tr("dNewVersion", { v: json.info.remoteVersion }) : (_oc(json.info, (_v388) => _v388.message) || t("dLatest")));
      } catch (err) { showToast(err.message); }
    }));
    _oc(document.getElementById("applyUpdateBtn"), (b) => b.addEventListener("click", async () => {
      const repo = _oc(document.getElementById("updateRepoInput"), (_v390) => _v390.value.trim()) || "";
      if (!repo) return showToast(t("dNeedRepo"));
      const okUp = await uiConfirm({ title: t("updateTitle"), body: tr("updateBody", { repo }), okText: t("updateOk") });
      if (!okUp) return;
      try {
        showToast(t("dUpdating"));
        const json = await apiPost("/api/update/apply", { repo });
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) { showToast(err.message); }
    }));
  }

  async function loadArchivePage(data, renderAfter = true) {
    const av = uiState.archiveView;
    const archives = data.archives || [];
    if (!av.file && archives.length > 0) {
      const firstArchive = archives.find((a) => !a.isCurrent) || archives[0];
      av.file = firstArchive.filename;
    }
    if (!av.file) return;
    av.loading = true;
    av.error = null;
    if (renderAfter) renderArchivesTab(appState.data);
    try {
      const qs = new URLSearchParams({
        file: av.file,
        offset: String(av.offset),
        limit: String(av.limit),
        q: av.query || "",
      });
      const res = await fetch(`/api/archives/read?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || t("dArchiveLoadFail"));
      av.result = json;
    } catch (err) {
      av.error = err.message;
    } finally {
      av.loading = false;
      if (appState.activeTab === "archives") {
        renderArchivesTab(appState.data);
      }
    }
  }

  function findBookmarkMatch(data, turnLabel, sourceFile, campaignId) {
    const items = _oc(data.bookmarks, (_v391) => _v391.items) || [];
    const targetCamp = campaignId || _oc(getActiveCampaign(data), (_v392) => _v392.id) || "rp:default";
    return items.find((b) => b.campaignId === targetCamp && b.turnLabel === turnLabel && (!sourceFile || b.sourceFile === sourceFile))
      || items.find((b) => b.campaignId === targetCamp && b.turnLabel === turnLabel)
      || null;
  }

  function renderArchivesTab(data) {
    const archives = data.archives || [];
    const av = uiState.archiveView;
    if (!av.file && archives.length > 0) {
      const firstArchive = archives.find((a) => !a.isCurrent) || archives[0];
      av.file = firstArchive.filename;
    }
    if (av.file && !av.loading && !av.result && !av.error) {
      loadArchivePage(data, false);
      av.loading = true;
    }

    const selectorHtml = archives.length > 0
      ? `
        <div class="form-card" style="padding:10px 12px;">
          <div class="form-field" style="margin-bottom:8px;">
            <label>${escapeHtml(t("dArchivePick"))}</label>
            <select id="archiveFileSelect">
              ${archives.map((a) => {
                const kb = Math.max(1, Math.round((a.sizeBytes || 0) / 1024));
                return `<option value="${escapeHtml(a.filename)}" ${av.file === a.filename ? "selected" : ""}>${escapeHtml(a.title)} · ${escapeHtml(tr("dTurnCount", { n: a.turnCount }))} · ${kb}KB</option>`;
              }).join("")}
            </select>
          </div>
          <div class="trpg-row" style="margin-bottom:0;">
            <input class="trpg-mini-input wide" id="archiveSearchInput" value="${escapeHtml(av.query)}" placeholder="${escapeHtml(t("dSearchPh"))}" />
            <button class="btn-xs accent" id="archiveSearchBtn" type="button">${escapeHtml(t("dFind"))}</button>
            ${av.query ? `<button class="btn-xs" id="archiveClearSearchBtn" type="button">${escapeHtml(t("dClear"))}</button>` : ""}
          </div>
        </div>
      `
      : `<div class="info-block">${escapeHtml(t("dNoArchives"))}</div>`;

    let bodyHtml = "";
    if (av.loading) {
      bodyHtml = `<div class="loading-state">${escapeHtml(t("dLoadingChapters"))}</div>`;
    } else if (av.error) {
      bodyHtml = `<div class="info-block" style="color:var(--danger);">${escapeHtml(t("dReadFailed"))}${escapeHtml(av.error)}</div>`;
    } else if (av.result) {
      const r = av.result;
      const totalPages = Math.max(1, Math.ceil((r.total || 0) / (r.limit || 8)));
      const curPage = Math.floor((r.offset || 0) / (r.limit || 8)) + 1;
      const pagerHtml = r.total > 0
        ? `
          <div class="pager-row">
            <span>${escapeHtml(tr("dPager", { total: r.total, cur: curPage, pages: totalPages }))}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn-xs" id="archivePrevBtn" type="button" ${curPage <= 1 ? "disabled" : ""}>${escapeHtml(t("dPrevPage"))}</button>
              <button class="btn-xs" id="archiveNextBtn" type="button" ${curPage >= totalPages ? "disabled" : ""}>${escapeHtml(t("dNextPage"))}</button>
            </div>
          </div>
        `
        : "";

      const itemsHtml = (r.items || []).map((turn, idx) => {
        const bm = findBookmarkMatch(data, turn.turnLabel, r.filename);
        const expandKey = `arch:${r.filename}:${turn.turnLabel}`;
        const isLong = (turn.dmText || "").length > 480;
        const expanded = uiState.expandedIds.has(expandKey);
        const shownDm = !isLong || expanded ? turn.dmText : `${turn.dmText.slice(0, 480)}…`;
        return `
          <div class="info-block">
            <div class="info-head">
              <h3>${svgIcon("i-scroll")}${escapeHtml(displayTurnLabel(turn.turnLabel))}</h3>
              <button class="fav-btn ${bm ? "active" : ""}" type="button" data-arch-fav="${idx}">
                ${svgIcon("i-star")}${bm ? escapeHtml(tr("dBookmarked", { cat: displayCategory(bm.category) })) : escapeHtml(t("dBookmarkThis"))}
              </button>
            </div>
            ${turn.playerText ? `<div class="archive-player-box"><strong>${escapeHtml(t("dYou"))}</strong>${escapeHtml(turn.playerText)}</div>` : ""}
            <div class="story-card" style="padding:10px;">${renderMarkdown(shownDm || t("dNoDm"))}</div>
            ${isLong ? `<div class="card-actions"><button class="btn-xs" data-toggle-expand="${escapeHtml(expandKey)}">${escapeHtml(expanded ? t("dCollapse") : t("dExpandTurn"))}</button></div>` : ""}
          </div>
        `;
      }).join("");

      bodyHtml = `${pagerHtml}${itemsHtml || `<div class="info-block">${escapeHtml(t("dNoMatch"))}</div>`}${pagerHtml}`;
    }

    sheetBody.innerHTML = `${selectorHtml}${bodyHtml}`;

    _oc(document.getElementById("archiveFileSelect"), (_v393) => _v393.addEventListener("change", (ev) => {
      av.file = ev.target.value;
      av.offset = 0;
      av.result = null;
      loadArchivePage(data, true);
    }));
    _oc(document.getElementById("archiveSearchBtn"), (_v394) => _v394.addEventListener("click", () => {
      av.query = _oc(document.getElementById("archiveSearchInput"), (_v395) => _v395.value.trim()) || "";
      av.offset = 0;
      loadArchivePage(data, true);
    }));
    _oc(document.getElementById("archiveSearchInput"), (_v396) => _v396.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        av.query = ev.target.value.trim();
        av.offset = 0;
        loadArchivePage(data, true);
      }
    }));
    _oc(document.getElementById("archiveClearSearchBtn"), (_v397) => _v397.addEventListener("click", () => {
      av.query = "";
      av.offset = 0;
      loadArchivePage(data, true);
    }));
    sheetBody.querySelectorAll("#archivePrevBtn").forEach((b) => {
      b.addEventListener("click", () => {
        av.offset = Math.max(0, av.offset - av.limit);
        loadArchivePage(data, true);
      });
    });
    sheetBody.querySelectorAll("#archiveNextBtn").forEach((b) => {
      b.addEventListener("click", () => {
        av.offset += av.limit;
        loadArchivePage(data, true);
      });
    });
    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        renderArchivesTab(data);
      });
    });
    sheetBody.querySelectorAll("[data-arch-fav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = _oc(av.result, (_v398) => _oc(_v398.items, (_v399) => _v399[Number(btn.dataset.archFav)]));
        if (!item || typeof openBookmarkModal !== "function") return;
        const camp = getActiveCampaign(data);
        const existing = findBookmarkMatch(data, item.turnLabel, _oc(av.result, (_v400) => _v400.filename));
        openBookmarkModal({
          id: _oc(existing, (_v401) => _v401.id) || null,
          campaignId: _oc(existing, (_v402) => _v402.campaignId) || _oc(camp, (_v403) => _v403.id) || "rp:default",
          campaignTitle: _oc(existing, (_v404) => _v404.campaignTitle) || _oc(camp, (_v405) => _v405.title) || "跑团实录",
          turnLabel: item.turnLabel,
          sourceFile: _oc(av.result, (_v406) => _v406.filename) || "active_session.md",
          playerText: item.playerText,
          dmText: item.dmText,
          category: _oc(existing, (_v407) => _v407.category) || "",
          note: _oc(existing, (_v408) => _v408.note) || "",
        });
      });
    });
  }

  function renderBookmarksTab(data) {
    const bmState = data.bookmarks || { categories: [], items: [] };
    const categories = bmState.categories || [];
    const allItems = bmState.items || [];
    const bv = uiState.bookmarkView;

    const counts = { ALL: allItems.length };
    for (const c of categories) counts[c] = 0;
    for (const item of allItems) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }

    const q = bv.query.trim().toLowerCase();
    const filtered = allItems.filter((b) => {
      if (bv.category !== "ALL" && b.category !== bv.category) return false;
      if (q) {
        const hay = `${b.turnLabel}\n${b.category}\n${b.note || ""}\n${b.playerText || ""}\n${b.dmText || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const catChipsHtml = `
      <div class="check-grid" style="margin-bottom:8px;">
        <button class="cat-pill ${bv.category === "ALL" ? "active" : ""}" type="button" data-bm-filter="ALL">${escapeHtml(tr("dAllCount", { n: counts.ALL }))}</button>
        ${categories.map((c) => `<button class="cat-pill ${bv.category === c ? "active" : ""}" type="button" data-bm-filter="${escapeHtml(c)}">${escapeHtml(displayCategory(c))} (${counts[c] || 0})</button>`).join("")}
      </div>
    `;

    const manageHtml = bv.managingCats
      ? `
        <div class="form-card" style="padding:10px 12px;">
          <div class="info-head"><h3>${svgIcon("i-folder")}${escapeHtml(t("dManageCats"))}</h3><button class="btn-xs" id="closeManageCats" type="button">${escapeHtml(t("dCollapseShort"))}</button></div>
          <div class="trpg-row">
            <input class="trpg-mini-input wide" id="newBmCatName" placeholder="${escapeHtml(t("dNewCatPh"))}" maxlength="20" />
            <button class="btn-xs accent" id="addBmCatBtn" type="button">${svgIcon("i-plus")}${escapeHtml(t("dAddCat"))}</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
            ${categories.map((c) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:13px;">
                <span>${svgIcon("i-folder")}${escapeHtml(tr("dCatCount", { c: displayCategory(c), n: counts[c] || 0 }))}</span>
                <div style="display:flex;gap:5px;">
                  <button class="btn-xs" data-rename-cat="${escapeHtml(c)}" type="button">${escapeHtml(t("dRenameShort"))}</button>
                  ${categories.length > 1 ? `<button class="btn-xs danger" data-del-cat="${escapeHtml(c)}" type="button">${escapeHtml(t("deleteOk"))}</button>` : ""}
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `
      : "";

    const itemsHtml = filtered.map((b) => {
      const expandKey = `bm:${b.id}`;
      const isLong = (b.dmText || "").length > 360;
      const expanded = uiState.expandedIds.has(expandKey);
      const shownDm = !isLong || expanded ? b.dmText : `${b.dmText.slice(0, 360)}…`;
      return `
        <div class="info-block active-card">
          <div class="info-head">
            <h3>${svgIcon("i-star")}${escapeHtml(displayTurnLabel(b.turnLabel))}</h3>
            <span class="module-tag">${escapeHtml(displayCategory(b.category))}</span>
          </div>
          <div class="info-sub">${escapeHtml(b.campaignTitle || t("defaultCampaign"))} · ${escapeHtml(t("dSource"))}${escapeHtml(b.sourceFile || "active_session.md")}</div>
          ${b.note ? `<div class="bm-note-bar">${svgIcon("i-pin")}${escapeHtml(b.note)}</div>` : ""}
          ${b.playerText ? `<div class="archive-player-box"><strong>${escapeHtml(t("dYou"))}</strong>${escapeHtml(b.playerText)}</div>` : ""}
          <div class="story-card" style="padding:10px;">${renderMarkdown(shownDm || "")}</div>
          <div class="card-actions">
            ${isLong ? `<button class="btn-xs" data-toggle-expand="${escapeHtml(expandKey)}" type="button">${escapeHtml(expanded ? t("dCollapseShort") : t("dExpandAll"))}</button>` : ""}
            <button class="btn-xs accent" data-edit-bm="${escapeHtml(b.id)}" type="button">${svgIcon("i-rewrite")}${escapeHtml(t("dEditBm"))}</button>
            <button class="btn-xs danger" data-del-bm="${escapeHtml(b.id)}" type="button">${svgIcon("i-x")}${escapeHtml(t("dRemoveBm"))}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <input class="trpg-mini-input wide" id="bmSearchInput" value="${escapeHtml(bv.query)}" placeholder="${escapeHtml(t("dBmSearchPh"))}" />
        <button class="btn-xs" id="toggleManageCatsBtn" type="button">${svgIcon("i-folder")}${escapeHtml(t("dCatManage"))}</button>
      </div>
      ${manageHtml}
      ${catChipsHtml}
      ${itemsHtml || `<div class="info-block">${escapeHtml(t("dNoBookmarks"))}<br/><span style="color:var(--text-muted);font-size:12.5px;">${escapeHtml(tr("dNoBookmarksSub", { b: t("bookmark") }))}</span></div>`}
    `;

    _oc(document.getElementById("bmSearchInput"), (_v409) => _v409.addEventListener("input", (ev) => {
      const pos = ev.target.selectionStart;
      bv.query = ev.target.value;
      renderBookmarksTab(data);
      const nextInp = document.getElementById("bmSearchInput");
      if (nextInp) {
        nextInp.focus();
        if (typeof pos === "number") nextInp.setSelectionRange(pos, pos);
      }
    }));
    _oc(document.getElementById("toggleManageCatsBtn"), (_v410) => _v410.addEventListener("click", () => {
      bv.managingCats = !bv.managingCats;
      renderBookmarksTab(data);
    }));
    _oc(document.getElementById("closeManageCats"), (_v411) => _v411.addEventListener("click", () => {
      bv.managingCats = false;
      renderBookmarksTab(data);
    }));
    _oc(document.getElementById("addBmCatBtn"), (_v412) => _v412.addEventListener("click", async () => {
      try {
        const name = _oc(document.getElementById("newBmCatName"), (_v413) => _v413.value.trim());
        if (!name) return showToast(t("dNeedCatName"));
        const json = await apiPost("/api/bookmarks/categories", { action: "add", name });
        onStateUpdate(json, null, false);
        showToast(actionToast(json, "msgCatAdded", { name }));
      } catch (err) {
        showToast(err.message);
      }
    }));
    sheetBody.querySelectorAll("[data-rename-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const oldName = btn.dataset.renameCat;
          const shownName = displayCategory(oldName);
          const nextName = await uiPrompt({ title: t("renameCatTitle"), value: shownName, okText: t("dlgSave") });
          if (!nextName || !nextName.trim() || nextName.trim() === oldName || nextName.trim() === shownName) return;
          const json = await apiPost("/api/bookmarks/categories", { action: "rename", name: oldName, newName: nextName.trim() });
          if (bv.category === oldName) bv.category = nextName.trim();
          onStateUpdate(json, null, false);
          showToast(actionToast(json, "msgCatRenamed", { name: nextName.trim() }));
        } catch (err) {
          showToast(err.message);
        }
      });
    });
    sheetBody.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const name = btn.dataset.delCat;
          const json = await apiPost("/api/bookmarks/categories", { action: "delete", name });
          if (bv.category === name) bv.category = "ALL";
          onStateUpdate(json, null, false);
          showToast(actionToast(json, "msgCatDeleted", { name: displayCategory(name) }));
        } catch (err) {
          showToast(err.message);
        }
      });
    });
    sheetBody.querySelectorAll("[data-bm-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bv.category = btn.dataset.bmFilter;
        renderBookmarksTab(data);
      });
    });
    sheetBody.querySelectorAll("[data-toggle-expand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleExpand;
        if (uiState.expandedIds.has(key)) uiState.expandedIds.delete(key);
        else uiState.expandedIds.add(key);
        renderBookmarksTab(data);
      });
    });
    sheetBody.querySelectorAll("[data-edit-bm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bm = allItems.find((b) => b.id === btn.dataset.editBm);
        if (bm && typeof openBookmarkModal === "function") openBookmarkModal(bm);
      });
    });
    sheetBody.querySelectorAll("[data-del-bm]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const json = await apiPost("/api/bookmarks/delete", { id: btn.dataset.delBm });
          onStateUpdate(json, null, false);
          showToast(actionToast(json, "favRemoved"));
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  function render(tabName) {
    const data = appState.data;
    if (!data) return;
    if (tabName === "sessions") return renderSessionsTab(data);
    if (tabName === "chars") return renderCharsTab(data);
    if (tabName === "world") return renderWorldTab(data);
    if (tabName === "presets") return renderPresetsTab(data);
    if (tabName === "state") return renderStateTab(data);
    if (tabName === "archives") return renderArchivesTab(data);
    if (tabName === "bookmarks") return renderBookmarksTab(data);
    return renderSystemTab(data);
  }

  function openNewRpWizard(preselectedWorldId = null, preselectedModuleId = null) {
    uiState.creatingSessionType = "rp";
    uiState.preselectedWorldId = preselectedWorldId || null;
    uiState.preselectedModuleId = preselectedModuleId || null;
    render("sessions");
  }

  function jumpToArchivedTurn(turnNum) {
    const data = appState.data;
    if (!data) return;
    const archives = data.archives || [];
    const targetArchive = archives.find((a) => !a.isCurrent) || archives[0];
    if (targetArchive) uiState.archiveView.file = targetArchive.filename;
    uiState.archiveView.offset = 0;
    uiState.archiveView.query = `第 ${turnNum} 轮`;
    uiState.archiveView.result = null;
    loadArchivePage(data, true);
    render("archives");
  }

  return { render, openNewRpWizard, jumpToArchivedTurn };
}
