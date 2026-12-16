/**
 * Zero-dependency client i18n helper for GravityTavern (zh-CN / en / ja).
 */

export const SUPPORTED_LANGS = [
  { id: "zh-CN", label: "中" },
  { id: "en", label: "EN" },
  { id: "ja", label: "日" },
];

const DICT = {
  "zh-CN": {
    loading: "正在读取剧本与档案…",
    tabSessions: "会话",
    tabChars: "人物",
    tabWorld: "世界书",
    tabPresets: "预设",
    tabArchives: "历史",
    tabBookmarks: "精选",
    tabSystem: "控制台",
    manageSessions: "🗂️ 会话管理",
    jumpTurnBtn: "📍 跳轮",
    diceBtn: "🎲 掷骰",
    oocBtn: "⚙️ OOC",
    presetBtn: "🎛️ 预设",
    charsBtn: "🎭 角色",
    worldBtn: "📖 世界书",
    archiveBtn: "📦 归档",
    refreshBtn: "↻ 同步",
    sendBtn: "发送",
    inputPlaceholderRp: "写下你的行动与台词…",
    inputPlaceholderChat: "直接与助手对话（可建卡 / 写世界书 / 调设定）…",
    oocPlaceholder: "后台 OOC 指令（如：改设定 / 请求检定 / 切换叙事风格）",
    skinStudy: "📖 书房",
    skinVn: "🎭 视觉",
    skinDossier: "🎲 卷宗",
    viewChat: "对话",
    viewLatest: "本轮",
    homeTitle: "🌌 引力酒馆 · GravityTavern",
    homeSub: "Antigravity 专属零依赖本地与手机端叙事跑团终端 · 纯 Markdown 创作主权",
    homeBack: "回到当前",
    authModalTitle: "🔐 窗口授权 · 新设备请求连入酒馆",
    authLater: "稍后处理",
    close: "关闭",
  },
  en: {
    loading: "Loading story & workspace…",
    tabSessions: "Sessions",
    tabChars: "Characters",
    tabWorld: "Lorebook",
    tabPresets: "Presets",
    tabArchives: "History",
    tabBookmarks: "Bookmarks",
    tabSystem: "Console",
    manageSessions: "🗂️ Sessions",
    jumpTurnBtn: "📍 Jump",
    diceBtn: "🎲 Dice",
    oocBtn: "⚙️ OOC",
    presetBtn: "🎛️ Presets",
    charsBtn: "🎭 Cast",
    worldBtn: "📖 Lore",
    archiveBtn: "📦 Archive",
    refreshBtn: "↻ Sync",
    sendBtn: "Send",
    inputPlaceholderRp: "Write your action & dialogue…",
    inputPlaceholderChat: "Chat directly to build cards, lorebooks, or tweak settings…",
    oocPlaceholder: "OOC instruction (e.g. adjust tone, request check, edit setup)",
    skinStudy: "📖 Study",
    skinVn: "🎭 Visual",
    skinDossier: "🎲 Dossier",
    viewChat: "Stream",
    viewLatest: "Latest",
    homeTitle: "🌌 GravityTavern · AgyTavern",
    homeSub: "Zero-dependency local & mobile LAN tavern for Antigravity · Pure Markdown sovereignty",
    homeBack: "Resume",
    authModalTitle: "🔐 Device Authorization Request",
    authLater: "Later",
    close: "Close",
  },
  ja: {
    loading: "ワークスペースを読み込み中…",
    tabSessions: "セッション",
    tabChars: "キャラ",
    tabWorld: "ワールド",
    tabPresets: "プリセット",
    tabArchives: "履歴",
    tabBookmarks: "お気に入り",
    tabSystem: "コンソール",
    manageSessions: "🗂️ セッション",
    jumpTurnBtn: "📍 移動",
    diceBtn: "🎲 ダイス",
    oocBtn: "⚙️ OOC",
    presetBtn: "🎛️ プリセット",
    charsBtn: "🎭 キャラ",
    worldBtn: "📖 設定集",
    archiveBtn: "📦 アーカイブ",
    refreshBtn: "↻ 同期",
    sendBtn: "送信",
    inputPlaceholderRp: "行動やセリフを入力…",
    inputPlaceholderChat: "キャラ作成やワールド設定について直接相談…",
    oocPlaceholder: "OOC指示（設定変更・判定リクエストなど）",
    skinStudy: "📖 書斎",
    skinVn: "🎭 ビジュアル",
    skinDossier: "🎲 調書",
    viewChat: "ログ",
    viewLatest: "最新",
    homeTitle: "🌌 引力酒場 · GravityTavern",
    homeSub: "Antigravity専用 ゼロ依存ローカル＆スマホTRPGターミナル · Markdown主権",
    homeBack: "戻る",
    authModalTitle: "🔐 新規デバイスの接続許可",
    authLater: "後で",
    close: "閉じる",
  },
};

export function detectDefaultLang() {
  const saved = localStorage.getItem("rp_lang");
  if (saved && DICT[saved]) return saved;
  const nav = String(navigator.language || "").toLowerCase();
  if (nav.startsWith("ja")) return "ja";
  if (nav.startsWith("en")) return "en";
  return "zh-CN";
}

export function _oc(v, fn) {
  return v == null ? undefined : fn(v);
}

export function _nn(v, fallbackFn) {
  return v != null ? v : fallbackFn();
}

export function t(key, lang = detectDefaultLang()) {
  const table = DICT[lang] || DICT["zh-CN"];
  if (table[key] !== undefined && table[key] !== null) return table[key];
  const fallback = DICT["zh-CN"][key];
  return fallback !== undefined && fallback !== null ? fallback : key;
}

export function applyStaticI18n(lang) {
  localStorage.setItem("rp_lang", lang);
  document.documentElement.setAttribute("lang", lang);
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.getAttribute("data-i18n");
    if (k) el.textContent = t(k, lang);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const k = el.getAttribute("data-i18n-placeholder");
    if (k) el.setAttribute("placeholder", t(k, lang));
  });
}
