#!/usr/bin/env node
/**
 * Mobile-friendly local web server v2.0 for local-rp.
 * Supports multi-campaign RP sessions, direct AI builder chats,
 * character & worldbook CRUD management, and Antigravity model switching.
 */

import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { createEngine } from "./engine.mjs";
import { networkUrls, createAddressPicker, decideRequest, trustedRequest } from "./lan.mjs";
import crypto from "node:crypto";
import readline from "node:readline";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  parseMarkdownWithFrontmatter,
  safeReadFile,
  writeAtomicFile,
  sanitizeSlug,
  formatCharacterMarkdown,
  formatWorldbookMarkdown,
  readCharactersFromDir,
  readWorldBooks,
  readModules,
  applyPcTrpgPatch,
  applyPcRest,
  listSessionArchives,
  readSessionArchiveTurns,
  buildPlayerInputMarkdown,
  snapshotLiveCampaignToDir,
  stageStory, publishStory,
  restoreCampaignFromDirToLive,
  initNewCampaignFiles,
  parseAndApplyRpOutput,
  extractAndWriteFilesFromReply,
  splitSessionForArchive,
  applyArchiveResult,
  createTurnCheckpoint,
  listTurnCheckpoints,
  rollbackToCheckpoint,
  selectCampaignGreeting,
  branchCampaignFromTurn,
} from "./workspace.mjs";
import {
  COC_OCCUPATIONS,
  COC_DEFAULT_SKILLS,
  DND_CLASSES,
  rollCocD100Check,
  rollCocSanCheck,
  rollDndD20Check,
  generateCocCharacter,
  serializeCocCharacterMd,
  generateDndCharacter,
  serializeDndCharacterMd,
} from "./trpg.mjs";
import { createDeviceManager, isLoopbackRequest } from "./devices.mjs";
import { importSillyTavernBuffer, readPresetsDir } from "./imports.mjs";
import { renderQrSvg, renderQrTerminal } from "./qr.mjs";
import { readLocalManifest, checkRemoteUpdate, applySafeUpdate } from "../scripts/update.mjs";
import {
  buildTurnPrompt,
  buildTavernRpPrompt,
  buildTavernChatPrompt,
  buildArchivePrompt,
  buildDirectChatPrompt,
} from "./prompts.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(__dirname, "public");
let desktop = null;
const manifest = await readLocalManifest(ROOT_DIR);
const APP_VERSION = manifest.version;

const PORT = Number.parseInt(process.env.PORT || "3210", 10);
const HOST = process.env.HOST || "0.0.0.0";
const TURN_TIMEOUT_MS = Number.parseInt(process.env.TURN_TIMEOUT_MS || "480000", 10);

const PATHS = {
  playerInput: path.join(ROOT_DIR, "turns", "player_input.md"),
  dmOutput: path.join(ROOT_DIR, "turns", "dm_output.md"),
  currentState: path.join(ROOT_DIR, "state", "current_state.md"),
  activeSession: path.join(ROOT_DIR, "sessions", "logs", "active_session.md"),
  logsDir: path.join(ROOT_DIR, "sessions", "logs"),
  bookmarksFile: path.join(ROOT_DIR, "sessions", "bookmarks.json"),
  summary: path.join(ROOT_DIR, "sessions", "summary.md"),
  campaignsDir: path.join(ROOT_DIR, "sessions", "campaigns"),
  pcsDir: path.join(ROOT_DIR, "characters", "pcs"),
  npcsDir: path.join(ROOT_DIR, "characters", "npcs"),
  worldDir: path.join(ROOT_DIR, "world"),
  modulesDir: path.join(ROOT_DIR, "modules"),
  presetsDir: path.join(ROOT_DIR, "presets"),
  assetsDir: path.join(ROOT_DIR, "assets"),
  rulesDir: path.join(ROOT_DIR, "rules"),
  rollScript: path.join(ROOT_DIR, ".agents", "skills", "dice-roller", "scripts", "roll.mjs"),
  sessionMeta: path.join(__dirname, ".web_session.json"),
  chatsMeta: path.join(__dirname, ".web_chats.json"),
  campaignsMeta: path.join(__dirname, ".web_campaigns.json"),
  devicesMeta: path.join(__dirname, ".web_devices.json"),
};

const deviceManager = createDeviceManager(PATHS.devicesMeta);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const DICE_EXPR_RE = /^\s*(\d*)d(\d+)([+-]\d+)?\s*$/i;

// Chat and archive edit the live workspace. RP model calls have their own files.
const stories = new Map();
const busy = id => Boolean(stories.get(id)?.activeJobId);
const activeBusy = () => busy(getActiveCampaign()?.id);
const anyBusy = () => [...stories.values()].some(job => job.activeJobId);
let turnLock = false;
let turnStartedAt = null;
let turnPurpose = null; // "rp" | "chat"
let pendingText = "";
let liveStreamText = "";
let activeJobId = null;
let lastTurnStats = null;
let lastError = null;
let lastFailedJob = null;
const processedClientIds = new Map();

function rememberClientMsgId(clientMsgId) {
  if (!clientMsgId) return;
  processedClientIds.set(clientMsgId, Date.now());
  if (processedClientIds.size > 100) {
    const oldestKey = processedClientIds.keys().next().value;
    processedClientIds.delete(oldestKey);
  }
}

const DEFAULT_BOOKMARK_CATEGORIES = ["名场面", "情感高光", "推理线索", "战斗名局", "设定伏笔"];

function ensureWorkspaceBootstrappedSync() {
  const requiredDirs = [
    PATHS.pcsDir,
    PATHS.npcsDir,
    PATHS.worldDir,
    PATHS.modulesDir,
    PATHS.presetsDir,
    PATHS.assetsDir,
    path.join(ROOT_DIR, "state"),
    path.join(ROOT_DIR, "turns"),
    PATHS.logsDir,
    PATHS.campaignsDir,
  ];
  for (const d of requiredDirs) {
    fs.mkdirSync(d, { recursive: true });
  }

  const starterDir = path.join(ROOT_DIR, "templates", "starter");
  const hasState = fs.existsSync(PATHS.currentState);
  const hasAnyPc = (() => {
    try {
      return fs.readdirSync(PATHS.pcsDir).some((n) => n.endsWith(".md"));
    } catch {
      return false;
    }
  })();

  if (!hasState && !hasAnyPc && fs.existsSync(starterDir)) {
    const copyMissingTree = (srcDir, dstDir) => {
      for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
        const srcPath = path.join(srcDir, ent.name);
        const dstPath = path.join(dstDir, ent.name);
        if (ent.isDirectory()) {
          fs.mkdirSync(dstPath, { recursive: true });
          copyMissingTree(srcPath, dstPath);
        } else if (ent.isFile() && !fs.existsSync(dstPath)) {
          fs.mkdirSync(path.dirname(dstPath), { recursive: true });
          fs.copyFileSync(srcPath, dstPath);
        }
      }
    };
    copyMissingTree(starterDir, ROOT_DIR);
  }
}

ensureWorkspaceBootstrappedSync();

let cachedSession = loadSessionMeta();
let cachedChats = loadChatsMeta();
let cachedCampaigns = loadCampaignsMeta();
let cachedBookmarks = loadBookmarksMeta();

const engine = createEngine();
delete process.env.GT_API_KEY;
// Keep the user's CLI model and execution preference intact across API launches.
function currentModel() { return engine.fixedModel || cachedSession.selectedModel; }
function currentMode() { return engine.supportsAgent ? cachedSession.executionMode : "tavern"; }

function loadSessionMeta() {
  try {
    if (fs.existsSync(PATHS.sessionMeta)) {
      const parsed = JSON.parse(fs.readFileSync(PATHS.sessionMeta, "utf8"));
      return {
        conversationId: parsed.conversationId || null,
        selectedModel: parsed.selectedModel || null,
        activeChannel: parsed.activeChannel === "rp:main" ? "rp:default" : (parsed.activeChannel || "rp:default"),
        activeCampaignId: parsed.activeCampaignId || "rp:default",
        executionMode: parsed.executionMode === "agent" ? "agent" : "tavern",
        effortLevel: ["low", "medium", "high"].includes(parsed.effortLevel) ? parsed.effortLevel : "medium",
        lengthMode: ["standard", "rich", "epic"].includes(parsed.lengthMode) ? parsed.lengthMode : "epic",
        updateRepo: typeof parsed.updateRepo === "string" ? parsed.updateRepo : "",
      };
    }
  } catch {
    // ignore
  }
  return {
    conversationId: null,
    selectedModel: null,
    activeChannel: "rp:default",
    activeCampaignId: "rp:default",
    executionMode: "tavern",
    effortLevel: "medium",
    lengthMode: "epic",
  };
}

async function saveSessionMeta(patch) {
  const next = { ...cachedSession, ...patch };
  await writeAtomicFile(PATHS.sessionMeta, JSON.stringify(next, null, 2));
  cachedSession = next;
}

function defaultChatsList() {
  return [
    {
      id: "chat:default",
      title: "💬 AI 设定助手 · Assistant",
      conversationId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    },
  ];
}

