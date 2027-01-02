import { getDesktopAuthHeaders } from '../../core/api/desktopToken';

export interface ShareSnapshotResponse {
  share_id: string;
  title: string;
  url: string;
  html: string;
  message_count: number;
  created_at: string;
}

export async function createShareSnapshot(sessionId: string): Promise<ShareSnapshotResponse> {
  const authHeaders = await getDesktopAuthHeaders();
  const response = await fetch(`/api/sessions/${sessionId}/share-snapshot`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw new Error(`创建分享快照失败 (${response.status})`);
  }
  return (await response.json()) as ShareSnapshotResponse;
}

export function extractSharePreview(messages: ReadonlyArray<{ role: string; parts: ReadonlyArray<{ type: string; text?: string }> }>): {
  firstUserText: string;
  firstAssistantText: string;
} {
  const getText = (msg?: { parts: ReadonlyArray<{ type: string; text?: string }> }) =>
    (msg?.parts ?? [])
      .filter((p) => p.type === 'text' && p.text)
      .map((p) => p.text)
      .join(' ')
      .trim()
      .slice(0, 180);

  return {
    firstUserText: getText(messages.find((m) => m.role === 'user')),
    firstAssistantText: getText(messages.find((m) => m.role === 'assistant')),
  };
}
