import { SSEEventSchema, type ChatRequest, type SSEEvent } from '@app/contracts';
import { getDesktopAuthHeaders } from './desktopToken';

export async function streamChat(
  sessionId: string,
  payload: ChatRequest,
  options: {
    signal: AbortSignal;
    temporaryChat?: boolean;
    onEvent: (event: SSEEvent) => void;
  },
): Promise<void> {
  const headers: Record<string, string> = {
    ...(await getDesktopAuthHeaders()),
    'Content-Type': 'application/json',
  };
  if (options.temporaryChat) {
    headers['X-Temporary-Chat'] = '1';
  }
  const response = await fetch(`/api/sessions/${sessionId}/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!response.ok) {
    const rawText = await response.text();
    let message = `请求失败 (${response.status})`;
    try {
      const parsed = JSON.parse(rawText) as { code?: string; message?: string };
      if (parsed.message) {
        message = parsed.code ? `${parsed.code}: ${parsed.message}` : parsed.message;
      }
    } catch {
      if (rawText) {
        message = rawText;
      }
    }
    throw new Error(message);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('响应不支持流式读取');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      for (const line of frame.split('\n')) {
        if (!line.startsWith('data:')) {
          continue;
        }
        const rawJson = line.slice(5).trim();
        if (!rawJson) {
          continue;
        }
        try {
          const parsed = SSEEventSchema.safeParse(JSON.parse(rawJson));
          if (parsed.success) {
            options.onEvent(parsed.data);
          }
        } catch {
          // Skip malformed SSE chunks gracefully.
        }
      }
    }
  }
}
