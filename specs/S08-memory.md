# S08: Memory 持久记忆管理与 Temporary Chat 隔离

- **切片名**：`memory`
- **目标**：提供长期记忆 CRUD、置顶记忆 Priority 20 前缀注入（最多 15 条、全局+当前项目隔离）、`X-Temporary-Chat: 1` 请求头旁路跳过注入与回合后钩子，以及设置弹窗「长期记忆」标签页。
- **Touch-Core**：`no`

## 验收标准

1. **契约**：`packages/contracts/src/features/memory.ts` 导出 `MemoryCategorySchema`、`MemoryCreateSchema`、`MemoryUpdateSchema`、`MemorySchema`。
2. **后端**：
   - `GET/POST /api/memories`、`PUT/DELETE /api/memories/:id`。
   - `memories` 表通过 `MEMORIES_DDL` + `db.run(sql.raw(...))` 幂等建表。
   - Priority `20` `ContextContributor` 仅注入置顶记忆（`is_pinned = 1`），最多 `15` 条，仅包含全局（`project_id IS NULL`）和当前会话匹配的 `project_id`。
   - 当请求携带 `X-Temporary-Chat: 1` 时，跳过记忆注入并跳过回合后 `turnBus.emitTurnCompleted` 钩子。
3. **前端**：
   - `apps/web/src/features/memory/` 注册 `'长期记忆'` 到 `settings-tab` 插槽。
   - `sseClient.ts` 支持透传 `X-Temporary-Chat: 1`。
4. **验证**：
   - `apps/server/src/features/memory/memory.test.ts` 与 `apps/web/src/features/memory/memory.test.ts` 全绿。
   - 通过 `pnpm harness:check -- --ui`。