function loadChatsMeta() {
  try {
    if (fs.existsSync(PATHS.chatsMeta)) {
      const parsed = JSON.parse(fs.readFileSync(PATHS.chatsMeta, "utf8"));
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return defaultChatsList();
}

async function saveChatsMeta() {
  await writeAtomicFile(PATHS.chatsMeta, JSON.stringify(cachedChats, null, 2));
}

function loadCampaignsMeta() {
  try {
    if (fs.existsSync(PATHS.campaignsMeta)) {
      const parsed = JSON.parse(fs.readFileSync(PATHS.campaignsMeta, "utf8"));
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [
    {
      id: "rp:default",
      title: "默认故事线 · Default",
      conversationId: cachedSession.conversationId || null,
      selectedCharacters: [],
      selectedWorldbooks: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
}

async function saveCampaignsMeta() {
  await writeAtomicFile(PATHS.campaignsMeta, JSON.stringify(cachedCampaigns, null, 2));
}

function loadBookmarksMeta() {
  try {
    if (fs.existsSync(PATHS.bookmarksFile)) {
      const parsed = JSON.parse(fs.readFileSync(PATHS.bookmarksFile, "utf8"));
      if (parsed && typeof parsed === "object") {
        const categories = Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? [...new Set(parsed.categories.map((c) => String(c || "").trim()).filter(Boolean))]
          : [...DEFAULT_BOOKMARK_CATEGORIES];
        const items = Array.isArray(parsed.items) ? parsed.items : [];
        return { categories, items };
      }
    }
  } catch {
    // ignore
  }
  return { categories: [...DEFAULT_BOOKMARK_CATEGORIES], items: [] };
}

async function saveBookmarksMeta() {
  await writeAtomicFile(PATHS.bookmarksFile, JSON.stringify(cachedBookmarks, null, 2));
}

function getActiveCampaign() {
  return (
    cachedCampaigns.find((c) => c.id === cachedSession.activeCampaignId) ||
    cachedCampaigns[0]
  );
}

function getCampaignDir(campaignId) {
  const safeName = sanitizeSlug(campaignId.replace(/^rp:/, ""), "camp");
  return path.join(PATHS.campaignsDir, safeName);
}

function parsePlayerInputSections(body) {
  const icMatch = /##\s*1\.\s*行动与台词[^\n]*\n([\s\S]*?)(?=\n##\s*2\.|$)/.exec(body);
  const oocMatch = /##\s*2\.\s*后台指令[^\n]*\n([\s\S]*)$/.exec(body);
  const ic = icMatch ? icMatch[1].trim() : "";
  const oocRaw = oocMatch ? oocMatch[1].trim() : "";
  const ooc = oocRaw === "- （无）" || oocRaw === "（无）" ? "" : oocRaw;
  return { ic, ooc };
}

const getNetworkUrls = port => networkUrls(port, HOST);
const pickAddress = createAddressPicker();

async function snapshotEditableMdFiles() {
  const dirs = [
    ["world", PATHS.worldDir],
    ["characters/pcs", PATHS.pcsDir],
    ["characters/npcs", PATHS.npcsDir],
    ["rules", PATHS.rulesDir],
  ];
  const snap = new Map();
  for (const [prefix, dirPath] of dirs) {
    try {
      const entries = await fsp.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
        const stat = await fsp.stat(path.join(dirPath, entry.name));
        snap.set(`${prefix}/${entry.name}`, `${stat.mtimeMs}:${stat.size}`);
      }
    } catch {
      // ignore
    }
  }
  for (const [rel, full] of [
    ["state/current_state.md", PATHS.currentState],
    ["sessions/summary.md", PATHS.summary],
    ["sessions/logs/active_session.md", PATHS.activeSession],
  ]) {
    try {
      const stat = await fsp.stat(full);
      snap.set(rel, `${stat.mtimeMs}:${stat.size}`);
    } catch {
      // ignore
    }
  }
  return snap;
}

function diffSnapshots(beforeMap, afterMap) {
  const changed = [];
  for (const [rel, val] of afterMap.entries()) {
    if (beforeMap.get(rel) !== val) changed.push(rel);
  }
  return changed;
}

function resolveActivePc(pcs, campaign, rulesystem, explicitKey = null) {
  if (!Array.isArray(pcs) || pcs.length === 0) return null;
  if (explicitKey) {
    const byExplicit = pcs.find((c) => c.key === explicitKey || c.id === explicitKey || c.filename === explicitKey);
    if (byExplicit) return byExplicit;
  }
  if (campaign?.activePcKey) {
    const byCamp = pcs.find((c) => c.key === campaign.activePcKey || c.id === campaign.activePcKey || c.filename === campaign.activePcKey);
    if (byCamp) return byCamp;
  }
  if (Array.isArray(campaign?.selectedCharacters) && campaign.selectedCharacters.length > 0) {
    const inCamp = pcs.filter((c) => campaign.selectedCharacters.includes(c.key));
    const sysMatch = inCamp.find((c) => (c.frontmatter?.system || "narrative") === rulesystem);
    if (sysMatch) return sysMatch;
    if (inCamp[0]) return inCamp[0];
  }
  return pcs.find((c) => (c.frontmatter?.system || "narrative") === rulesystem) || pcs[0] || null;
}

async function collectWorkspaceState(req = null) {
  const activeCampaign = getActiveCampaign();
  const campDir = activeCampaign ? getCampaignDir(activeCampaign.id) : null;
  const [
    rawPlayerInput,
    rawDmOutput,
    rawCurrentState,
    rawActiveSession,
    rawSummary,
    pcs,
    npcs,
    world,
    modules,
    presets,
    archives,
    checkpoints,
  ] = await Promise.all([
    safeReadFile(PATHS.playerInput, ""),
    safeReadFile(PATHS.dmOutput, ""),
    safeReadFile(PATHS.currentState, ""),
    safeReadFile(PATHS.activeSession, ""),
    safeReadFile(PATHS.summary, ""),
    readCharactersFromDir(PATHS.pcsDir, "pc"),
    readCharactersFromDir(PATHS.npcsDir, "npc"),
    readWorldBooks(PATHS.worldDir),
    readModules(PATHS.modulesDir),
    readPresetsDir(PATHS.presetsDir),
    listSessionArchives(PATHS.logsDir),
    campDir ? listTurnCheckpoints(campDir) : Promise.resolve([]),
  ]);

  const playerParsed = parseMarkdownWithFrontmatter(rawPlayerInput);
  const dmParsed = parseMarkdownWithFrontmatter(rawDmOutput);
  const stateParsed = parseMarkdownWithFrontmatter(rawCurrentState);
  const activeRulesystem = activeCampaign?.rulesystem || stateParsed.frontmatter?.rulesystem || "narrative";
  const activeModuleId = activeCampaign?.moduleId || stateParsed.frontmatter?.module_id || null;
  const activePc = resolveActivePc(pcs, activeCampaign, activeRulesystem);

  const publicModules = modules.map(({ rawBody, raw, ...rest }) => rest);
  const devSnap = deviceManager.getSnapshot();
  const selected = cachedSession.activeChannel || activeCampaign?.id;
  const story = !turnLock && selected === activeCampaign?.id ? stories.get(selected) : null;
  const showFailure = !lastFailedJob || lastFailedJob.channelId === selected;
  const current = story || { turnStartedAt, turnPurpose, pendingText, liveStreamText, activeJobId, lastTurnStats,
    lastError: showFailure ? lastError : null, lastFailedJob: showFailure ? lastFailedJob : null };
  const campaigns = cachedCampaigns.map(c => {
    const job = stories.get(c.id);
    return { ...c, jobStatus: job?.activeJobId ? "running" : job?.lastError ? "failed" : job?.done ? "done" : null };
  });
  const isLocalAdmin = Boolean(req && isLoopbackRequest(req));

  const urls = getNetworkUrls(PORT);
  const signature = crypto
    .createHash("sha1")
    .update(rawPlayerInput)
    .update("\0")
    .update(rawDmOutput)
    .update("\0")
    .update(rawCurrentState)
    .update("\0")
    .update(rawActiveSession)
    .update("\0")
    .update(JSON.stringify([rawSummary, publicModules, urls]))
    .update("\0")
    .update(JSON.stringify(pcs.map((c) => [c.id, c.frontmatter, c.body])))
    .update("\0")
    .update(JSON.stringify(npcs.map((c) => [c.id, c.frontmatter, c.body])))
    .update("\0")
    .update(JSON.stringify(world.map((w) => [w.id, w.enabled, w.triggerMode, w.keywords, w.body])))
    .update("\0")
    .update(JSON.stringify(presets.map((p) => [p.id, p.enabled])))
    .update("\0")
    .update(JSON.stringify(cachedChats))
    .update("\0")
    .update(JSON.stringify(campaigns))
    .update("\0")
    .update(JSON.stringify(cachedBookmarks))
    .update("\0")
    .update(JSON.stringify(archives.map((a) => [a.filename, a.turnCount, a.sizeBytes])))
    .update("\0")
    .update(JSON.stringify(checkpoints))
    .update(JSON.stringify([engine.id, engine.modelSource, engine.models, current.lastTurnStats, engine.available, engine.issue(), current.activeJobId]))
    .update("\0")
    .update(JSON.stringify(isLocalAdmin ? {
      pending: devSnap.pending.map((p) => [p.id, p.name, p.ip]),
      authorized: devSnap.authorized.map((d) => [d.id, d.name, d.ip, d.permanent]),
    } : []))
    .digest("hex")
    .slice(0, 12);

  const streamLen = current.liveStreamText?.length || 0;
  const stateTag = `${signature}|${turnLock ? 1 : 0}|${streamLen}|${currentModel() || ""}|${currentMode()}|${cachedSession.lengthMode}|${current.lastError || ""}|${cachedSession.activeChannel || "rp:default"}`;

  return {
    playerInput: {
      ...playerParsed,
      sections: parsePlayerInputSections(playerParsed.body),
    },
    dmOutput: dmParsed,
    currentState: stateParsed,
    activeSession: rawActiveSession.replace(/\r\n/g, "\n").trim(),
    summary: rawSummary.replace(/\r\n/g, "\n").trim(),
    characters: { pcs, npcs },
    world,
    modules: publicModules,
    presets,
    archives,
    checkpoints,
    bookmarks: cachedBookmarks,
    cocOccupations: Object.entries(COC_OCCUPATIONS).map(([key, v]) => ({ key, ...v })),
    cocDefaultSkills: COC_DEFAULT_SKILLS,
    dndClasses: Object.entries(DND_CLASSES).map(([key, v]) => ({ key, ...v })),
    campaigns,
    chats: cachedChats,
    models: engine.models,
    modelSource: engine.modelSource,
    devices: isLocalAdmin ? devSnap : null,
    server: {
      version: APP_VERSION,
      manifestVersion: APP_VERSION,
      updateRepo: cachedSession.updateRepo || manifest.githubRepo || "",
      signature,
      stateTag,
      isLocalAdmin,
      isRunning: Boolean(current.activeJobId || turnLock),
      ...current,
      conversationId: activeCampaign?.conversationId || null,
      activeCampaignId: activeCampaign?.id || "rp:default",
      rulesystem: activeRulesystem,
      moduleId: activeModuleId,
      activePcKey: activePc?.key || null,
      selectedModel: currentModel() || null,
      executionMode: currentMode() || "tavern",
      lengthMode: cachedSession.lengthMode || "epic",
      activeChannel: cachedSession.activeChannel || "rp:default",
      engine: { id: engine.id, supportsAgent: engine.supportsAgent, fixedModel: Boolean(engine.fixedModel) },
      agy: engine.status(isLocalAdmin), // v4.1 wire format
      urls,
      localUrl: `http://localhost:${PORT}`,
    },
  };
}

async function runDiceCommand(expr, mode) {
  if (!DICE_EXPR_RE.test(expr)) {
    throw new Error("无效骰子表达式（示例：1d20+3, 1d100, 2d6）");
  }
  const safeMode = ["normal", "adv", "dis"].includes(mode) ? mode : "normal";
  const args = [PATHS.rollScript, "--mode", safeMode, expr.trim()];

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT_DIR,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => (stdout += c.toString("utf8")));
    child.stderr.on("data", (c) => (stderr += c.toString("utf8")));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim() || `roll.mjs exited with ${code}`));
    });
  });
}

function sendCompressedBuffer(req, res, statusCode, headers, buf) {
  const rawBuf = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), "utf8");
  const acceptEnc = String(req?.headers?.["accept-encoding"] || "");
  if (rawBuf.length > 1024 && acceptEnc.includes("gzip")) {
    zlib.gzip(rawBuf, { level: 6 }, (err, gz) => {
      if (err || res.headersSent) {
        if (!res.headersSent) {
          res.writeHead(statusCode, { ...headers, "Content-Length": rawBuf.length });
          res.end(rawBuf);
        }
        return;
      }
      res.writeHead(statusCode, {
        ...headers,
        "Content-Encoding": "gzip",
        Vary: "Accept-Encoding",
        "Content-Length": gz.length,
      });
      res.end(gz);
    });
    return;
  }
  res.writeHead(statusCode, { ...headers, "Content-Length": rawBuf.length });
  res.end(rawBuf);
}

function sendJson(res, statusCode, data) {
  const raw = Buffer.from(JSON.stringify(data), "utf8");
  sendCompressedBuffer(
    res.req,
    res,
    statusCode,
    {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
    raw
  );
}

function readJsonBody(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("JSON 格式无效"));
      }
    });
    req.on("error", reject);
  });
}

async function enableWorldbookById(id) {
  const filePath = path.resolve(PATHS.worldDir, `${sanitizeSlug(id, "")}.md`);
  if (!filePath.startsWith(PATHS.worldDir + path.sep) || !fs.existsSync(filePath)) return;
  const raw = await safeReadFile(filePath, "");
  const parsed = parseMarkdownWithFrontmatter(raw);
  if (parsed.frontmatter.enabled !== false) return;
  const titleMatch = /^#\s+(.+)$/m.exec(parsed.body);
  const title = parsed.frontmatter.title || (titleMatch ? titleMatch[1].replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, "").trim() : id);
  const nextMd = formatWorldbookMarkdown({
    title,
    enabled: true,
    triggerMode: parsed.frontmatter.trigger_mode === "keyword" ? "keyword" : "constant",
    keywords: parsed.frontmatter.keywords || [],
    body: parsed.body.replace(/^#\s+[^\n]+\n*/m, ""),
  });
  await fsp.writeFile(filePath, nextMd, "utf8");
}

function cleanLiveDelta(raw) {
  return String(raw || "")
    .replace(/<<<(?:STATE|FILE:)[\s\S]*$/g, "")
    .trim();
}

