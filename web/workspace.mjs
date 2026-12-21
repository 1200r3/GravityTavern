/**
 * Workspace Markdown / Frontmatter / Multi-Campaign / Character / Worldbook manager.
 */

import fs from "node:fs";
import { randomUUID } from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";

export function parseScalar(raw) {
  const s = raw.trim();
  if (s.startsWith('"') && s.endsWith('"')) {
    return s
      .slice(1, -1)
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  if (s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1);
  }
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+$/.test(s)) return Number.parseInt(s, 10);
  return s;
}

export async function writeAtomicFile(filePath, content, encoding = "utf8") {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = filePath + "." + randomUUID() + ".tmp";
  try {
    await fsp.writeFile(tmp, content, encoding);
    // Short-lived Windows file locks should not trigger another model call.
    for (let attempt = 0; ; attempt++) {
      try {
        await fsp.rename(tmp, filePath);
        break;
      } catch (error) {
        if (attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
        await new Promise(resolve => setTimeout(resolve, 30 * 2 ** attempt));
      }
    }
  } catch (err) {
    await fsp.unlink(tmp).catch(() => {});
    throw err;
  }
}

export function parseMarkdownWithFrontmatter(text) {
  const normalized = (text || "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  if (!match) {
    return { frontmatter: {}, body: normalized.trim() };
  }

  const rawYaml = match[1];
  const body = match[2].trim();
  const frontmatter = {};
  const lines = rawYaml.split("\n");

  let currentKey = null;
  let currentType = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const listItem = /^\s+-\s+(.*)$/.exec(line);
    if (listItem && currentKey) {
      if (currentType !== "array") {
        frontmatter[currentKey] = [];
        currentType = "array";
      }
      frontmatter[currentKey].push(parseScalar(listItem[1]));
      continue;
    }

    const nestedKv = /^\s{2,}([^:\n]+):\s*(.*)$/.exec(line);
    if (nestedKv && currentKey) {
      if (currentType !== "object") {
        frontmatter[currentKey] = {};
        currentType = "object";
      }
      frontmatter[currentKey][nestedKv[1].trim()] = parseScalar(nestedKv[2]);
      continue;
    }

    const topKv = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (topKv) {
      currentKey = topKv[1];
      const val = topKv[2].trim();
      if (val === "") {
        frontmatter[currentKey] = [];
        currentType = "pending";
      } else {
        frontmatter[currentKey] = parseScalar(val);
        currentType = "scalar";
      }
    }
  }

  return { frontmatter, body };
}

export function stripDmSecretSection(markdown) {
  return (markdown || "").replace(
    /\n##\s*核心秘密（仅\s*DM\s*可见[\s\S]*?(?=\n##\s|$)/g,
    "\n## 核心秘密\n* （为防止剧透，仅 DM 可见内容已隐藏）"
  );
}

export async function safeReadFile(filePath, fallback = "") {
  try {
    return await fsp.readFile(filePath, "utf8");
  } catch {
    return fallback;
  }
}

export function sanitizeSlug(raw, fallbackPrefix) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/\.md$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function yamlStr(val) {
  return `"${String(val || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n")}"`;
}

export function formatCharacterMarkdown({ roleType, name, occupation, status, affinity, energy, location, appearance, personality, speech, secrets }) {
  const isPc = roleType === "pc";
  const lines = ["---"];
  lines.push(`name: ${yamlStr(name || "未命名角色")}`);
  lines.push(`role: ${yamlStr(isPc ? "PC" : "NPC")}`);
  lines.push(`occupation: ${yamlStr(occupation || "未知身份")}`);
  if (isPc) {
    lines.push(`energy: ${Number.isFinite(Number(energy)) ? Number(energy) : 100}`);
    lines.push("max_energy: 100");
  } else {
    lines.push(`affinity: ${Number.isFinite(Number(affinity)) ? Number(affinity) : 0}`);
    lines.push('relationship_stage: "初遇"');
  }
  lines.push(`location: ${yamlStr(location || "待定")}`);
  lines.push(`status: ${yamlStr(status || (isPc ? "状态良好" : "待登场"))}`);
  lines.push("---", "");
  lines.push(`# ${isPc ? "🧑‍🚀 玩家主角卡" : "🎭 NPC 档案"}：${name || "未命名角色"}`, "");
  if (appearance) lines.push(`* **外貌特征**：${appearance.trim()}`, "");
  if (personality) lines.push("## 性格特质", personality.trim(), "");
  if (speech) lines.push("## 语言与习惯（示例台词）", speech.trim(), "");
  if (secrets) {
    lines.push(
      isPc ? "## 核心动机" : "## 核心秘密（仅 DM 可见，未触发前严禁直接自爆）",
      secrets.trim(),
      ""
    );
  }
  return lines.join("\n");
}

export function formatWorldbookMarkdown({ title, enabled = true, triggerMode = "constant", keywords = [], body = "" }) {
  const cleanKeywords = Array.isArray(keywords)
    ? keywords.map((k) => String(k).trim()).filter(Boolean)
    : String(keywords || "")
        .split(/[,，\n]/)
        .map((k) => k.trim())
        .filter(Boolean);

  const lines = [
    "---",
    `title: ${yamlStr(title || "世界书条目")}`,
    `enabled: ${enabled !== false}`,
    `trigger_mode: ${yamlStr(triggerMode === "keyword" ? "keyword" : "constant")}`,
  ];
  if (cleanKeywords.length > 0) {
    lines.push("keywords:");
    for (const kw of cleanKeywords) {
      lines.push(`  - ${yamlStr(kw)}`);
    }
  }
  lines.push("---", "", `# 📖 ${title || "世界书条目"}`, "", (body || "").trim(), "");
  return lines.join("\n");
}

