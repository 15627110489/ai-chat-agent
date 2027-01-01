import type { MessagePart, MessageUsage, SSEEvent } from '@app/contracts';

export class PartAccumulator {
  public readonly parts: MessagePart[] = [];
  public reasoningText = '';
  public answerText = '';
  public usage: MessageUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  public codexThreadId: string | null = null;

  apply(event: SSEEvent): void {
    if (event.type === 'reasoning') {
      this.reasoningText += event.content;
      this.upsertTextPart('reasoning', this.reasoningText);
    } else if (event.type === 'delta') {
      this.answerText += event.content;
      this.upsertTextPart('text', this.answerText);
    } else if (event.type === 'tool_call') {
      this.parts.push({
        type: 'tool',
        callId: event.call_id,
        name: event.name,
        arguments: event.arguments,
        status: 'running',
      });
    } else if (event.type === 'tool_result') {
      const existing = this.parts.find(
        (part) => part.type === 'tool' && part.callId === event.call_id,
      );
      if (existing && existing.type === 'tool') {
        existing.output = event.output;
        existing.status = event.is_error ? 'error' : 'completed';
      } else {
        this.parts.push({
          type: 'tool',
          callId: event.call_id,
          name: event.name,
          arguments: {},
          output: event.output,
          status: event.is_error ? 'error' : 'completed',
        });
      }
    } else if (event.type === 'canvas_patch') {
      this.parts.push({
        type: 'canvas_patch',
        artifactId: event.artifact_id,
        title: event.title,
        language: event.language,
        operation: event.operation,
        content: event.content,
      });
    } else if (event.type === 'done') {
      this.usage = event.usage;
      this.codexThreadId = event.codex_thread_id;
    }
  }

  hasPersistableContent(): boolean {
    return this.parts.length > 0;
  }

  private upsertTextPart(type: 'reasoning' | 'text', text: string): void {
    const last = this.parts.at(-1);
    if (last && last.type === type) {
      last.text = text;
    } else {
      this.parts.push({ type, text });
    }
  }
}
