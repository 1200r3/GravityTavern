---
name: session-archive
description: >-
  Use this skill when the user wants to summarize, save, archive the current
  chapter or RP session, or prepare a clean handoff before starting a new chat.
---

# 章节归档与长记忆同步技能 (Session Archive)

用于防止长对话导致上下文爆炸或“失忆”。每当一幕剧情告一段落，或用户要求“总结存档 / 准备开新对话”时执行。

## 操作步骤

1. **归档当前剧本实录**：将 `sessions/logs/active_session.md` 中已完结的章节重命名或复制保存为带序号的历史文件（例如 `sessions/logs/001-rainy-night-meet.md`），然后把 `sessions/logs/active_session.md` 重置为新一幕的起点头部。
2. **刷新全局摘要 `sessions/summary.md`**：
   - 将新剧情合并为精炼的**已发生时间线**（不超过 5~8 条新增要点）。
   - 更新**关键承诺 / 已解锁秘密 / 长期伏笔**列表，去掉已经回收完结的旧伏笔。
3. **核对当前状态 `state/current_state.md`**：确保 YAML Frontmatter 与正文中时间、地点、随身物品、NPC 好感度与最新状态完全一致。
4. **告知方式**：若用户当前处于 MD 文件交互模式，将归档确认写进输出 `.md` 文件；若处于聊天模式，则直接在聊天窗简短确认即可。
