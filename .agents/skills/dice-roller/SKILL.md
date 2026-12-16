---
name: dice-roller
description: >-
  Use this skill whenever the RP or TRPG session requires a random dice roll,
  skill check, saving throw, initiative roll, or random table draw.
---

# 真随机掷骰技能 (Dice Roller)

当剧情推进遇到不确定结果（潜行、说服、战斗命中、察觉线索、随机事件抽取）或玩家主动要求掷骰时，使用本技能执行真随机判定，绝不靠模型“脑补”数字。

## 操作步骤

1. 若当前模式为 `rules/mechanics.md` 中的**轻检定/跑团模式**，先根据 `state/current_state.md` 与 `characters/` 确认相关属性加值与判定难度（DC）。
2. 使用命令行工具运行骰子脚本（工作目录为本工作区根目录）：
   - 标准单次掷骰：`node .agents/skills/dice-roller/scripts/roll.mjs 1d20+3`
   - 百分骰（COC 风）：`node .agents/skills/dice-roller/scripts/roll.mjs 1d100`
   - 优势 / 劣势骰：`node .agents/skills/dice-roller/scripts/roll.mjs 1d20+2 --mode adv` 或 `--mode dis`
   - 多项同时掷骰：`node .agents/skills/dice-roller/scripts/roll.mjs 2d6+1 1d8`
3. 将真实输出结果（原始点数、加值、总值与成败结果）自然地呈现在判定块中，再依据结果描写后续剧情发展。
