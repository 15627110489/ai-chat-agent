import type { MentionItem } from '../../features/mentions';

export async function buildMentionPromptPrefix(
  mentions: MentionItem[],
  activeProjectId: string | null,
  readFileSnippet: (projectId: string, relPath: string) => Promise<{ path: string; content: string }>,
): Promise<string> {
  const blocks: string[] = [];
  for (const m of mentions) {
    if (m.kind === 'file' && m.refPath && activeProjectId) {
      try {
        const snippet = await readFileSnippet(activeProjectId, m.refPath);
        blocks.push(
          `<referenced_file path="${snippet.path}">\n${snippet.content.slice(0, 6000)}\n</referenced_file>`,
        );
      } catch {
        // Skip unreadable mention gracefully.
      }
    } else if (m.kind === 'session') {
      blocks.push(`<referenced_session title="${m.label}" />`);
    }
  }
  return blocks.join('\n');
}
