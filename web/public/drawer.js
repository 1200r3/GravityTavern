import { _oc, _nn, t, tr, relTime } from "/i18n.js?v=4.4";

export function cliHelp(agy, admin) {
  const code = agy.issue || (!agy.available ? (agy.bin ? "CLI_PROBE_FAILED" : "CLI_NOT_FOUND") : "");
  if (!code) return "";
  if (!admin) return '<div class="notice is-warn">' + escapeHtml(t("agyMissingRemoteSub")) + '</div>';
  const missing = code === "CLI_NOT_FOUND";
  const login = code === "LOGIN_REQUIRED";
  const key = missing ? "cliFind" : login ? "cliLogin" : code === "CLI_TIMEOUT" ? "cliSlow" :
    code === "AGY_BIN_INVALID" ? "cliPath" : code === "MODELS_UNAVAILABLE" ? "cliModels" : "cliFail";
  const command = login ? "agy login" : code === "MODELS_UNAVAILABLE" ? "agy models" : "agy --version";
  const local = agy.windows ? '& "$env:LOCALAPPDATA\\agy\\bin\\agy.exe" ' + command.slice(4) : "";
  return `<section class="notice is-warn cli-help" role="status">
    <div class="notice-title">${escapeHtml(t(key))} · ${escapeHtml(code)}</div>
    <div class="notice-body">${escapeHtml(t(key + "Sub"))}</div>
    <code>${command}</code>
    ${local ? `<div class="notice-body">${escapeHtml(t("cliPowerShell"))}</div><code>${escapeHtml(local)}</code>` : ""}
    ${missing ? `<div><a class="btn-xs solid" href="https://antigravity.google/docs/getting-started/?tab=cli" target="_blank" rel="noopener noreferrer">${escapeHtml(t("cliInstall"))} ↗</a></div>` : ""}
    <details><summary>${escapeHtml(t("cliAgent"))}</summary><p>GravityTavern · ${escapeHtml(code)} · ${escapeHtml(t("cliPrompt"))}</p></details>
  </section>`;
}

