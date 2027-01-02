# S09: MCP Plugins 配置透传、探活与工具风险审批

- **切片名**：`mcp-plugins`
- **目标**：提供 MCP Server CRUD（`headers`/`env` 脱敏且留空不覆盖）、探活 API、启用的 MCP 配置透传到 `ChatService` / `CodexSdkEngine`，以及设置弹窗「MCP 插件」标签页与 `ToolCard` 风险徽标和审批交互。
- **Touch-Core**：`no`

## 验收标准

1. **契约**：`packages/contracts/src/features/mcp.ts` 导出 `McpTransportSchema`、`McpServerCreateSchema`、`McpServerUpdateSchema`、`McpServerSchema`、`McpProbeResultSchema`、`ToolRiskLevelSchema`、`ToolApprovalDecisionSchema`。
2. **后端**：
   - `GET/POST /api/mcp/servers`、`PUT/DELETE /api/mcp/servers/:id`、`POST /api/mcp/servers/:id/probe`。
   - 返回给前端的 `headers` / `env` 一律脱敏，更新时留空或回传掩码不覆盖原值。
   - `ChatService` 通过 `getMcpServers()` 透传已启用的 `EngineMcpServerConfig[]`。
3. **前端**：
   - `apps/web/src/features/mcp/` 注册 `'MCP 插件'` 到 `settings-tab` 插槽。
   - `ToolCard` 支持风险等级徽标（`low`/`medium`/`high`）与高危操作二次确认按钮（保留 `data-testid="tool-card"`）。
4. **验证**：
   - `apps/server/src/features/mcp/mcp.test.ts` 与 `apps/web/src/features/mcp/mcp.test.ts` 全绿。
   - 通过 `pnpm harness:check -- --ui`。
