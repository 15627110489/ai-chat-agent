import { ReasoningEffortSchema, SandboxModeSchema } from '@app/contracts';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from '../db/client.js';
import { settings } from '../db/schema.js';

export const PersonalizationSettingsSchema = z.object({
  nickname: z.string().max(80).default(''),
  tone: z.enum(['concise', 'balanced', 'detailed', 'friendly']).default('balanced'),
  custom_instructions: z.string().max(4000).default(''),
  default_sandbox_mode: SandboxModeSchema.default('read_only'),
  default_reasoning_effort: ReasoningEffortSchema.default('low'),
});

export type PersonalizationSettings = z.infer<typeof PersonalizationSettingsSchema>;

export const PersonalizationUpdateSchema = PersonalizationSettingsSchema.partial();

const PERSONALIZATION_KEY = 'personalization';

export class SettingsService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
  }

  getPersonalization(): PersonalizationSettings {
    const row = this.db.select().from(settings).where(eq(settings.key, PERSONALIZATION_KEY)).get();
    if (!row) {
      return PersonalizationSettingsSchema.parse({});
    }
    try {
      const parsed: unknown = JSON.parse(row.valueJson);
      return PersonalizationSettingsSchema.parse(parsed);
    } catch {
      return PersonalizationSettingsSchema.parse({});
    }
  }

  updatePersonalization(patch: z.infer<typeof PersonalizationUpdateSchema>): PersonalizationSettings {
    const current = this.getPersonalization();
    const next = PersonalizationSettingsSchema.parse({ ...current, ...patch });
    const now = new Date().toISOString();
    const valueJson = JSON.stringify(next);

    this.db
      .insert(settings)
      .values({ key: PERSONALIZATION_KEY, valueJson, updatedAt: now })
      .onConflictDoUpdate({
        target: settings.key,
        set: { valueJson, updatedAt: now },
      })
      .run();

    return next;
  }
}