function svgIcon(id) {
  return `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
}

/**
 * Management Drawer UI: Sessions (RP Campaigns + Direct Chats), Characters, Worldbooks, State, System.
 */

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
    html.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  flushTable();
  flushList();
  flushQuote();
  if (inCode) html.push(`<pre>${escapeHtml(codeLines.join("\n"))}</pre>`);
  return html.join("");
}

export function createDrawerController({ sheetBody, appState, apiPost, onStateUpdate, showToast, switchToBuilder, onArchive, openBookmarkModal, openConnectPanel, setModelSource, getModelSource }) {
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
          <div class="info-head"><h3>🎭 一键开新档（跑团会话）</h3><button class="btn-xs" id="cancelCreateSess">取消</button></div>
          <div class="form-field">
            <label>规则体系</label>
            <select id="newRpRuleSystem">
              <option value="narrative" ${(!selectedMod || selectedMod.system === "narrative") && !uiState.preselectedModuleId ? "selected" : ""}>自由叙事（默认酒馆文字流）</option>
              <option value="coc7" ${_oc(selectedMod, (_v260) => _v260.system) === "coc7" ? "selected" : ""}>克苏鲁的呼唤 第7版 (CoC 7e · 1d100 + SAN)</option>
              <option value="dnd5e" ${_oc(selectedMod, (_v261) => _v261.system) === "dnd5e" ? "selected" : ""}>龙与地下城 第5版 (D&D 5e · d20 + 休整)</option>
            </select>
          </div>
          ${modules.length > 0 ? `
            <div class="form-field">
              <label>预设模组（可选，选中后将由 AI 暗持模组真相不剧透）</label>
              <select id="newRpModuleSelect">
                <option value="">不使用预设模组（自由跑团）</option>
                ${modules.map((m) => `<option value="${escapeHtml(m.id)}" ${uiState.preselectedModuleId === m.id ? "selected" : ""}>[${m.system === "coc7" ? "CoC 7e" : "D&D 5e"}] ${escapeHtml(m.title)}</option>`).join("")}
              </select>
            </div>
          ` : ""}
          <div class="form-field"><label>新档名称（留空会自动按模组/世界书命名）</label><input id="newRpTitle" value="${escapeHtml(_oc(selectedMod, (_v262) => _v262.title) || "")}" placeholder="例如：阿诺兹堡调查 / 晨露村救援" /></div>
          <div class="form-field">
            <label>选择出场角色（勾选角色；若选中 CoC/D&D 且下面勾选自动建卡，无对应主角时将自动掷骰生成）</label>
            <div class="check-grid" id="newRpCharChecks">
              ${allChars.map((c) => {
                const sysTag = _oc(c.frontmatter, (_v264) => _v264.system) ? `·${c.frontmatter.system}` : "";
                const checked = selectedMod ? (c.roleType === "pc" && _oc(c.frontmatter, (_v265) => _v265.system) === selectedMod.system) : true;
                return `<label class="check-pill"><input type="checkbox" value="${escapeHtml(c.key)}" ${checked ? "checked" : ""} />${escapeHtml(_oc(c.frontmatter, (_v263) => _v263.name) || c.id)} (${c.roleType.toUpperCase()}${sysTag})</label>`;
              }).join("")}
            </div>
          </div>
          <div class="form-field">
            <label>挂载世界书（使用官方模组时通常无需挂载无关世界书）</label>
            <div class="check-grid" id="newRpWorldChecks">
              ${worldList.map((w) => {
                const checked = uiState.preselectedWorldId ? w.id === uiState.preselectedWorldId : (!selectedMod && w.enabled);
                const tag = w.enabled ? "" : " [草稿]";
                return `<label class="check-pill"><input type="checkbox" value="${escapeHtml(w.id)}" ${checked ? "checked" : ""} />${escapeHtml(w.title)}${tag}</label>`;
              }).join("")}
            </div>
          </div>
          <div class="form-field"><label>开场背景/第一幕指令（可选，留空自动使用模组导语）</label><textarea id="newRpOpening" placeholder="可留空，或自定义你的导入指令…">${escapeHtml(_oc(selectedMod, (_v266) => _v266.openingPrompt) || "")}</textarea></div>
          <label class="check-pill" style="margin-bottom:6px;width:100%;justify-content:flex-start;">
            <input type="checkbox" id="newRpAutoPc" checked /> 🎲 若未选对应规则主角卡，自动掷骰生成 1 名角色并绑定
          </label>
          <label class="check-pill" style="margin-bottom:10px;width:100%;justify-content:flex-start;">
            <input type="checkbox" id="newRpAutoGen" checked /> ✨ 创建后立刻让 AI 写出第 1 幕正式开场
          </label>
          <button class="btn-sm primary" id="submitCreateRp" type="button" style="width:100%;">🚀 创建新档并开局</button>
        </div>
      `
      : uiState.creatingSessionType === "chat"
      ? `
        <div class="form-card">
          <div class="info-head"><h3>🐱 新建直接对话</h3><button class="btn-xs" id="cancelCreateSess">取消</button></div>
          <div class="form-field"><label>对话标题</label><input id="newChatTitle" placeholder="例如：新角色构思 / 世界观头脑风暴" /></div>
          <button class="btn-sm primary" id="submitCreateChat" type="button" style="width:100%;">创建并打开对话</button>
        </div>
      `
      : "";

    const modulesHtml = modules.map((m) => {
      const sysLabel = m.system === "coc7" ? "CoC 7e" : m.system === "dnd5e" ? "D&D 5e" : "叙事";
      const expanded = uiState.expandedIds.has(`mod:${m.id}`);
      return `
        <div class="info-block">
          <div class="info-head">
            <h3>📜 ${escapeHtml(m.title)}</h3>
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
            <button class="btn-xs" data-toggle-expand="mod:${escapeHtml(m.id)}">${expanded ? "收起导读" : "查看玩家情报"}</button>
            <button class="btn-xs" data-wizard-module="${escapeHtml(m.id)}">自定义角色开局</button>
            <button class="btn-xs accent" data-quick-module="${escapeHtml(m.id)}">🚀 自动建卡立刻开玩</button>
          </div>
        </div>
      `;
    }).join("");

    const campsHtml = camps.map((c) => {
      const isActive = appState.activeChannel === c.id;
      const isCurrentCamp = _oc(data.server, (_v299) => _v299.activeCampaignId) === c.id;
      const charCount = Array.isArray(c.selectedCharacters) && c.selectedCharacters.length > 0 ? c.selectedCharacters.length : "全部";
      const worldCount = Array.isArray(c.selectedWorldbooks) && c.selectedWorldbooks.length > 0 ? c.selectedWorldbooks.length : "默认";
      const sysBadge = c.rulesystem === "coc7" ? '<span class="module-tag coc7">CoC 7e</span>' : c.rulesystem === "dnd5e" ? '<span class="module-tag dnd5e">D&D 5e</span>' : "";
      return `
        <div class="info-block ${isActive ? "active-card" : ""}">
          <div class="info-head">
            <h3>🎭 ${escapeHtml(c.title)} ${sysBadge} ${isActive ? '<small style="color:var(--success)">(当前)</small>' : isCurrentCamp ? '<small style="color:var(--text-muted)">(活动存档)</small>' : ""}</h3>
          </div>
          <div class="info-sub">挂载角色：${escapeHtml(charCount)} · 世界书：${escapeHtml(worldCount)}${c.moduleId ? ` · 模组：${escapeHtml(c.moduleId)}` : ""}</div>
          <div class="card-actions">
            <button class="btn-xs accent" data-switch-sess="${escapeHtml(c.id)}">${isActive ? "已在当前" : "切换到此局"}</button>
            <button class="btn-xs" data-fork-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">🌿 分叉</button>
            <button class="btn-xs" data-rename-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">重命名</button>
            ${camps.length > 1 ? `<button class="btn-xs danger" data-delete-sess="${escapeHtml(c.id)}">删除</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    const chatsHtml = chats.map((c) => {
      const isActive = appState.activeChannel === c.id;
      return `
        <div class="info-block ${isActive ? "active-card" : ""}">
          <div class="info-head">
            <h3>${escapeHtml(c.title)} ${isActive ? '<small style="color:var(--success)">(当前)</small>' : ""}</h3>
          </div>
          <div class="info-sub">消息数：${_oc(c.messages, (_v267) => _v267.length) || 0}</div>
          <div class="card-actions">
            <button class="btn-xs accent" data-switch-sess="${escapeHtml(c.id)}">${isActive ? "已在当前" : "进入对话"}</button>
            <button class="btn-xs" data-rename-sess="${escapeHtml(c.id)}" data-cur-title="${escapeHtml(c.title)}">重命名</button>
            <button class="btn-xs danger" data-delete-sess="${escapeHtml(c.id)}">${c.id === "chat:default" ? "清空" : "删除"}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="openNewRpBtn" type="button">＋ 新建跑团会话</button>
        <button class="btn-sm" id="openNewChatBtn" type="button">＋ 新建直接对话</button>
      </div>
      ${createFormHtml}
      ${modulesHtml ? `<div class="info-sub" style="margin:6px 0;">🎲 内置单人/新手模组库（点击“自动建卡立刻开玩”零门槛开团）</div>${modulesHtml}` : ""}
      <div class="info-sub" style="margin:10px 0 6px;">🎭 跑团存档列表（切换会话会自动保存/恢复对应 .md 存档）</div>
      ${campsHtml}
      <div class="info-sub" style="margin:12px 0 6px;">🐱 直接对话列表（与 AI 讨论、建卡、写世界书）</div>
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
          showToast("正在随机掷骰建卡并布置模组…");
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
          showToast(json.message || "已开团，AI 正在铺写开场！");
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
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    }));
    _oc(document.getElementById("submitCreateChat"), (_v313) => _v313.addEventListener("click", async () => {
      const title = _oc(document.getElementById("newChatTitle"), (_v314) => _v314.value.trim());
      const json = await apiPost("/api/sessions/create", { type: "chat", title });
      uiState.creatingSessionType = null;
      onStateUpdate(json, json.session.id, true);
      showToast(json.message);
    }));

    sheetBody.querySelectorAll("[data-switch-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.switchSess;
        const json = await apiPost("/api/channel", { channel: id });
        onStateUpdate(json, id, true);
        showToast("已切换会话");
      });
    });

    sheetBody.querySelectorAll("[data-fork-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.forkSess;
        const turnInput = window.prompt(`从「${btn.dataset.curTitle || "此存档"}」的哪一轮分叉开新档？（输入轮次数字，如 0 或 5）：`, "0");
        if (turnInput === null) return;
        const targetTurn = Math.max(0, Math.round(Number(turnInput) || 0));
        const forkTitle = window.prompt("分叉新档名称：", `${btn.dataset.curTitle || "跑团"} · T${targetTurn}分叉`);
        if (forkTitle === null) return;
        try {
          const json = await apiPost("/api/sessions/fork", { sourceCampaignId: id, targetTurn, title: forkTitle.trim() });
          onStateUpdate(json, _oc(json.session, (_v315) => _v315.id) || null, true);
          showToast(json.message);
        } catch (err) { showToast(err.message); }
      });
    });

    sheetBody.querySelectorAll("[data-rename-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.renameSess;
        const nextTitle = window.prompt("输入新的会话名称：", btn.dataset.curTitle || "");
        if (!nextTitle || !nextTitle.trim()) return;
        const json = await apiPost("/api/sessions/rename", { id, title: nextTitle.trim() });
        onStateUpdate(json, null, false);
        showToast(json.message);
      });
    });

    sheetBody.querySelectorAll("[data-delete-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.deleteSess;
        const json = await apiPost("/api/sessions/delete", { id });
        onStateUpdate(json, _oc(json.server, (_v316) => _v316.activeChannel), true);
        showToast(json.message);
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
                    HP ${preview.character.hp}/${preview.character.max_hp} · AC ${preview.character.ac} · 先攻 ${(_nn(preview.character.initiative_mod, () => 0)) >= 0 ? "+" : ""}${_nn(preview.character.initiative_mod, () => 0)}<br/>
                    力量 ${_nn(_oc(preview.character.stats, (_v268) => _v268.STR), () => 10)} 敏捷 ${_nn(_oc(preview.character.stats, (_v269) => _v269.DEX), () => 10)} 体质 ${_nn(_oc(preview.character.stats, (_v270) => _v270.CON), () => 10)} 智力 ${_nn(_oc(preview.character.stats, (_v271) => _v271.INT), () => 10)} 感知 ${_nn(_oc(preview.character.stats, (_v272) => _v272.WIS), () => 10)} 魅力 ${_nn(_oc(preview.character.stats, (_v273) => _v273.CHA), () => 10)}
                  </div>`
                : `<div class="story-card" style="padding:10px;margin:8px 0;font-size:13px;">
                    <strong>${escapeHtml(preview.character.name)}</strong>（${escapeHtml(preview.character.occupation)} · ${preview.character.age}岁）<br/>
                    HP ${preview.character.hp}/${preview.character.max_hp} · SAN ${preview.character.san}/99 · MP ${preview.character.mp} · 幸运 ${preview.character.luck}<br/>
                    力量 ${_nn(_oc(preview.character.stats, (_v274) => _v274.STR), () => 50)} 体质 ${_nn(_oc(preview.character.stats, (_v275) => _v275.CON), () => 50)} 敏捷 ${_nn(_oc(preview.character.stats, (_v276) => _v276.DEX), () => 50)} 意志 ${_nn(_oc(preview.character.stats, (_v277) => _v277.POW), () => 50)} 智力 ${_nn(_oc(preview.character.stats, (_v278) => _v278.INT), () => 50)} 教育 ${_nn(_oc(preview.character.stats, (_v279) => _v279.EDU), () => 50)}
                  </div>`)
            : "";
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>🎲 TRPG 跑团一键建卡</h3>
                <button class="btn-xs" id="cancelTrpgGen">关闭</button>
              </div>
              <div class="toolbar-row" style="margin-bottom:8px;">
                <button class="btn-sm ${!isDnd ? "primary" : ""}" id="trpgSysCoc" type="button">🐙 CoC 7e 调查员</button>
                <button class="btn-sm ${isDnd ? "primary" : ""}" id="trpgSysDnd" type="button">🐉 D&D 5e 冒险者</button>
              </div>
              <div class="form-field"><label>角色姓名（留空随机命名）</label><input id="trpgCharName" value="${escapeHtml(g.name || "")}" placeholder="${isDnd ? "例如：林恩" : "例如：亚瑟·摩根"}" /></div>
              ${isDnd
                ? `
                  <div class="form-field">
                    <label>职业 (Class)</label>
                    <select id="trpgDndClass">
                      ${dndClasses.map((c) => `<option value="${escapeHtml(c.key)}" ${g.classKey === c.key ? "selected" : ""}>${escapeHtml(c.name || c.label)} (HP d${c.hitDie})</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-field"><label>种族</label><input id="trpgDndRace" value="${escapeHtml(g.race || "人类")}" /></div>
                `
                : `
                  <div class="form-field">
                    <label>职业 (Occupation)</label>
                    <select id="trpgCocOcc">
                      ${cocOccs.map((o) => `<option value="${escapeHtml(o.key)}" ${g.occupationKey === o.key ? "selected" : ""}>${escapeHtml(o.name || o.label)}</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-field"><label>年龄</label><input id="trpgCocAge" type="number" min="15" max="80" value="${escapeHtml(_nn(g.age, () => 26))}" /></div>
                `}
              <div class="toolbar-row" style="margin-bottom:6px;">
                <button class="btn-sm" id="trpgRollPreviewBtn" type="button">🎲 掷骰试抽属性</button>
                <button class="btn-sm primary" id="trpgSaveCharBtn" type="button">💾 生成并保存角色卡</button>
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
                <h3>${e.isNew ? "✨ 新建人物卡" : `✏️ 编辑：${escapeHtml(e.name || e.id)}`}</h3>
                <button class="btn-xs" id="cancelCharEdit">取消</button>
              </div>
              <div class="form-field">
                <label>类型</label>
                <select id="charRoleType" ${e.isNew ? "" : "disabled"}>
                  <option value="npc" ${e.roleType === "npc" ? "selected" : ""}>NPC（配角/攻略对象）</option>
                  <option value="pc" ${e.roleType === "pc" ? "selected" : ""}>PC（玩家主角）</option>
                </select>
              </div>
              <div class="form-field"><label>名字</label><input id="charName" value="${escapeHtml(e.name || "")}" placeholder="例如：林汐" /></div>
              <div class="form-field"><label>文件名 ID（英文/拼音，可留空自动生成）</label><input id="charId" value="${escapeHtml(e.id || "")}" ${e.isNew ? "" : "disabled"} placeholder="例如：lin-xi" /></div>
              ${e.rawOverride !== undefined
                ? `<div class="form-field"><label>Markdown 原文（含 Frontmatter）</label><textarea id="charRawOverride" style="min-height:180px;">${escapeHtml(e.rawOverride)}</textarea></div>`
                : `
                  <div class="form-field"><label>身份 / 职业</label><input id="charOccupation" value="${escapeHtml(e.occupation || "")}" placeholder="例如：深夜花店店主" /></div>
                  <div class="form-field"><label>所在地点</label><input id="charLocation" value="${escapeHtml(e.location || "")}" placeholder="例如：老街花店" /></div>
                  <div class="form-field"><label>外貌特征</label><input id="charAppearance" value="${escapeHtml(e.appearance || "")}" placeholder="简述穿搭、发色、辨识特征" /></div>
                  <div class="form-field"><label>性格特质</label><textarea id="charPersonality" placeholder="表面印象与内在反差">${escapeHtml(e.personality || "")}</textarea></div>
                  <div class="form-field"><label>语言习惯 / 示例台词</label><textarea id="charSpeech" placeholder="口癖、小动作或 1-2 句典型台词">${escapeHtml(e.speech || "")}</textarea></div>
                  <div class="form-field"><label>核心动机 / 秘密（仅 DM 可见）</label><textarea id="charSecrets" placeholder="未触发前 AI 不会自爆">${escapeHtml(e.secrets || "")}</textarea></div>
                `
              }
              <button class="btn-sm primary" id="submitCharSave" type="button" style="width:100%;">💾 保存人物卡到 characters/</button>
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
        subText = `CoC 7e 主角 · ${fm.occupation || ""} · HP ${_nn(fm.hp, () => "--")}/${_nn(fm.max_hp, () => "--")} · SAN ${_nn(fm.san, () => "--")} · 幸运 ${_nn(fm.luck, () => "--")}`;
      } else if (c.roleType === "pc" && fm.system === "dnd5e") {
        subText = `D&D 5e 主角 · ${fm.class_name || fm.class || fm.occupation || ""} Lv.${_nn(fm.level, () => 1)} · HP ${_nn(fm.hp, () => "--")}/${_nn(fm.max_hp, () => "--")} · AC ${_nn(fm.ac, () => "--")}`;
      } else {
        subText = c.roleType === "pc"
          ? `主角 · ${fm.occupation || ""} · 精力 ${_nn(fm.energy, () => "--")}/${_nn(fm.max_energy, () => 100)}`
          : `NPC · ${fm.occupation || ""} · 好感 ${_nn(fm.affinity, () => 0)}`;
      }

      return `
        <div class="info-block ${isAttached ? "active-card" : ""}">
          <div class="info-head">
            <h3>${c.roleType === "pc" ? "🧑‍🚀" : "🎭"} ${escapeHtml(fm.name || c.id)} ${isActivePc ? '<small style="color:var(--success)">(当前操纵)</small>' : ""}</h3>
            <span class="btn-xs">${isAttached ? "本局已启用" : "未挂载"}</span>
          </div>
          <div class="info-sub">${escapeHtml(subText)} · ${escapeHtml(c.filename)}</div>
          ${expanded ? `<div class="story-card" style="padding:10px;margin:8px 0;">${renderMarkdown(c.body)}</div>` : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="char:${escapeHtml(c.key)}">${expanded ? "收起详情" : "查看档案"}</button>
            <button class="btn-xs accent" data-toggle-char="${escapeHtml(c.key)}">${isAttached && attachedSet.size > 0 ? "移出本局" : "挂载到本局"}</button>
            ${c.roleType === "pc" && !isActivePc ? `<button class="btn-xs accent" data-set-active-pc="${escapeHtml(c.key)}">设为当前主角</button>` : ""}
            <button class="btn-xs" data-solo-start="${escapeHtml(c.key)}" data-char-name="${escapeHtml(fm.name || c.id)}">用ta开新局</button>
            <button class="btn-xs" data-edit-char="${escapeHtml(c.key)}">编辑</button>
            <button class="btn-xs danger" data-del-char="${escapeHtml(c.roleType)}:${escapeHtml(c.id)}">删除</button>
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
                <div><strong>✅ 导入报告：${escapeHtml(rep.title)}</strong>（${escapeHtml(rep.sourceSpec)}）</div>
                ${(rep.outputs || []).map((o) => `<div style="color:var(--success)">✔ 已写入 ${escapeHtml(o.filename)}</div>`).join("")}
                ${(rep.warnings || []).map((w) => `<div style="color:var(--accent)">⚠️ ${escapeHtml(w)}</div>`).join("")}
                ${(rep.unsupported || []).map((u) => `<div style="color:var(--accent)">ℹ️ 未启用字段（已保留原文件于 imports/）：${escapeHtml(u)}</div>`).join("")}
              </div>
            `
            : "";
          return `
            <div class="form-card">
              <div class="info-head">
                <h3>📥 导入酒馆 PNG / JSON 资产</h3>
                <button class="btn-xs" id="closeImportBox">关闭</button>
              </div>
              <div class="info-sub">支持 SillyTavern V2/V3 PNG 角色卡（含头像、备选问候语、内嵌世界书）、独立世界书 JSON、约束预设 JSON，自动保留原件于 <code>imports/</code>。</div>
              <div class="form-field">
                <input type="file" id="stImportFile" accept=".png,.json" />
              </div>
              <div class="toolbar-row" style="margin-bottom:0;">
                <button class="btn-sm primary" id="submitStImportBtn" type="button">🚀 解析并导入到工作区</button>
                <button class="btn-sm" id="agentImportGuideBtn" type="button">🤖 交给 Agent 整理导入</button>
              </div>
              ${repHtml}
            </div>
          `;
        })()
      : "";

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="trpgGenBtn" type="button">🎲 掷骰建卡</button>
        <button class="btn-sm" id="toggleImportBtn" type="button">📥 导入PNG/JSON</button>
        <button class="btn-sm" id="newCharFormBtn" type="button">＋ 手动新建</button>
        <button class="btn-sm" id="aiCharBtn" type="button">✨ AI 建卡</button>
      </div>
      ${importBoxHtml}
      ${trpgGenHtml}
      ${formHtml}
      ${cardsHtml || '<div class="info-block">暂无人物卡</div>'}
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
      switchToBuilder("我手里有一张酒馆角色卡或世界书（PNG/JSON），请教我如何放进 imports/ 或帮你直接解析导入并润色中文触发词。");
    }));
    _oc(document.getElementById("submitStImportBtn"), (_v325) => _v325.addEventListener("click", async () => {
      const inp = document.getElementById("stImportFile");
      const file = _oc(inp, (_v326) => _oc(_v326.files, (_v327) => _v327[0]));
      if (!file) return showToast("请先选择 .png 或 .json 文件");
      try {
        showToast("正在零依赖解包导入…");
        const b64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("读取本地文件失败"));
          reader.readAsDataURL(file);
        });
        const json = await apiPost("/api/import", {
          filename: file.name,
          base64: b64,
          kindHint: "auto",
        });
        uiState.lastImportReport = json.report;
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    }));

    _oc(document.getElementById("trpgGenBtn"), (_v328) => _v328.addEventListener("click", () => {
      const curSys = _oc(data.server, (_v329) => _v329.rulesystem) === "dnd5e" ? "dnd5e" : "coc7";
      uiState.trpgGen = uiState.trpgGen ? null : { system: curSys, occupationKey: "detective", classKey: "rogue", age: 26, race: "人类", name: "", preview: null };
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
      race: _oc(document.getElementById("trpgDndRace"), (_v338) => _v338.value.trim()) || "人类",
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
        showToast(json.message);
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
        showToast("已切换当前操纵主角");
      });
    });

    _oc(document.getElementById("newCharFormBtn"), (_v343) => _v343.addEventListener("click", () => {
      uiState.editingChar = { isNew: true, roleType: "npc", id: "", name: "" };
      render("chars");
    }));
    _oc(document.getElementById("aiCharBtn"), (_v344) => _v344.addEventListener("click", () => {
      switchToBuilder("我想新建一个人物卡（主角或 NPC）：\n名字：\n身份与外貌：\n性格与口癖：\n核心秘密：");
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
      showToast(json.message);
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
        showToast(json.message);
      });
    });

    sheetBody.querySelectorAll("[data-solo-start]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.soloStart;
        const name = btn.dataset.charName || key;
        const pcsKeys = pcs.map((p) => p.key);
        const selected = [...new Set([...pcsKeys, key])];
        const json = await apiPost("/api/sessions/create", {
          type: "rp",
          title: `与「${name}」的新篇章`,
          selectedCharacters: selected,
          selectedWorldbooks: (data.world || []).filter((w) => w.enabled).map((w) => w.id),
        });
        onStateUpdate(json, json.session.id, true);
        showToast(json.message);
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
        showToast(json.message);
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
                <h3>${w.isNew ? "🌍 新建世界书条目" : `✏️ 编辑：${escapeHtml(w.title || w.id)}`}</h3>
                <button class="btn-xs" id="cancelWorldEdit">取消</button>
              </div>
              <div class="form-field"><label>条目标题</label><input id="worldTitle" value="${escapeHtml(w.title || "")}" placeholder="例如：魔法体系 / 夜光镇法则" /></div>
              <div class="form-field"><label>文件名 ID（英文/拼音，可留空自动生成）</label><input id="worldId" value="${escapeHtml(w.id || "")}" ${w.isNew ? "" : "disabled"} placeholder="例如：magic-rules" /></div>
              <div class="form-field">
                <label>触发机制（类似 SillyTavern World Info）</label>
                <select id="worldTriggerMode">
                  <option value="constant" ${w.triggerMode !== "keyword" ? "selected" : ""}>常驻全局生效 (Constant)</option>
                  <option value="keyword" ${w.triggerMode === "keyword" ? "selected" : ""}>关键词触发 (Keyword)</option>
                </select>
              </div>
              <div class="form-field"><label>触发关键词（逗号分隔，常驻模式可留空）</label><input id="worldKeywords" value="${escapeHtml((w.keywords || []).join(", "))}" placeholder="例如：潮汐夜, 旧铜钥匙, 书店" /></div>
              <div class="form-field"><label>世界书正文（Markdown）</label><textarea id="worldBody" style="min-height:140px;" placeholder="写下该条目的规则、地点或势力设定…">${escapeHtml(w.body || "")}</textarea></div>
              <button class="btn-sm primary" id="submitWorldSave" type="button" style="width:100%;">💾 保存世界书到 world/</button>
            </div>
          `;
        })()
      : "";

    const cardsHtml = worldList.map((w) => {
      const expanded = uiState.expandedIds.has(`world:${w.id}`);
      const modeTag = w.triggerMode === "keyword" && _oc(w.keywords, (_v358) => _v358.length)
        ? `关键词：${w.keywords.join("、")}`
        : "常驻全局";
      return `
        <div class="info-block ${w.enabled ? "active-card" : ""}">
          <div class="info-head">
            <h3>📖 ${escapeHtml(w.title)}</h3>
            <button class="btn-xs ${w.enabled ? "accent" : ""}" data-toggle-world="${escapeHtml(w.id)}" data-next-enabled="${!w.enabled}">${w.enabled ? "已启用" : "已停用"}</button>
          </div>
          <div class="info-sub">${escapeHtml(modeTag)} · ${escapeHtml(w.filename)}</div>
          ${expanded ? `<div class="story-card" style="padding:10px;margin:8px 0;">${renderMarkdown(w.body)}</div>` : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="world:${escapeHtml(w.id)}">${expanded ? "收起内容" : "查看全文"}</button>
            <button class="btn-xs" data-edit-world="${escapeHtml(w.id)}">编辑</button>
            <button class="btn-xs danger" data-del-world="${escapeHtml(w.id)}">删除</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <button class="btn-sm primary" id="newWorldFormBtn" type="button">＋ 新建世界书条目</button>
        <button class="btn-sm" id="aiWorldBtn" type="button">✨ 找 AI 对话写世界书</button>
      </div>
      ${formHtml}
      ${cardsHtml || '<div class="info-block">暂无世界书文件</div>'}
    `;

    _oc(document.getElementById("newWorldFormBtn"), (_v359) => _v359.addEventListener("click", () => {
      uiState.editingWorld = { isNew: true, id: "", title: "", enabled: true, triggerMode: "constant", keywords: [], body: "" };
      render("world");
    }));
    _oc(document.getElementById("aiWorldBtn"), (_v360) => _v360.addEventListener("click", () => {
      switchToBuilder("我想新建或补充一条世界书设定（写进 world/ 目录）：\n标题：\n触发方式（常驻/关键词）：\n设定内容：");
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
      showToast(json.message);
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
        showToast(json.message);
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
        showToast(json.message);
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
          <h3>🐙 调查员状态 · ${escapeHtml(pc.name || pcObj.id)}</h3>
          <div class="stat-grid-trpg">
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>生命值 HP</span><span class="stat-card-val">${_nn(pc.hp, () => 10)} / ${_nn(pc.max_hp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>理智值 SAN</span><span class="stat-card-val">${_nn(pc.san, () => 55)} / ${_nn(pc.max_san, () => 99)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) - 5}">-5</button>
                <button class="btn-xs danger" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="san" data-adj-val="${(Number(pc.san) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>魔法值 MP</span><span class="stat-card-val">${_nn(pc.mp, () => 10)} / ${_nn(pc.max_mp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="mp" data-adj-val="${(Number(pc.mp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="mp" data-adj-val="${(Number(pc.mp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>幸运 Luck</span><span class="stat-card-val">${_nn(pc.luck, () => 50)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) - 5}">-5</button>
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="luck" data-adj-val="${(Number(pc.luck) || 0) + 1}">+1</button>
              </div>
            </div>
          </div>
          <div class="toolbar-row" style="margin-top:8px;margin-bottom:0;">
            <button class="btn-sm" id="stateShortRestBtn" type="button">☕ 短休 (+1d3 MP)</button>
            <button class="btn-sm primary" id="stateLongRestBtn" type="button">🛌 过夜休整 (+1 HP/满MP)</button>
          </div>
        </div>
      `;
    } else if (pcObj && sys === "dnd5e") {
      trpgPanelHtml = `
        <div class="info-block active-card">
          <h3>🐉 冒险者面板 · ${escapeHtml(pc.name || pcObj.id)}</h3>
          <div class="stat-grid-trpg">
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>生命值 HP</span><span class="stat-card-val">${_nn(pc.hp, () => 10)} / ${_nn(pc.max_hp, () => 10)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 5}">-5</button>
                <button class="btn-xs danger" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) - 1}">-1</button>
                <button class="btn-xs" data-adj-field="hp" data-adj-val="${(Number(pc.hp) || 0) + 1}">+1</button>
              </div>
            </div>
            <div class="stat-card-trpg">
              <div class="stat-card-head"><span>AC / 生命骰</span><span class="stat-card-val">AC ${_nn(pc.ac, () => 13)} · ${_nn(pc.hit_dice_left, () => 1)}/${_nn(pc.hit_dice_max, () => 1)}</span></div>
              <div class="stat-adj-row">
                <button class="btn-xs" data-adj-field="gold" data-adj-val="${(Number(pc.gold) || 0) - 1}">💰 ${_nn(pc.gold, () => 0)} -1</button>
                <button class="btn-xs" data-adj-field="gold" data-adj-val="${(Number(pc.gold) || 0) + 5}">+5 GP</button>
              </div>
            </div>
            ${Number(pc.spell_slots_lv1_max) > 0 ? `
              <div class="stat-card-trpg" style="grid-column:1 / -1;">
                <div class="stat-card-head"><span>1 环法术位</span><span class="stat-card-val">${_nn(pc.spell_slots_lv1, () => 0)} / ${_nn(pc.spell_slots_lv1_max, () => 0)}</span></div>
                <div class="stat-adj-row">
                  <button class="btn-xs danger" data-adj-field="spell_slots_lv1" data-adj-val="${(Number(pc.spell_slots_lv1) || 0) - 1}">消耗 -1</button>
                  <button class="btn-xs" data-adj-field="spell_slots_lv1" data-adj-val="${(Number(pc.spell_slots_lv1) || 0) + 1}">恢复 +1</button>
                </div>
              </div>
            ` : ""}
          </div>
          <div class="toolbar-row" style="margin-top:8px;margin-bottom:0;">
            <button class="btn-sm" id="stateShortRestBtn" type="button">⛺ 短休 (掷生命骰)</button>
            <button class="btn-sm primary" id="stateLongRestBtn" type="button">🛌 长休 (满HP/法术位)</button>
          </div>
        </div>
      `;
    }

    sheetBody.innerHTML = `
      ${trpgPanelHtml}
      <div class="info-block">
        <h3>当前局势</h3>
        <div class="kv-grid">
          <div class="kv-item"><span>时间天气</span>${escapeHtml([fm.day ? `第 ${fm.day} 天` : "", fm.time, fm.weather].filter(Boolean).join(" · "))}</div>
          <div class="kv-item"><span>当前地点</span>${escapeHtml(fm.location || "-")}</div>
          <div class="kv-item"><span>主角</span>${escapeHtml(pc.name || "-")}</div>
          <div class="kv-item"><span>状态</span>${escapeHtml(pc.status || "-")}</div>
        </div>
      </div>
      ${quests.length ? `<div class="info-block"><h3>当前任务</h3><ul>${quests.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ul></div>` : ""}
      <div class="info-block">
        <h3>详细状态面板 (current_state.md)</h3>
        <div class="story-card" style="padding:12px;">${renderMarkdown(_oc(data.currentState, (_v280) => _v280.body) || "")}</div>
        <button class="action-btn" id="drawerArchiveBtn" type="button" style="border-color:var(--accent);color:var(--accent);">📦 一键章节归档（防失忆 + 压缩进 summary.md）</button>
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
          ${p.systemPrompt ? `<p><strong>系统约束：</strong>${escapeHtml(p.systemPrompt)}</p>` : ""}
          ${(p.blocks || []).map((b) => `<p>• <strong>${escapeHtml(b.name)}</strong>${b.enabled ? "" : "（未启用）"}：${escapeHtml(b.content)}</p>`).join("")}
          ${p.postHistoryInstructions ? `<p><strong>后置约束：</strong>${escapeHtml(p.postHistoryInstructions)}</p>` : ""}
          ${(p.unsupported || []).length ? `<p style="color:var(--accent)">ℹ️ ${escapeHtml(p.unsupported.join("；"))}</p>` : ""}
        </div>
      `;
      return `
        <div class="info-block ${p.enabled ? "active-card" : ""}">
          <div class="info-head">
            <h3>🎛️ ${escapeHtml(p.name)}</h3>
            <button class="btn-xs ${p.enabled ? "accent" : ""}" data-toggle-preset="${escapeHtml(p.id)}" data-next-enabled="${!p.enabled}">${p.enabled ? "已启用" : "已停用"}</button>
          </div>
          <div class="info-sub">启用提示词块：${activeCount} 条 · ${escapeHtml(p.filename)}</div>
          ${expanded ? detailsHtml : ""}
          <div class="card-actions">
            <button class="btn-xs" data-toggle-expand="preset:${escapeHtml(p.id)}">${expanded ? "收起内容" : "查看预设详情"}</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="info-block">
        <h3>📥 导入 SillyTavern 提示词预设 (JSON)</h3>
        <div class="info-sub">支持兼容导入常见防抢话、人设约束与后置提示词预设文件（位于 <code>presets/</code>）。</div>
        <div class="trpg-row" style="margin-bottom:0;">
          <input type="file" id="presetFileInput" accept=".json" style="flex:1;min-width:0;font-size:12px;" />
          <button class="btn-xs accent" id="uploadPresetBtn" type="button">导入预设</button>
        </div>
      </div>
      ${cardsHtml || '<div class="info-block">暂无预设文件</div>'}
    `;

    _oc(document.getElementById("uploadPresetBtn"), (_v377) => _v377.addEventListener("click", async () => {
      const file = _oc(document.getElementById("presetFileInput"), (_v378) => _oc(_v378.files, (_v379) => _v379[0]));
      if (!file) return showToast("请选择预设 JSON 文件");
      try {
        const b64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ""));
          r.onerror = () => reject(new Error("读取失败"));
          r.readAsDataURL(file);
        });
        const json = await apiPost("/api/import", { filename: file.name, base64: b64, kindHint: "preset" });
        onStateUpdate(json, null, false);
        showToast(json.message);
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
          showToast(json.message);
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
        box = `<div class="notice"><div class="notice-title">${svgIcon("i-alert")}${escapeHtml(t("doctorAuthRequired"))}</div></div>`;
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
    items.push(checkItem(_oc(r.agy, (a) => a.ok) ? "ok" : "bad", t("doctorAgy"), escapeHtml(_oc(r.agy, (a) => a.error) || "")));
    const authStatus = r.authStatus;
    const loginCmd = _oc(r.auth, (a) => a.loginCommand) || "agy login";
    if (authStatus === "verified") items.push(checkItem("ok", t("doctorAuth"), escapeHtml(t("doctorAuthVerified"))));
    else if (authStatus === "required") items.push(checkItem("bad", t("doctorAuth"), `${escapeHtml(t("doctorAuthRequired"))} <code>${escapeHtml(loginCmd)}</code>`));
    else if (authStatus === "unknown") items.push(checkItem("warn", t("doctorAuth"), escapeHtml(t("doctorAuthUnknown"))));
    else items.push(checkItem("warn", t("doctorAuth"), escapeHtml(t("modelSrcUnknown"))));
    items.push(checkItem(_oc(r.models, (m) => m.ok) ? "ok" : "warn", tr("doctorModels", { n: _nn(_oc(r.models, (m) => m.count), () => 0) }), ""));
    if (r.usageStatus === "ok") items.push(checkItem("ok", t("doctorUsageOk"), ""));
    else if (r.usageStatus === "timeout") items.push(checkItem("warn", t("doctorUsageTimeout"), escapeHtml(t("usageTimeoutSub"))));
    else if (r.usageStatus === "unavailable") items.push(checkItem("warn", t("doctorUsageUnavailable"), ""));
    const lan = _oc(r.network, (n) => n.lanUrls) || [];
    items.push(checkItem(lan.length ? "ok" : "warn", t("doctorNet"), lan.length ? lan.map((x) => `<code>${escapeHtml(typeof x === "string" ? x : (x.url || ""))}</code>`).join(" ") : escapeHtml(t("doctorNoLan"))));
    return `<div class="check-list">${items.join("")}</div>
      <div class="state-line" style="font-size:12px;">${svgIcon("i-clock")}${escapeHtml(tr("usageCheckedAt", { t: relTime(r.checkedAt) }))}</div>
      ${runBtn}`;
  }

  function renderSystemTab(data) {
    const server = data.server || {};
    const urls = server.urls || [];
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
        <button class="action-btn" id="refreshModelsBtn" type="button">${svgIcon("i-refresh")}${escapeHtml(t("modelRefresh"))}</button>
        <button class="action-btn" id="resetConvBtn" type="button">${svgIcon("i-rewrite")}重置当前跑团上下文（从档案无缝续接）</button>
      </div>
      <div class="info-block">
        <div class="info-head"><h3>${svgIcon("i-gauge")}${escapeHtml(t("usageTitle"))}</h3></div>
        ${usageSectionHtml(isLocalAdmin)}
      </div>
      ${isLocalAdmin ? `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-shield")}${escapeHtml(t("doctorTitle"))}</h3></div>
          ${doctorSectionHtml()}
        </div>` : ""}
      ${phoneHtml}
      ${isLocalAdmin ? `
        <div class="info-block">
          <div class="info-head"><h3>${svgIcon("i-archive")}保留存档的安全更新</h3></div>
          <div class="info-sub">更新时自动跳过 <code>characters/</code>、<code>world/</code>、<code>sessions/</code>、<code>state/</code> 与本机设备授权数据。</div>
          <div class="trpg-row" style="margin-top:8px;">
            <input class="trpg-mini-input wide" id="updateRepoInput" type="text" value="${escapeHtml(_oc(uiState.updateInfo, (_v291) => _v291.githubRepo) || server.updateRepo || "")}" placeholder="owner/repo" aria-label="GitHub repo" />
            <button class="btn-xs" id="checkUpdateBtn" type="button">检查新版</button>
            <button class="btn-xs accent" id="applyUpdateBtn" type="button">保留存档更新</button>
          </div>
          ${uiState.updateInfo ? `<div class="info-sub" style="margin-top:6px;">当前 v${escapeHtml(uiState.updateInfo.localVersion || server.manifestVersion || "4.0.0")} · 远程 v${escapeHtml(uiState.updateInfo.remoteVersion || "?")}${uiState.updateInfo.message ? ` · ${escapeHtml(uiState.updateInfo.message)}` : ""}</div>` : ""}
        </div>
      ` : ""}
      <div class="info-block">
        <div class="info-head"><h3>${svgIcon("i-scroll")}剧情长线摘要</h3></div>
        <div class="story-card" style="padding:12px;">${renderMarkdown(data.summary || "暂无摘要")}</div>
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
        showToast(json.message || t("modelRefresh"));
      } catch (err) {
        b.disabled = false;
        b.textContent = err.message + " · " + t("cliNetwork");
      }
    }));
    _oc(document.getElementById("resetConvBtn"), (b) => b.addEventListener("click", async () => {
      try {
        const json = await apiPost("/api/reset-chat", { target: server.activeCampaignId || "rp:default" });
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) { showToast(err.message); }
    }));
    _oc(document.getElementById("checkUpdateBtn"), (b) => b.addEventListener("click", async () => {
      try {
        const repo = _oc(document.getElementById("updateRepoInput"), (_v386) => _v386.value.trim()) || "";
        const qs = repo ? `?repo=${encodeURIComponent(repo)}` : "";
        const res = await fetch(`/api/update/check${qs}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "检查更新失败");
        uiState.updateInfo = json.info;
        render("system");
        showToast(_oc(json.info, (_v387) => _v387.hasUpdate) ? `发现新版本 v${json.info.remoteVersion}` : (_oc(json.info, (_v388) => _v388.message) || "当前已是最新版本"));
      } catch (err) { showToast(err.message); }
    }));
    _oc(document.getElementById("applyUpdateBtn"), (b) => b.addEventListener("click", async () => {
      const repo = _oc(document.getElementById("updateRepoInput"), (_v390) => _v390.value.trim()) || "";
      if (!repo) return showToast("请先输入 GitHub 仓库 (owner/repo)，或直接用 update.bat --from <zip路径>");
      if (!window.confirm(`确认从 ${repo} 安全更新程序代码吗？（人物卡、世界书、对话存档都会保留）`)) return;
      try {
        showToast("正在备份配置并拉取更新…");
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
      if (!res.ok || !json.ok) throw new Error(json.error || "读取归档失败");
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
            <label>选择要查看的历史归档 / 实录文件</label>
            <select id="archiveFileSelect">
              ${archives.map((a) => {
                const kb = Math.max(1, Math.round((a.sizeBytes || 0) / 1024));
                return `<option value="${escapeHtml(a.filename)}" ${av.file === a.filename ? "selected" : ""}>${escapeHtml(a.title)} · ${a.turnCount}轮 · ${kb}KB</option>`;
              }).join("")}
            </select>
          </div>
          <div class="trpg-row" style="margin-bottom:0;">
            <input class="trpg-mini-input wide" id="archiveSearchInput" value="${escapeHtml(av.query)}" placeholder="搜索某句台词、人名或地名…" />
            <button class="btn-xs accent" id="archiveSearchBtn" type="button">🔍 查找</button>
            ${av.query ? `<button class="btn-xs" id="archiveClearSearchBtn" type="button">清空</button>` : ""}
          </div>
        </div>
      `
      : `<div class="info-block">暂无可读的剧情实录或归档文件</div>`;

    let bodyHtml = "";
    if (av.loading) {
      bodyHtml = `<div class="loading-state">正在读取历史章节…</div>`;
    } else if (av.error) {
      bodyHtml = `<div class="info-block" style="color:var(--danger);">读取失败：${escapeHtml(av.error)}</div>`;
    } else if (av.result) {
      const r = av.result;
      const totalPages = Math.max(1, Math.ceil((r.total || 0) / (r.limit || 8)));
      const curPage = Math.floor((r.offset || 0) / (r.limit || 8)) + 1;
      const pagerHtml = r.total > 0
        ? `
          <div class="pager-row">
            <span>共 ${r.total} 轮 · 第 ${curPage} / ${totalPages} 页</span>
            <div style="display:flex;gap:6px;">
              <button class="btn-xs" id="archivePrevBtn" type="button" ${curPage <= 1 ? "disabled" : ""}>⬅️ 上一页</button>
              <button class="btn-xs" id="archiveNextBtn" type="button" ${curPage >= totalPages ? "disabled" : ""}>下一页 ➡️</button>
            </div>
          </div>
        `
        : "";

      const itemsHtml = (r.items || []).map((t, idx) => {
        const bm = findBookmarkMatch(data, t.turnLabel, r.filename);
        const expandKey = `arch:${r.filename}:${t.turnLabel}`;
        const isLong = (t.dmText || "").length > 480;
        const expanded = uiState.expandedIds.has(expandKey);
        const shownDm = !isLong || expanded ? t.dmText : `${t.dmText.slice(0, 480)}…`;
        return `
          <div class="info-block">
            <div class="info-head">
              <h3>📜 ${escapeHtml(t.turnLabel)}</h3>
              <button class="fav-btn ${bm ? "active" : ""}" type="button" data-arch-fav="${idx}">
                ${bm ? `★ 已精选 · ${escapeHtml(bm.category)}` : "☆ 精选此轮"}
              </button>
            </div>
            ${t.playerText ? `<div class="archive-player-box"><strong>你：</strong>${escapeHtml(t.playerText)}</div>` : ""}
            <div class="story-card" style="padding:10px;">${renderMarkdown(shownDm || "（无 DM 正文）")}</div>
            ${isLong ? `<div class="card-actions"><button class="btn-xs" data-toggle-expand="${escapeHtml(expandKey)}">${expanded ? "收起全文" : "展开本轮完整剧情"}</button></div>` : ""}
          </div>
        `;
      }).join("");

      bodyHtml = `${pagerHtml}${itemsHtml || '<div class="info-block">没有找到匹配的轮次内容</div>'}${pagerHtml}`;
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
        <button class="cat-pill ${bv.category === "ALL" ? "active" : ""}" type="button" data-bm-filter="ALL">全部 (${counts.ALL})</button>
        ${categories.map((c) => `<button class="cat-pill ${bv.category === c ? "active" : ""}" type="button" data-bm-filter="${escapeHtml(c)}">${escapeHtml(c)} (${counts[c] || 0})</button>`).join("")}
      </div>
    `;

    const manageHtml = bv.managingCats
      ? `
        <div class="form-card" style="padding:10px 12px;">
          <div class="info-head"><h3>📂 管理精选分类</h3><button class="btn-xs" id="closeManageCats" type="button">收起</button></div>
          <div class="trpg-row">
            <input class="trpg-mini-input wide" id="newBmCatName" placeholder="输入新分类名称…" maxlength="20" />
            <button class="btn-xs accent" id="addBmCatBtn" type="button">＋ 添加分类</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
            ${categories.map((c) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:13px;">
                <span>📁 ${escapeHtml(c)}（${counts[c] || 0} 条）</span>
                <div style="display:flex;gap:5px;">
                  <button class="btn-xs" data-rename-cat="${escapeHtml(c)}" type="button">改名</button>
                  ${categories.length > 1 ? `<button class="btn-xs danger" data-del-cat="${escapeHtml(c)}" type="button">删除</button>` : ""}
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
            <h3>⭐ ${escapeHtml(b.turnLabel)}</h3>
            <span class="module-tag">${escapeHtml(b.category)}</span>
          </div>
          <div class="info-sub">${escapeHtml(b.campaignTitle || "跑团")} · 来源：${escapeHtml(b.sourceFile || "active_session.md")}</div>
          ${b.note ? `<div class="bm-note-bar">📌 ${escapeHtml(b.note)}</div>` : ""}
          ${b.playerText ? `<div class="archive-player-box"><strong>你：</strong>${escapeHtml(b.playerText)}</div>` : ""}
          <div class="story-card" style="padding:10px;">${renderMarkdown(shownDm || "")}</div>
          <div class="card-actions">
            ${isLong ? `<button class="btn-xs" data-toggle-expand="${escapeHtml(expandKey)}" type="button">${expanded ? "收起" : "展开全文"}</button>` : ""}
            <button class="btn-xs accent" data-edit-bm="${escapeHtml(b.id)}" type="button">✏️ 分类 / 备注</button>
            <button class="btn-xs danger" data-del-bm="${escapeHtml(b.id)}" type="button">🗑️ 取消收藏</button>
          </div>
        </div>
      `;
    }).join("");

    sheetBody.innerHTML = `
      <div class="toolbar-row">
        <input class="trpg-mini-input wide" id="bmSearchInput" value="${escapeHtml(bv.query)}" placeholder="搜索已收藏的名场面或备注…" />
        <button class="btn-xs" id="toggleManageCatsBtn" type="button">📂 分类管理</button>
      </div>
      ${manageHtml}
      ${catChipsHtml}
      ${itemsHtml || `<div class="info-block">这里还没有精选收藏～<br/><span style="color:var(--text-muted);font-size:12.5px;">可以在剧情主界面或「历史」归档查看器里，点击任意一轮右上角的 <strong>☆ 精选</strong> 收藏进来 ✨</span></div>`}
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
        if (!name) return showToast("请输入分类名称");
        const json = await apiPost("/api/bookmarks/categories", { action: "add", name });
        onStateUpdate(json, null, false);
        showToast(json.message);
      } catch (err) {
        showToast(err.message);
      }
    }));
    sheetBody.querySelectorAll("[data-rename-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const oldName = btn.dataset.renameCat;
          const nextName = window.prompt("将分类重命名为：", oldName);
          if (!nextName || !nextName.trim() || nextName.trim() === oldName) return;
          const json = await apiPost("/api/bookmarks/categories", { action: "rename", name: oldName, newName: nextName.trim() });
          if (bv.category === oldName) bv.category = nextName.trim();
          onStateUpdate(json, null, false);
          showToast(json.message);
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
          showToast(json.message);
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
          showToast(json.message);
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
