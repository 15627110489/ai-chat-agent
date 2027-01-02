export type MentionKind = 'file' | 'session';

export interface MentionItem {
  id: string;
  kind: MentionKind;
  label: string;
  refPath?: string;
  sessionId?: string;
}

export function extractMentionQuery(text: string): string | null {
  const match = text.match(/(?:^|\s)@([^\s@]*)$/);
  return match ? (match[1] ?? '') : null;
}

export function stripTrailingMention(text: string): string {
  return text.replace(/(?:^|\s)@[^\s@]*$/, (matched) => (matched.startsWith(' ') ? ' ' : ''));
}
