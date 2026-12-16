/**
 * Prompt assembly for Tavern single-shot RP, Agent-mode RP, Direct Chat, and Archive compression.
 * Supports SillyTavern/custom prompt & constraint presets, CoC 7e / D&D 5e referee rules,
 * and hidden-secret DM module guidance.
 */

import { extractRecentSessionText, selectTriggeredWorldbooks } from "./workspace.mjs";

export function getLengthInstruction(lengthMode) {
  if (lengthMode === "standard") {
    return "篇幅适中紧凑（约 700~1,200 字），但若玩家在输入中要求写长或细写，则完全放开篇幅。";
  }
  if (lengthMode === "rich") {
    return "【细腻长文模式 · 无需省 Token】充分展开五感细节、动作层次与人物互动（约 1,500~3,500+ 字），遇到精彩场景或玩家要求写长时完全放开铺陈，不敷衍收尾。";
  }
  return "【无限畅写大章模式 · 完全放开篇幅与剧情调度】请彻底放开字数与 Token 限制（建议 2,500~6,000+ 字，随剧情张力自然拉长写透，不设上限）！允许你以高水准长篇小说的质感大跨度铺陈环境气氛、多镜头群像反应、NPC 的主动试探/撩拨/冲突推进与细腻感官描写。只要严格忠于各角色的人设原意与世界观逻辑（不 OOC、不强行替主角做重大逆转抉择），尽情发挥你的全部叙事与文学实力！";
}

export function buildTrpgSystemRulesBlock(rulesystem, activeModule) {
  const parts = [];
  if (rulesystem === "coc7") {
    parts.push(
      "### 【TRPG 规则引擎：克苏鲁的呼唤 第七版 (CoC 7e) Keeper 裁定规范】",
      "1. **百分骰技能检定（1D100）**：越低越好。大成功 `01`；极难成功 `<= 技能值/5`（下取整）；困难成功 `<= 技能值/2`（下取整）；常规成功 `<= 技能值`；失败 `> 技能值`；大失败 `100`（技能 <50 时 `>=96` 即大失败）。",
      "2. **奖惩骰与孤注一掷**：有利环境给奖励骰、不利给惩罚骰；若玩家常规失败可允许“孤注一掷（Push Roll）”并明示重骰失败将引发的严重后果；除战斗外也可建议玩家消耗`幸运`补差。",
      "3. **若玩家已在输入中附带真实骰点结果（如 `[CoC检定]` 或 `[SAN检定]`）**：直接采信该结果判定成败与扣减数值，**禁止再重骰同一动作**；若未附带骰点但剧情需要未知检定，优先从预备骰池 `1d100` 取值，或在回复中明确请求玩家下一轮使用骰盘检定。",
      "4. **SAN（理智）与受伤结算**：目击非自然诡异或死者恐怖时要求 `SAN 检定`（如 `0/1D3`、`1/1D6`），若单次损失 `>= 5` 点标记临时性疯狂；所有 `hp / mp / san / luck` 的数值变动必须同时反映在文末 `<<<STATE>>>` JSON 中。"
    );
  } else if (rulesystem === "dnd5e") {
    parts.push(
      "### 【TRPG 规则引擎：龙与地下城 第五版 (D&D 5e) DM 裁定规范】",
      "1. **D20 核心检定**：`1d20 + 属性调整值 +（若熟练则+熟练加值） >= 目标 DC / AC` 即成功。`Nat 20` 为大成功/暴击（攻击骰伤害骰翻倍），`Nat 1` 为大失败；注意结合**优势（取高）**与**劣势（取低）**。",
      "2. **若玩家输入中已附带真实骰点（如 `[D&D检定]`）**：直接采用该点数与角色卡修正结算结果，绝不凭空改点。",
      "3. **战斗与资源管理**：清晰交代敌人先攻、AC 与每轮动作后果；扣减玩家 HP、消耗 1 环法术位（`spell_slots_lv1`）或获得金币（`gold`）时，必须在文末 `<<<STATE>>>` JSON 中精确写明当前新数值。"
    );
  }

  if (activeModule) {
    parts.push(
      "",
      `### 【当前挂载预设模组档案（Keeper/DM 绝密指引，严禁提前剧透给玩家）：${activeModule.title}】`,
      activeModule.rawBody
    );
  }
  return parts.join("\n");
}

