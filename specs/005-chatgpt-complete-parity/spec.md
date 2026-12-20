# Feature Specification: Official ChatGPT Complete Parity (005)

**Feature Branch**: `005-chatgpt-complete-parity`  
**Created**: 2026-12-20  
**Status**: Approved by User  

## Goals & User Stories
1. **Library (Media Gallery)**: Dedicated full-pane `Library` view in sidebar listing all generated & uploaded images across sessions with lightbox zoom, download, and jump-to-chat.
2. **Study and Learn Mode**: Official Socratic teaching mode toggled from Composer `+` menu, injecting step-by-step guiding pedagogy.
3. **Complete ChatGPT Composer `+` Menu & Active Mode Pills**: 7 official items (`Add photos & files`, `Create image`, `Think longer`, `Deep research`, `Web search`, `Canvas`, `Study and learn`) + removable blue active-mode pills inside composer.
4. **Canvas Selection-Targeted Editing**: Track highlighted text selection in Canvas and allow targeted AI edits (`更精简`, `更详细`, `润色语气`, `修复选中代码`, custom instruction) scoped to the selected snippet.
5. **Per-Message `Branch in new chat`, Inline `[1]` Citation Badges, & 👍/👎 Feedback**: Every assistant message has Copy, 👍, 👎, Read Aloud (using configured Speech settings), Switch Model/Regenerate, and `Branch in new chat` (`up_to_message_id`); `[1][2]` citations in text render as clickable source pills.
6. **Full-Text Search Chats & Date-Grouped Sidebar**: `GET /api/sessions/search?q=` searches message contents + titles in `CommandPalette`; Sidebar `Recents` groups threads into `Today`, `Yesterday`, `Previous 7 Days`, and `Earlier`.
