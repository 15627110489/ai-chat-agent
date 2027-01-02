import crypto from 'node:crypto';
import type { Message } from '@app/contracts';
import { ErrorCode } from '@app/contracts';
import { eq, sql } from 'drizzle-orm';
import type { AppDb } from '../../core/db/client.js';
import { AppError } from '../../core/http/errors.js';
import { getActiveBranchPath } from '../../core/services/messageTree.js';
import type { SessionsService } from '../../core/services/sessionsService.js';
import { SHARE_DDL, shareSnapshots } from './schema.js';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function messageText(msg: Message): string {
  return msg.parts
    .map((p) => {
      if (p.type === 'text') return p.text;
      if (p.type === 'reasoning') return `[思考过程]\n${p.text}`;
      if (p.type === 'tool') return `[工具调用: ${p.name}]`;
      if (p.type === 'canvas_patch') return `[Canvas: ${p.title}]`;
      return `[附件: ${p.filename}]`;
    })
    .join('\n\n');
}

export function renderSnapshotHtml(title: string, messages: Message[], createdAt: string): string {
  const rows = messages
    .map((msg) => {
      const isUser = msg.role === 'user';
      const body = escapeHtml(messageText(msg));
      return `<article class="msg ${isUser ? 'user' : 'assistant'}"><div class="role">${
        isUser ? '用户' : '助手'
      }</div><div class="content">${body}</div></article>`;
    })
    .join('\n');

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8" /><title>${escapeHtml(
    title,
  )}</title><style>
body{margin:0;background:#fff;color:#0d0d0d;font:14.5px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;}
main{max-width:740px;margin:0 auto;padding:40px 24px;}
header{border-bottom:1px solid #ececec;padding-bottom:16px;margin-bottom:24px;}
h1{font-size:22px;margin:0 0 6px;}
.meta{color:#8e8e93;font-size:12px;}
.msg{margin:0 0 18px;}
.role{font-size:11px;color:#8e8e93;margin-bottom:4px;}
.content{white-space:pre-wrap;word-break:break-word;}
.msg.user{display:flex;flex-direction:column;align-items:flex-end;}
.msg.user .content{background:#eaf2ff;border-radius:18px;padding:10px 16px;max-width:72%;}
</style></head><body><main><header><h1>${escapeHtml(title)}</h1><div class="meta">只读会话快照 · ${escapeHtml(
    createdAt,
  )}</div></header>${rows}</main></body></html>`;
}

export class ShareService {
  private readonly db: AppDb;
  private readonly sessions: SessionsService;

  constructor(db: AppDb, sessions: SessionsService) {
    this.db = db;
    this.sessions = sessions;
    for (const stmt of SHARE_DDL) {
      this.db.run(sql.raw(stmt));
    }
  }

  createSnapshot(sessionId: string): {
    share_id: string;
    title: string;
    url: string;
    html: string;
    message_count: number;
    created_at: string;
  } {
    const detail = this.sessions.getDetail(sessionId);
    const branch = getActiveBranchPath(detail.messages, detail.active_leaf_id);
    const id = `shr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const html = renderSnapshotHtml(detail.title, branch, createdAt);

    this.db
      .insert(shareSnapshots)
      .values({ id, sessionId: detail.id, title: detail.title, html, createdAt })
      .run();

    return {
      share_id: id,
      title: detail.title,
      url: `/api/shares/${id}`,
      html,
      message_count: branch.length,
      created_at: createdAt,
    };
  }

  getSnapshotHtml(shareId: string): string {
    const row = this.db.select().from(shareSnapshots).where(eq(shareSnapshots.id, shareId)).get();
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Share snapshot ${shareId} not found`, 404);
    }
    return row.html;
  }
}
