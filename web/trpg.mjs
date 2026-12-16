/**
 * CoC 7e & D&D 5e TRPG mechanics: true-random dice checks, SAN checks,
 * character stat generators, and YAML sheet serializers.
 */

import { randomInt } from "node:crypto";

export function rollNdX(count, sides) {
  const rolls = [];
  for (let i = 0; i < count; i += 1) {
    rolls.push(randomInt(1, sides + 1));
  }
  return rolls;
}

export function evalDiceFormula(expr) {
  const clean = String(expr || "").trim();
  if (/^\d+$/.test(clean)) {
    const val = Number.parseInt(clean, 10);
    return { expr: clean, rolls: [val], modifier: 0, total: val };
  }
  const m = /^(\d*)d(\d+)([+-]\d+)?$/i.exec(clean);
  if (!m) {
    throw new Error(`无效骰子公式: ${clean}`);
  }
  const count = m[1] ? Number.parseInt(m[1], 10) : 1;
  const sides = Number.parseInt(m[2], 10);
  const modifier = m[3] ? Number.parseInt(m[3], 10) : 0;
  if (count < 1 || count > 50 || sides < 2 || sides > 1000) {
    throw new Error(`骰子范围超出限制: ${clean}`);
  }
  const rolls = rollNdX(count, sides);
  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  return { expr: clean, rolls, modifier, total };
}

/* ==================== CoC 7e Mechanics ==================== */

export const COC_DEFAULT_SKILLS = {
  侦查: 25,
  图书馆利用: 20,
  图书馆使用: 20,
  聆听: 20,
  心理学: 10,
  说服: 10,
  话术: 5,
  魅惑: 15,
  恐吓: 15,
  潜行: 20,
  妙手: 10,
  撬锁: 1,
  追踪: 10,
  急救: 30,
  医学: 1,
  精神分析: 1,
  神秘学: 5,
  克苏鲁神话: 0,
  历史: 5,
  考古学: 1,
  攀爬: 20,
  跳跃: 20,
  游泳: 20,
  投掷: 20,
  乔装: 5,
  信用评级: 0,
  格斗_斗殴: 25,
  射击_手枪: 20,
  闪避: 25,
  幸运: 50,
  母语: 60,
  力量: 50,
  体质: 50,
  敏捷: 50,
  意志: 50,
  智力: 60,
  教育: 60,
};

export function rollCocD100Check({ skillName = "检定", target = 50, bonusPenalty = 0 }) {
  const numTarget = Number(target);
  const safeTarget = Number.isFinite(numTarget) ? Math.max(0, Math.min(999, numTarget)) : 50;
  const bp = Math.max(-2, Math.min(2, Number(bonusPenalty) || 0));

  const units = randomInt(0, 10); // 0..9
  const tensCount = 1 + Math.abs(bp);
  const tensRolls = [];
  for (let i = 0; i < tensCount; i += 1) {
    tensRolls.push(randomInt(0, 10)); // 0..9
  }

  const candidates = tensRolls.map((t) => (t === 0 && units === 0 ? 100 : t * 10 + units));
  let total = candidates[0];
  if (bp > 0) total = Math.min(...candidates);
  else if (bp < 0) total = Math.max(...candidates);

  const hard = Math.floor(safeTarget / 2);
  const extreme = Math.floor(safeTarget / 5);
  const isCrit = total === 1;
  const isFumble = total === 100 || (safeTarget < 50 && total >= 96);

  let tier = "fail";
  let tierLabel = "失败";
  if (isCrit) {
    tier = "crit";
    tierLabel = "大成功";
  } else if (isFumble) {
    tier = "fumble";
    tierLabel = "大失败";
  } else if (total <= extreme) {
    tier = "extreme";
    tierLabel = "极难成功";
  } else if (total <= hard) {
    tier = "hard";
    tierLabel = "困难成功";
  } else if (total <= safeTarget) {
    tier = "regular";
    tierLabel = "普通成功";
  }

  const bpText = bp > 0 ? ` [奖励骰×${bp}: ${candidates.join("/")}]` : bp < 0 ? ` [惩罚骰×${Math.abs(bp)}: ${candidates.join("/")}]` : "";
  const summary = `CoC ${skillName}(${safeTarget}/${hard}/${extreme})${bpText} -> 1d100 = ${total}【${tierLabel}】`;
  return { skillName, target: safeTarget, hard, extreme, bonusPenalty: bp, candidates, total, tier, tierLabel, summary };
}

