---
name: md-turn-exchange
description: >-
  Use this skill whenever the user provides a Markdown (.md) file as RP input
  or explicitly activates MD-file-only turn exchange mode. Ensures all RP
  responses are written strictly to an output .md file rather than chat text.
---

# MD 文件回合交互协议 (MD Turn Exchange)

用于支持用户与 AI 之间纯粹通过 `.md` 文件进行回合制 RP 交流（适配 Antigravity、VS Code 与 Obsidian 双栏预览）。

## 执行步骤

1. **读取本轮玩家输入文件**：
   - 完整读取用户提交或指定的 `.md` 输入文件（默认通常为 `turns/player_input.md` 或用户给出的指定 `.md` 路径）。
   - 解析其中的三个部分（若有）：
     - **OOC 指令**：优先处理设定修改、模式切换或检定请求。
     - **行动与台词（IC）**：主角本轮的言行与意图。
     - **附带引用**：若输入文件中提到了其他设定或角色，按需读取对应文件。
2. **加载上下文与判定**：
   - 读取 `state/current_state.md`、`rules/style-guide.md` 及在场角色卡。
   - 若行动涉及未知风险或玩家要求掷骰，执行 `.agents/skills/dice-roller/SKILL.md` 获取真实骰点。
3. **确定输出文件路径**：
   - **情况一（固定乒乓流）**：输入为 `turns/player_input.md` -> 输出覆写到 `turns/dm_output.md`。
   - **情况二（递增编号流）**：输入为带编号的文件（如 `turns/001-player.md`、`turns/turn-03.md`）-> 在同目录创建下一编号的对应回复文件（如 `turns/002-dm.md`、`turns/turn-04-dm.md`），绝不覆盖历史回合文件。
   - **情况三（其他指定 `.md` 文件）**：输入为 `foo.md` -> 在同目录或 `turns/` 下生成配对输出 `foo_reply.md`（若已存在则加序号 `_reply_2.md`）。
4. **撰写规范的输出 `.md` 文件**：
   输出文件应包含清晰的 YAML Frontmatter（回合号、时间、地点）与结构化正文：
   - 本轮判定记录（仅当发生掷骰时显示）
   - 沉浸式剧情正文（环境、NPC 反应、互动契机）
   - 末尾紧凑状态栏
5. **同步持久化状态与剧本实录**：
   - 更新 `state/current_state.md`（及发生变动的角色卡 Frontmatter）。
   - 将本轮 `[Player]` 与 `[DM]` 片段追加写入 `sessions/logs/active_session.md`（若文件不存在则创建）。
6. **聊天窗口极简回复（关键！）**：
   - **绝对不在聊天窗输出剧情正文或长段文字**。
   - 只回复一行简短指引，例如：`已写入本轮回复：[dm_output.md](file:///...)`。
