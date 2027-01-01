import type { Message } from '@app/contracts';

export function getActiveBranchPath(messages: Message[], activeLeafId: string | null): Message[] {
  if (messages.length === 0) {
    return [];
  }
  const byId = new Map<string, Message>();
  for (const msg of messages) {
    byId.set(msg.id, msg);
  }

  let cursor: Message | undefined = activeLeafId ? byId.get(activeLeafId) : messages.at(-1);
  if (!cursor) {
    cursor = messages.at(-1);
  }

  const visited = new Set<string>();
  const path: Message[] = [];
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    path.push(cursor);
    cursor = cursor.parent_id ? byId.get(cursor.parent_id) : undefined;
  }
  return path.reverse();
}

export function buildHistoryForNewThread(branchMessages: Message[]): string {
  const lines: string[] = [];
  for (const msg of branchMessages) {
    if (msg.role === 'system') {
      continue;
    }
    const textContent = msg.parts
      .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
      .map((part) => part.text)
      .join('\n')
      .trim();
    if (!textContent) {
      continue;
    }
    const label = msg.role === 'user' ? 'User' : 'Assistant';
    lines.push(`${label}: ${textContent}`);
  }
  return lines.join('\n\n');
}
