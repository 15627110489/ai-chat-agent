# Feature Specification: Multi-Model Chat Agent MVP (V1)

**Feature Branch**: `001-multi-model-chat-mvp`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "按当前项目（AGENTS.md 与 docs/DEVELOPMENT_PLAN.md）开发 V1 核心可用 MVP：多模型提供商自由配置、类 ChatGPT 流式对话与思考链折叠展示、重生成与编辑重发、自定义角色预设。"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Multi-Provider Model Configuration & Connectivity Testing (Priority: P1)

As a user, I want to add, edit, test, and remove AI model providers (including official cloud providers, OpenAI-compatible third-party relays, and local model services) with custom base URLs, API credentials, and model lists so that I am not locked into any single AI vendor.

**Why this priority**: Without configured and verified model providers, no AI conversation can take place. This is the foundational capability of the entire application.

**Independent Test**: Can be fully tested by opening the provider management panel, selecting a quick-start vendor template or custom configuration, entering credentials (direct key or environment variable reference), running a connectivity test, verifying credential masking after reload, and editing/deleting the provider.

**Acceptance Scenarios**:

1. **Given** no providers are configured yet, **When** the user adds a provider with a name, provider category, base URL, API key (or environment variable reference), and one or more model identifiers, **Then** the provider is saved locally and immediately available in the model selector.
2. **Given** an existing provider with a saved API key, **When** the user views the provider list or opens the edit form, **Then** the API key is displayed in masked form (never in plaintext).
3. **Given** an existing provider with a saved API key, **When** the user edits the provider's name, base URL, or model list while leaving the API key field blank, **Then** the updated fields are saved and the previously stored API key remains intact.
4. **Given** a configured provider and selected model, **When** the user triggers a connectivity test, **Then** the system reports either success with measured round-trip latency (in milliseconds) or a clear, human-readable error message.
5. **Given** a user configuring a common vendor (such as OpenAI, Anthropic, Gemini, DeepSeek, Ollama, or a custom compatible endpoint), **When** the user chooses a quick-start template, **Then** the form pre-fills sensible defaults for provider category, base URL, and sample model names.

---

### User Story 2 - Streaming Multi-Session Chat with Thinking Chain & Markdown (Priority: P1)

As a user, I want a ChatGPT-like multi-session workspace where I can create, switch, rename, and delete conversations, switch models mid-conversation, and receive real-time streaming responses with rich Markdown rendering and collapsible reasoning chains.

**Why this priority**: Delivering an intuitive, responsive streaming chat experience is the core daily value of the product.

**Independent Test**: Can be fully tested by creating a new session, selecting a model from the grouped model selector, sending a prompt that returns both reasoning steps and Markdown/code content, observing incremental streaming output, reloading the page to verify persistence, and switching/renaming/deleting sessions in the sidebar.

**Acceptance Scenarios**:

1. **Given** at least one enabled provider with models, **When** the user creates a new session and sends their first message, **Then** the session is automatically titled from the opening snippet (up to 20 characters) of that message, and the assistant's reply streams incrementally in real time.
2. **Given** a model that emits step-by-step reasoning alongside its final answer, **When** the response streams in, **Then** the reasoning text appears live in a distinct reasoning panel that can be collapsed or expanded once generation completes, separate from the main answer.
3. **Given** an assistant response containing formatted Markdown (tables, lists, inline code, and fenced code blocks), **When** the message renders, **Then** tables and syntax-highlighted code blocks display cleanly and each code block offers a one-click copy action.
4. **Given** an ongoing multi-turn session, **When** the user switches to a different provider/model in the top model selector and sends the next message, **Then** the new turn uses the newly selected model while preserving prior conversation context and recording which model produced each message.
5. **Given** multiple saved sessions in the sidebar, **When** the user switches between sessions, renames a session, or deletes a session, **Then** the workspace updates immediately and persists the changes across restarts.

---

### User Story 3 - Stop Generation, Regenerate & Edit-and-Resend (Priority: P2)

As a user, I want to stop an in-progress response at any moment, regenerate an assistant's reply, or edit any earlier user message and resend from that point so that I can steer conversations efficiently without starting over.

**Why this priority**: Iterative refinement of prompts and responses is essential to a practical ChatGPT-grade workflow, though basic chat works without it.

**Independent Test**: Can be fully tested within an active session by aborting a streaming response mid-way and confirming partial output is preserved, clicking regenerate on an assistant reply, and editing an earlier user message to verify subsequent stale turns are replaced by a fresh response.

**Acceptance Scenarios**:

1. **Given** an assistant response is actively streaming, **When** the user clicks "Stop", **Then** streaming halts promptly and the partial answer and partial reasoning generated so far are retained in the conversation history.
2. **Given** a completed assistant message, **When** the user clicks "Regenerate", **Then** the system discards that assistant message (and any later messages if regenerating an earlier turn) and streams a fresh response using the current model and settings.
3. **Given** an earlier user message in a multi-turn conversation, **When** the user edits its text and submits, **Then** the system truncates the conversation from that message onward, saves the edited user message, and streams a new assistant response based on the updated history.

---

### User Story 4 - Reusable Role Presets & Session Parameter Control (Priority: P2)

As a user, I want to create and manage reusable role presets (custom system instructions and default creativity/temperature settings) and apply or override them per session so that I can quickly switch between specialized assistant personas.

**Why this priority**: Role presets provide lightweight custom-assistant workflows that elevate productivity across recurring tasks (coding, translation, writing) without requiring complex plugin setups.

**Independent Test**: Can be fully tested by creating, editing, and deleting role presets in the preset manager, applying a preset to a session, overriding the session's system prompt or temperature temporarily, and verifying the model receives the configured instructions and parameters.

**Acceptance Scenarios**:

1. **Given** the user opens the role preset manager, **When** the user creates a preset with a name, optional description, system prompt, and default temperature, **Then** the preset is saved locally and selectable from the chat workspace.
2. **Given** an active session, **When** the user applies a role preset, **Then** the session's system prompt and temperature update to the preset's values and take effect on subsequent messages.
3. **Given** an active session, **When** the user manually adjusts the session's system prompt or temperature, **Then** the custom values persist for that session without modifying the underlying saved preset.

---

### Edge Cases

- **No providers configured**: When a user opens the chat workspace with zero enabled providers, the model selector clearly prompts the user to open provider settings rather than failing silently.
- **Missing environment variable**: When a provider's API key references `env:SOME_VAR` and that environment variable is unset at runtime, connectivity testing and chat return a clear, actionable error identifying the missing variable without crashing the service.
- **Upstream provider error or timeout**: When an upstream model service returns an authentication failure, rate limit, invalid model error, or network timeout mid-stream, the user receives a readable error notification and any already-generated partial content is not lost.
- **Deleting a provider referenced by existing sessions**: Existing historical messages remain readable; attempting to send a new message prompts the user to select an active provider/model.
- **Empty or whitespace-only input**: Sending blank messages is prevented in the interface and rejected cleanly by validation.
- **Client disconnect during streaming**: If the browser tab closes or aborts the connection mid-stream, the server stops upstream generation and persists whatever content and reasoning were already produced.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow users to create, list, update, enable/disable, and delete model providers with name, provider category (`openai`, `anthropic`, `gemini`, `ollama`, `openai_compatible`), optional custom base URL, API credential, model list, and tool-support flag.
- **FR-002**: System MUST mask API credentials on all read operations so plaintext secrets are never exposed back to the client.
- **FR-003**: System MUST preserve the existing stored API credential whenever a provider update omits the credential or supplies an empty value.
- **FR-004**: System MUST support referencing environment variables via `env:ENV_VAR_NAME` syntax for API credentials, resolving the value only at runtime.
- **FR-005**: System MUST provide a provider connectivity test that validates a selected model against the configured provider and reports success with latency in milliseconds or a clear failure reason.
- **FR-006**: System MUST provide quick-start configuration templates for common providers (OpenAI, Anthropic, Gemini, DeepSeek, Ollama, and custom OpenAI-compatible endpoints) in the provider setup interface.
- **FR-007**: System MUST allow users to create, list, inspect (with message history), update (title, active provider/model, system prompt, temperature), and delete chat sessions.
- **FR-008**: System MUST automatically assign a new session's title from the first user message (trimmed to at most 20 characters) when no custom title has been set.
- **FR-009**: System MUST stream assistant responses incrementally in real time, distinguishing reasoning/thinking increments from main answer increments, plus terminal completion and error notifications.
- **FR-010**: System MUST allow users to stop an active generation at any time and persist all partial answer and reasoning text generated prior to stopping or disconnecting.
- **FR-011**: System MUST support truncating conversation history from a specified message onward so users can both edit-and-resend any earlier user message and regenerate any assistant reply.
- **FR-012**: System MUST render assistant responses with rich Markdown support (including GFM tables and syntax-highlighted code blocks with one-click copy) and display reasoning text in a collapsible panel.
- **FR-013**: System MUST provide a grouped model selector in the chat workspace allowing users to switch provider/model on the fly between turns.
- **FR-014**: System MUST allow users to create, list, update, and delete reusable role presets (name, description, system prompt, default temperature) and apply them to any session.
- **FR-015**: System MUST persist all providers, presets, sessions, and messages locally so all data survives application restarts and works fully offline when paired with local models.
- **FR-016**: System MUST preserve forward-compatibility in its streaming event model and provider metadata for future plugin/tool-calling workflows without exposing incomplete plugin features in V1.

### Key Entities *(include if feature involves data)*

- **Model Provider**: Represents an AI service endpoint configuration, including display name, category, optional base URL, secret credential (or environment variable reference), available model identifiers, tool-capability flag, enabled state, and timestamps.
- **Role Preset**: Represents a reusable assistant persona containing a display name, short description, system prompt text, default temperature, and timestamps.
- **Chat Session**: Represents an individual conversation thread with a title, currently selected provider and model, active system prompt, temperature setting, and timestamps.
- **Chat Message**: Represents a single turn within a session, recording author role (`user`, `assistant`, or `system`), main content, optional reasoning content, the provider and model that generated it, and creation timestamp.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can configure a model provider (using a preset template or custom endpoint), pass connectivity verification, and send their first prompt within 2 minutes.
- **SC-002**: Streaming responses display the first visible token or reasoning increment within 1 second of upstream provider emission, with smooth real-time rendering and zero page freezes.
- **SC-003**: 100% of provider read responses mask stored API credentials, and 100% of blank-credential updates preserve the existing credential without data loss.
- **SC-004**: Users can stop an in-progress response, edit an earlier message, or regenerate an assistant reply with 100% state consistency between the visible thread and persisted local history after page reload.
- **SC-005**: All core workflows (provider CRUD + connectivity test, preset CRUD, session CRUD, streaming chat with reasoning, and history truncation/regeneration) pass automated verification with zero regressions.

## Assumptions

- **Single-user local deployment**: V1 targets a single local user running the application on their personal workstation; multi-user authentication and cloud sync are out of scope for V1.
- **Scope boundary**: Plugin adapters (OpenAPI Actions, MCP servers, local Python tools) belong to V2, and multimodal uploads, document RAG, code sandbox, and cross-session memory belong to V3.
- **Desktop web browser primary target**: Responsive desktop browser usage is the primary target; dedicated native mobile apps are out of scope.
- **Local persistence**: All user data is stored locally on the host machine and auto-initialized on first launch with zero external database setup required.
