# S07: Projects 项目分组、工作区绑定与隔离上下文

- **切片名**：`projects`
- **目标**：提供完整的 Projects CRUD、本地工作区目录绑定、跨项目隔离的 Priority 30 上下文指令、防越界文件树浏览接口，以及侧边栏项目分组联动与右侧协作栏 `Files` 面板。
- **Touch-Core**：`no`

## 验收标准

1. **契约**：`packages/contracts/src/features/projects.ts` 导出 `ProjectSchema`、`ProjectCreateSchema`、`ProjectUpdateSchema`、`WorkspaceFileEntrySchema`。
2. **后端**：
   - `GET/POST /api/projects`、`PUT/DELETE /api/projects/:id`、`GET /api/projects/:id/files`。
   - `projects` 表通过 `db.$client.exec(PROJECTS_DDL)` 幂等建表，不修改锁死的 `core/db/schema.ts`。
   - Priority `30` `ContextContributor` 仅注入当前会话所属 `projectId` 的项目名称/工作区/指令，跨项目绝不串流。
   - `listWorkspaceFiles` 使用 `path.resolve` + 前缀校验，任何 `..` 或绝对路径越界均返回 `403` + `ERR_CORE_PATH_TRAVERSAL`。
   - `ChatService` 使用项目绑定的 `workspacePath`（若存在且为目录）作为 Codex `workingDirectory`。
3. **前端**：
   - `apps/web/src/features/projects/` 独立管理 API、Zustand Store、`ProjectsModal`、`ProjectFilesPanel` 与 `workbench-panel` 插槽注册。
   - `DesktopSidebar` 通过 props 接收 `projects` 名称与操作回调，严禁跨切片 import。
   - 全量使用 `tokens.css` 变量，关键交互节点含 `data-testid`。
4. **验证**：
   - `apps/server/src/features/projects/projects.test.ts`（内存 SQLite）覆盖 CRUD、跨项目隔离与路径越界防护。
   - `apps/web/src/features/projects/projects.test.ts` 覆盖前端 Store 与辅助函数。
   - 通过 `pnpm harness:check -- --ui`。