export function rollCocSanCheck({ currentSan = 60, successLoss = "0", failLoss = "1d6" }) {
  const san = Math.max(0, Math.min(99, Number(currentSan) || 0));
  const check = rollCocD100Check({ skillName: "SAN理智", target: san, bonusPenalty: 0 });
  const passed = ["crit", "extreme", "hard", "regular"].includes(check.tier);
  const formula = passed ? successLoss : failLoss;
  const lossRes = evalDiceFormula(formula || "0");
  const loss = Math.max(0, lossRes.total);
  const nextSan = Math.max(0, san - loss);
  const tempInsanity = loss >= 5;
  const summary = `SAN检定(${san}) -> 1d100=${check.total}【${check.tierLabel}】，损失 ${formula}=${loss} 点（剩余 SAN ${nextSan}${tempInsanity ? " · ⚠️单次掉SAN≥5，触发临时疯狂/需过INT检定" : ""}）`;
  return { check, passed, formula, loss, prevSan: san, nextSan, tempInsanity, summary };
}

export const COC_OCCUPATIONS = {
  detective: {
    name: "私家侦探",
    skills: { 侦查: 70, 图书馆利用: 55, 聆听: 55, 心理学: 60, 话术: 55, 潜行: 50, 法律: 40, 格斗_斗殴: 55, 射击_手枪: 50, 追踪: 45 },
  },
  journalist: {
    name: "调查记者",
    skills: { 图书馆利用: 70, 心理学: 60, 说服: 60, 侦查: 60, 聆听: 55, 摄影: 55, 潜行: 45, 历史: 50, 话术: 50 },
  },
  scholar: {
    name: "古董商/学者",
    skills: { 图书馆利用: 75, 神秘学: 65, 历史: 65, 考古学: 55, 侦查: 55, 估价: 55, 说服: 50, 拉丁语: 40, 急救: 40 },
  },
  doctor: {
    name: "医生",
    skills: { 医学: 75, 急救: 70, 精神分析: 60, 心理学: 55, 生物学: 50, 药学: 50, 图书馆利用: 50, 侦查: 45 },
  },
  police: {
    name: "警探",
    skills: { 侦查: 65, 射击_手枪: 65, 格斗_斗殴: 60, 心理学: 55, 恐吓: 55, 法律: 50, 聆听: 55, 急救: 45, 汽车驾驶: 50 },
  },
  occultist: {
    name: "神秘学家",
    skills: { 神秘学: 75, 图书馆利用: 65, 历史: 55, 心理学: 55, 侦查: 55, 人类学: 50, 话术: 50, 聆听: 50 },
  },
};

function calcCocDbAndBuild(str, siz) {
  const sum = str + siz;
  if (sum <= 64) return { db: "-2", build: -2 };
  if (sum <= 84) return { db: "-1", build: -1 };
  if (sum <= 124) return { db: "0", build: 0 };
  if (sum <= 164) return { db: "+1d4", build: 1 };
  if (sum <= 204) return { db: "+1d6", build: 2 };
  return { db: "+2d6", build: 3 };
}

function calcCocMov(str, dex, siz) {
  if (dex < siz && str < siz) return 7;
  if (dex > siz && str > siz) return 9;
  return 8;
}

