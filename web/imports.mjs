/**
 * Zero-dependency SillyTavern ecosystem importer:
 * - PNG Character Cards (tEXt / iTXt / zTXt chunks: prefers ccv3, falls back to chara V2)
 * - JSON Character Cards (V1/V2/V3) with alternate_greetings + embedded character_book
 * - Standalone World Info / Lorebook JSON
 * - SillyTavern Prompt / Constraint Presets JSON
 * Stores original source bytes under imports/<sha256>/ and produces compatibility reports.
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { sanitizeSlug } from "./workspace.mjs";

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function yamlStr(val) {
  return `"${String(val || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n")}"`;
}

function writeAtomic(filePath, content) {
  return fsp.mkdir(path.dirname(filePath), { recursive: true }).then(async () => {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmp, content);
    await fsp.rename(tmp, filePath);
  });
}

export function extractPngTextChunks(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error("不是有效的 PNG 图片文件");
  }
  const texts = {};
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) break;
    const data = buf.subarray(dataStart, dataEnd);

    if (type === "tEXt") {
      const nul = data.indexOf(0);
      if (nul > 0) {
        const key = data.subarray(0, nul).toString("latin1");
        const val = data.subarray(nul + 1).toString("utf8");
        texts[key.toLowerCase()] = val;
      }
    } else if (type === "zTXt") {
      const nul = data.indexOf(0);
      if (nul > 0 && nul + 2 <= data.length) {
        const key = data.subarray(0, nul).toString("latin1");
        try {
          const val = zlib.inflateSync(data.subarray(nul + 2)).toString("utf8");
          texts[key.toLowerCase()] = val;
        } catch {
          // ignore corrupt zTXt
        }
      }
    } else if (type === "iTXt") {
      const nul1 = data.indexOf(0);
      if (nul1 > 0 && nul1 + 3 <= data.length) {
        const key = data.subarray(0, nul1).toString("latin1");
        const compFlag = data[nul1 + 1];
        let pos = nul1 + 3;
        const nulLang = data.indexOf(0, pos);
        if (nulLang >= 0) {
          pos = nulLang + 1;
          const nulTrans = data.indexOf(0, pos);
          if (nulTrans >= 0) {
            const rawSlice = data.subarray(nulTrans + 1);
            try {
              const val = compFlag === 1 ? zlib.inflateSync(rawSlice).toString("utf8") : rawSlice.toString("utf8");
              texts[key.toLowerCase()] = val;
            } catch {
              // ignore
            }
          }
        }
      }
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }
  return texts;
}

function decodeBase64Json(b64Text) {
  const cleaned = String(b64Text || "").trim();
  const decoded = Buffer.from(cleaned, "base64").toString("utf8");
  return JSON.parse(decoded);
}

export function extractCardJsonFromPng(buf) {
  const chunks = extractPngTextChunks(buf);
  let rawCard = null;
  let sourceSpec = null;
  const warnings = [];

  if (chunks.ccv3) {
    try {
      rawCard = decodeBase64Json(chunks.ccv3);
      sourceSpec = "CCv3";
    } catch {
      warnings.push("PNG 中存在 ccv3 数据块但解析失败，已尝试回退至 chara (V2)");
    }
  }
  if (!rawCard && chunks.chara) {
    try {
      rawCard = decodeBase64Json(chunks.chara);
      sourceSpec = "V2 (chara)";
    } catch {
      throw new Error("PNG 中的 chara 数据块解码失败，确认它是 SillyTavern 导出的角色卡吗？");
    }
  }
  if (!rawCard) {
    throw new Error("未在 PNG 图片中找到 `ccv3` 或 `chara` 角色卡元数据");
  }
  return { rawCard, sourceSpec, warnings };
}

function normalizeCharacterCard(raw) {
  const data = raw?.data && typeof raw.data === "object" ? raw.data : raw;
  const name = String(data?.name || raw?.name || "导入角色").trim();
  const description = String(data?.description || "").trim();
  const personality = String(data?.personality || "").trim();
  const scenario = String(data?.scenario || "").trim();
  const firstMes = String(data?.first_mes || "").trim();
  const mesExample = String(data?.mes_example || "").trim();
  const systemPrompt = String(data?.system_prompt || "").trim();
  const postHistory = String(data?.post_history_instructions || "").trim();
  const creatorNotes = String(data?.creator_notes || "").trim();
  const tags = Array.isArray(data?.tags) ? data.tags.map(String) : [];

  const altRaw = Array.isArray(data?.alternate_greetings) ? data.alternate_greetings : [];
  const greetings = [firstMes, ...altRaw.map((g) => String(g || "").trim())].filter(Boolean);

  const unsupported = [];
  const ext = data?.extensions && typeof data.extensions === "object" ? data.extensions : {};
  if (Array.isArray(ext.regex_scripts) && ext.regex_scripts.length > 0) {
    unsupported.push(`extensions.regex_scripts (${ext.regex_scripts.length} 条酒馆正则暂未启用)`);
  }
  if (ext.mvu || ext.tavern_helper || data?.extensions?.helper) {
    unsupported.push("MVU / Tavern Helper 脚本逻辑暂未自动运行");
  }
  const allText = `${description}\n${firstMes}\n${greetings.join("\n")}`;
  if (/<script\b|<style\b/i.test(allText)) {
    unsupported.push("角色卡内包含自定义 HTML/CSS/Script 片段（为安全将以纯文本展示）");
  }

  return {
    name,
    description,
    personality,
    scenario,
    greetings,
    mesExample,
    systemPrompt,
    postHistory,
    creatorNotes,
    tags,
    characterBook: data?.character_book || null,
    unsupported,
  };
}

function convertCharacterToMarkdown(card, { avatarPath = "", importHash = "" }) {
  const lines = [
    "---",
    `name: ${yamlStr(card.name)}`,
    'role: "NPC"',
    `occupation: ${yamlStr(card.tags.slice(0, 3).join(" / ") || "酒馆导入角色")}`,
    "affinity: 0",
    'relationship_stage: "初遇"',
    'location: "待定"',
    'status: "就绪"',
  ];
  if (avatarPath) lines.push(`avatar: ${yamlStr(avatarPath)}`);
  if (importHash) lines.push(`import_sha256: ${yamlStr(importHash)}`);
  if (card.greetings.length > 0) {
    lines.push("greetings:");
    for (const g of card.greetings) {
      lines.push(`  - ${yamlStr(g)}`);
    }
  }
  lines.push("---", "");
  lines.push(`# 🎭 ${card.name}`, "");
  if (card.description) lines.push("## 角色设定 (Description)", card.description, "");
  if (card.personality) lines.push("## 性格特质 (Personality)", card.personality, "");
  if (card.scenario) lines.push("## 背景与舞台 (Scenario)", card.scenario, "");
  if (card.mesExample) lines.push("## 对话范例 (Message Example)", card.mesExample, "");
  if (card.systemPrompt || card.postHistory) {
    lines.push("## 卡片自带模型约束", card.systemPrompt, card.postHistory ? `> 后置约束：${card.postHistory}` : "", "");
  }
  if (card.creatorNotes) lines.push("## 作者备注", card.creatorNotes, "");
  return lines.join("\n");
}

function normalizeWorldbookEntries(bookObj) {
  if (!bookObj) return [];
  const rawEntries = bookObj.entries;
  const arr = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries && typeof rawEntries === "object"
      ? Object.values(rawEntries)
      : [];
  return arr
    .filter((e) => e && (e.content || e.comment))
    .map((e, idx) => {
      const keys = Array.isArray(e.key)
        ? e.key
        : Array.isArray(e.keys)
          ? e.keys
          : typeof e.keys === "string"
            ? e.keys.split(",").map((s) => s.trim()).filter(Boolean)
            : [];
      const enabled = e.enabled !== undefined ? Boolean(e.enabled) : !Boolean(e.disable);
      const isConst = Boolean(e.constant) || keys.length === 0;
      const title = String(e.comment || keys[0] || `条目 #${idx + 1}`).trim();
      return {
        title,
        enabled,
        triggerMode: isConst ? "constant" : "keyword",
        keywords: keys,
        content: String(e.content || "").trim(),
      };
    });
}

function normalizePresetJson(raw, fallbackTitle = "导入预设") {
  const promptsArr = Array.isArray(raw?.prompts) ? raw.prompts : [];
  const promptOrderArr = Array.isArray(raw?.prompt_order) ? raw.prompt_order : [];
  const orderMap = new Map();
  if (promptOrderArr.length > 0 && Array.isArray(promptOrderArr[0]?.order)) {
    promptOrderArr[0].order.forEach((o, i) => {
      orderMap.set(o.identifier, { idx: i, enabled: o.enabled });
    });
  }

  const normalizedBlocks = promptsArr
    .filter((p) => p && !p.marker && String(p.content || "").trim())
    .map((p, idx) => {
      const ord = orderMap.get(p.identifier);
      return {
        identifier: p.identifier || `block_${idx}`,
        name: p.name || p.identifier || `约束块 ${idx + 1}`,
        role: p.role || "system",
        enabled: ord ? Boolean(ord.enabled) : p.enabled !== false,
        order: ord ? ord.idx : idx,
        content: String(p.content || "").trim(),
      };
    })
    .sort((a, b) => a.order - b.order);

  const unsupported = [];
  if (raw?.regex_scripts?.length) unsupported.push(`regex_scripts (${raw.regex_scripts.length} 条正则未启用)`);

  return {
    id: sanitizeSlug(raw?.name || fallbackTitle, "preset"),
    name: String(raw?.name || fallbackTitle).trim(),
    enabled: true,
    systemPrompt: String(raw?.system_prompt || "").trim(),
    postHistoryInstructions: String(raw?.post_history_instructions || "").trim(),
    blocks: normalizedBlocks,
    unsupported,
  };
}

export function detectJsonKind(json) {
  if (!json || typeof json !== "object") return "unknown";
  if (Array.isArray(json.prompts) || json.prompt_order || (json.system_prompt !== undefined && json.temperature !== undefined)) {
    return "preset";
  }
  if (json.entries && !json.first_mes && !json.data?.first_mes && !json.description && !json.data?.description) {
    return "worldbook";
  }
  if (json.data?.name || json.name || json.first_mes || json.data?.first_mes || json.description || json.data?.description) {
    return "character";
  }
  return "unknown";
}

export async function importSillyTavernBuffer(rootDir, { buffer, filename, kindHint = "auto" }) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const sha = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
  const ext = path.extname(String(filename || "")).toLowerCase() || ".bin";

  const importDir = path.join(rootDir, "imports", sha);
  await fsp.mkdir(importDir, { recursive: true });
  await writeAtomic(path.join(importDir, `original${ext === ".png" ? ".png" : ".json"}`), buf);

  let parsedJson;
  let detectedKind = kindHint;
  let sourceSpec = "JSON";
  const warnings = [];
  let avatarRelPath = "";

  if (ext === ".png" || (buf.length > 8 && buf.subarray(0, 8).equals(PNG_SIG))) {
    const res = extractCardJsonFromPng(buf);
    parsedJson = res.rawCard;
    sourceSpec = `PNG (${res.sourceSpec})`;
    warnings.push(...res.warnings);
    detectedKind = "character";

    const avatarName = `${sanitizeSlug(parsedJson?.data?.name || parsedJson?.name || filename, "card")}-${sha.slice(0, 6)}.png`;
    avatarRelPath = `/assets/avatars/${avatarName}`;
    await writeAtomic(path.join(rootDir, "assets", "avatars", avatarName), buf);
  } else {
    parsedJson = JSON.parse(buf.toString("utf8"));
    if (detectedKind === "auto") detectedKind = detectJsonKind(parsedJson);
  }

  const outputs = [];
  let unsupported = [];
  let summaryTitle = filename;

  if (detectedKind === "character") {
    const card = normalizeCharacterCard(parsedJson);
    summaryTitle = card.name;
    unsupported = card.unsupported;
    const slug = sanitizeSlug(card.name, `card-${sha.slice(0, 6)}`);
    const charRel = `characters/npcs/${slug}.md`;
    await writeAtomic(
      path.join(rootDir, "characters", "npcs", `${slug}.md`),
      convertCharacterToMarkdown(card, { avatarPath: avatarRelPath, importHash: sha })
    );
    outputs.push({ type: "character", key: `npcs/${slug}`, filename: charRel, name: card.name, greetingsCount: card.greetings.length });

    // If character embeds a character_book, import it cleanly as a Worldbook file
    if (card.characterBook) {
      const entries = normalizeWorldbookEntries(card.characterBook);
      if (entries.length > 0) {
        const wbSlug = sanitizeSlug(`${card.name}-lore`, `wb-${sha.slice(0, 6)}`);
        const wbBody = entries
          .map((e) => `### ${e.title}${e.keywords.length ? `（关键词：${e.keywords.join("、")}）` : ""}\n${e.content}`)
          .join("\n\n");
        const wbAllKeywords = [...new Set(entries.flatMap((e) => e.keywords))];
        const wbMd = [
          "---",
          `title: ${yamlStr(`${card.name} · 专属世界书`)}`,
          "enabled: true",
          `trigger_mode: ${wbAllKeywords.length > 0 ? '"keyword"' : '"constant"'}`,
          ...(wbAllKeywords.length > 0 ? ["keywords:", ...wbAllKeywords.slice(0, 30).map((k) => `  - ${yamlStr(k)}`)] : ["keywords: []"]),
          "---",
          "",
          `# 📖 ${card.name} · 内嵌世界书`,
          "",
          wbBody,
          "",
        ].join("\n");
        await writeAtomic(path.join(rootDir, "world", `${wbSlug}.md`), wbMd);
        outputs.push({ type: "worldbook", id: wbSlug, filename: `world/${wbSlug}.md`, entryCount: entries.length });
      }
    }
  } else if (detectedKind === "worldbook") {
    const entries = normalizeWorldbookEntries(parsedJson);
    if (entries.length === 0) throw new Error("未在世界书 JSON 中找到有效条目");
    const wbName = path.basename(String(filename || "imported-lore"), ext);
    summaryTitle = wbName;
    const wbSlug = sanitizeSlug(wbName, `wb-${sha.slice(0, 6)}`);
    const wbAllKeywords = [...new Set(entries.flatMap((e) => e.keywords))];
    const wbMd = [
      "---",
      `title: ${yamlStr(wbName)}`,
      "enabled: true",
      `trigger_mode: ${wbAllKeywords.length > 0 ? '"keyword"' : '"constant"'}`,
      ...(wbAllKeywords.length > 0 ? ["keywords:", ...wbAllKeywords.slice(0, 40).map((k) => `  - ${yamlStr(k)}`)] : ["keywords: []"]),
      "---",
      "",
      `# 📖 ${wbName}`,
      "",
      entries.map((e) => `### ${e.title}${e.keywords.length ? ` [${e.keywords.join(", ")}]` : ""}\n${e.content}`).join("\n\n"),
      "",
    ].join("\n");
    await writeAtomic(path.join(rootDir, "world", `${wbSlug}.md`), wbMd);
    outputs.push({ type: "worldbook", id: wbSlug, filename: `world/${wbSlug}.md`, entryCount: entries.length });
  } else if (detectedKind === "preset") {
    const baseName = path.basename(String(filename || "imported-preset"), ext);
    const preset = normalizePresetJson(parsedJson, baseName);
    summaryTitle = preset.name;
    unsupported = preset.unsupported;
    await writeAtomic(path.join(rootDir, "presets", `${preset.id}.json`), JSON.stringify(preset, null, 2));
    outputs.push({ type: "preset", id: preset.id, filename: `presets/${preset.id}.json`, blockCount: preset.blocks.length });
  } else {
    throw new Error("无法识别该 JSON 文件格式（请上传 SillyTavern 角色卡、世界书或提示词预设 JSON/PNG）");
  }

  const report = {
    sha256: sha,
    sourceFilename: filename,
    sourceSpec,
    detectedKind,
    title: summaryTitle,
    outputs,
    warnings,
    unsupported,
    importedAt: Date.now(),
  };
  await writeAtomic(path.join(importDir, "report.json"), JSON.stringify(report, null, 2));
  return report;
}

export async function readPresetsDir(presetsDir) {
  try {
    await fsp.mkdir(presetsDir, { recursive: true });
    const entries = await fsp.readdir(presetsDir, { withFileTypes: true });
    const presets = [];
    for (const e of entries) {
      if (!e.isFile() || !e.name.endsWith(".json")) continue;
      try {
        const raw = JSON.parse(await fsp.readFile(path.join(presetsDir, e.name), "utf8"));
        presets.push({
          id: raw.id || e.name.replace(/\.json$/i, ""),
          name: raw.name || e.name,
          enabled: raw.enabled !== false,
          systemPrompt: raw.systemPrompt || "",
          postHistoryInstructions: raw.postHistoryInstructions || "",
          blocks: Array.isArray(raw.blocks) ? raw.blocks : [],
          unsupported: Array.isArray(raw.unsupported) ? raw.unsupported : [],
          filename: `presets/${e.name}`,
        });
      } catch {
        // skip invalid
      }
    }
    return presets;
  } catch {
    return [];
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith("import-card.mjs");
if (isMain && process.argv[2]) {
  // Handled by scripts/import-card.mjs
}