function startChatBackgroundJob({ thread, text, pcs, npcs, world, filesHint }) {
  const jobId = `chat_${Date.now().toString(36)}`;
  turnLock = true;
  turnStartedAt = Date.now();
  turnPurpose = "chat";
  pendingText = text;
  liveStreamText = "";
  activeJobId = jobId;
  lastError = null;
  lastFailedJob = null;

  (async () => {
    try {
      const useTavern = currentMode() !== "agent";
      const beforeSnap = await snapshotEditableMdFiles();
      let responseText = "";
      let usage = null;
      let elapsedMs = 0;

      if (useTavern) {
        const rawSummary = await safeReadFile(PATHS.summary, "");
        const prompt = buildTavernChatPrompt({
          thread,
          userText: text,
          pcs,
          npcs,
          worldbooks: world,
          rawSummary,
        });
        const generation = await engine.generate({
          cwd: ROOT_DIR,
          prompt,
          conversationId: null,
          modelId: currentModel(),
          plainText: true,
          timeoutMs: TURN_TIMEOUT_MS,
          onClearConv: async () => {},
          onDelta: (txt) => {
            liveStreamText = cleanLiveDelta(txt);
          },
        });
        usage = generation.usage;
        elapsedMs = generation.elapsedMs;
        const parsedFiles = await extractAndWriteFilesFromReply(ROOT_DIR, generation.responseText);
        responseText = parsedFiles.cleanText;
      } else {
        const prompt = buildDirectChatPrompt(text, filesHint);
        const generation = await engine.generate({
          cwd: ROOT_DIR,
          prompt,
          conversationId: thread.conversationId,
          modelId: currentModel(),
          timeoutMs: TURN_TIMEOUT_MS,
          onClearConv: async () => {
            thread.conversationId = null;
            await saveChatsMeta();
          },
          onDelta: (txt) => {
            liveStreamText = cleanLiveDelta(txt);
          },
        });
        if (generation.newConversationId && generation.newConversationId !== thread.conversationId) {
          thread.conversationId = generation.newConversationId;
        }
        responseText = generation.responseText;
        usage = generation.usage;
        elapsedMs = generation.elapsedMs;
      }

      const afterSnap = await snapshotEditableMdFiles();
      const filesChanged = diffSnapshots(beforeSnap, afterSnap);

      thread.messages.push({
        role: "assistant",
        text: responseText || (filesChanged.length ? "已更新档案文件。" : "（已完成处理）"),
        filesChanged,
        model: currentModel() || null,
        executionMode: currentMode(),
        usage,
        elapsedMs,
        timestamp: Date.now(),
      });
      thread.updatedAt = Date.now();
      await saveChatsMeta();
    } catch (err) {
      lastError = err.message;
      lastFailedJob = {
        purpose: "chat",
        channelId: thread.id,
        text,
        error: err.message,
      };
    } finally {
      turnLock = false;
      turnStartedAt = null;
      turnPurpose = null;
      pendingText = "";
      liveStreamText = "";
      activeJobId = null;
    }
  })();

  return jobId;
}

async function startRpBackgroundJob({ camp, nextTurn, icText, oocText, prevDmRaw }) {
  if (!camp || busy(camp.id)) throw Error("该故事已有一轮正在生成");
  const jobId = "rp_" + crypto.randomUUID();
  const model = currentModel();
  const mode = currentMode();
  const useTavern = mode !== "agent";
  const lengthMode = cachedSession.lengthMode;
  const campDir = getCampaignDir(camp.id);
  const stage = await stageStory(ROOT_DIR, campDir, !useTavern);
  const work = stage.work;
  let conversation = camp.conversationId || null;
  const job = {
    activeJobId: jobId, turnStartedAt: Date.now(), turnPurpose: "rp",
    pendingText: icText || "(OOC) " + oocText, liveStreamText: "",
    lastTurnStats: null, lastError: null, lastFailedJob: null,
  };
  stories.set(camp.id, job);
  (async () => {
    try {
      const [pcs, npcs, world, modules, presets] = await Promise.all([
        readCharactersFromDir(path.join(work, "characters/pcs"), "pc"),
        readCharactersFromDir(path.join(work, "characters/npcs"), "npc"),
        readWorldBooks(PATHS.worldDir),
        readModules(PATHS.modulesDir),
        readPresetsDir(PATHS.presetsDir),
      ]);

      const stateParsed = parseMarkdownWithFrontmatter(await safeReadFile(path.join(work, "state/current_state.md"), ""));
      const rulesystem = camp?.rulesystem || stateParsed.frontmatter?.rulesystem || "narrative";
      const moduleId = camp?.moduleId || stateParsed.frontmatter?.module_id || null;
      const activeModule = moduleId ? modules.find((m) => m.id === moduleId) || null : null;
      const activePc = resolveActivePc(pcs, camp, rulesystem);
      const activePresets = presets.filter((p) => p.enabled);

      let usage = null;
      let elapsedMs = 0;
      let stateApplied = true;

      if (useTavern) {
        const d20Val = crypto.randomInt(1, 21);
        const d100Val = crypto.randomInt(1, 101);
        const d20Str = `1d20 -> [${d20Val}] = ${d20Val}`;
        const d100Str = `1d100 -> [${d100Val}] = ${d100Val}`;

        const [rawState, rawSummary, rawActiveSession, styleGuide, mechanics] =
          await Promise.all([
            safeReadFile(path.join(work, "state/current_state.md"), ""),
            safeReadFile(path.join(work, "sessions/summary.md"), ""),
            safeReadFile(path.join(work, "sessions/logs/active_session.md"), ""),
            safeReadFile(path.join(PATHS.rulesDir, "style-guide.md"), ""),
            safeReadFile(path.join(PATHS.rulesDir, "mechanics.md"), ""),
          ]);

        const prompt = await buildTavernRpPrompt({
          turnNumber: nextTurn,
          icText,
          oocText,
          campaign: camp,
          worldbooks: world,
          pcs,
          npcs,
          rawState,
          rawSummary,
          rawActiveSession,
          styleGuide,
          mechanics,
          preRolledD20: d20Str,
          preRolledD100: d100Str,
          lengthMode: lengthMode,
          rulesystem,
          activeModule,
          activePresets,
        });

        const generation = await engine.generate({
          cwd: work,
          prompt,
          conversationId: null,
          modelId: model,
          plainText: true,
          timeoutMs: TURN_TIMEOUT_MS,
          onClearConv: async () => {},
          onDelta: (txt) => {
            job.liveStreamText = cleanLiveDelta(txt);
          },
        });
        usage = generation.usage;
        elapsedMs = generation.elapsedMs;

        const applied = await parseAndApplyRpOutput(work, {
          nextTurn,
          playerSummary: icText || `(OOC) ${oocText}`,
          rawReply: generation.responseText,
          npcs,
          pcs,
          activePcKey: activePc?.key || null,
        });
        stateApplied = Boolean(applied?.stateApplied);
      } else {
        const prompt = buildTurnPrompt(nextTurn, camp, world, [...pcs, ...npcs], lengthMode, activeModule, activePresets);
        const generation = await engine.generate({
          cwd: work,
          prompt,
          conversationId: conversation,
          modelId: model,
          timeoutMs: TURN_TIMEOUT_MS,
          onClearConv: async () => { conversation = null; },
          onDelta: (txt) => {
            job.liveStreamText = cleanLiveDelta(txt);
          },
        });
        usage = generation.usage;
        elapsedMs = generation.elapsedMs;

        if (generation.newConversationId) conversation = generation.newConversationId;

        const afterDmRaw = await safeReadFile(path.join(work, "turns/dm_output.md"), "");
        if (afterDmRaw === prevDmRaw) {
          if (!generation.responseText.trim()) throw Error("未收到本轮正文");
          const applied = await parseAndApplyRpOutput(work, {
            nextTurn,
            playerSummary: icText || `(OOC) ${oocText}`,
            rawReply: generation.responseText,
            npcs,
            pcs,
            activePcKey: activePc?.key || null,
          });
          stateApplied = Boolean(applied?.stateApplied);
        }
      }

      job.lastTurnStats = {
        turn: nextTurn,
        model: model || null,
        executionMode: mode,
        usage,
        elapsedMs,
        stateApplied,
        quotaHint: "",
      };

      await serialize(async () => {
        await publishStory(stage, ROOT_DIR, campDir, getActiveCampaign()?.id === camp.id, nextTurn);
        if (!useTavern) camp.conversationId = conversation;
        camp.updatedAt = Date.now();
        await saveCampaignsMeta();
        job.done = true;
      });
      // Never hold the turn lock or delay a checkpoint for quota telemetry.
      const stats = job.lastTurnStats;
      if (engine.available) {
        setImmediate(async () => {
          try {
            const hint = await engine.quotaHint(stats.model);
            if (job.lastTurnStats === stats && hint) stats.quotaHint = hint;
          } catch {
            // Optional telemetry must never fail a completed turn.
          }
        });
      }
    } catch (err) {
      job.lastError = err.message;
      job.lastFailedJob = { id: jobId, purpose: "rp", channelId: camp.id, icText, oocText, error: err.message };
    } finally {
      Object.assign(job, { activeJobId: null, turnStartedAt: null, turnPurpose: null, pendingText: "", liveStreamText: "" });
      await stage.clean().catch(() => console.warn("临时回合清理失败"));
    }
  })();
  return jobId;
}

async function switchActiveRpCampaign(targetId) {
  const target = cachedCampaigns.find((c) => c.id === targetId);
  if (!target) throw new Error("未找到指定的跑团会话");
  const current = getActiveCampaign();
  if (current && current.id !== target.id) {
    await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(current.id));
    const targetDir = getCampaignDir(target.id);
    if (fs.existsSync(targetDir)) {
      await restoreCampaignFromDirToLive(ROOT_DIR, targetDir);
    }
  }
  await saveSessionMeta({ activeCampaignId: target.id, activeChannel: target.id });
}