export function generateCocCharacter({ name, occupationKey = "detective", age = 28 }) {
  const sumDice = (n, s, add = 0) => (rollNdX(n, s).reduce((a, b) => a + b, 0) + add) * 5;
  const stats = {
    STR: sumDice(3, 6),
    CON: sumDice(3, 6),
    SIZ: sumDice(2, 6, 6),
    DEX: sumDice(3, 6),
    APP: sumDice(3, 6),
    INT: sumDice(2, 6, 6),
    POW: sumDice(3, 6),
    EDU: sumDice(2, 6, 6),
  };
  const luck = sumDice(3, 6);
  const hp = Math.floor((stats.CON + stats.SIZ) / 10);
  const mp = Math.floor(stats.POW / 5);
  const san = stats.POW;
  const mov = calcCocMov(stats.STR, stats.DEX, stats.SIZ);
  const { db, build } = calcCocDbAndBuild(stats.STR, stats.SIZ);
  const occ = COC_OCCUPATIONS[occupationKey] || COC_OCCUPATIONS.detective;

  const dodgeBase = Math.floor(stats.DEX / 2);
  const skills = {
    侦查: 55,
    图书馆利用: 45,
    聆听: 45,
    心理学: 40,
    急救: 35,
    闪避: Math.max(dodgeBase + 15, 35),
    母语: stats.EDU,
    克苏鲁神话: 0,
    ...occ.skills,
  };

  return {
    name: name || "亚瑟·彭德尔顿",
    system: "coc7",
    occupation: occ.name,
    age: Number(age) || 28,
    hp,
    max_hp: hp,
    mp,
    max_mp: mp,
    san,
    max_san: 99,
    luck,
    mov,
    db,
    build,
    stats,
    skills,
    inventory: ["怀表", "笔记本与钢笔", "手电筒", occ.name === "私家侦探" || occ.name === "警探" ? ".38左轮手枪" : "放大镜"],
  };
}

export function serializeCocCharacterMd(c) {
  const lines = [
    "---",
    `name: "${c.name}"`,
    'role: "PC"',
    'system: "coc7"',
    `occupation: "${c.occupation}"`,
    `age: ${c.age}`,
    `hp: ${c.hp}`,
    `max_hp: ${c.max_hp}`,
    `mp: ${c.mp}`,
    `max_mp: ${c.max_mp}`,
    `san: ${c.san}`,
    `max_san: ${c.max_san}`,
    `luck: ${c.luck}`,
    `mov: ${c.mov}`,
    `db: "${c.db}"`,
    `build: ${c.build}`,
    'status: "状态良好 · 神智清醒"',
    'location: "待定"',
    "stats:",
    ...Object.entries(c.stats).map(([k, v]) => `  ${k}: ${v}`),
    "skills:",
    ...Object.entries(c.skills).map(([k, v]) => `  ${k}: ${v}`),
    "inventory:",
    ...(c.inventory || []).map((i) => `  - "${i}"`),
    "---",
    "",
    `# 🐙 CoC 7e 调查员卡：${c.name}`,
    "",
    `* **职业 / 年龄**：${c.occupation} · ${c.age} 岁`,
    `* **衍生属性**：HP \`${c.hp}/${c.max_hp}\` | SAN \`${c.san}/99\` | MP \`${c.mp}/${c.max_mp}\` | 幸运 \`${c.luck}\` | 伤害加值 \`${c.db}\` | 体格 \`${c.build}\` | MOV \`${c.mov}\``,
    `* **背景与动机**：对未知真相怀有强烈好奇心与行动力。`,
    "",
  ];
  return lines.join("\n");
}

/* ==================== D&D 5e Mechanics ==================== */

export function dndMod(score) {
  return Math.floor(((Number(score) || 10) - 10) / 2);
}

