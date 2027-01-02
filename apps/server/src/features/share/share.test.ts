import { describe, expect, it } from 'vitest';
import { createDb } from '../../core/db/client.js';
import { SessionsService } from '../../core/services/sessionsService.js';
import { ShareService } from './service.js';

describe('ShareService snapshot isolation', () => {
  it('exports only the active branch and escapes HTML safely', () => {
    const ctx = createDb(':memory:');
    try {
      const sessions = new SessionsService(ctx.db);
      const shares = new ShareService(ctx.db, sessions);

      const s = sessions.create({
        title: 'Demo <script>alert(1)</script>',
        system_prompt: '',
        sandbox_mode: 'read_only',
        reasoning_effort: 'low',
      });
      const u1 = sessions.insertMessage({
        sessionId: s.id,
        parentId: null,
        role: 'user',
        parts: [{ type: 'text', text: 'Main branch question' }],
      });
      sessions.insertMessage({
        sessionId: s.id,
        parentId: u1.id,
        role: 'assistant',
        parts: [{ type: 'text', text: 'OLD_BRANCH_SECRET' }],
      });
      const a2 = sessions.insertMessage({
        sessionId: s.id,
        parentId: u1.id,
        role: 'assistant',
        parts: [{ type: 'text', text: 'ACTIVE_BRANCH_ANSWER' }],
      });
      sessions.setTurnState(s.id, { activeLeafId: a2.id });

      const snap = shares.createSnapshot(s.id);
      expect(snap.message_count).toBe(2);
      expect(snap.html).toContain('ACTIVE_BRANCH_ANSWER');
      expect(snap.html).not.toContain('OLD_BRANCH_SECRET');
      expect(snap.html).not.toContain('<script>alert(1)</script>');
      expect(shares.getSnapshotHtml(snap.share_id)).toBe(snap.html);
    } finally {
      ctx.close();
    }
  });
});