function getStateSchemaHint(rulesystem) {
  if (rulesystem === "coc7") {
    return '{"day":1,"time":"14:45","location":"当前地点","hp":10,"san":65,"mp":12,"luck":55,"status":"调查中"}';
  }
  if (rulesystem === "dnd5e") {
    return '{"day":1,"time":"08:30","location":"当前地点","hp":12,"ac":14,"hit_dice_left":1,"spell_slots_lv1":2,"gold":10,"status":"整装待发"}';
  }
  return '{"day":1,"time":"21:45","location":"当前地点","energy":90,"status":"当前状态","npc_affinity":{"shen-nian":5}}';
}

function buildPresetsSection(activePresets = []) {
  if (!Array.isArray(activePresets) || activePresets.length === 0) {
    return { systemSection: "", postSection: "" };
  }
  const sysParts = [];
  const postParts = [];
  for (const p of activePresets) {
    if (!p?.enabled) continue;
    if (p.systemPrompt) sysParts.push(`[预设 · ${p.name}] ${p.systemPrompt}`);
    if (Array.isArray(p.blocks)) {
      for (const b of p.blocks) {
        if (b?.enabled && b.content) {
          sysParts.push(`- **${b.name}**：${b.content}`);
        }
      }
    }
    if (p.postHistoryInstructions) {
      postParts.push(`[后置约束 · ${p.name}] ${p.postHistoryInstructions}`);
    }
  }
  return {
    systemSection: sysParts.join("\n"),
    postSection: postParts.join("\n"),
  };
}

