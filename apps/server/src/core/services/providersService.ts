import crypto from 'node:crypto';
import type {
  Provider,
  ProviderCreate,
  ProviderModelOption,
  ProviderModelsResponse,
  ProviderUpdate,
} from '@app/contracts';
import { ErrorCode, ProviderModelsResponseSchema, ProviderSchema } from '@app/contracts';
import { desc, eq } from 'drizzle-orm';
import type { AppDb } from '../db/client.js';
import { providers } from '../db/schema.js';
import { AppError } from '../http/errors.js';

export function resolveApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('env:')) {
    const envName = trimmed.slice(4).trim();
    if (!envName) {
      return '';
    }
    return process.env[envName] ?? '';
  }
  return trimmed;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('env:')) {
    return trimmed;
  }
  if (trimmed.length <= 8) {
    return '****';
  }
  const prefix = trimmed.startsWith('sk-') ? 'sk-' : trimmed.slice(0, 2);
  return `${prefix}****${trimmed.slice(-4)}`;
}

function toProviderResponse(row: typeof providers.$inferSelect): Provider {
  let models: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.modelsJson);
    if (Array.isArray(parsed)) {
      models = parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    models = [];
  }
  return ProviderSchema.parse({
    id: row.id,
    name: row.name,
    provider_type: 'codex_sdk',
    base_url: row.baseUrl,
    api_key: maskApiKey(row.apiKey),
    has_api_key: row.apiKey.trim().length > 0,
    models,
    is_default: row.isDefault === 1,
    is_enabled: row.isEnabled === 1,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

export class ProvidersService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
  }

  list(): Provider[] {
    const rows = this.db.select().from(providers).orderBy(desc(providers.isDefault), desc(providers.updatedAt)).all();
    return rows.map(toProviderResponse);
  }

  getRawById(id: string): typeof providers.$inferSelect | null {
    const row = this.db.select().from(providers).where(eq(providers.id, id)).get();
    return row ?? null;
  }

  getDefaultRaw(): typeof providers.$inferSelect | null {
    const row = this.db.select().from(providers).where(eq(providers.isDefault, 1)).get();
    return row ?? null;
  }

  create(input: ProviderCreate): Provider {
    const now = new Date().toISOString();
    const id = `prov_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.db.transaction((tx) => {
      if (input.is_default) {
        tx.update(providers).set({ isDefault: 0, updatedAt: now }).run();
      }
      tx.insert(providers)
        .values({
          id,
          name: input.name,
          providerType: 'codex_sdk',
          baseUrl: input.base_url,
          apiKey: input.api_key,
          modelsJson: JSON.stringify(input.models),
          isDefault: input.is_default ? 1 : 0,
          isEnabled: input.is_enabled ? 1 : 0,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
    const created = this.getRawById(id);
    if (!created) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read created provider', 500);
    }
    return toProviderResponse(created);
  }

  update(id: string, input: ProviderUpdate): Provider {
    const existing = this.getRawById(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Provider ${id} not found`, 404);
    }
    const now = new Date().toISOString();
    const nextApiKey =
      input.api_key === undefined || input.api_key.trim() === ''
        ? existing.apiKey
        : input.api_key.trim();

    this.db.transaction((tx) => {
      if (input.is_default === true) {
        tx.update(providers).set({ isDefault: 0, updatedAt: now }).run();
      }
      tx.update(providers)
        .set({
          name: input.name ?? existing.name,
          baseUrl: input.base_url ?? existing.baseUrl,
          apiKey: nextApiKey,
          modelsJson: input.models ? JSON.stringify(input.models) : existing.modelsJson,
          isDefault: input.is_default !== undefined ? (input.is_default ? 1 : 0) : existing.isDefault,
          isEnabled: input.is_enabled !== undefined ? (input.is_enabled ? 1 : 0) : existing.isEnabled,
          updatedAt: now,
        })
        .where(eq(providers.id, id))
        .run();
    });

    const updated = this.getRawById(id);
    if (!updated) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read updated provider', 500);
    }
    return toProviderResponse(updated);
  }

  delete(id: string): void {
    const existing = this.getRawById(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Provider ${id} not found`, 404);
    }
    this.db.delete(providers).where(eq(providers.id, id)).run();
  }

  listModels(mode: 'codex' | 'mock'): ProviderModelsResponse {
    const items: ProviderModelOption[] = [];
    const seen = new Set<string>();
    const addOption = (opt: ProviderModelOption) => {
      if (seen.has(opt.id)) return;
      seen.add(opt.id);
      items.push(opt);
    };

    const enabledProviders = this.list().filter((p) => p.is_enabled);
    for (const provider of enabledProviders) {
      for (const modelId of provider.models) {
        addOption({
          id: modelId,
          label: modelId,
          provider_id: provider.id,
          provider_name: provider.name,
        });
      }
    }

    if (mode === 'mock') {
      addOption({ id: 'mock-default', label: 'Mock Default', provider_id: null, provider_name: 'Mock Engine' });
      addOption({ id: 'mock-reasoning', label: 'Mock Reasoning', provider_id: null, provider_name: 'Mock Engine' });
    } else if (items.length === 0) {
      addOption({ id: 'codex-default', label: 'Codex Default', provider_id: null, provider_name: 'Local Codex' });
      addOption({ id: 'gpt-5', label: 'GPT-5', provider_id: null, provider_name: 'Local Codex' });
      addOption({ id: 'gpt-5-codex', label: 'GPT-5 Codex', provider_id: null, provider_name: 'Local Codex' });
    }

    return ProviderModelsResponseSchema.parse({
      default_model: items[0]?.id ?? null,
      models: items,
    });
  }
}
