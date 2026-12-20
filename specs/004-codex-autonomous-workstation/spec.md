# Feature Specification: Codex Autonomous Workstation (004)

**Feature Branch**: `004-codex-autonomous-workstation`  
**Created**: 2026-12-20  
**Status**: Approved by User  

## Goals & User Stories

### M1 · Automations 后台定时自动化引擎 (`deferred_executor`)
- **US-1**: As a user, I want to configure recurring Automations (name, prompt, project, provider/model, interval in minutes, enabled flag) that execute automatically in the background and save results into a dedicated `[Auto] <name>` session.
- **US-2**: As a user, I want a "Run Now" button to manually trigger any automation immediately and jump straight into its generated session.

### M2 · 实时文件监听 (`watchfiles`) + 多标签全彩终端
- **US-3**: As a developer, I want RightRail `Diff` and `Files` tabs to refresh automatically when files change in the bound `workspace_path`, via a WebSocket file watcher (`WS /api/projects/{id}/watch`).
- **US-4**: As a developer, I want multi-tab support (`+`, close, switch) and ANSI color rendering in `TerminalDrawer`.

### M3 · 跨会话编排 (`codex-app-tools`) + 一键 Auto-Review (`auto_review`)
- **US-5**: As a user, I want the Agent to search past conversation threads (`search_threads`) and hand off complex work into a fresh successor thread (`handoff_thread`).
- **US-6**: As a developer, I want an **AI Auto-Review** button in the RightRail `Diff` tab that inspects my current workspace Git Diff and produces a structured code-review report in Canvas.

### M4 · Detached Pop-out Canvas + Back/Forward Session History
- **US-7**: As a developer, I want to pop out the active Canvas artifact (HTML preview, Diff, Chart, or Markdown) into a standalone window (`detached-window` parity).
- **US-8**: As a user, I want `<` / `>` Back & Forward session navigation buttons in the top bar matching Codex Desktop.