export function buildTurnPrompt(turnNumber, campaign, worldbooks, allChars, lengthMode = "rich", activeModule = null, activePresets = []) {
  const activeWorld = worldbooks.filter((w) => {
    if (!w.enabled) return false;
    if (Array.isArray(campaign?.selectedWorldbooks) && campaign.selectedWorldbooks.length > 0) {
      return campaign.selectedWorldbooks.includes(w.id);
    }
    return true;
  });

  const activeCharFiles =
    Array.isArray(campaign?.selectedCharacters) && campaign.selectedCharacters.length > 0
      ? allChars.filter((c) => campaign.selectedCharacters.includes(c.key)).map((c) => c.filename)
      : [];

  const worldHints = activeWorld
    .map((w) =>
      w.triggerMode === "keyword" && w.keywords.length > 0
        ? `${w.filename}（关键词触发：${w.keywords.join("、")}）`
        : w.filename
    )
    .join("、");

  const rulesystem = campaign?.rulesystem || "narrative";
  const { systemSection, postSection } = buildPresetsSection(activePresets);

  return [
    `请处理 turns/player_input.md 中的第 ${turnNumber} 轮玩家输入，严格遵守工作区 AGENTS.md 与 .agents/skills/md-turn-exchange/SKILL.md 的「模式 A：MD 文件回合交流模式」：`,
    "1. 读取 turns/player_input.md、state/current_state.md、rules/style-guide.md、rules/mechanics.md 以及当前场景涉及的角色卡与世界设定（若 turns/player_input.md 含 OOC 指令则优先处理）。",
    activeCharFiles.length > 0 ? `   - 本会话重点挂载角色卡：${activeCharFiles.join("、")}` : "",
    worldHints ? `   - 本会话启用的世界书文件：${worldHints}（未列出的世界书已禁用，请勿引用）。` : "",
    rulesystem !== "narrative" ? `   - 当前规则体系：${rulesystem}${activeModule ? `，挂载模组文件：${activeModule.filename}` : ""}` : "",
    systemSection ? `   - 启用的模型约束预设：\n${systemSection}` : "",
    `   - 篇幅与质感要求：${getLengthInstruction(lengthMode)}`,
    "2. 若行动涉及不确定结果或需要检定，务必执行 node .agents/skills/dice-roller/scripts/roll.mjs 获取真随机骰点，禁止口头编造点数。",
    `3. 将本轮完整 DM 回复覆写进 turns/dm_output.md（YAML Frontmatter 含 turn: ${turnNumber}、timestamp、location；正文直接写判定记录若有、剧情正文、末尾紧凑状态栏，不要夹带模板说明文字），并同步更新 state/current_state.md 与变动角色卡的 Frontmatter。`,
    `4. 将本轮追加保存到 sessions/logs/active_session.md，格式清晰分段：以 "---" 开头，使用 "### 第 ${turnNumber} 轮"、"**[Player]**" 段落和 "**[DM]**" 段落记录本轮完整内容。`,
    postSection ? `5. 后置约束：${postSection}` : "",
    "6. 全部文件保存完毕后，仅输出一行极简完成提示即可（不要在终端输出正文）。",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function buildTavernRpPrompt({
  turnNumber,
  icText,
  oocText,
  campaign,
  worldbooks,
  pcs,
  npcs,
  rawState,
  rawSummary,
  rawActiveSession,
  styleGuide,
  mechanics,
  preRolledD20,
  preRolledD100,
  lengthMode = "rich",
  rulesystem = "narrative",
  activeModule = null,
  activePresets = [],
}) {
  const allChars = [...pcs, ...npcs];
  const activeChars =
    Array.isArray(campaign?.selectedCharacters) && campaign.selectedCharacters.length > 0
      ? allChars.filter((c) => campaign.selectedCharacters.includes(c.key))
      : allChars;

  const recentHistory = extractRecentSessionText(rawActiveSession, 6);
  const triggeredWorld = selectTriggeredWorldbooks(
    worldbooks,
    campaign,
    `${icText}\n${oocText}\n${recentHistory.slice(-1500)}`
  );

  const charsSection = activeChars
    .map((c) => `### [${c.roleType.toUpperCase()}] ${c.frontmatter?.name || c.id} (${c.filename})\n${c.raw}`)
    .join("\n\n");

  const worldSection = triggeredWorld
    .map((w) => `### ${w.title} (${w.filename})\n${w.body}`)
    .join("\n\n");

  const trpgBlock = buildTrpgSystemRulesBlock(rulesystem, activeModule);
  const { systemSection, postSection } = buildPresetsSection(activePresets);

  return [
    "【原生酒馆·单次直出模式（关键指令）】",
    "你现在是本局跑团的主持人（DM）。所有必需档案已由服务端直接注入在下方，**严格禁止调用任何 read_file / write_file / edit_file / run_command / 搜索工具**！只需做 **1 次纯文本回复**，服务端会自动将你的正文写入 `turns/dm_output.md` 与剧本日志。",
    "",
    "## 一、规则与文风",
    styleGuide.trim(),
    rulesystem === "narrative" ? mechanics.trim() : "",
    systemSection ? `\n### 【生效模型约束预设】\n${systemSection}` : "",
    trpgBlock,
    `- **真随机预备骰池**（若本轮行动需要检定且玩家未附带骰点，直接取用下方真实结果并加上角色属性加值，严禁编造其他点数；无需检定则忽略）：\`1d20 = ${preRolledD20}\` | \`1d100 = ${preRolledD100}\``,
    "",
    "## 二、挂载角色档案",
    charsSection || "（无）",
    "",
    "## 三、生效世界书",
    worldSection || "（无）",
    "",
    "## 四、长线摘要与最近剧情（滑动窗口）",
    rawSummary.trim(),
    "",
    recentHistory,
    "",
    "## 五、当前状态面板",
    rawState.trim(),
    "",
    `## 六、第 ${turnNumber} 轮玩家输入`,
    icText ? `行动与台词：${icText}` : "",
    oocText ? `后台 OOC 指令：${oocText}` : "",
    postSection ? `\n## 后置提示词约束\n${postSection}` : "",
    "",
    "## 输出格式铁律",
    `1. 直接输出本轮沉浸式剧情正文（${getLengthInstruction(lengthMode)} 保持忠于人设原意，把选择权自然交回主角，末尾附紧凑状态栏），**不要输出任何工具提示或元说明**。`,
    "2. 在整段回复的最末尾，单独附带一个状态同步 JSON 块（仅填写本轮发生变化的字段即可；若有数值变化务必准确同步）：",
    "<<<STATE>>>",
    getStateSchemaHint(rulesystem),
    "<<<END_STATE>>>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildTavernChatPrompt({ thread, userText, pcs, npcs, worldbooks, rawSummary }) {
  const recentMsgs = (thread.messages || []).slice(-8);
  const historyText = recentMsgs
    .map((m) => `${m.role === "user" ? "用户" : "助手"}：${m.text}`)
    .join("\n\n");

  const charList = [...pcs, ...npcs]
    .map((c) => `- ${c.filename}: ${c.frontmatter?.name || c.id} (${c.frontmatter?.occupation || ""})`)
    .join("\n");

  const worldList = worldbooks
    .map((w) => `- ${w.filename}: ${w.title} [${w.enabled ? "已启用" : "停用"}]`)
    .join("\n");

  return [
    "【直接对话·单次直出模式（省流高速）】",
    "你正在网页端直接对话窗口与用户交流，非跑团回合。**严格禁止调用任何读写/搜索/终端工具**，请一次性完成回复。",
    "当前已有文件索引：",
    charList || "（暂无角色卡）",
    worldList || "（暂无世界书）",
    "",
    rawSummary ? `当前剧本摘要：\n${rawSummary.slice(0, 800)}\n` : "",
    historyText ? `最近对话记录：\n${historyText}\n` : "",
    `用户最新消息：\n${userText}`,
    "",
    "【文件写入约定】",
    "- 如果只是讨论设定或回答问题，直接正常回复即可。",
    "- 如果用户要求【新建或修改人物卡/世界书】，请在回复末尾用如下标记输出完整文件内容，服务端会自动为你保存（仅支持 `characters/pcs/*.md`、`characters/npcs/*.md`、`world/*.md`）：",
    "<<<FILE:characters/npcs/example.md>>>",
    "---",
    'name: "角色名"',
    'role: "NPC"',
    "---",
    "# 档案正文...",
    "<<<END_FILE>>>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildArchivePrompt({ existingSummary, archivedText, currentState }) {
  return [
    "【章节归档与记忆压缩（单次输出 · 严禁调用任何文件或命令工具）】",
    "请将以下“旧剧情实录”与“已有长线摘要”合并浓缩成一份极简、精确的 Markdown 摘要正文，用于防失忆长期记忆。",
    "要求：",
    "1. 只输出浓缩后的 Markdown 正文（直接以 `## 已发生时间线` 开头，不要任何解释、寒暄或代码块外壳）。",
    "2. 分为三个小节：",
    "   - `## 已发生时间线`（按顺序合并浓缩，保留关键事件、约定、重大转折，最多 8~12 条简洁要点）",
    "   - `## 核心伏笔与未解之谜`（保留未回收伏笔，去掉已解决的旧条目）",
    "   - `## 重要人物关系与物品备忘`（当前关键NPC态度变化、重要道具线索）",
    "3. 忠实于事实，绝不编造未发生的剧情。",
    "",
    "### 已有摘要",
    existingSummary.trim() || "（暂无）",
    "",
    "### 当前状态快照",
    currentState.trim() || "（暂无）",
    "",
    "### 需要归档压缩的旧剧情实录",
    archivedText.trim(),
  ].join("\n");
}

export function buildDirectChatPrompt(userText, existingFilesHint = "") {
  return [
    "【模式：直接对话 & 设定/建卡/世界书助手（非跑团回合）】",
    "你正在网页端直接对话窗口中与用户交流，不要触发 turns/player_input.md -> turns/dm_output.md 的跑团回合流。",
    existingFilesHint ? `当前已有档案概览：${existingFilesHint}` : "",
    "执行原则（兼顾质量与速度/省额度）：",
    "1. 若用户只是讨论构思、提问或尚未定稿，请直接回答并给出建议，不要多余扫描或读取无关文件。",
    "2. 若用户明确要求【新建或修改人物卡】：遵循 `.agents/skills/character-builder/SKILL.md` 的 YAML Frontmatter + Markdown 正文规范，直接创建或修改 `characters/pcs/` 或 `characters/npcs/` 下的 `.md` 文件。",
    "3. 若用户要求【新建或修改世界书】：直接在 `world/` 下创建或更新对应 `.md` 文件（带 `title`、`enabled`、`trigger_mode`、`keywords` 的 YAML Frontmatter）。",
    "4. 若用户要求【换题材 / 重置开局】：同步更新 `world/`、`characters/`、`state/current_state.md`、`sessions/summary.md`、`sessions/logs/active_session.md` 和 `turns/dm_output.md`。",
    "5. 直接清晰回复用户，若有改动文件请在结尾简要列出文件路径。",
    "",
    "用户消息：",
    userText,
  ]
    .filter(Boolean)
    .join("\n");
}
