import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const providers = sqliteTable('providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  providerType: text('provider_type').notNull().default('codex_sdk'),
  baseUrl: text('base_url').notNull().default(''),
  apiKey: text('api_key').notNull().default(''),
  modelsJson: text('models_json').notNull().default('[]'),
  isDefault: integer('is_default').notNull().default(0),
  isEnabled: integer('is_enabled').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull().default('新对话'),
    projectId: text('project_id'),
    providerId: text('provider_id'),
    model: text('model'),
    systemPrompt: text('system_prompt').notNull().default(''),
    sandboxMode: text('sandbox_mode').notNull().default('read_only'),
    reasoningEffort: text('reasoning_effort').notNull().default('low'),
    activeLeafId: text('active_leaf_id'),
    codexThreadId: text('codex_thread_id'),
    compactedSummary: text('compacted_summary').notNull().default(''),
    isPinned: integer('is_pinned').notNull().default(0),
    isArchived: integer('is_archived').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_sessions_updated_at').on(table.updatedAt)],
);

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    parentId: text('parent_id'),
    role: text('role').notNull(),
    partsJson: text('parts_json').notNull().default('[]'),
    providerId: text('provider_id'),
    model: text('model'),
    modelId: text('model_id'),
    usageJson: text('usage_json'),
    turnId: text('turn_id'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_messages_session_created').on(table.sessionId, table.createdAt),
    index('idx_messages_parent_id').on(table.parentId),
  ],
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id'),
    projectId: text('project_id'),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storagePath: text('storage_path').notNull(),
    extractedText: text('extracted_text').notNull().default(''),
    isImage: integer('is_image').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_attachments_session_id').on(table.sessionId)],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});
