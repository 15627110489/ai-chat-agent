import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createDb } from './client.js';
import { messages, providers, sessions, settings } from './schema.js';

describe('core sqlite db', () => {
  it('supports CRUD across core tables and cascades message deletes', () => {
    const { db, close } = createDb(':memory:');
    const now = new Date().toISOString();

    try {
      db.insert(providers)
        .values({
          id: 'prov_1',
          name: 'Default Codex',
          createdAt: now,
          updatedAt: now,
        })
        .run();

      db.insert(sessions)
        .values({
          id: 'sess_1',
          title: '新对话',
          providerId: 'prov_1',
          createdAt: now,
          updatedAt: now,
        })
        .run();

      db.insert(messages)
        .values({
          id: 'msg_1',
          sessionId: 'sess_1',
          parentId: null,
          role: 'user',
          partsJson: JSON.stringify([{ type: 'text', text: 'hello' }]),
          createdAt: now,
        })
        .run();

      db.insert(settings)
        .values({
          key: 'personalization',
          valueJson: JSON.stringify({ nickname: 'Alex' }),
          updatedAt: now,
        })
        .run();

      expect(db.select().from(providers).all()).toHaveLength(1);
      expect(db.select().from(messages).where(eq(messages.sessionId, 'sess_1')).all()).toHaveLength(
        1,
      );
      expect(db.select().from(settings).all()).toHaveLength(1);

      db.delete(sessions).where(eq(sessions.id, 'sess_1')).run();
      expect(db.select().from(messages).where(eq(messages.sessionId, 'sess_1')).all()).toHaveLength(
        0,
      );
    } finally {
      close();
    }
  });
});
