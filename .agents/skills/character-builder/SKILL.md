---
name: character-builder
description: >-
  Use this skill when the user asks to create a new player character, add a new
  NPC, or convert a character idea into a structured character sheet file.
---

# 角色建卡技能 (Character Builder)

参考 Obsidian + AI 跑团与酒馆角色卡的最佳实践，为新角色生成采用 **YAML Frontmatter + Markdown 正文** 结构的档案文件。

## 操作步骤

1. 确认角色属于玩家主角（放入 `characters/pcs/`）还是 NPC（放入 `characters/npcs/`），使用英文或拼音短名作为文件名（如 `lin-xi.md`），方便 `[[lin-xi]]` 双向链接引用。
2. 生成文件顶部 YAML Frontmatter（`name`、`role`、`occupation`、`affinity`/`energy`、`location`、`status` 等数值状态字段）。
3. 编写正文结构：
   - **外貌与辨识特征**
   - **性格与表里反差**
   - **语言与行为习惯**（口癖、小动作 + 2~3 句典型台词 Few-shot 示例）
   - **核心动机与秘密**（仅 DM 可见，未触发前严禁自爆）
   - **关系阶段变化**（好感梯度反应）
4. 若新角色立即在当前场景登场，同步更新 `state/current_state.md` 的 `active_characters` 与在场关系快照。
