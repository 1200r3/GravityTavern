#!/usr/bin/env node
/**
 * True-random TRPG dice roller for local RP sessions.
 */

import { randomInt } from "node:crypto";

const DICE_RE = /^\s*(\d*)d(\d+)([+-]\d+)?\s*$/i;

function rollOnce(count, sides, modifier) {
  const rolls = [];
  for (let i = 0; i < count; i += 1) {
    rolls.push(randomInt(1, sides + 1));
  }
  const sum = rolls.reduce((acc, n) => acc + n, 0);
  return { rolls, total: sum + modifier };
}

function parseAndRoll(expr, mode) {
  const match = DICE_RE.exec(expr);
  if (!match) {
    throw new Error(`无效骰子表达式: ${expr}（示例: 1d20+3, 2d6, 1d100）`);
  }

  const count = match[1] ? Number.parseInt(match[1], 10) : 1;
  const sides = Number.parseInt(match[2], 10);
  const modifier = match[3] ? Number.parseInt(match[3], 10) : 0;

  if (count < 1 || count > 100 || sides < 2 || sides > 10000) {
    throw new Error(`骰子数量或面数超出合理范围: ${expr}`);
  }

  const modStr = modifier === 0 ? "" : modifier > 0 ? `+${modifier}` : `${modifier}`;

  if ((mode === "adv" || mode === "dis") && count === 1) {
    const r1 = rollOnce(1, sides, modifier);
    const r2 = rollOnce(1, sides, modifier);
    const chosen = mode === "adv" ? Math.max(r1.total, r2.total) : Math.min(r1.total, r2.total);
    const tag = mode === "adv" ? "优势" : "劣势";
    return `${expr} (${tag}) -> [${r1.rolls[0]}, ${r2.rolls[0]}]${modStr} = ${chosen}`;
  }

  const { rolls, total } = rollOnce(count, sides, modifier);
  let crit = "";
  if (count === 1 && sides === 20) {
    if (rolls[0] === 20) crit = " [大成功 Nat 20!]";
    else if (rolls[0] === 1) crit = " [大失败 Nat 1!]";
  }
  return `${expr} -> [${rolls.join(", ")}]${modStr} = ${total}${crit}`;
}

function main() {
  const args = process.argv.slice(2);
  let mode = "normal";
  const expressions = [];

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--mode" && i + 1 < args.length) {
      mode = args[i + 1];
      i += 1;
    } else {
      expressions.push(args[i]);
    }
  }

  if (expressions.length === 0 || !["normal", "adv", "dis"].includes(mode)) {
    console.error("用法: node roll.mjs [--mode normal|adv|dis] <表达式...>");
    process.exit(1);
  }

  try {
    for (const expr of expressions) {
      console.log(parseAndRoll(expr, mode));
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();