async function handleApiRequest(req, res, pathname, urlObj) {
  if (req.method === "GET" && pathname === "/api/ready") {
    if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: "仅电脑本机可检查服务就绪状态" });
    res.setHeader("X-Gravity-Tavern", "ready");
    res.setHeader("X-Gravity-Tavern-Engine", engine.id);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/state") {
    if (isLoopbackRequest(req)) engine.checkInstallation();
    const receipt = urlObj.searchParams.get("receipt");
    const accepted = !!receipt && processedClientIds.has(receipt);
    const clientSig = urlObj?.searchParams?.get("sig") || "";
    const state = await collectWorkspaceState(req);
    if (!accepted && clientSig && clientSig === state.server.stateTag) {
      sendJson(res, 200, {
        ok: true,
        unchanged: true,
        server: {
          stateTag: state.server.stateTag,
          isRunning: state.server.isRunning,
          turnStartedAt: state.server.turnStartedAt,
          turnPurpose: state.server.turnPurpose,
          liveStreamText: state.server.liveStreamText,
        },
      });
      return;
    }
    sendJson(res, 200, { ok: true, accepted, ...state });
    return;
  }

  if (req.method === "GET" && pathname === "/api/usage") {
    if (!(await engine.ready())) {
      sendJson(res, 503, { ok: false, error: "生成引擎未就绪" });
      return;
    }
    const usage = await engine.usage();
    if (usage.source === "fallback") {
      const timeout = usage.usageStatus === "timeout";
      sendJson(res, timeout ? 504 : 503, { ok: false, usageStatus: usage.usageStatus,
        authStatus: usage.authStatus, error: timeout ? "额度查询超时，稍后重试" : "额度暂不可用" });
      return;
    }
    sendJson(res, 200, { ok: true, ...usage });
    return;
  }

  if (req.method === "POST" && pathname === "/api/roll") {
    const body = await readJsonBody(req);
    const result = await runDiceCommand(String(body.expr || "1d20"), String(body.mode || "normal"));
    sendJson(res, 200, { ok: true, result });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/roll-coc") {
    const body = await readJsonBody(req);
    const skillName = String(body.skillName || "技能检定").trim();
    const target = Number(body.target ?? 50);
    const bonusPenalty = Number(body.bonusPenalty ?? 0);
    const result = rollCocD100Check({ skillName, target, bonusPenalty });
    sendJson(res, 200, { ok: true, result });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/san-check") {
    const body = await readJsonBody(req);
    const pcs = await readCharactersFromDir(PATHS.pcsDir, "pc");
    const camp = getActiveCampaign();
    const activePc = resolveActivePc(pcs, camp, camp?.rulesystem || "coc7", body.pcKey || null);
    const currentSan = body.currentSan !== undefined ? Number(body.currentSan) : Number(activePc?.frontmatter?.san ?? 55);
    const successLoss = String(body.successLoss || "0").trim() || "0";
    const failLoss = String(body.failLoss || "1d6").trim() || "1d6";
    const result = rollCocSanCheck({ currentSan, successLoss, failLoss });

    if (body.applyToPc !== false && activePc && activePc.frontmatter?.system === "coc7") {
      await applyPcTrpgPatch(ROOT_DIR, activePc.filename, {
        san: result.nextSan,
        ...(result.tempInsanity ? { status: "临时性疯狂发作中" } : {}),
      });
    }
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, result, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/roll-dnd") {
    const body = await readJsonBody(req);
    const label = String(body.label || "属性检定").trim();
    const mod = Number(body.mod ?? 0);
    const dc = body.dc !== undefined && body.dc !== null && body.dc !== "" ? Number(body.dc) : null;
    const mode = ["normal", "adv", "dis"].includes(body.mode) ? body.mode : "normal";
    const result = rollDndD20Check({ label, mod, dc, mode });
    sendJson(res, 200, { ok: true, result });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/rest") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有推演正在进行，请稍后休整。" });
      return;
    }
    const body = await readJsonBody(req);
    const camp = getActiveCampaign();
    if (body.campaignId && camp && body.campaignId !== camp.id) {
      sendJson(res, 409, { ok: false, error: "当前激活存档已切换，请刷新页面后操作。" });
      return;
    }
    const pcs = await readCharactersFromDir(PATHS.pcsDir, "pc");
    const rulesystem = camp?.rulesystem || "narrative";
    const activePc = resolveActivePc(pcs, camp, rulesystem, body.pcKey || null);
    if (!activePc) {
      sendJson(res, 404, { ok: false, error: "当前没有找到可休息的主角卡" });
      return;
    }
    const restResult = await applyPcRest(ROOT_DIR, activePc.filename, body.restType === "long" ? "long" : "short");
    if (!restResult.ok) {
      sendJson(res, 400, { ok: false, error: restResult.error || "休整失败" });
      return;
    }
    if (camp) await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(camp.id));
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, restResult, message: restResult.summary, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/adjust") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有推演正在进行，请稍后调整数值。" });
      return;
    }
    const body = await readJsonBody(req);
    const camp = getActiveCampaign();
    if (body.campaignId && camp && body.campaignId !== camp.id) {
      sendJson(res, 409, { ok: false, error: "当前激活存档已切换，请刷新页面后操作。" });
      return;
    }
    const pcs = await readCharactersFromDir(PATHS.pcsDir, "pc");
    const activePc = resolveActivePc(pcs, camp, camp?.rulesystem || "narrative", body.pcKey || null);
    if (!activePc) {
      sendJson(res, 404, { ok: false, error: "未找到主角卡" });
      return;
    }
    const updated = await applyPcTrpgPatch(ROOT_DIR, activePc.filename, body.patch || {});
    if (camp) await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(camp.id));
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, updated, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/trpg/generate-char") {
    const body = await readJsonBody(req);
    const sys = body.system === "dnd5e" ? "dnd5e" : "coc7";
    let character = body.characterOverride && typeof body.characterOverride === "object"
      ? body.characterOverride
      : sys === "dnd5e"
        ? generateDndCharacter({
            name: body.name,
            classKey: body.classKey || "rogue",
            race: body.race || "人类",
            useStandardArray: body.useStandardArray !== false,
          })
        : generateCocCharacter({
            name: body.name,
            occupationKey: body.occupationKey || "detective",
            age: body.age ?? 26,
          });
    const markdown = typeof body.markdownOverride === "string" && body.markdownOverride.trim()
      ? body.markdownOverride
      : sys === "dnd5e"
        ? serializeDndCharacterMd(character)
        : serializeCocCharacterMd(character);

    if (body.save === true) {
      const slug = sanitizeSlug(body.filename || character.name, sys === "dnd5e" ? "dnd-pc" : "coc-pc");
      const relFilename = `characters/pcs/${slug}.md`;
      await writeAtomicFile(path.join(PATHS.pcsDir, `${slug}.md`), markdown);
      const charKey = `pcs/${slug}`;
      if (body.bindToActiveCampaign) {
        const camp = getActiveCampaign();
        if (camp) {
          const curSel = Array.isArray(camp.selectedCharacters) ? camp.selectedCharacters : [];
          if (!curSel.includes(charKey)) camp.selectedCharacters = [charKey, ...curSel];
          camp.activePcKey = charKey;
          camp.updatedAt = Date.now();
          await saveCampaignsMeta();
          await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(camp.id));
        }
      }
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, {
        ok: true,
        character,
        markdown,
        filename: relFilename,
        key: charKey,
        message: `已生成并保存${sys === "dnd5e" ? "D&D 5e" : "CoC 7e"}主角卡「${character.name}」`,
        ...state,
      });
      return;
    }

    sendJson(res, 200, { ok: true, character, markdown });
    return;
  }

  if (req.method === "GET" && pathname === "/api/doctor") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机可查看环境自检" });
      return;
    }
    const report = await engine.diagnose({ port: PORT, skipPortCheck: true });
    sendJson(res, 200, { ok: true, report });
    return;
  }

  if (req.method === "POST" && pathname === "/api/setup/agy-login") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可执行 CLI 授权" });
      return;
    }
    // Legacy clients get guidance without launching a shell or installer.
    sendJson(res, 200, { ok: true, ...engine.setup() });
    return;
  }

  if (req.method === "GET" && pathname === "/api/update/check") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可检查更新" });
      return;
    }
    const repo = urlObj?.searchParams?.get("repo") || cachedSession.updateRepo || "";
    const branch = urlObj?.searchParams?.get("branch") || "main";
    if (repo.trim()) await saveSessionMeta({ updateRepo: repo.trim() });
    const info = await checkRemoteUpdate({ rootDir: ROOT_DIR, repo, branch });
    sendJson(res, 200, { ok: true, info });
    return;
  }

  if (req.method === "POST" && pathname === "/api/update/apply") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可执行应用更新" });
      return;
    }
    if (turnLock || anyBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有推演任务进行中，请等待完成后再更新。" });
      return;
    }
    const body = await readJsonBody(req);
    const repo = String(body.repo || cachedSession.updateRepo || "").trim();
    const branch = String(body.branch || "main").trim() || "main";
    const fromPath = String(body.fromPath || "").trim();
    if (repo) await saveSessionMeta({ updateRepo: repo });
    const result = await applySafeUpdate({
      rootDir: ROOT_DIR,
      fromPath,
      repo,
      branch,
      noShortcut: Boolean(body.noShortcut),
    });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      result,
      message: `已安全更新到 v${result.toVersion}（保留全部个人存档，重启桌面窗口生效）`,
      ...state,
    });
    return;
  }

  if (pathname === "/api/desktop" && (req.method === "POST" || req.method === "GET")) {
    if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false });
    if (req.method === "POST") {
      const { action, hours } = await readJsonBody(req, 512);
      const cmd = action === "hide" ? "hide" :
        action === "wake" && [0, 1, 2, 4].includes(hours) ? "wake " + hours : null;
      if (!cmd) return sendJson(res, 400, { ok: false });
      if (!desktop || !await desktop.request(cmd)) return sendJson(res, 503, { ok: false });
    }
    return sendJson(res, 200, { ok: true, desktop: desktop?.state() || null });
  }

  if (req.method === "GET" && pathname === "/api/devices/events") {
    if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false });
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    deviceListeners.add(res);
    const timer = setInterval(() => {
      if (!res.writableNeedDrain) res.write(": keep-alive\n\n");
    }, 25000);
    res.once("close", () => { clearInterval(timer); deviceListeners.delete(res); });
    res.write("data: " + JSON.stringify(deviceManager.getSnapshot()) + "\n\n");
    return;
  }

  if (req.method === "GET" && pathname === "/api/qr") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机可获取连接二维码" });
      return;
    }
    const urls = getNetworkUrls(PORT);
    const choice = urlObj.searchParams.get("address");
    const preferred = choice ? urls.find(u => u.url === choice) : pickAddress(urls);
    if (!preferred) return sendJson(res, 503, { ok: false, error: "请连接热点或局域网后重试" });
    const svg = renderQrSvg(preferred.url);
    sendJson(res, 200, { ok: true, primaryUrl: preferred.url, urls, svg });
    return;
  }

  if (req.method === "GET" && pathname === "/api/devices/poll") {
    const id = urlObj?.searchParams?.get("id") || "";
    const s = urlObj?.searchParams?.get("s") || "";
    const pollRes = deviceManager.pollPendingStatus(id, s);
    if (pollRes.status === "approved" && pollRes.issuedRawToken) {
      const maxAge = pollRes.permanent ? "; Max-Age=31536000" : "";
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": `lrp_dev=${encodeURIComponent(pollRes.issuedRawToken)}; HttpOnly; SameSite=Lax; Path=/${maxAge}`,
      });
      res.end(JSON.stringify({ ok: true, status: "approved", permanent: pollRes.permanent }));
      return;
    }
    sendJson(res, 200, { ok: true, status: pollRes.status });
    return;
  }

  if (req.method === "POST" && pathname === "/api/devices/approve") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可授权设备" });
      return;
    }
    const body = await readJsonBody(req);
    const dev = await deviceManager.approvePending(body.id, {
      permanent: body.permanent !== false,
      customName: body.name || "",
    });
    if (!dev) {
      sendJson(res, 404, { ok: false, error: "未找到待审批设备请求" });
      return;
    }
    publishDevices();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      device: dev,
      message: dev.permanent ? `已永久授权设备「${dev.name}」` : `已仅本次允许「${dev.name}」接入`,
      ...state,
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/devices/deny") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可操作" });
      return;
    }
    const body = await readJsonBody(req);
    deviceManager.denyPending(body.id);
    publishDevices();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已拒绝该设备请求", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/devices/rename") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可操作" });
      return;
    }
    const body = await readJsonBody(req);
    const ok = await deviceManager.renameDevice(body.id, body.name);
    if (!ok) return sendJson(res, 404, { ok: false, error: "未找到该设备" });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已更新设备备注名称", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/devices/revoke") {
    if (!isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: "仅电脑本机管理员可操作" });
      return;
    }
    const body = await readJsonBody(req);
    const ok = await deviceManager.revokeDevice(body.id);
    if (!ok) return sendJson(res, 404, { ok: false, error: "未找到该设备" });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已撤销该设备授权", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/import") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有推演正在进行，请稍后导入。" });
      return;
    }
    const body = await readJsonBody(req, 12 * 1024 * 1024);
    const filename = String(body.filename || "card.json").trim();
    const b64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
    if (!b64) {
      sendJson(res, 400, { ok: false, error: "上传文件内容为空" });
      return;
    }
    const buffer = Buffer.from(b64, "base64");
    const report = await importSillyTavernBuffer(ROOT_DIR, {
      buffer,
      filename,
      kindHint: body.kindHint || "auto",
    });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      report,
      message: `已成功导入「${report.title}」（${report.sourceSpec}）`,
      ...state,
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/presets/toggle") {
    const body = await readJsonBody(req);
    const id = sanitizeSlug(body.id, "");
    const presetPath = path.join(PATHS.presetsDir, `${id}.json`);
    if (!fs.existsSync(presetPath)) {
      sendJson(res, 404, { ok: false, error: "未找到该预设文件" });
      return;
    }
    const parsed = JSON.parse(await fsp.readFile(presetPath, "utf8"));
    parsed.enabled = body.enabled !== undefined ? Boolean(body.enabled) : !parsed.enabled;
    await writeAtomicFile(presetPath, JSON.stringify(parsed, null, 2));
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      message: `${parsed.enabled ? "已启用" : "已停用"}约束预设「${parsed.name}」`,
      ...state,
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/greeting") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前任务进行中，请稍后切换。" });
      return;
    }
    const body = await readJsonBody(req);
    const camp = getActiveCampaign();
    if (!camp) return sendJson(res, 404, { ok: false, error: "未找到当前存档" });
    await selectCampaignGreeting(ROOT_DIR, getCampaignDir(camp.id), {
      greetingText: body.greetingText,
      title: camp.title,
    });
    await createTurnCheckpoint(ROOT_DIR, getCampaignDir(camp.id), 0);
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已切换开场白", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/turn/rollback") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前推演正在进行中，无法回退。" });
      return;
    }
    const body = await readJsonBody(req);
    const camp = (body.campaignId && cachedCampaigns.find((c) => c.id === body.campaignId)) || getActiveCampaign();
    if (!camp) return sendJson(res, 404, { ok: false, error: "未找到跑团存档" });
    if (camp.id !== getActiveCampaign()?.id) return sendJson(res, 409, { ok: false, error: "请先切换到目标故事。" });
    const targetTurn = Number(body.targetTurn);
    if (!Number.isFinite(targetTurn) || targetTurn < 0) {
      return sendJson(res, 400, { ok: false, error: "无效的回退轮次" });
    }
    await rollbackToCheckpoint(ROOT_DIR, getCampaignDir(camp.id), targetTurn);
    stories.delete(camp.id);
    camp.conversationId = null;
    await saveCampaignsMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: `已无损回退至第 ${targetTurn} 轮状态`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/turn/rewrite") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "DM 正在推演中，请稍等片刻。" });
      return;
    }
    if (!(await engine.ready())) {
      return sendJson(res, 503, { ok: false, error: "生成引擎未就绪，请确认登录。" });
    }
    const body = await readJsonBody(req);
    const camp = (body.campaignId && cachedCampaigns.find((c) => c.id === body.campaignId)) || getActiveCampaign();
    if (!camp) return sendJson(res, 404, { ok: false, error: "未找到存档" });
    if (camp.id !== getActiveCampaign()?.id) return sendJson(res, 409, { ok: false, error: "请先切换到目标故事。" });
    const dmTurn = Number(parseMarkdownWithFrontmatter(await safeReadFile(PATHS.dmOutput, "")).frontmatter.turn || 0);
    if (dmTurn < 1) {
      return sendJson(res, 400, { ok: false, error: "当前在第 0 轮，可使用上方箭头切换开场白。" });
    }
    const prevInputParsed = parseMarkdownWithFrontmatter(await safeReadFile(PATHS.playerInput, ""));
    const prevSections = parsePlayerInputSections(prevInputParsed.body);
    const icText = typeof body.icText === "string" ? body.icText.trim() : prevSections.ic;
    const oocText = typeof body.oocText === "string" ? body.oocText.trim() : prevSections.ooc;

    try {
      await rollbackToCheckpoint(ROOT_DIR, getCampaignDir(camp.id), dmTurn - 1);
      camp.conversationId = null;
      await saveCampaignsMeta();
      const prevDmRaw = await safeReadFile(PATHS.dmOutput, "");
      await writeAtomicFile(PATHS.playerInput, buildPlayerInputMarkdown(dmTurn, icText, oocText, oocText && !icText ? "ooc" : "ic"));
      const jobId = await startRpBackgroundJob({ camp, nextTurn: dmTurn, icText, oocText, prevDmRaw });
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, jobId, message: `正在重写第 ${dmTurn} 轮…`, ...state });
    } catch (err) {
      turnLock = false;
      throw err;
    }
    return;
  }

  if (req.method === "GET" && pathname === "/api/archives/read") {
    const file = urlObj?.searchParams?.get("file") || "active_session.md";
    const offset = Number.parseInt(urlObj?.searchParams?.get("offset") || "0", 10) || 0;
    const limit = Number.parseInt(urlObj?.searchParams?.get("limit") || "8", 10) || 8;
    const query = urlObj?.searchParams?.get("q") || "";
    const result = await readSessionArchiveTurns(PATHS.logsDir, file, { offset, limit, query });
    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  if (req.method === "POST" && pathname === "/api/bookmarks/add") {
    const body = await readJsonBody(req);
    const turnLabel = String(body.turnLabel || "").trim() || "精彩片段";
    const dmText = String(body.dmText || "").trim();
    const playerText = String(body.playerText || "").trim();
    if (!dmText && !playerText) {
      sendJson(res, 400, { ok: false, error: "收藏内容不能为空" });
      return;
    }
    const category = String(body.category || "").trim() || cachedBookmarks.categories[0] || "名场面";
    if (!cachedBookmarks.categories.includes(category)) {
      cachedBookmarks.categories.push(category);
    }
    const camp = getActiveCampaign();
    const campaignId = String(body.campaignId || camp?.id || "rp:default");
    const campaignTitle = String(body.campaignTitle || camp?.title || "默认跑团");
    const sourceFile = String(body.sourceFile || "active_session.md");
    const note = String(body.note || "").trim().slice(0, 120);

    const existing = body.id
      ? cachedBookmarks.items.find((b) => b.id === body.id)
      : cachedBookmarks.items.find((b) => b.campaignId === campaignId && b.turnLabel === turnLabel);

    let saved;
    if (existing) {
      existing.category = category;
      existing.note = note;
      existing.playerText = playerText || existing.playerText;
      existing.dmText = dmText || existing.dmText;
      existing.sourceFile = sourceFile || existing.sourceFile;
      existing.updatedAt = Date.now();
      saved = existing;
    } else {
      saved = {
        id: `bm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        campaignId,
        campaignTitle,
        turnLabel,
        sourceFile,
        category,
        note,
        playerText,
        dmText,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      cachedBookmarks.items.unshift(saved);
    }
    await saveBookmarksMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      bookmark: saved,
      message: existing ? `已更新精选「${turnLabel}」→ ${category}` : `已收藏「${turnLabel}」到【${category}】`,
      ...state,
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/bookmarks/update") {
    const body = await readJsonBody(req);
    const bm = cachedBookmarks.items.find((b) => b.id === body.id);
    if (!bm) {
      sendJson(res, 404, { ok: false, error: "未找到该收藏记录" });
      return;
    }
    if (typeof body.category === "string" && body.category.trim()) {
      const cat = body.category.trim();
      if (!cachedBookmarks.categories.includes(cat)) cachedBookmarks.categories.push(cat);
      bm.category = cat;
    }
    if (body.note !== undefined) {
      bm.note = String(body.note || "").trim().slice(0, 120);
    }
    bm.updatedAt = Date.now();
    await saveBookmarksMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, bookmark: bm, message: "已更新精选分类与备注", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/bookmarks/delete") {
    const body = await readJsonBody(req);
    const before = cachedBookmarks.items.length;
    cachedBookmarks.items = cachedBookmarks.items.filter((b) => b.id !== body.id);
    if (cachedBookmarks.items.length === before) {
      sendJson(res, 404, { ok: false, error: "未找到该收藏记录" });
      return;
    }
    await saveBookmarksMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已移出精选收藏", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/bookmarks/categories") {
    const body = await readJsonBody(req);
    const action = body.action || "add";
    const name = String(body.name || "").trim().slice(0, 20);

    if (action === "add") {
      if (!name) {
        sendJson(res, 400, { ok: false, error: "分类名称不能为空" });
        return;
      }
      if (!cachedBookmarks.categories.includes(name)) {
        cachedBookmarks.categories.push(name);
        await saveBookmarksMeta();
      }
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, message: `已添加分类「${name}」`, ...state });
      return;
    }

    if (action === "rename") {
      const newName = String(body.newName || "").trim().slice(0, 20);
      if (!name || !newName) {
        sendJson(res, 400, { ok: false, error: "原分类名与新名称不能为空" });
        return;
      }
      cachedBookmarks.categories = cachedBookmarks.categories.map((c) => (c === name ? newName : c));
      cachedBookmarks.categories = [...new Set(cachedBookmarks.categories)];
      for (const item of cachedBookmarks.items) {
        if (item.category === name) item.category = newName;
      }
      await saveBookmarksMeta();
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, message: `已将分类「${name}」改为「${newName}」`, ...state });
      return;
    }

    if (action === "delete") {
      if (cachedBookmarks.categories.length <= 1) {
        sendJson(res, 400, { ok: false, error: "至少需要保留一个分类" });
        return;
      }
      cachedBookmarks.categories = cachedBookmarks.categories.filter((c) => c !== name);
      const fallback = cachedBookmarks.categories[0];
      for (const item of cachedBookmarks.items) {
        if (item.category === name) item.category = fallback;
      }
      await saveBookmarksMeta();
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, message: `已删除分类「${name}」（旗下收藏已移至「${fallback}」）`, ...state });
      return;
    }

    sendJson(res, 400, { ok: false, error: "不支持的分类操作" });
    return;
  }

  if (req.method === "POST" && pathname === "/api/model") {
    const body = await readJsonBody(req);
    const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : null;
    if (engine.fixedModel) return sendJson(res, 409, { ok: false, error: "Model configured on host" });
    await saveSessionMeta({ selectedModel: model });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: model ? `已切换模型：${model}` : "已切回默认模型", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/mode") {
    const body = await readJsonBody(req);
    if (!engine.supportsAgent && body.executionMode === "agent") return sendJson(res, 403, { ok: false, error: "Agent mode unavailable" });
    if (body.executionMode === "agent" && currentMode() !== "agent" && !isLoopbackRequest(req)) {
      return sendJson(res, 403, { ok: false, error: "请在电脑端启用 Agent 工具模式" });
    }
    const patch = {};
    if (engine.supportsAgent && (body.executionMode === "tavern" || body.executionMode === "agent")) {
      patch.executionMode = body.executionMode;
    }
    if (["standard", "rich", "epic"].includes(body.lengthMode)) {
      patch.lengthMode = body.lengthMode;
    }
    await saveSessionMeta(patch);
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/models/refresh") {
    await engine.refresh();
    const state = await collectWorkspaceState(req);
    const message = engine.fixedModel || (engine.issue() ? "请查看 CLI 排查提示 · " + engine.issue() : engine.modelSource === "live" ? "已刷新 " + engine.models.length + " 个模型" :
      engine.modelSource === "cache" ? "暂用上次模型列表" : "暂用内置列表，模型可用性待确认");
    sendJson(res, 200, { ok: true, message, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/channel") {
    if (turnLock) {
      sendJson(res, 409, { ok: false, error: "当前回复正在生成中，请稍后切换。" });
      return;
    }
    const body = await readJsonBody(req);
    const channel = typeof body.channel === "string" && body.channel.trim() ? body.channel.trim() : "rp:default";
    if (channel.startsWith("rp:")) {
      await switchActiveRpCampaign(channel);
    } else {
      await saveSessionMeta({ activeChannel: channel });
    }
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/sessions/create") {
    if (turnLock) {
      sendJson(res, 409, { ok: false, error: "当前任务进行中，请稍后再新建会话。" });
      return;
    }
    const body = await readJsonBody(req);
    const type = body.type === "chat" ? "chat" : "rp";

    if (type === "chat") {
      const title = String(body.title || "").trim().slice(0, 40) || `💬 新对话 ${cachedChats.length}`;
      const newThread = {
        id: `chat:${Date.now()}`,
        title,
        conversationId: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      cachedChats.push(newThread);
      await saveChatsMeta();
      await saveSessionMeta({ activeChannel: newThread.id });
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, session: newThread, message: `已新建对话「${title}」`, ...state });
      return;
    }

    // Create new RP campaign (supports narrative / coc7 / dnd5e + optional module & auto PC)
    const current = getActiveCampaign();
    if (current) {
      await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(current.id));
    }

    const modules = await readModules(PATHS.modulesDir);
    const moduleId = typeof body.moduleId === "string" && body.moduleId.trim() ? body.moduleId.trim() : null;
    const activeModule = moduleId ? modules.find((m) => m.id === moduleId) || null : null;
    const rulesystem = activeModule?.system || (["coc7", "dnd5e", "narrative"].includes(body.rulesystem) ? body.rulesystem : "narrative");

    let selectedCharacters = Array.isArray(body.selectedCharacters) ? [...body.selectedCharacters] : [];
    const selectedWorldbooks = Array.isArray(body.selectedWorldbooks) ? body.selectedWorldbooks : [];
    let openingPrompt = String(body.openingPrompt || "").trim() || activeModule?.openingPrompt || "";
    const autoGenerateOpening = Boolean(body.autoGenerateOpening);
    const autoCreatePc = Boolean(body.autoCreatePc);

    if (selectedWorldbooks.length > 0) {
      for (const wbId of selectedWorldbooks) {
        await enableWorldbookById(wbId);
      }
    }

    let [pcs, npcs, world] = await Promise.all([
      readCharactersFromDir(PATHS.pcsDir, "pc"),
      readCharactersFromDir(PATHS.npcsDir, "npc"),
      readWorldBooks(PATHS.worldDir),
    ]);

    let activePcKey = typeof body.activePcKey === "string" && body.activePcKey.trim() ? body.activePcKey.trim() : null;
    const hasMatchingPc = selectedCharacters.some((k) => {
      const found = pcs.find((p) => p.key === k);
      return found && (found.frontmatter?.system || "narrative") === rulesystem;
    });

    if (autoCreatePc && rulesystem !== "narrative" && !hasMatchingPc) {
      const generated =
        rulesystem === "dnd5e"
          ? generateDndCharacter({
              name: body.pcName,
              classKey: body.pcClass || activeModule?.recommendedClass || "rogue",
              race: body.pcRace || "人类",
              useStandardArray: true,
            })
          : generateCocCharacter({
              name: body.pcName,
              occupationKey: body.pcOccupation || activeModule?.recommendedOccupation || "detective",
              age: body.pcAge ?? 26,
            });
      const slug = sanitizeSlug(`${rulesystem}-${generated.name}-${Date.now().toString(36).slice(-4)}`, `${rulesystem}-pc`);
      const md = rulesystem === "dnd5e" ? serializeDndCharacterMd(generated) : serializeCocCharacterMd(generated);
      await fsp.mkdir(PATHS.pcsDir, { recursive: true });
      await fsp.writeFile(path.join(PATHS.pcsDir, `${slug}.md`), md, "utf8");
      const newKey = `pcs/${slug}`;
      selectedCharacters = [newKey, ...selectedCharacters];
      activePcKey = newKey;
      pcs = await readCharactersFromDir(PATHS.pcsDir, "pc");
    }

    const allChars = [...pcs, ...npcs];
    const pickedChars = selectedCharacters.length > 0
      ? allChars.filter((c) => selectedCharacters.includes(c.key))
      : activeModule
        ? pcs.filter((c) => (c.frontmatter?.system || "narrative") === rulesystem).slice(0, 1)
        : allChars;
    const pickedWorlds = selectedWorldbooks.length > 0
      ? world.filter((w) => selectedWorldbooks.includes(w.id))
      : activeModule
        ? []
        : world.filter((w) => w.enabled);

    const autoTitle = activeModule?.title
      || pickedWorlds.find((w) => !["lore", "locations", "factions"].includes(w.id))?.title
      || `新冒险 ${cachedCampaigns.length + 1}`;
    const title = String(body.title || "").trim().slice(0, 40) || autoTitle;

    if (!activePcKey) {
      const firstPc = pickedChars.find((c) => c.roleType === "pc");
      activePcKey = firstPc?.key || null;
    }

    if (!openingPrompt && !activeModule && selectedCharacters.length) {
      const guests = pickedChars.filter(c => c.roleType === "npc");
      const greetings = guests.length === 1 && guests[0].frontmatter?.greetings;
      if (Array.isArray(greetings)) openingPrompt = String(greetings[0] || "").trim();
    }

    await initNewCampaignFiles(ROOT_DIR, {
      title,
      characters: pickedChars,
      worldbooks: pickedWorlds,
      openingPrompt,
      rulesystem,
      module: activeModule,
    });

    const newCamp = {
      id: `rp:${Date.now().toString(36)}`,
      title,
      rulesystem,
      moduleId: activeModule?.id || null,
      activePcKey,
      conversationId: null,
      selectedCharacters,
      selectedWorldbooks,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    cachedCampaigns.push(newCamp);
    const newCampDir = getCampaignDir(newCamp.id);
    await snapshotLiveCampaignToDir(ROOT_DIR, newCampDir);
    await createTurnCheckpoint(ROOT_DIR, newCampDir, 0);
    await saveCampaignsMeta();
    await saveSessionMeta({ activeCampaignId: newCamp.id, activeChannel: newCamp.id });

    const canOpen = autoGenerateOpening && await Promise.resolve().then(() => engine.ready()).catch(() => false);
    if (canOpen) {
      const prevDmRaw = await safeReadFile(PATHS.dmOutput, "");
      const icOpening = activeModule
        ? `我已准备好开始模组「${activeModule.title}」。请作为本局主持人（${rulesystem === "coc7" ? "Keeper" : "DM"}），承接序幕场景展开更具画面感的开场导入，描述周围细节与在场线索，并等待我的调查与行动。`
        : (openingPrompt || `请根据已挂载的角色卡与世界书，为「${title}」写出充满沉浸感的第 1 幕正式开场剧情，介绍当前环境与出场人物，并把选择权交给我。`);
      await fsp.writeFile(PATHS.playerInput, buildPlayerInputMarkdown(1, icOpening, "", "ic"), "utf8");
      await startRpBackgroundJob({
        camp: newCamp,
        nextTurn: 1,
        icText: icOpening,
        oocText: "",
        prevDmRaw,
      });
    }

    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, session: newCamp, openingSkipped: autoGenerateOpening && !canOpen, message: `已创建新档「${title}」`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/sessions/fork") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前推演进行中，请稍后再创建分叉存档。" });
      return;
    }
    const body = await readJsonBody(req);
    const sourceCamp = body.sourceCampaignId === undefined ? getActiveCampaign() :
      cachedCampaigns.find(c => c.id === body.sourceCampaignId);
    if (body.targetTurn !== undefined && (!Number.isSafeInteger(body.targetTurn) || body.targetTurn < 0)) {
      return sendJson(res, 400, { ok: false, error: "请选择非负整数回合" });
    }
    if (busy(sourceCamp?.id)) return sendJson(res, 409, { ok: false, error: "该故事正在生成。" });
    if (!sourceCamp) {
      sendJson(res, 404, { ok: false, error: "未找到要分叉的原存档" });
      return;
    }

    const activeNow = getActiveCampaign();
    if (activeNow) {
      await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(activeNow.id));
    }

    const targetTurn = body.targetTurn ?? 0;
    const newTitle = String(body.title || "").trim().slice(0, 40) || `${sourceCamp.title} · T${targetTurn}分叉`;
    const newCamp = {
      id: `rp:${Date.now().toString(36)}`,
      title: newTitle,
      rulesystem: sourceCamp.rulesystem || "narrative",
      moduleId: sourceCamp.moduleId || null,
      activePcKey: sourceCamp.activePcKey || null,
      conversationId: null,
      forkedFrom: { campaignId: sourceCamp.id, turn: targetTurn },
      selectedCharacters: Array.isArray(sourceCamp.selectedCharacters) ? [...sourceCamp.selectedCharacters] : [],
      selectedWorldbooks: Array.isArray(sourceCamp.selectedWorldbooks) ? [...sourceCamp.selectedWorldbooks] : [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const previousSession = cachedSession;
    const destination = getCampaignDir(newCamp.id);
    // Reserve a fresh directory before any writes. Never clean up an existing save.
    await fsp.mkdir(destination);
    let state;
    let published = false;
    try {
      const result = await branchCampaignFromTurn(ROOT_DIR, getCampaignDir(sourceCamp.id), {
        targetTurn, newCampaignDir: destination, newTitle,
      });
      if (!result.ok) {
        await fsp.rmdir(destination);
        return sendJson(res, 404, result);
      }
      cachedCampaigns.push(newCamp);
      await saveCampaignsMeta();
      published = true;
      await saveSessionMeta({ activeCampaignId: newCamp.id, activeChannel: newCamp.id });
      state = await collectWorkspaceState(req);
    } catch {
      cachedCampaigns = cachedCampaigns.filter(c => c !== newCamp);
      const sessionChanged = cachedSession !== previousSession;
      cachedSession = previousSession;
      const restore = [];
      if (activeNow) restore.push(restoreCampaignFromDirToLive(ROOT_DIR, getCampaignDir(activeNow.id)));
      if (published) restore.push(saveCampaignsMeta());
      if (sessionChanged) restore.push(saveSessionMeta({}));
      const results = await Promise.allSettled(restore);
      const failed = results.some(r => r.status === "rejected");
      if (!failed) await fsp.rm(destination, { recursive: true, force: true });
      return sendJson(res, 500, { ok: false, error: failed
        ? "分叉写入失败，恢复未完成。请暂停操作，备份 sessions/campaigns 并检查磁盘与权限。"
        : "分叉写入失败，已恢复原存档。请检查磁盘空间与写入权限后重试。" });
    }
    sendJson(res, 200, {
      ok: true,
      session: newCamp,
      message: `🌿 已从第 ${targetTurn} 轮开出分叉新档「${newTitle}」`,
      ...state,
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/sessions/rename") {
    const body = await readJsonBody(req);
    const id = String(body.id || "");
    const title = String(body.title || "").trim().slice(0, 40);
    if (!id || !title) {
      sendJson(res, 400, { ok: false, error: "会话 ID 和名称不能为空" });
      return;
    }
    const camp = cachedCampaigns.find((c) => c.id === id);
    if (camp) {
      camp.title = title;
      camp.updatedAt = Date.now();
      await saveCampaignsMeta();
    } else {
      const chat = cachedChats.find((c) => c.id === id);
      if (!chat) {
        sendJson(res, 404, { ok: false, error: "未找到该会话" });
        return;
      }
      chat.title = title;
      chat.updatedAt = Date.now();
      await saveChatsMeta();
    }
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: `已重命名为「${title}」`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/sessions/bindings") {
    const body = await readJsonBody(req);
    const camp = cachedCampaigns.find((c) => c.id === body.id) || getActiveCampaign();
    if (!camp) {
      sendJson(res, 404, { ok: false, error: "未找到跑团会话" });
      return;
    }
    if (Array.isArray(body.selectedCharacters)) camp.selectedCharacters = body.selectedCharacters;
    if (Array.isArray(body.selectedWorldbooks)) camp.selectedWorldbooks = body.selectedWorldbooks;
    if (body.activePcKey !== undefined) camp.activePcKey = body.activePcKey || null;
    camp.updatedAt = Date.now();
    await saveCampaignsMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已更新当前会话挂载的角色与世界书", ...state });
    return;
  }

  if (req.method === "POST" && (pathname === "/api/sessions/delete" || pathname === "/api/chats/delete")) {
    if (turnLock) {
      sendJson(res, 409, { ok: false, error: "当前任务进行中，请稍后再删除。" });
      return;
    }
    const body = await readJsonBody(req);
    const id = String(body.id || body.threadId || "");
    if (busy(id)) return sendJson(res, 409, { ok: false, error: "请等该故事生成结束再删除。" });
    if (id.startsWith("rp:")) {
      if (cachedCampaigns.length <= 1) {
        sendJson(res, 400, { ok: false, error: "至少需要保留一个跑团会话" });
        return;
      }
      stories.delete(id);
      const wasActive = cachedSession.activeCampaignId === id;
      cachedCampaigns = cachedCampaigns.filter((c) => c.id !== id);
      await saveCampaignsMeta();
      await fsp.rm(getCampaignDir(id), { recursive: true, force: true });
      if (wasActive) {
        const nextCamp = cachedCampaigns[0];
        const nextDir = getCampaignDir(nextCamp.id);
        if (fs.existsSync(nextDir)) {
          await restoreCampaignFromDirToLive(ROOT_DIR, nextDir);
        }
        await saveSessionMeta({ activeCampaignId: nextCamp.id, activeChannel: nextCamp.id });
      }
    } else if (id === "chat:default") {
      const def = cachedChats.find((c) => c.id === "chat:default");
      if (def) {
        def.messages = [];
        def.conversationId = null;
        def.updatedAt = Date.now();
      }
      await saveChatsMeta();
    } else {
      cachedChats = cachedChats.filter((c) => c.id !== id);
      await saveChatsMeta();
      if (cachedSession.activeChannel === id) {
        await saveSessionMeta({ activeChannel: cachedSession.activeCampaignId || "rp:default" });
      }
    }
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已删除或清理该会话", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/chats/new") {
    const body = await readJsonBody(req);
    const title = String(body.title || "").trim().slice(0, 40) || `💬 新对话 ${cachedChats.length}`;
    const newThread = {
      id: `chat:${Date.now()}`,
      title,
      conversationId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    cachedChats.push(newThread);
    await saveChatsMeta();
    await saveSessionMeta({ activeChannel: newThread.id });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, thread: newThread, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/characters/save") {
    const body = await readJsonBody(req);
    const roleType = body.roleType === "pc" ? "pc" : "npc";
    const dirPath = roleType === "pc" ? PATHS.pcsDir : PATHS.npcsDir;
    await fsp.mkdir(dirPath, { recursive: true });

    const id = sanitizeSlug(body.id || body.name, roleType);
    const filePath = path.join(dirPath, `${id}.md`);
    const content = typeof body.rawOverride === "string" && body.rawOverride.trim()
      ? body.rawOverride.trim() + "\n"
      : formatCharacterMarkdown({
          roleType,
          name: body.name,
          occupation: body.occupation,
          status: body.status,
          affinity: body.affinity,
          energy: body.energy,
          location: body.location,
          appearance: body.appearance,
          personality: body.personality,
          speech: body.speech,
          secrets: body.secrets,
        });

    await writeAtomicFile(filePath, content);

    const charKey = `${roleType === "pc" ? "pcs" : "npcs"}/${id}`;
    const camp = getActiveCampaign();
    if (body.attachToActive && camp) {
      if (!Array.isArray(camp.selectedCharacters)) camp.selectedCharacters = [];
      if (!camp.selectedCharacters.includes(charKey)) {
        camp.selectedCharacters.push(charKey);
        await saveCampaignsMeta();
      }
    }

    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, id, key: charKey, message: `已保存角色卡 ${id}.md`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/characters/delete") {
    const body = await readJsonBody(req);
    const roleType = body.roleType === "pc" ? "pc" : "npc";
    const id = sanitizeSlug(body.id, "");
    const dirPath = roleType === "pc" ? PATHS.pcsDir : PATHS.npcsDir;
    const target = path.resolve(dirPath, `${id}.md`);
    if (!target.startsWith(dirPath + path.sep)) {
      sendJson(res, 403, { ok: false, error: "非法路径" });
      return;
    }
    await fsp.rm(target, { force: true });
    const charKey = `${roleType === "pc" ? "pcs" : "npcs"}/${id}`;
    for (const camp of cachedCampaigns) {
      if (Array.isArray(camp.selectedCharacters)) {
        camp.selectedCharacters = camp.selectedCharacters.filter((k) => k !== charKey);
      }
    }
    await saveCampaignsMeta();
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: `已删除角色卡 ${id}.md`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/world/save") {
    const body = await readJsonBody(req);
    await fsp.mkdir(PATHS.worldDir, { recursive: true });
    const id = sanitizeSlug(body.id || body.title, "world");
    const filePath = path.join(PATHS.worldDir, `${id}.md`);
    const content = typeof body.rawOverride === "string" && body.rawOverride.trim()
      ? body.rawOverride.trim() + "\n"
      : formatWorldbookMarkdown({
          title: body.title || id,
          enabled: body.enabled !== false,
          triggerMode: body.triggerMode === "keyword" ? "keyword" : "constant",
          keywords: body.keywords || [],
          body: body.body || "",
        });
    await writeAtomicFile(filePath, content);
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, id, message: `已保存世界书 world/${id}.md`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/world/toggle") {
    const body = await readJsonBody(req);
    const id = sanitizeSlug(body.id, "");
    const filePath = path.resolve(PATHS.worldDir, `${id}.md`);
    if (!filePath.startsWith(PATHS.worldDir + path.sep) || !fs.existsSync(filePath)) {
      sendJson(res, 404, { ok: false, error: "未找到世界书文件" });
      return;
    }
    const raw = await safeReadFile(filePath, "");
    const parsed = parseMarkdownWithFrontmatter(raw);
    const titleMatch = /^#\s+(.+)$/m.exec(parsed.body);
    const title = parsed.frontmatter.title || (titleMatch ? titleMatch[1].replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, "").trim() : id);
    const nextMd = formatWorldbookMarkdown({
      title,
      enabled: Boolean(body.enabled),
      triggerMode: parsed.frontmatter.trigger_mode === "keyword" ? "keyword" : "constant",
      keywords: parsed.frontmatter.keywords || [],
      body: parsed.body.replace(/^#\s+[^\n]+\n*/m, ""),
    });
    await writeAtomicFile(filePath, nextMd);
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: body.enabled ? `已启用「${title}」` : `已停用「${title}」`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/archive") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有任务正在执行中，请稍后再归档。" });
      return;
    }
    const rawSession = await safeReadFile(PATHS.activeSession, "");
    const split = splitSessionForArchive(rawSession);
    if (!split.canArchive) {
      sendJson(res, 400, {
        ok: false,
        error: `当前仅有 ${split.totalTurns} 轮已记录剧情（至少需要 2 轮才需要归档压缩）。`,
      });
      return;
    }
    if (!(await engine.ready())) {
      sendJson(res, 503, { ok: false, error: "生成引擎未就绪，请确认已登录。" });
      return;
    }

    const camp = getActiveCampaign();
    const jobId = `arch_${Date.now().toString(36)}`;
    turnLock = true;
    turnStartedAt = Date.now();
    turnPurpose = "archive";
    pendingText = "";
    liveStreamText = "";
    activeJobId = jobId;
    lastError = null;
    lastFailedJob = null;

    const initialState = await collectWorkspaceState(req);
    sendJson(res, 200, {
      ok: true,
      accepted: true,
      jobId,
      message: `正在归档压缩前 ${split.archivedCount} 轮剧情（保留最近 ${split.keptCount} 轮）…`,
      ...initialState,
    });

    (async () => {
      try {
        const [existingSummary, currentState] = await Promise.all([
          safeReadFile(PATHS.summary, ""),
          safeReadFile(PATHS.currentState, ""),
        ]);
        const prompt = buildArchivePrompt({
          existingSummary,
          archivedText: split.archivedText,
          currentState,
        });
        const generation = await engine.generate({
          cwd: ROOT_DIR,
          prompt,
          conversationId: null,
          modelId: currentModel(),
          plainText: true,
          timeoutMs: TURN_TIMEOUT_MS,
          onClearConv: async () => {},
          onDelta: (txt) => {
            liveStreamText = cleanLiveDelta(txt);
          },
        });

        await applyArchiveResult(ROOT_DIR, {
          campaignId: camp?.id || "rp:default",
          header: split.header,
          archivedText: split.archivedText,
          keptText: split.keptText,
          newSummaryBody: generation.responseText,
        });

        if (camp) {
          camp.conversationId = null;
          camp.updatedAt = Date.now();
          await saveCampaignsMeta();
          await snapshotLiveCampaignToDir(ROOT_DIR, getCampaignDir(camp.id));
        }
      } catch (err) {
        lastError = `归档失败：${err.message}`;
      } finally {
        turnLock = false;
        turnStartedAt = null;
        turnPurpose = null;
        pendingText = "";
        liveStreamText = "";
        activeJobId = null;
      }
    })();
    return;
  }

  if (req.method === "POST" && pathname === "/api/world/delete") {
    const body = await readJsonBody(req);
    const id = sanitizeSlug(body.id, "");
    const filePath = path.resolve(PATHS.worldDir, `${id}.md`);
    if (!filePath.startsWith(PATHS.worldDir + path.sep)) {
      sendJson(res, 403, { ok: false, error: "非法路径" });
      return;
    }
    await fsp.rm(filePath, { force: true });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: `已删除世界书 world/${id}.md`, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/reset-chat") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前任务正在进行中，请稍后再重置。" });
      return;
    }
    const body = await readJsonBody(req);
    const target = typeof body.target === "string" ? body.target : cachedSession.activeChannel;
    if (target.startsWith("chat:")) {
      const thread = cachedChats.find((c) => c.id === target);
      if (thread) {
        thread.conversationId = null;
        thread.messages = [];
        thread.updatedAt = Date.now();
        await saveChatsMeta();
      }
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, message: "已清空该直接对话记录。", ...state });
      return;
    }
    const camp = cachedCampaigns.find((c) => c.id === target) || getActiveCampaign();
    if (camp && busy(camp.id)) return sendJson(res, 409, { ok: false, error: "该故事正在生成。" });
    if (camp) {
      camp.conversationId = null;
      await saveCampaignsMeta();
    }
    await saveSessionMeta({ conversationId: null });
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, message: "已重置跑团上下文，下一轮将从档案无缝续接。", ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/error/clear") {
    const body = await readJsonBody(req);
    const story = stories.get(cachedSession.activeChannel);
    if (story && !story.activeJobId) { story.lastFailedJob = null; story.lastError = null; }
    if (body.popUserMsg && lastFailedJob?.purpose === "chat") {
      const thread = cachedChats.find((c) => c.id === lastFailedJob.channelId);
      if (thread && thread.messages.length > 0) {
        const lastMsg = thread.messages[thread.messages.length - 1];
        if (lastMsg.role === "user" && lastMsg.text === lastFailedJob.text) {
          thread.messages.pop();
          await saveChatsMeta();
        }
      }
    }
    lastError = null;
    lastFailedJob = null;
    const state = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, ...state });
    return;
  }

  if (req.method === "POST" && pathname === "/api/retry") {
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有任务正在执行中。" });
      return;
    }
    const retryBody = await readJsonBody(req);
    const retryChannel = cachedSession.activeChannel;
    const failed = stories.get(retryChannel)?.lastFailedJob || lastFailedJob;
    if (failed && (failed.channelId !== retryChannel || (failed.id && failed.id !== retryBody.jobId))) {
      return sendJson(res, 409, { ok: false, error: "故事或任务已变化，请刷新。" });
    }
    if (!failed) {
      sendJson(res, 400, { ok: false, error: "当前没有需要重发的失败消息。" });
      return;
    }
    if (!(await engine.ready())) {
      sendJson(res, 503, { ok: false, error: "生成引擎未就绪，请先确认登录。" });
      return;
    }


    if (failed.purpose === "chat") {
      const thread = cachedChats.find((c) => c.id === failed.channelId) || cachedChats[0];
      const [pcs, npcs, world] = await Promise.all([
        readCharactersFromDir(PATHS.pcsDir, "pc"),
        readCharactersFromDir(PATHS.npcsDir, "npc"),
        readWorldBooks(PATHS.worldDir),
      ]);
      const filesHint = [pcs.map((p) => p.filename).join("、"), npcs.map((n) => n.filename).join("、"), world.map((w) => w.filename).join("、")].filter(Boolean).join(" | ");
      const lastMsg = thread.messages[thread.messages.length - 1];
      if (!lastMsg || lastMsg.role !== "user" || lastMsg.text !== failed.text) {
        thread.messages.push({ role: "user", text: failed.text, timestamp: Date.now() });
        await saveChatsMeta();
      }
      const jobId = startChatBackgroundJob({ thread, text: failed.text, pcs, npcs, world, filesHint });
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, jobId, ...state });
      return;
    }

    try {
      const targetCamp = cachedCampaigns.find((c) => c.id === failed.channelId) || getActiveCampaign();
      if (targetCamp && targetCamp.id !== getActiveCampaign()?.id) {
        await switchActiveRpCampaign(targetCamp.id);
      }
      const prevDmRaw = await safeReadFile(PATHS.dmOutput, "");
      const prevStateRaw = await safeReadFile(PATHS.currentState, "");
      const nextTurn = Math.max(
        Number(parseMarkdownWithFrontmatter(prevDmRaw).frontmatter.turn || 0),
        Number(parseMarkdownWithFrontmatter(prevStateRaw).frontmatter.turn || 0),
        0
      ) + 1;
      const jobId = await startRpBackgroundJob({
        camp: targetCamp,
        nextTurn,
        icText: failed.icText,
        oocText: failed.oocText,
        prevDmRaw,
      });
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, jobId, ...state });
    } catch (err) {
      turnLock = false;
      throw err;
    }
    return;
  }

  if (req.method === "POST" && pathname === "/api/chat") {
    const body = await readJsonBody(req);
    const threadId = typeof body.threadId === "string" ? body.threadId : "chat:default";
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const clientMsgId = typeof body.clientMsgId === "string" ? body.clientMsgId.trim() : "";

    if (clientMsgId && processedClientIds.has(clientMsgId)) {
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, duplicate: true, ...state });
      return;
    }
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "当前有回复正在生成中，请稍等片刻。" });
      return;
    }
    if (!text) {
      sendJson(res, 400, { ok: false, error: "请输入你想说的内容。" });
      return;
    }
    if (!(await engine.ready())) {
      sendJson(res, 503, {
        ok: false,
        error: `未检测到可用的 ${engine.label}（${engine.status(isLoopbackRequest(req)).probeError || "请在电脑端确认安装和登录状态"}）。`,
      });
      return;
    }

    const thread = cachedChats.find((c) => c.id === threadId) || cachedChats[0];

    if (thread.messages.length === 0 && thread.id !== "chat:default" && thread.title.startsWith("💬 新对话")) {
      thread.title = `💬 ${text.slice(0, 14)}${text.length > 14 ? "…" : ""}`;
    }
    thread.messages.push({ role: "user", text, timestamp: Date.now() });
    thread.updatedAt = Date.now();
    await saveChatsMeta();
    await saveSessionMeta({ activeChannel: thread.id });

    const [pcs, npcs, world] = await Promise.all([
      readCharactersFromDir(PATHS.pcsDir, "pc"),
      readCharactersFromDir(PATHS.npcsDir, "npc"),
      readWorldBooks(PATHS.worldDir),
    ]);
    const filesHint = [
      pcs.map((p) => p.filename).join("、"),
      npcs.map((n) => n.filename).join("、"),
      world.map((w) => w.filename).join("、"),
    ]
      .filter(Boolean)
      .join(" | ");

    const jobId = startChatBackgroundJob({ thread, text, pcs, npcs, world, filesHint });
    rememberClientMsgId(clientMsgId);
    const initialState = await collectWorkspaceState(req);
    sendJson(res, 200, { ok: true, accepted: true, jobId, ...initialState });
    return;
  }

  if (req.method === "POST" && pathname === "/api/turn") {
    const body = await readJsonBody(req);
    const icText = typeof body.icText === "string" ? body.icText.trim() : "";
    const oocText = typeof body.oocText === "string" ? body.oocText.trim() : "";
    const clientMsgId = typeof body.clientMsgId === "string" ? body.clientMsgId.trim() : "";

    if (clientMsgId && processedClientIds.has(clientMsgId)) {
      const state = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, duplicate: true, ...state });
      return;
    }
    if (turnLock || activeBusy()) {
      sendJson(res, 409, { ok: false, error: "DM 正在推演上一轮剧情，请稍等片刻。" });
      return;
    }
    if (!icText && !oocText) {
      sendJson(res, 400, { ok: false, error: "请输入你的行动台词或 OOC 指令。" });
      return;
    }
    if (!(await engine.ready())) {
      sendJson(res, 503, {
        ok: false,
        error: `未检测到可用的 ${engine.label}（${engine.status(isLoopbackRequest(req)).probeError || "请在电脑端确认安装和登录状态"}）。`,
      });
      return;
    }

    const camp = getActiveCampaign();
    if (body.campaignId && body.campaignId !== camp?.id) {
      return sendJson(res, 409, { ok: false, error: "其他设备已切换故事。请确认当前故事后再发送。" });
    }
    try {

      const prevDmRaw = await safeReadFile(PATHS.dmOutput, "");
      const prevStateRaw = await safeReadFile(PATHS.currentState, "");
      const prevDmTurn = Number(parseMarkdownWithFrontmatter(prevDmRaw).frontmatter.turn || 0);
      const prevStateTurn = Number(parseMarkdownWithFrontmatter(prevStateRaw).frontmatter.turn || 0);
      const nextTurn = Math.max(prevDmTurn, prevStateTurn, 0) + 1;

      if (camp) {
        await createTurnCheckpoint(ROOT_DIR, getCampaignDir(camp.id), nextTurn - 1);
      }

      const mode = oocText && !icText ? "ooc" : "ic";
      const inputMd = buildPlayerInputMarkdown(nextTurn, icText, oocText, mode);
      await writeAtomicFile(PATHS.playerInput, inputMd);

      if (cachedSession.activeChannel !== camp.id) await saveSessionMeta({ activeChannel: camp.id });
      const jobId = await startRpBackgroundJob({ camp, nextTurn, icText, oocText, prevDmRaw });
      rememberClientMsgId(clientMsgId);
      const initialState = await collectWorkspaceState(req);
      sendJson(res, 200, { ok: true, accepted: true, jobId, turn: nextTurn, ...initialState });
    } catch (err) {
      turnLock = false;
      throw err;
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: "API 路由不存在" });
}

async function handleStaticRequest(req, res, pathname) {
  let baseDir = PUBLIC_DIR;
  let target = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (pathname.startsWith("/assets/")) {
    baseDir = PATHS.assetsDir;
    target = pathname.slice("/assets/".length);
  }
  const resolved = path.resolve(baseDir, target);

  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  try {
    const stat = await fsp.stat(resolved);
    if (!stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const content = await fsp.readFile(resolved);
    const headers = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    };
    if ([".html", ".css", ".js", ".json", ".svg"].includes(ext)) {
      sendCompressedBuffer(req, res, 200, headers, content);
    } else {
      res.writeHead(200, { ...headers, "Content-Length": content.length });
      res.end(content);
    }
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  }
}

const recentLanLogs = [];
function recordLanRequest(req, pathname, status, ms) {
  if (isLoopbackRequest(req)) return;
  recentLanLogs.unshift({
    at: new Date().toISOString(),
    ip: req.socket?.remoteAddress || "",
    method: req.method,
    path: pathname,
    status,
    ms,
  });
  if (recentLanLogs.length > 40) recentLanLogs.length = 40;
}

// Only loopback clients subscribe. The stream carries no auth secrets.
const deviceListeners = new Set();
function publishDevices() {
  if (!deviceListeners.size) return;
  const event = "data: " + JSON.stringify(deviceManager.getSnapshot()) + "\n\n";
  for (const client of deviceListeners) {
    if (!client.destroyed && !client.writableNeedDrain) client.write(event);
  }
}

function notifyTerminalPending(pending) {
  if (!pending || pending.notified) return;
  pending.notified = true;
  desktop?.send("pair");
  publishDevices();
  if (process.stdout.isTTY) process.stdout.write("\x07");
  const n = pending.number;
  console.log("\n🔐 申请 #" + n + " · " + pending.name + " (" + pending.ip + ") · 配对码 " + pending.pairCode);
  console.log("核对手机配对码后按回车确认：o " + n + " 仅本次 | y " + n + " 记住浏览器 | n " + n + " 拒绝");
}

// Serialize only admission, never the background generation or status polling.
// These routes share the live Markdown workspace and campaign metadata.
const campaignWrites = new Set([
  "/api/error/clear", "/api/chat", "/api/turn", "/api/turn/rollback", "/api/turn/rewrite", "/api/channel",
  "/api/sessions/create", "/api/sessions/fork", "/api/sessions/delete", "/api/chats/delete",
  "/api/sessions/rename", "/api/sessions/bindings", "/api/greeting", "/api/archive", "/api/retry",
  "/api/model", "/api/mode", "/api/reset-chat", "/api/trpg/rest", "/api/trpg/adjust",
  "/api/import", "/api/chats/new", "/api/trpg/generate-char", "/api/trpg/san-check",
  "/api/characters/save", "/api/characters/delete",
]);
let admission = Promise.resolve();
function serialize(action) {
  const next = admission.then(action);
  admission = next.catch(() => {});
  return next;
}

function createAppServer() {
  const server = http.createServer(async (req, res) => {
    const reqStart = Date.now();
    let reqPath = "/";
    res.on("finish", () => {
      recordLanRequest(req, reqPath, res.statusCode, Date.now() - reqStart);
    });
    try {
      if (!trustedRequest(req)) return sendJson(res, 403, { ok: false, error: "请从酒馆本机或局域网地址访问" });
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = decodeURIComponent(url.pathname);
      reqPath = pathname;

      // LAN / Hotspot Device Authorization Gate
      const isLocal = isLoopbackRequest(req);
      if (isLocal && req.method === "GET" && pathname === "/api/debug/recent-clients") {
        sendJson(res, 200, { ok: true, logs: recentLanLogs });
        return;
      }
      const isPublicAuthPoll = pathname === "/api/devices/poll";
      if (!isLocal && !isPublicAuthPoll) {
        const authed = deviceManager.findAuthorizedDevice(req);
        if (!authed) {
          if (pathname === "/favicon.ico" || pathname === "/apple-touch-icon.png" || pathname === "/apple-touch-icon-precomposed.png") {
            res.writeHead(204);
            res.end();
            return;
          }
          if (pathname.startsWith("/api/")) {
            sendJson(res, 401, {
              ok: false,
              authRequired: true,
              error: "设备尚未获电脑端授权，请在浏览器打开首页等待电脑批准。",
            });
            return;
          }
          const accept = String(req.headers.accept || "");
          if (pathname !== "/" && !accept.includes("text/html")) {
            res.writeHead(401, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Authorization Required");
            return;
          }
          const pending = deviceManager.getOrCreatePendingForRequest(req);
          if (pending.status === "approved" && pending.issuedRawToken) {
            const maxAge = pending.permanent ? "; Max-Age=31536000" : "";
            res.writeHead(302, {
              Location: "/",
              "Cache-Control": "no-store",
              "Set-Cookie": `lrp_dev=${encodeURIComponent(pending.issuedRawToken)}; HttpOnly; SameSite=Lax; Path=/${maxAge}`,
            });
            res.end();
            return;
          }
          notifyTerminalPending(pending);
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Set-Cookie": `lrp_pending=${pending.id}.${pending.secret}; HttpOnly; SameSite=Lax; Path=/`,
          });
          res.end(deviceManager.renderWaitingHtml(pending));
          return;
        }
      }

      if (pathname.startsWith("/api/")) {
        if ((req.method === "POST" && campaignWrites.has(pathname)) || pathname === "/api/state") {
          await serialize(() => handleApiRequest(req, res, pathname, url));
        } else {
          await handleApiRequest(req, res, pathname, url);
        }
      } else {
        await handleStaticRequest(req, res, pathname);
      }
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: err.message || "服务器内部错误" });
      }
    }
  });
  // Longer keep-alive avoids connection resets across mobile/tablet hotspot concurrent sockets
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 120000;
  return server;
}

function printStartupBanner(selectedIndex = 0) {
  const urls = getNetworkUrls(PORT);
  const preferred = pickAddress(urls, selectedIndex);
  const idx = urls.indexOf(preferred);
  console.log("");
  console.log("======================================================");
  console.log(`  🌌 引力酒馆 · GravityTavern v${APP_VERSION} 服务已启动`);
  console.log("======================================================");
  console.log(`  本机桌面 : http://localhost:${PORT}`);
  if (urls.length > 0) {
    console.log("  手机访问 (连上电脑热点或同一 Wi-Fi 后扫码/打开)：");
    urls.forEach((item, i) => {
      const tag = item.isHotspot ? "  <-- [推荐：Windows 热点 IP]" : `  (${item.iface})`;
      const mark = item === preferred ? "*" : " ";
      console.log(`   [${i + 1}]${mark} ${item.url}${tag}`);
    });
    if (preferred) {
      try {
        console.log(`\n  当前二维码地址 [${idx + 1}]: ${preferred.url}`);
        console.log(renderQrTerminal(preferred.url));
      } catch {
        // ignore QR print error
      }
    }
    if (urls.length > 1) {
      console.log(`  💡 若未开热点改用 Wi-Fi，可输入编号 (1~${urls.length}) 回车切换二维码`);
    }
  } else {
    console.log("  本机可直接使用。手机接入可连接同一局域网或电脑热点，输入 qr 回车刷新。");
  }
  console.log("------------------------------------------------------");
  if (engine.available) {
    console.log(`  ${engine.label}  : 已检测到 · 模型来源 ` + engine.modelSource);
  } else {
    console.log(`  ${engine.label}  : ⚠️ 未就绪 (${engine.status(true).probeError || "未找到"})`);
  }
  console.log("======================================================");
  console.log("  数字切换地址 | qr 刷新 | y 记住浏览器 | o 仅本次 | n 拒绝 | Ctrl+C 退出");
  console.log("");
}

function attachTerminalCommandLoop(server) {
  if (!process.stdin?.isTTY) return null;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "" });
  rl.on("line", async (line) => {
    const cmd = String(line || "").trim().toLowerCase();
    if (!cmd) return;
    if (/^\d+$/.test(cmd)) {
      printStartupBanner(Number.parseInt(cmd, 10));
      return;
    }
    if (cmd === "qr") return printStartupBanner();
    try { console.log(await decideRequest(deviceManager, cmd)); publishDevices(); }
    catch (_err) { console.log("授权保存失败，请检查本机写入权限后重试。"); }
  });
  server.on("close", () => rl.close());
  return rl;
}

export {
  createAppServer,
  collectWorkspaceState,
  runDiceCommand,
  parseMarkdownWithFrontmatter,
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    printStartupBanner();
    attachTerminalCommandLoop(server);
    if (process.platform === "win32" && process.argv.includes("--desktop")) {
      Promise.all([import("./desktop.mjs"), import("../scripts/browser.mjs")]).then(([tray, browser]) => {
        desktop = tray.startDesktop({
          root: ROOT_DIR, language: manifest.defaultLanguage,
          ownConsole: process.env.GT_CONSOLE_LAUNCH === "1",
          open: () => browser.openTavernWindow("http://127.0.0.1:" + PORT),
          busy: () => turnLock || anyBusy(),
          quit: () => {
            desktop.stop();
            server.close();
            server.closeAllConnections();
            process.stdin.pause();
          }
        });
      }).catch(() => console.warn("GravityTavern tray unavailable"));
    }
  });
}
