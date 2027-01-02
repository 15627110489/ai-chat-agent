import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const shareSnapshots = sqliteTable('share_snapshots', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  title: text('title').notNull(),
  html: text('html').notNull(),
  createdAt: text('created_at').notNull(),
});

export const SHARE_DDL = [
  `CREATE TABLE IF NOT EXISTS share_snapshots (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    title TEXT NOT NULL,
    html TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
];
