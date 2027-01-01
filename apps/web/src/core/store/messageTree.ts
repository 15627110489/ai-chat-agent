import type { Message } from '@app/contracts';

export interface SiblingInfo {
  index: number;
  total: number;
  prevId: string | null;
  nextId: string | null;
}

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

export function findLatestDescendant(messages: Message[], nodeId: string): string {
  const childrenMap = new Map<string, Message[]>();
  for (const msg of messages) {
    if (!msg.parent_id) {
      continue;
    }
    const list = childrenMap.get(msg.parent_id) ?? [];
    list.push(msg);
    childrenMap.set(msg.parent_id, list);
  }
  let current = nodeId;
  const visited = new Set<string>();
  while (!visited.has(current)) {
    visited.add(current);
    const children = childrenMap.get(current);
    const latest = children?.at(-1);
    if (!latest) {
      break;
    }
    current = latest.id;
  }
  return current;
}

export function getSiblingInfo(messages: Message[], message: Message): SiblingInfo {
  const siblings = messages.filter(
    (item) => item.parent_id === message.parent_id && item.role === message.role,
  );
  if (siblings.length <= 1) {
    return { index: 0, total: 1, prevId: null, nextId: null };
  }
  const index = siblings.findIndex((item) => item.id === message.id);
  const safeIndex = index < 0 ? 0 : index;
  return {
    index: safeIndex,
    total: siblings.length,
    prevId: safeIndex > 0 ? (siblings[safeIndex - 1]?.id ?? null) : null,
    nextId: safeIndex < siblings.length - 1 ? (siblings[safeIndex + 1]?.id ?? null) : null,
  };
}