export function formatMod(mod) {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export const DND_SKILL_ABILITY = {
  运动: "STR",
  杂技: "DEX",
  巧手: "DEX",
  隐匿: "DEX",
  奥秘: "INT",
  历史: "INT",
  调查: "INT",
  自然: "INT",
  宗教: "INT",
  驯兽: "WIS",
  洞悉: "WIS",
  医疗: "WIS",
  察觉: "WIS",
  求生: "WIS",
  欺瞒: "CHA",
  威吓: "CHA",
  表演: "CHA",
  游说: "CHA",
};

export const DND_CLASSES = {
  rogue: {
    name: "游荡者",
    hitDie: 8,
    primary: ["DEX", "CON", "CHA"],
    saves: ["DEX", "INT"],
    skills: ["隐匿", "巧手", "察觉", "调查", "游说", "杂技"],
    acBase: (mods) => 11 + mods.DEX, // 皮甲
    weapons: ["细剑 (1d8+DEX 穿刺)", "短弓 (1d6+DEX 穿刺)", "匕首×2 (1d4+DEX 穿刺)"],
    slotsLv1: 0,
  },
  fighter: {
    name: "战士",
    hitDie: 10,
    primary: ["STR", "CON", "DEX"],
    saves: ["STR", "CON"],
    skills: ["运动", "察觉", "威吓", "求生"],
    acBase: () => 16, // 链甲
    weapons: ["长剑 (1d8+STR 挥砍)", "重弩 (1d10+DEX 穿刺)", "盾牌 (+2 AC)"],
    slotsLv1: 0,
  },
  wizard: {
    name: "法师",
    hitDie: 6,
    primary: ["INT", "CON", "DEX"],
    saves: ["INT", "WIS"],
    skills: ["奥秘", "调查", "历史", "洞悉"],
    acBase: (mods) => 10 + mods.DEX, // 配合法师护甲变 13+DEX
    weapons: ["火焰箭 (1d10 火焰)", "魔法飞弹 (3×1d4+1 力场必中)", "短棍 (1d6+STR 钝击)"],
    slotsLv1: 2,
  },
  cleric: {
    name: "牧师",
    hitDie: 8,
    primary: ["WIS", "CON", "STR"],
    saves: ["WIS", "CHA"],
    skills: ["医疗", "洞悉", "宗教", "游说"],
    acBase: (mods) => 14 + Math.min(2, mods.DEX), // 鳞甲
    weapons: ["硬头锤 (1d6+STR 钝击)", "圣火术 (1d8 光耀)", "疗伤术 (1d8+WIS 治疗)"],
    slotsLv1: 2,
  },
  ranger: {
    name: "游侠",
    hitDie: 10,
    primary: ["DEX", "WIS", "CON"],
    saves: ["STR", "DEX"],
    skills: ["察觉", "隐匿", "求生", "自然", "运动"],
    acBase: (mods) => 12 + mods.DEX, // 镶钉皮甲
    weapons: ["长弓 (1d8+DEX 穿刺)", "双短剑 (1d6+DEX 穿刺)"],
    slotsLv1: 0,
  },
  paladin: {
    name: "圣武士",
    hitDie: 10,
    primary: ["STR", "CHA", "CON"],
    saves: ["WIS", "CHA"],
    skills: ["运动", "威吓", "游说", "宗教"],
    acBase: () => 16, // 链甲
    weapons: ["战锤 (1d8+STR 钝击)", "标枪 (1d6+STR 穿刺)", "圣疗池 (5 HP)"],
    slotsLv1: 0,
  },
};

export function rollDndD20Check({ label = "检定", mod = 0, dc = null, mode = "normal" }) {
  const m = Number(mod) || 0;
  const r1 = randomInt(1, 21);
  const r2 = randomInt(1, 21);
  let chosen = r1;
  if (mode === "adv") chosen = Math.max(r1, r2);
  else if (mode === "dis") chosen = Math.min(r1, r2);

  const total = chosen + m;
  const isCrit = chosen === 20;
  const isFumble = chosen === 1;
  const modeTag = mode === "adv" ? ` (优势: ${r1},${r2})` : mode === "dis" ? ` (劣势: ${r1},${r2})` : "";
  const critTag = isCrit ? "【Nat 20 大成功!】" : isFumble ? "【Nat 1 大失败!】" : "";
  const dcTag = dc ? ` vs DC ${dc} -> ${total >= Number(dc) || isCrit ? (isFumble ? "失败" : "成功") : "失败"}` : "";
  const summary = `D&D ${label}${modeTag}: 1d20(${chosen})${formatMod(m)} = ${total}${critTag}${dcTag}`;
  return { label, mod: m, rolls: mode === "normal" ? [r1] : [r1, r2], chosen, total, isCrit, isFumble, summary };
}

export function generateDndCharacter({ name, classKey = "rogue", race = "人类", useStandardArray = false }) {
  const cls = DND_CLASSES[classKey] || DND_CLASSES.rogue;
  const rolledScores = useStandardArray
    ? [15, 14, 13, 12, 10, 8]
    : Array.from({ length: 6 }, () => {
        const four = rollNdX(4, 6).sort((a, b) => a - b);
        return four[1] + four[2] + four[3];
      }).sort((a, b) => b - a);

  const allAbilities = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
  const orderedAbilities = [...cls.primary, ...allAbilities.filter((a) => !cls.primary.includes(a))];
  const stats = {};
  orderedAbilities.forEach((ab, idx) => {
    stats[ab] = rolledScores[idx];
  });
  if (race === "人类") {
    for (const ab of allAbilities) stats[ab] += 1;
  }

  const mods = Object.fromEntries(allAbilities.map((ab) => [ab, dndMod(stats[ab])]));
  const hp = Math.max(4, cls.hitDie + mods.CON);
  const ac = cls.acBase(mods);
  const weapons = cls.weapons.map((w) =>
    w
      .replace(/\+STR/g, formatMod(mods.STR))
      .replace(/\+DEX/g, formatMod(mods.DEX))
      .replace(/\+WIS/g, formatMod(mods.WIS))
  );

  return {
    name: name || (classKey === "rogue" ? "莱拉·夜影" : "罗兰·铁誓"),
    system: "dnd5e",
    class_name: cls.name,
    race,
    level: 1,
    ac,
    hp,
    max_hp: hp,
    hit_dice: `1d${cls.hitDie}`,
    hit_dice_left: 1,
    speed: "30尺",
    pb: 2,
    initiative_mod: mods.DEX,
    spell_slots_lv1: cls.slotsLv1,
    spell_slots_lv1_max: cls.slotsLv1,
    stats,
    saving_throws: cls.saves,
    proficient_skills: cls.skills,
    weapons,
    inventory: ["探险者背包", "火把×3", "治疗药水 (2d4+2)", "15 金币"],
    gold: 15,
    hit_die_size: cls.hitDie,
    hit_dice_max: 1,
    skills: Object.fromEntries(
      ["察觉", "隐匿", "巧手", "运动", "奥秘", "调查", "游说", "欺瞒", "威吓", "宗教", "洞察"].map((sk) => {
        const mapped = sk === "洞察" ? "洞悉" : sk;
        const ab = DND_SKILL_ABILITY[mapped] || "DEX";
        const isProf = cls.skills.includes(sk) || cls.skills.includes(mapped);
        return [sk, mods[ab] + (isProf ? 2 : 0)];
      })
    ),
  };
}

export function serializeDndCharacterMd(c) {
  const lines = [
    "---",
    `name: "${c.name}"`,
    'role: "PC"',
    'system: "dnd5e"',
    `class_name: "${c.class_name}"`,
    `race: "${c.race}"`,
    `level: ${c.level}`,
    `ac: ${c.ac}`,
    `hp: ${c.hp}`,
    `max_hp: ${c.max_hp}`,
    `hit_dice: "${c.hit_dice}"`,
    `hit_die_size: ${c.hit_die_size || 8}`,
    `hit_dice_left: ${c.hit_dice_left}`,
    `hit_dice_max: ${c.hit_dice_max || c.level || 1}`,
    `speed: "${c.speed}"`,
    `pb: ${c.pb}`,
    `initiative_mod: ${c.initiative_mod}`,
    `spell_slots_lv1: ${c.spell_slots_lv1}`,
    `spell_slots_lv1_max: ${c.spell_slots_lv1_max}`,
    `gold: ${c.gold ?? 15}`,
    'status: "状态良好"',
    'location: "橡溪村酒馆"',
    "stats:",
    ...Object.entries(c.stats).map(([k, v]) => `  ${k}: ${v}`),
    "skills:",
    ...Object.entries(c.skills || {}).map(([k, v]) => `  ${k}: ${v}`),
    "saving_throws:",
    ...c.saving_throws.map((s) => `  - "${s}"`),
    "proficient_skills:",
    ...c.proficient_skills.map((s) => `  - "${s}"`),
    "weapons:",
    ...c.weapons.map((w) => `  - "${w}"`),
    "inventory:",
    ...c.inventory.map((i) => `  - "${i}"`),
    "---",
    "",
    `# 🐉 D&D 5e 冒险者卡：${c.name}`,
    "",
    `* **种族 / 职业**：${c.race} · Lv.${c.level} ${c.class_name}`,
    `* **战斗面板**：AC \`${c.ac}\` | HP \`${c.hp}/${c.max_hp}\` | 生命骰 \`${c.hit_dice_left}/${c.level} (${c.hit_dice})\` | 熟练加值 \`+${c.pb}\` | 先攻 \`${formatMod(c.initiative_mod)}\``,
    `* **擅长技能**：${c.proficient_skills.join("、")}`,
    `* **武器与法术**：${c.weapons.join(" / ")}${c.spell_slots_lv1_max > 0 ? ` | 1环法术位 ${c.spell_slots_lv1}/${c.spell_slots_lv1_max}` : ""}`,
    "",
  ];
  return lines.join("\n");
}
