import { describe, expect, it } from 'vitest';
import { createDb } from '../../core/db/client.js';
import { McpService } from './service.js';

describe('McpService', () => {
  it('masks secrets, preserves masked values on update, and exports only enabled configs', async () => {
    const ctx = createDb(':memory:');
    try {
      const service = new McpService(ctx.db);
      const stdio = service.create({
        name: 'Local FS',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-filesystem'],
        url: '',
        headers: {},
        env: { API_TOKEN: 'super-secret-value' },
        is_enabled: true,
      });
      const disabledHttp = service.create({
        name: 'Remote Search',
        transport: 'http',
        command: '',
        args: [],
        url: 'ftp://invalid.local',
        headers: { Authorization: 'Bearer xyz' },
        env: {},
        is_enabled: false,
      });

      expect(stdio.env.API_TOKEN).toBe('****');
      expect(disabledHttp.headers.Authorization).toBe('****');

      const updated = service.update(stdio.id, {
        name: 'Local FS v2',
        env: { API_TOKEN: '****' },
      });
      expect(updated.name).toBe('Local FS v2');
      expect(updated.env.API_TOKEN).toBe('****');

      const enabled = service.getEnabledEngineConfigs();
      expect(enabled).toHaveLength(1);
      expect(enabled[0]?.id).toBe(stdio.id);
      expect(enabled[0]?.env?.API_TOKEN).toBe('super-secret-value');

      const stdioProbe = await service.probe(stdio.id);
      expect(stdioProbe.ok).toBe(true);

      const badUrlProbe = await service.probe(disabledHttp.id);
      expect(badUrlProbe.ok).toBe(false);

      service.delete(disabledHttp.id);
      expect(service.list()).toHaveLength(1);
    } finally {
      ctx.close();
    }
  });
});
