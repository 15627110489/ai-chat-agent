# Spec 008: ChatGPT Desktop Right Side Panel, Built-in Browser, In-Chat Outputs & Webpage Link Sync

## Background
Based on the local `ChatGPT.exe (OpenAI.Codex 26.1215)` audit, the right side panel currently splits `CanvasPanel`, `SourcesDrawer`, and `RightRail` into mutually exclusive views, lacks a built-in right-side `Browser` tab, opens webpage links externally instead of inside the side panel, and lacks crisp inline Output Artifact Cards in the chat stream.

## Requirements
1. **Backend Built-in Browser Fetcher (`GET /api/browser/fetch?url=...`)**
   - Validate `http`/`https` schemes and non-empty host; reject other schemes (`file://`, `javascript:`, `data:`) with HTTP `400`.
   - Fetch page HTML via `httpx.AsyncClient` and detect `X-Frame-Options` / `CSP frame-ancestors` to compute `frameable: bool`.
   - Return `title`, `final_url`, `status_code`, `content_type`, `frameable`, `favicon_url`, sanitized `reader_html` (scripts/styles/iframes/svg/on* stripped, relative URLs absolutized, capped at 200 KB), and `text_excerpt` (up to 3,000 chars).
   - Network/timeout errors return HTTP `200` with `ok: false` and `error` message.
2. **Multi-Tab Right Side Panel State**
   - Store `rightTabs: RightPanelTab[]` and `activeRightTabId: string | null` in `useAppStore`.
   - Support tabs: `browser`, `output`, `sources`, `changes`, `files`.
   - Keep `canvasArtifact` synchronized for backward compatibility.
3. **Built-in Right-Side Browser (`BrowserPanel.tsx`)**
   - Back/Forward/Reload navigation bar, URL/search input, `Live` (iframe) vs `Reader` (backend fetch) toggle with automatic Reader fallback when `frameable === false`.
   - Device responsive presets (`Responsive`, `Desktop`, `Tablet`, `Mobile`).
   - Start page with quick shortcuts.
   - `Annotate / Ask ChatGPT` bar to send `{ url, title, comment, excerpt }` into the active chat.
4. **Unified Right Side Panel (`RightRail.tsx`, `CanvasPanel.tsx`, `SourcesDrawer.tsx`)**
   - Compact Floating Summary Card when `rightTabs.length === 0` (`Outputs` with `+` create dropdown, `Sources` with `+` quick URL input and clickable links opening in built-in browser, bottom quick-launch pills for `Browser`/`Changes`/`Files`/`Terminal`).
   - Expanded Multi-Tab Workbench when `rightTabs.length > 0` with scrollable tab bar, `+` new tab menu, and collapse/summary button.
5. **In-Chat Outputs & Webpage Link Sync (`MessageItem.tsx`, `ChatView.tsx`, `App.tsx`)**
   - Clicking `http(s)://` links, citation pills, or web search result pills opens directly in the right-side built-in browser tab.
   - Render clickable inline Output Artifact Cards for `write_file`/`edit_file` tool calls in assistant messages.
   - Add a `Globe` button in the `ChatView` top-right header to open the built-in browser anytime.
   - Auto-open generated artifacts when `canvas_mode` is active, and sync `handleCanvasAskAI` replies back into the active output tab.