export async function readCharactersFromDir(dirPath, roleType) {
  try {
    const entries = await fsp.readdir(dirPath, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const id = entry.name.replace(/\.md$/i, "");
      const fullPath = path.join(dirPath, entry.name);
      const raw = await safeReadFile(fullPath, "");
      const parsed = parseMarkdownWithFrontmatter(raw);
      items.push({
        id,
        key: `${roleType === "pc" ? "pcs" : "npcs"}/${id}`,
        filename: `characters/${roleType === "pc" ? "pcs" : "npcs"}/${entry.name}`,
        roleType,
        frontmatter: parsed.frontmatter,
        body: roleType === "npc" ? stripDmSecretSection(parsed.body) : parsed.body,
        rawEditableBody: parsed.body,
        raw,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export async function readWorldBooks(worldDir) {
  try {
    const entries = await fsp.readdir(worldDir, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const id = entry.name.replace(/\.md$/i, "");
      const fullPath = path.join(worldDir, entry.name);
      const raw = await safeReadFile(fullPath, "");
      const parsed = parseMarkdownWithFrontmatter(raw);
      const titleMatch = /^#\s+(.+)$/m.exec(parsed.body);
      const fm = parsed.frontmatter;
      items.push({
        id,
        filename: `world/${entry.name}`,
        title: fm.title || (titleMatch ? titleMatch[1].replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, "").trim() : id),
        enabled: fm.enabled !== false,
        triggerMode: fm.trigger_mode === "keyword" ? "keyword" : "constant",
        keywords: Array.isArray(fm.keywords) ? fm.keywords : [],
        frontmatter: fm,
        body: parsed.body,
        raw,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export function buildPlayerInputMarkdown(turnNumber, icText, oocText, mode = "ic") {
  const cleanIc = (icText || "").trim() || "（无行动描述）";
  const cleanOoc = (oocText || "").trim() || "- （无）";
  return [
    "---",
    `turn: ${turnNumber}`,
    `mode: ${mode}`,
    "request_check: auto",
    "---",
    "",
    "# ✍️ 玩家本轮输入 (Player Input)",
    "",
    "> 使用方式：在下面写完你的行动和台词并保存，然后让 Antigravity 读取本文件（例如发送 `@turns/player_input.md`），AI 的回复将只输出到 `turns/dm_output.md`！",
    "",
    "## 1. 行动与台词 (IC)",
    cleanIc,
    "",
    "## 2. 后台指令 (OOC，可选，不用可留空)",
    cleanOoc,
    "",
  ].join("\n");
}

const CAMPAIGN_FILES = [
  ["player_input.md", ["turns", "player_input.md"]],
  ["dm_output.md", ["turns", "dm_output.md"]],
  ["current_state.md", ["state", "current_state.md"]],
  ["active_session.md", ["sessions", "logs", "active_session.md"]],
  ["summary.md", ["sessions", "summary.md"]],
];

async function copyDirMdFiles(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return;
  await fsp.mkdir(dstDir, { recursive: true });
  const entries = await fsp.readdir(srcDir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isFile() && e.name.endsWith(".md")) {
      await fsp.copyFile(path.join(srcDir, e.name), path.join(dstDir, e.name));
    }
  }
}

export async function snapshotLiveCampaignToDir(rootDir, campaignDir) {
  await fsp.mkdir(campaignDir, { recursive: true });
  for (const [snapName, relParts] of CAMPAIGN_FILES) {
    const src = path.join(rootDir, ...relParts);
    const dst = path.join(campaignDir, snapName);
    if (fs.existsSync(src)) {
      await fsp.copyFile(src, dst);
    }
  }
  await copyDirMdFiles(path.join(rootDir, "characters", "pcs"), path.join(campaignDir, "characters", "pcs"));
  await copyDirMdFiles(path.join(rootDir, "characters", "npcs"), path.join(campaignDir, "characters", "npcs"));
}

export async function restoreCampaignFromDirToLive(rootDir, campaignDir) {
  for (const [snapName, relParts] of CAMPAIGN_FILES) {
    const src = path.join(campaignDir, snapName);
    const dst = path.join(rootDir, ...relParts);
    await fsp.mkdir(path.dirname(dst), { recursive: true });
    if (fs.existsSync(src)) {
      await fsp.copyFile(src, dst);
    } else if (fs.existsSync(dst)) {
      await fsp.writeFile(dst, "", "utf8");
    }
  }
  if (fs.existsSync(path.join(campaignDir, "characters"))) {
    await copyDirMdFiles(path.join(campaignDir, "characters", "pcs"), path.join(rootDir, "characters", "pcs"));
    await copyDirMdFiles(path.join(campaignDir, "characters", "npcs"), path.join(rootDir, "characters", "npcs"));
  }
}

// A running story owns its input snapshot. Publish only its changed files,
// never another story's live workspace or unchanged shared character cards.
export async function stageStory(root, campaignDir, agent) {
  await fsp.mkdir(campaignDir, { recursive: true });
  const job = await fsp.mkdtemp(path.join(campaignDir, ".turn-"));
  const work = path.join(job, "work");
  const base = path.join(job, "base");
  const clean = () => fsp.rm(job, { recursive: true, force: true, maxRetries: 3 });
  try {
    await snapshotLiveCampaignToDir(root, base);
    await restoreCampaignFromDirToLive(work, base);
    if (agent) {
      for (const name of ["AGENTS.md", "rules", "world", "modules", ".agents/skills/dice-roller"]) {
        const source = path.join(root, name);
        if (fs.existsSync(source)) await fsp.cp(source, path.join(work, name), {
          recursive: true, filter: file => !fs.lstatSync(file).isSymbolicLink()
        });
      }
    }
    return { work, base, clean };
  } catch (err) {
    await clean();
    throw err;
  }
}

export async function publishStory({ work, base }, root, campaignDir, active, turn) {
  const changes = [];
  async function queue(rel, snap) {
    const input = path.join(work, rel);
    if (!(await fsp.lstat(input)).isFile()) throw Error("Expected regular story file");
    const next = await fsp.readFile(input, "utf8");
    const before = await readTurnFile(path.join(base, snap));
    if (before === next && snap !== "player_input.md") return;
    for (const file of [path.join(campaignDir, snap), ...(active ? [path.join(root, rel)] : [])]) {
      const prior = await readTurnFile(file);
      if (prior === next) continue;
      if (file === path.join(root, rel) && prior !== before) throw Error("生成期间存档已被修改，请检查本轮后再试。");
      changes.push({ file, prior, next });
    }
  }
  for (const [snap, parts] of CAMPAIGN_FILES) {
    if (fs.existsSync(path.join(work, ...parts))) await queue(path.join(...parts), snap);
  }
  for (const role of ["pcs", "npcs"]) {
    const folder = path.join("characters", role);
    if (!fs.existsSync(path.join(work, folder))) continue;
    for (const item of await fsp.readdir(path.join(work, folder), { withFileTypes: true })) {
      if (!item.isFile() || !item.name.endsWith(".md")) continue;
      const rel = path.join(folder, item.name);
      await queue(rel, rel);
    }
  }
  await commitTurnFiles(changes);
  await createTurnCheckpoint(work, campaignDir, turn);
}

export async function initNewCampaignFiles(
  rootDir,
  {
    title,
    characters = [],
    worldbooks = [],
    openingPrompt = "",
    rulesystem = "narrative",
    module = null,
  }
) {
  const pcs = characters.filter((c) => c.roleType === "pc");
  const npcs = characters.filter((c) => c.roleType === "npc");
  const pc = pcs[0];
  const pcName = pc?.frontmatter?.name || "主角";
  const pcFm = pc?.frontmatter || {};
  const modFm = module?.frontmatter || {};
  const startLocation = modFm.start_location || npcs[0]?.frontmatter?.location || pcFm.location || "初始场景";
  const startTime = modFm.start_time || "20:00";
  const startWeather = modFm.start_weather || "微风";
  const activeLinks = characters.map((c) => `  - "[[${c.id}|${c.frontmatter?.name || c.id}]]"`).join("\n");
  const npcSnapshots = npcs
    .map((n) => `* **[[${n.id}|${n.frontmatter?.name || n.id}]]**：好感度 \`${n.frontmatter?.affinity ?? 0}\`（${n.frontmatter?.relationship_stage || "初遇"}）| ${n.frontmatter?.status || "在场"}`)
    .join("\n");

  const worldTitles = worldbooks.map((w) => w.title || w.id).join("、") || (module ? module.title : "默认世界观");
  const opener = openingPrompt?.trim()
    || modFm.opening_prompt
    || `你身处「${startLocation}」，故事「${title}」由此展开。`;

  let pcStatusLines;
  if (rulesystem === "coc7" && pc) {
    pcStatusLines = [
      `* **生命值 (HP)**：${pcFm.hp ?? 10} / ${pcFm.max_hp ?? 10}`,
      `* **理智值 (SAN)**：${pcFm.san ?? 55} / ${pcFm.max_san ?? 99}`,
      `* **魔法值 (MP)**：${pcFm.mp ?? 10} / ${pcFm.max_mp ?? 10} | **幸运**：${pcFm.luck ?? 50}`,
      `* **状态**：${pcFm.status || "调查准备中"}`,
    ];
  } else if (rulesystem === "dnd5e" && pc) {
    pcStatusLines = [
      `* **生命值 (HP)**：${pcFm.hp ?? 10} / ${pcFm.max_hp ?? 10} | **护甲等级 (AC)**：${pcFm.ac ?? 13}`,
      `* **生命骰**：${pcFm.hit_dice_left ?? 1} / ${pcFm.hit_dice_max ?? 1} (d${pcFm.hit_die_size ?? 8}) | **1环法术位**：${pcFm.spell_slots_lv1 ?? 0} / ${pcFm.spell_slots_lv1_max ?? 0}`,
      `* **状态**：${pcFm.status || "整装待发"}`,
    ];
  } else {
    pcStatusLines = [
      `* **精力**：${pcFm.energy ?? 100} / ${pcFm.max_energy ?? 100}`,
      `* **状态**：${pcFm.status || "准备出发"}`,
    ];
  }

  const stateMd = [
    "---",
    "turn: 0",
    "day: 1",
    `time: ${yamlStr(startTime)}`,
    `weather: ${yamlStr(startWeather)}`,
    `location: ${yamlStr(startLocation)}`,
    `rulesystem: ${yamlStr(rulesystem || "narrative")}`,
    `module_id: ${yamlStr(module?.id || "")}`,
    "active_characters:",
    activeLinks || '  - "[[protagonist|主角]]"',
    "quests:",
    `  - ${yamlStr(module ? `模组探索：${module.title}` : `开启新篇章：${title}`)}`,
    "---",
    "",
    "# 📊 当前动态状态面板 (Current State)",
    "",
    `* **当前环境**：${opener}`,
    `* **启用世界书 / 模组**：${worldTitles}`,
    "",
    `## 主角状态（${pc ? `[[${pc.id}|${pcName}]]` : pcName}）`,
    ...pcStatusLines,
    "",
    "## 在场人物关系快照",
    npcSnapshots || "* （暂无在场 NPC）",
    "",
  ].join("\n");

  const dmMd = [
    "---",
    "turn: 0",
    `timestamp: ${yamlStr(`第 1 天 · ${startTime}`)}`,
    `location: ${yamlStr(startLocation)}`,
    "---",
    "",
    "# 🎭 DM 回合输出 (DM Output)",
    "",
    opener,
    "",
  ].join("\n");

  const sessionMd = [
    "# 📜 当前章节实录 (Active Session Log)",
    "",
    `## 序幕 · ${title}`,
    "",
    `> **初始状态**：第 1 天 ${startTime} | ${startLocation}${module ? ` | 模组：${module.title}` : ""}`,
    "",
    opener,
    "",
  ].join("\n");

  const summaryMd = [
    "# 📖 剧情长线摘要 (Story Summary)",
    "",
    "## 已发生时间线",
    `* **序幕**：开启新会话「${title}」，启用角色：${characters.map((c) => c.frontmatter?.name || c.id).join("、") || "默认"}；世界书：${worldTitles}。`,
    "",
  ].join("\n");

  const playerMd = buildPlayerInputMarkdown(1, "", "", "ic");

  await writeAtomicFile(path.join(rootDir, "state", "current_state.md"), stateMd);
  await writeAtomicFile(path.join(rootDir, "turns", "dm_output.md"), dmMd);
  await writeAtomicFile(path.join(rootDir, "turns", "player_input.md"), playerMd);
  await writeAtomicFile(path.join(rootDir, "sessions", "logs", "active_session.md"), sessionMd);
  await writeAtomicFile(path.join(rootDir, "sessions", "summary.md"), summaryMd);
}

export function extractRecentSessionText(activeSessionRaw, maxTurns = 6) {
  const text = String(activeSessionRaw || "").replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  const parts = text.split(/\n(?=###\s*第\s*\d+\s*轮)/);
  if (parts.length <= maxTurns + 1) {
    return text.slice(-18000);
  }
  const head = parts[0].slice(0, 1200);
  const tail = parts.slice(-maxTurns).join("\n").slice(-16500);
  return `${head}\n...\n${tail}`;
}

export function selectTriggeredWorldbooks(worldbooks, campaign, contextText) {
  const hay = String(contextText || "").toLowerCase();
  return worldbooks.filter((w) => {
    if (!w.enabled) return false;
    if (Array.isArray(campaign?.selectedWorldbooks) && campaign.selectedWorldbooks.length > 0) {
      if (!campaign.selectedWorldbooks.includes(w.id)) return false;
    }
    if (w.triggerMode === "keyword" && Array.isArray(w.keywords) && w.keywords.length > 0) {
      return w.keywords.some((kw) => hay.includes(String(kw).toLowerCase()));
    }
    return true;
  });
}

function replaceFrontmatterField(rawText, key, formattedValue) {
  const norm = rawText.replace(/\r\n/g, "\n");
  const fmMatch = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(norm);
  if (!fmMatch) return rawText;
  const lines = fmMatch[1].split("\n");
  const idx = lines.findIndex((l) => new RegExp(`^${key}:\\s*`).test(l));
  if (idx >= 0) {
    lines[idx] = `${key}: ${formattedValue}`;
  } else {
    lines.push(`${key}: ${formattedValue}`);
  }
  return `---\n${lines.join("\n")}\n---\n${fmMatch[2]}`;
}

// A temporarily unreadable log must never be mistaken for an empty one.
async function readTurnFile(file) {
  try { return await fsp.readFile(file, "utf8"); }
  catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function commitTurnFiles(files) {
  const written = [];
  try {
    for (const item of files) {
      await writeAtomicFile(item.file, item.next);
      written.push(item);
    }
  } catch (error) {
    let failed = false;
    for (const { file, prior, next } of written.reverse()) {
      try {
        if (await readTurnFile(file) !== next) { failed = true; continue; }
        if (prior === null) await fsp.unlink(file);
        else await writeAtomicFile(file, prior);
      } catch { failed = true; }
    }
    throw new Error(failed ? "保存未完成，请先检查上轮快照，暂勿重发。" :
      "未能保存本轮正文和日志，请关闭占用存档的程序后再试。", { cause: error });
  }
}

export async function parseAndApplyRpOutput(rootDir, { nextTurn, playerSummary, rawReply, npcs = [], pcs = [], activePcKey = null }) {
  const stateTagRe = /<<<STATE>>>([\s\S]*?)<<<END_STATE>>>/;
  const match = stateTagRe.exec(rawReply || "");
  let patch = null;
  if (match) {
    const jsonCandidate = match[1].trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    try {
      patch = JSON.parse(jsonCandidate);
    } catch {
      patch = null;
    }
  }
  const storyBody = String(rawReply || "").replace(stateTagRe, "").trim();

  const statePath = path.join(rootDir, "state", "current_state.md");
  const previousState = await readTurnFile(statePath);
  let stateRaw = previousState || "";
  const oldStateFm = parseMarkdownWithFrontmatter(stateRaw).frontmatter;

  const nextDay = patch?.day ?? oldStateFm.day ?? 1;
  const nextTime = patch?.time || oldStateFm.time || "21:40";
  const nextWeather = patch?.weather || oldStateFm.weather || "";
  const nextLocation = patch?.location || oldStateFm.location || "";
  const timestampStr = `第 ${nextDay} 天 · ${nextTime}`;

  // 1. Write turns/dm_output.md
  const dmDoc = [
    "---",
    `turn: ${nextTurn}`,
    `timestamp: ${yamlStr(timestampStr)}`,
    `location: ${yamlStr(nextLocation)}`,
    "---",
    "",
    storyBody,
    "",
  ].join("\n");
  const dmPath = path.join(rootDir, "turns", "dm_output.md");

  // 2. Append to sessions/logs/active_session.md
  const logPath = path.join(rootDir, "sessions", "logs", "active_session.md");
  const existingLog = await readTurnFile(logPath);
  const cleanedLog = (existingLog || "").replace(/（等待第\s*\d+\s*轮玩家行动[….]*）/g, "").trimEnd();
  const logEntry = [
    "",
    "---",
    "",
    `### 第 ${nextTurn} 轮`,
    "",
    "**[Player]**",
    playerSummary,
    "",
    "**[DM]**",
    storyBody,
    "",
  ].join("\n");
  const files = [
    { file: dmPath, prior: await readTurnFile(dmPath), next: dmDoc },
    { file: logPath, prior: existingLog, next: cleanedLog + "\n" + logEntry },
  ];

  // 3. Patch state/current_state.md frontmatter + NPC affinities
  if (stateRaw) {
    stateRaw = replaceFrontmatterField(stateRaw, "turn", String(nextTurn));
    if (patch?.day !== undefined) stateRaw = replaceFrontmatterField(stateRaw, "day", String(patch.day));
    if (patch?.time) stateRaw = replaceFrontmatterField(stateRaw, "time", yamlStr(patch.time));
    if (patch?.weather) stateRaw = replaceFrontmatterField(stateRaw, "weather", yamlStr(patch.weather));
    if (patch?.location) stateRaw = replaceFrontmatterField(stateRaw, "location", yamlStr(patch.location));
    if (Number.isFinite(Number(patch?.energy))) {
      stateRaw = stateRaw.replace(/(\*\s*\*\*精力\*\*[:：]\s*)\d+(\s*\/\s*\d+)/, `$1${Number(patch.energy)}$2`);
    }
    if (patch?.status) {
      stateRaw = stateRaw.replace(/(\*\s*\*\*健康\/情绪\*\*[:：]\s*)[^\n]+/, `$1${patch.status}`);
    }
    files.push({ file: statePath, prior: previousState, next: stateRaw });
  }
  await commitTurnFiles(files);

  if (patch?.npc_affinity && typeof patch.npc_affinity === "object") {
    for (const [npcKey, deltaOrVal] of Object.entries(patch.npc_affinity)) {
      const npc = npcs.find((n) => n.id === npcKey || n.frontmatter?.name === npcKey);
      if (!npc) continue;
      const npcPath = path.join(rootDir, "characters", "npcs", `${npc.id}.md`);
      let npcRaw = await safeReadFile(npcPath, "");
      if (npcRaw && Number.isFinite(Number(deltaOrVal))) {
        npcRaw = replaceFrontmatterField(npcRaw, "affinity", String(Number(deltaOrVal)));
        await writeAtomicFile(npcPath, npcRaw);
      }
    }
  }

  // 4. Sync TRPG PC stats if present in patch (hp, mp, san, luck, ac, hit_dice_left, spell_slots_lv1, gold, location, status)
  if (patch && Array.isArray(pcs) && pcs.length > 0) {
    const pcPatchObj = {
      ...(patch.pc_patch && typeof patch.pc_patch === "object" ? patch.pc_patch : {}),
    };
    const trpgKeys = ["hp", "mp", "san", "luck", "ac", "hit_dice_left", "spell_slots_lv1", "gold", "status", "location", "energy", "level", "xp"];
    for (const k of trpgKeys) {
      if (patch[k] !== undefined && pcPatchObj[k] === undefined) {
        pcPatchObj[k] = patch[k];
      }
    }
    const targetPc =
      (activePcKey ? pcs.find((c) => c.key === activePcKey || c.id === activePcKey || c.filename === activePcKey) : null)
      || (patch.pc_name ? pcs.find((c) => c.frontmatter?.name === patch.pc_name) : null)
      || (!activePcKey ? pcs[0] : null);
    if (targetPc && Object.keys(pcPatchObj).length > 0) {
      await applyPcTrpgPatch(rootDir, targetPc.filename, pcPatchObj);
    }
  }

  return { storyBody, patch, stateApplied: Boolean(patch) };
}

const ALLOWED_WRITE_PREFIXES = [
  "characters/pcs/",
  "characters/npcs/",
  "world/",
  "rules/",
];
const ALLOWED_EXACT_FILES = new Set(["state/current_state.md", "sessions/summary.md"]);

export async function extractAndWriteFilesFromReply(rootDir, rawReply) {
  const fileRe = /<<<FILE:([^\n>]+)>>>\n([\s\S]*?)<<<END_FILE>>>/g;
  const filesChanged = [];
  let match;
  while ((match = fileRe.exec(rawReply || "")) !== null) {
    const rel = match[1].trim().replace(/\\/g, "/").replace(/^\/+/, "");
    const content = match[2].trim() + "\n";
    const allowed =
      (ALLOWED_WRITE_PREFIXES.some((p) => rel.startsWith(p)) && rel.endsWith(".md")) ||
      ALLOWED_EXACT_FILES.has(rel);
    if (!allowed || rel.includes("..")) continue;
    const fullPath = path.resolve(rootDir, rel);
    if (!fullPath.startsWith(rootDir + path.sep)) continue;
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    await fsp.writeFile(fullPath, content, "utf8");
    filesChanged.push(rel);
  }
  const cleanText = String(rawReply || "").replace(fileRe, "").trim();
  return { cleanText, filesChanged };
}

export function splitSessionForArchive(activeSessionRaw) {
  const text = String(activeSessionRaw || "").replace(/\r\n/g, "\n").trim();
  const parts = text.split(/\n(?=###\s*第\s*\d+\s*轮)/);
  const header = parts[0] || "";
  const turns = parts.slice(1);
  if (turns.length < 2) {
    return { canArchive: false, totalTurns: turns.length };
  }
  const keepCount = turns.length >= 4 ? 3 : 1;
  const archivedTurns = turns.slice(0, turns.length - keepCount);
  const keptTurns = turns.slice(turns.length - keepCount);
  return {
    canArchive: true,
    totalTurns: turns.length,
    archivedCount: archivedTurns.length,
    keptCount: keptTurns.length,
    header,
    archivedText: archivedTurns.join("\n\n").trim(),
    keptText: keptTurns.join("\n\n").trim(),
  };
}

export async function applyArchiveResult(rootDir, { campaignId, header, archivedText, keptText, newSummaryBody }) {
  const logsDir = path.join(rootDir, "sessions", "logs");
  await fsp.mkdir(logsDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const campSlug = sanitizeSlug(String(campaignId || "default").replace(/^rp:/, ""), "camp");
  const archiveFilename = `archive-${campSlug}-${stamp}.md`;
  const archivePath = path.join(logsDir, archiveFilename);

  const archiveContent = [
    `# 📦 历史剧本归档 (${stamp})`,
    "",
    header.trim(),
    "",
    archivedText,
    "",
  ].join("\n");
  await fsp.writeFile(archivePath, archiveContent, "utf8");

  const summaryDoc = [
    "# 📖 剧情长线摘要 (Story Summary)",
    "",
    `> 最近一次归档备份：\`sessions/logs/${archiveFilename}\``,
    "",
    String(newSummaryBody || "").replace(/^#\s*📖[^\n]*\n*/m, "").trim(),
    "",
  ].join("\n");
  await fsp.writeFile(path.join(rootDir, "sessions", "summary.md"), summaryDoc, "utf8");

  const cleanHeaderTitle = /^#\s+.*$/m.exec(header)?.[0] || "# 📜 当前章节实录 (Active Session Log)";
  const nextActiveDoc = [
    cleanHeaderTitle,
    "",
    `> 已自动将前序剧情备份至 \`sessions/logs/${archiveFilename}\`，核心记忆已浓缩至 \`sessions/summary.md\`。`,
    "",
    "---",
    "",
    keptText,
    "",
  ].join("\n");
  await fsp.writeFile(path.join(logsDir, "active_session.md"), nextActiveDoc, "utf8");

  return { archiveFilename };
}

export function stripModuleSecrets(markdown) {
  return String(markdown || "").replace(
    /\n##\s*模组真相与[\s\S]*$/m,
    "\n\n> 🔒 *模组真相、Keeper/DM 隐藏数据与结局分支已由后台托管，防止剧透。*\n"
  );
}

export async function readModules(modulesDir) {
  try {
    const entries = await fsp.readdir(modulesDir, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const fullPath = path.join(modulesDir, entry.name);
      const raw = await fsp.readFile(fullPath, "utf8");
      const parsed = parseMarkdownWithFrontmatter(raw);
      const fm = parsed.frontmatter;
      const id = fm.id || entry.name.replace(/\.md$/i, "");
      items.push({
        id,
        filename: `modules/${entry.name}`,
        title: fm.title || id,
        system: fm.system || "narrative",
        era: fm.era || "",
        difficulty: fm.difficulty || "",
        duration: fm.duration || "",
        summary: fm.summary || "",
        openingPrompt: fm.opening_prompt || "",
        startLocation: fm.start_location || "",
        startTime: fm.start_time || "20:00",
        startWeather: fm.start_weather || "",
        recommendedOccupation: fm.recommended_occupation || "",
        recommendedClass: fm.recommended_class || "",
        frontmatter: fm,
        playerBody: stripModuleSecrets(parsed.body).trim(),
        rawBody: parsed.body.trim(),
        raw,
      });
    }
    items.sort((a, b) => a.filename.localeCompare(b.filename));
    return items;
  } catch {
    return [];
  }
}

export async function applyPcTrpgPatch(rootDir, pcFilename, patch = {}) {
  if (!pcFilename) return null;
  const relParts = String(pcFilename).replace(/\\/g, "/").split("/").filter(Boolean);
  const fullPath = path.join(rootDir, ...relParts);
  const raw = await safeReadFile(fullPath, "");
  if (!raw) return null;

  const parsed = parseMarkdownWithFrontmatter(raw);
  const fm = { ...parsed.frontmatter };
  let nextRaw = raw;

  const clampNum = (key, maxKey, val, allowZero = true) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const minVal = allowZero ? 0 : 1;
    const maxVal = Number.isFinite(Number(fm[maxKey])) ? Number(fm[maxKey]) : Infinity;
    return Math.max(minVal, Math.min(maxVal, Math.round(n)));
  };

  const numMappings = [
    ["hp", "max_hp", true],
    ["mp", "max_mp", true],
    ["san", "max_san", true],
    ["energy", "max_energy", true],
    ["hit_dice_left", "hit_dice_max", true],
    ["spell_slots_lv1", "spell_slots_lv1_max", true],
  ];
  for (const [k, maxK, allowZero] of numMappings) {
    if (patch[k] !== undefined) {
      const clamped = clampNum(k, maxK, patch[k], allowZero);
      if (clamped !== null) {
        nextRaw = replaceFrontmatterField(nextRaw, k, String(clamped));
        fm[k] = clamped;
      }
    }
  }

  for (const k of ["luck", "ac", "gold", "level", "xp", "max_hp", "max_san", "max_mp"]) {
    if (patch[k] !== undefined && Number.isFinite(Number(patch[k]))) {
      const v = Math.max(0, Math.round(Number(patch[k])));
      nextRaw = replaceFrontmatterField(nextRaw, k, String(v));
      fm[k] = v;
    }
  }

  for (const k of ["status", "location"]) {
    if (typeof patch[k] === "string" && patch[k].trim()) {
      nextRaw = replaceFrontmatterField(nextRaw, k, yamlStr(patch[k].trim()));
      fm[k] = patch[k].trim();
    }
  }

  if (nextRaw !== raw) {
    await writeAtomicFile(fullPath, nextRaw);
  }
  return fm;
}

export async function applyPcRest(rootDir, pcFilename, restType = "short") {
  if (!pcFilename) {
    return { ok: false, error: "未指定主角卡文件" };
  }
  const relParts = String(pcFilename).replace(/\\/g, "/").split("/").filter(Boolean);
  const fullPath = path.join(rootDir, ...relParts);
  const raw = await safeReadFile(fullPath, "");
  if (!raw) return { ok: false, error: "找不到主角卡文件" };

  const fm = parseMarkdownWithFrontmatter(raw).frontmatter;
  const sys = String(fm.system || "").toLowerCase();

  if (sys === "dnd5e") {
    const maxHp = Number(fm.max_hp) || 10;
    const curHp = Number.isFinite(Number(fm.hp)) ? Number(fm.hp) : maxHp;
    const hdMax = Number(fm.hit_dice_max) || Number(fm.level) || 1;
    const hdLeft = Number.isFinite(Number(fm.hit_dice_left)) ? Number(fm.hit_dice_left) : hdMax;
    const hdMatch = /\d*d(\d+)/i.exec(String(fm.hit_dice || ""));
    const hdSize = Number(fm.hit_die_size) || (hdMatch ? Number(hdMatch[1]) : 8);
    const conScore = Number(fm.stats?.CON ?? fm.attributes?.["体质"] ?? 10);
    const conMod = Math.floor((conScore - 10) / 2);

    if (restType === "long") {
      const slotsMax = Number(fm.spell_slots_lv1_max) || 0;
      const recoveredHd = Math.max(1, Math.floor(hdMax / 2));
      const nextHd = Math.min(hdMax, hdLeft + recoveredHd);
      const updated = await applyPcTrpgPatch(rootDir, pcFilename, {
        hp: maxHp,
        hit_dice_left: nextHd,
        spell_slots_lv1: slotsMax,
        status: "长休完成 · 状态全满",
      });
      return {
        ok: true,
        system: "dnd5e",
        restType: "long",
        pcName: fm.name || "主角",
        beforeHp: curHp,
        afterHp: updated.hp,
        maxHp,
        spellSlotsLv1: updated.spell_slots_lv1,
        hitDiceLeft: updated.hit_dice_left,
        summary: `${fm.name || "主角"} 完成长休：HP 回满 (${curHp}→${maxHp})${slotsMax > 0 ? `，1环法术位恢复至 ${slotsMax}` : ""}，生命骰恢复至 ${nextHd}/${hdMax}`,
      };
    }

    if (hdLeft <= 0) {
      return { ok: false, error: "剩余生命骰为 0，无法继续在短休中掷骰回血（请改为长休）" };
    }
    const dieRoll = Math.floor(Math.random() * hdSize) + 1;
    const healed = Math.max(1, dieRoll + conMod);
    const nextHp = Math.min(maxHp, curHp + healed);
    const updated = await applyPcTrpgPatch(rootDir, pcFilename, {
      hp: nextHp,
      hit_dice_left: hdLeft - 1,
      status: "短休喘息后",
    });
    return {
      ok: true,
      system: "dnd5e",
      restType: "short",
      pcName: fm.name || "主角",
      dieRoll,
      hdSize,
      conMod,
      healed: nextHp - curHp,
      beforeHp: curHp,
      afterHp: updated.hp,
      maxHp,
      hitDiceLeft: updated.hit_dice_left,
      summary: `${fm.name || "主角"} 短休消耗 1 颗生命骰 (d${hdSize}=${dieRoll} ${conMod >= 0 ? "+" : ""}${conMod})：HP ${curHp}→${updated.hp}/${maxHp}，剩余生命骰 ${updated.hit_dice_left}/${hdMax}`,
    };
  }

  if (sys === "coc7") {
    const maxHp = Number(fm.max_hp) || 10;
    const curHp = Number.isFinite(Number(fm.hp)) ? Number(fm.hp) : maxHp;
    const maxMp = Number(fm.max_mp) || 10;
    const curMp = Number.isFinite(Number(fm.mp)) ? Number(fm.mp) : maxMp;
    if (restType === "long") {
      const nextHp = Math.min(maxHp, curHp + 1);
      const updated = await applyPcTrpgPatch(rootDir, pcFilename, {
        hp: nextHp,
        mp: maxMp,
        status: "充分休整后",
      });
      return {
        ok: true,
        system: "coc7",
        restType: "long",
        pcName: fm.name || "调查员",
        beforeHp: curHp,
        afterHp: updated.hp,
        beforeMp: curMp,
        afterMp: updated.mp,
        summary: `${fm.name || "调查员"} 过夜休整（CoC 自然恢复）：HP ${curHp}→${updated.hp}/${maxHp}，MP 恢复至 ${updated.mp}/${maxMp}`,
      };
    }
    const mpRoll = Math.floor(Math.random() * 3) + 1;
    const nextMp = Math.min(maxMp, curMp + mpRoll);
    const updated = await applyPcTrpgPatch(rootDir, pcFilename, { mp: nextMp });
    return {
      ok: true,
      system: "coc7",
      restType: "short",
      pcName: fm.name || "调查员",
      mpRoll,
      beforeMp: curMp,
      afterMp: updated.mp,
      summary: `${fm.name || "调查员"} 短暂休息：MP +1d3(${mpRoll}) → ${updated.mp}/${maxMp}`,
    };
  }

  return { ok: false, error: "当前主角卡未启用 CoC 7e 或 D&D 5e 数值字段" };
}

export function parseSessionLogTurns(rawMarkdown) {
  const text = String(rawMarkdown || "").replace(/\r\n/g, "\n");
  if (!text.trim()) return [];

  const lines = text.split("\n");
  const turns = [];
  let cur = null;
  let section = "dm"; // "player" | "dm"

  const flush = () => {
    if (!cur) return;
    const playerText = cur.playerLines
      .join("\n")
      .replace(/^\s*---\s*$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const dmText = cur.dmLines
      .join("\n")
      .replace(/^\s*---\s*$/gm, "")
      .replace(/（等待第\s*\d+\s*轮玩家行动[….]*）/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (playerText || dmText) {
      turns.push({
        turnNum: cur.turnNum,
        turnLabel: cur.turnLabel,
        playerText,
        dmText,
      });
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const turnHeader = /^###\s*(第\s*(\d+)\s*轮.*|Turn\s*(\d+).*)$/i.exec(trimmed);
    if (turnHeader) {
      flush();
      const num = Number.parseInt(turnHeader[2] || turnHeader[3] || "0", 10) || 0;
      cur = {
        turnNum: num,
        turnLabel: turnHeader[1].trim(),
        playerLines: [],
        dmLines: [],
      };
      section = "dm";
      continue;
    }

    if (!cur) continue;

    if (/^(?:\*\*)?\[?Player\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      section = "player";
      continue;
    }
    if (/^(?:\*\*)?\[?DM\]?(?:\*\*)?[:：]?$/i.test(trimmed)) {
      section = "dm";
      continue;
    }

    const inlinePlayer = /^(?:\*\*)?\[Player\](?:\*\*)?[:：]\s*(.+)$/i.exec(trimmed);
    if (inlinePlayer) {
      section = "player";
      cur.playerLines.push(inlinePlayer[1]);
      continue;
    }
    const inlineDm = /^(?:\*\*)?\[DM\](?:\*\*)?[:：]\s*(.+)$/i.exec(trimmed);
    if (inlineDm) {
      section = "dm";
      cur.dmLines.push(inlineDm[1]);
      continue;
    }

    if (section === "player") cur.playerLines.push(line);
    else cur.dmLines.push(line);
  }
  flush();
  return turns;
}

export async function listSessionArchives(logsDir) {
  try {
    const entries = await fsp.readdir(logsDir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const fullPath = path.join(logsDir, entry.name);
      const [stat, raw] = await Promise.all([fsp.stat(fullPath), fsp.readFile(fullPath, "utf8")]);
      const turns = parseSessionLogTurns(raw);
      const firstTurn = turns.length > 0 ? turns[0].turnNum : null;
      const lastTurn = turns.length > 0 ? turns[turns.length - 1].turnNum : null;
      const isCurrent = entry.name === "active_session.md";
      const rangeText = firstTurn !== null && lastTurn !== null ? `第 ${firstTurn}～${lastTurn} 轮` : `${turns.length} 条`;
      files.push({
        filename: entry.name,
        isCurrent,
        title: isCurrent ? `当前实录 (${rangeText})` : `历史归档 (${rangeText})`,
        sizeBytes: stat.size,
        turnCount: turns.length,
        firstTurn,
        lastTurn,
        updatedAt: stat.mtimeMs,
      });
    }
    files.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return (a.firstTurn ?? 0) - (b.firstTurn ?? 0);
    });
    return files;
  } catch {
    return [];
  }
}

export async function readSessionArchiveTurns(logsDir, filename, { offset = 0, limit = 8, query = "" } = {}) {
  const safeName = path.basename(String(filename || "").trim());
  if (!safeName || !safeName.endsWith(".md")) {
    throw new Error("无效的归档文件名");
  }
  const baseDir = path.resolve(logsDir);
  const fullPath = path.resolve(baseDir, safeName);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error("非法归档路径");
  }
  const raw = await safeReadFile(fullPath, "");
  if (!raw) {
    throw new Error("未找到指定的归档文件");
  }
  let turns = parseSessionLogTurns(raw);
  const q = String(query || "").trim().toLowerCase();
  if (q) {
    turns = turns.filter(
      (t) =>
        t.turnLabel.toLowerCase().includes(q) ||
        t.playerText.toLowerCase().includes(q) ||
        t.dmText.toLowerCase().includes(q)
    );
  }
  const safeLimit = Math.max(1, Math.min(30, Number.parseInt(limit, 10) || 8));
  const safeOffset = Math.max(0, Number.parseInt(offset, 10) || 0);
  const items = turns.slice(safeOffset, safeOffset + safeLimit);
  return {
    filename: safeName,
    total: turns.length,
    offset: safeOffset,
    limit: safeLimit,
    items,
  };
}

export async function createTurnCheckpoint(rootDir, campaignDir, turnNumber) {
  const cpRoot = path.join(campaignDir, "checkpoints");
  const cpDir = path.join(cpRoot, `turn-${turnNumber}`);
  await snapshotLiveCampaignToDir(rootDir, cpDir);
  await writeAtomicFile(
    path.join(cpDir, "meta.json"),
    JSON.stringify({ turn: Number(turnNumber) || 0, savedAt: Date.now() }, null, 2)
  );

  // Prune checkpoints beyond latest 25 to keep disk light
  try {
    const dirs = await fsp.readdir(cpRoot, { withFileTypes: true });
    const parsed = dirs
      .filter((d) => d.isDirectory() && /^turn-\d+$/.test(d.name))
      .map((d) => ({ name: d.name, num: Number.parseInt(d.name.slice(5), 10) }))
      .sort((a, b) => a.num - b.num);
    if (parsed.length > 25) {
      for (const old of parsed.slice(0, parsed.length - 25)) {
        await fsp.rm(path.join(cpRoot, old.name), { recursive: true, force: true });
      }
    }
  } catch {
    // ignore prune error
  }
}

export async function listTurnCheckpoints(campaignDir) {
  const cpRoot = path.join(campaignDir, "checkpoints");
  try {
    const dirs = await fsp.readdir(cpRoot, { withFileTypes: true });
    return dirs
      .filter((d) => d.isDirectory() && /^turn-\d+$/.test(d.name))
      .map((d) => Number.parseInt(d.name.slice(5), 10))
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export async function rollbackToCheckpoint(rootDir, campaignDir, targetTurn) {
  const cpRoot = path.join(campaignDir, "checkpoints");
  const cpDir = path.join(cpRoot, `turn-${targetTurn}`);
  if (!fs.existsSync(cpDir)) {
    throw new Error(`找不到第 ${targetTurn} 轮的存档快照，无法无损回退`);
  }
  await restoreCampaignFromDirToLive(rootDir, cpDir);
  await snapshotLiveCampaignToDir(rootDir, campaignDir);

  // Remove checkpoints strictly newer than targetTurn
  const all = await listTurnCheckpoints(campaignDir);
  for (const t of all) {
    if (t > targetTurn) {
      await fsp.rm(path.join(cpRoot, `turn-${t}`), { recursive: true, force: true });
    }
  }
  return { ok: true, restoredTurn: targetTurn };
}

export async function selectCampaignGreeting(rootDir, campaignDir, { greetingText, title = "" }) {
  const cleanText = String(greetingText || "").trim();
  if (!cleanText) throw new Error("问候语不能为空");
  const dmRaw = await safeReadFile(path.join(rootDir, "turns", "dm_output.md"), "");
  const dmParsed = parseMarkdownWithFrontmatter(dmRaw);
  const turn = Number(dmParsed.frontmatter?.turn || 0);
  if (turn > 0) {
    throw new Error("当前已进入正式回合（Turn > 0），仅可在第 0 轮开场切换备选问候语");
  }
  const timestamp = dmParsed.frontmatter?.timestamp || "第 1 天 · 20:00";
  const location = dmParsed.frontmatter?.location || "初始场景";
  const dmDoc = [
    "---",
    "turn: 0",
    `timestamp: ${yamlStr(timestamp)}`,
    `location: ${yamlStr(location)}`,
    "---",
    "",
    "# 🎭 DM 回合输出 (DM Output)",
    "",
    cleanText,
    "",
  ].join("\n");
  const sessDoc = [
    `# 📜 当前章节实录 (Active Session Log)`,
    "",
    `## 序幕 · ${title || "新篇章"}`,
    "",
    `> **初始状态**：${timestamp} | ${location}`,
    "",
    cleanText,
    "",
  ].join("\n");
  await writeAtomicFile(path.join(rootDir, "turns", "dm_output.md"), dmDoc);
  await writeAtomicFile(path.join(rootDir, "sessions", "logs", "active_session.md"), sessDoc);
  if (campaignDir) await snapshotLiveCampaignToDir(rootDir, campaignDir);
}

// Never invent a historical state by changing the turn number on newer files.
async function recordedTurn(dir) {
  const files = ["dm_output.md", "current_state.md"];
  const turns = await Promise.all(files.map(async file => {
    const raw = await safeReadFile(path.join(dir, file), "");
    if (!raw.trim()) return NaN;
    return Number(parseMarkdownWithFrontmatter(raw).frontmatter.turn ?? 0);
  }));
  return turns.every(n => Number.isSafeInteger(n) && n >= 0) ? Math.max(...turns) : NaN;
}

export async function branchCampaignFromTurn(rootDir, sourceCampaignDir, { targetTurn, newCampaignDir, newTitle = "" }) {
  const safeTurn = targetTurn;
  const unavailable = { ok: false, error: "该轮没有可用的完整快照。请从当前回合或已有检查点分叉。" };
  const current = await recordedTurn(sourceCampaignDir);
  const snapshot = safeTurn === current ? sourceCampaignDir :
    path.join(sourceCampaignDir, "checkpoints", "turn-" + safeTurn);
  if (!Number.isSafeInteger(safeTurn) || safeTurn < 0 || !Number.isSafeInteger(current) ||
      safeTurn > current || (snapshot !== sourceCampaignDir && await recordedTurn(snapshot) !== safeTurn)) {
    return unavailable;
  }
  if (snapshot !== sourceCampaignDir) {
    // A partially written checkpoint must not silently clear the log or summary.
    for (const [file] of CAMPAIGN_FILES) {
      const stat = await fsp.stat(path.join(snapshot, file)).catch(() => null);
      if (!stat?.isFile()) return unavailable;
    }
  }

  await restoreCampaignFromDirToLive(rootDir, snapshot);

  const metaTitle = newTitle ? `分叉自第 ${safeTurn} 轮 · ${newTitle}` : `分叉自第 ${safeTurn} 轮`;
  const sumPath = path.join(rootDir, "sessions", "summary.md");
  const curSum = await safeReadFile(sumPath, "");
  if (curSum && !curSum.includes(metaTitle)) {
    await writeAtomicFile(sumPath, `${curSum.trimEnd()}\n\n> 🌿 **分叉线起点**：${metaTitle}\n`);
  }
  await snapshotLiveCampaignToDir(rootDir, newCampaignDir);
  await createTurnCheckpoint(rootDir, newCampaignDir, safeTurn);
  return { ok: true, turn: safeTurn };
}
