import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { generateDesktopToken } from '../security/policy.js';

export interface ManagedServerOptions {
  host?: string;
  port?: number;
  serverEntryPath: string;
}

export class ServerManager {
  public readonly host: string;
  public readonly port: number;
  public readonly token: string;
  public readonly baseUrl: string;
  private child: ChildProcess | null = null;
  private readonly serverEntryPath: string;

  constructor(options: ManagedServerOptions) {
    this.host = options.host ?? '127.0.0.1';
    this.port = options.port ?? 8000;
    this.token = generateDesktopToken();
    this.baseUrl = `http://${this.host}:${this.port}`;
    this.serverEntryPath = path.resolve(options.serverEntryPath);
  }

  async start(): Promise<void> {
    if (this.child) {
      return;
    }
    this.child = spawn(process.execPath, [this.serverEntryPath], {
      env: {
        ...process.env,
        HOST: this.host,
        PORT: String(this.port),
        DESKTOP_AUTH_TOKEN: this.token,
      },
      stdio: 'inherit',
    });

    this.child.once('exit', () => {
      this.child = null;
    });

    await this.waitForHealth(15_000);
  }

  private async waitForHealth(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`${this.baseUrl}/api/health`);
        if (res.ok) {
          return;
        }
      } catch {
        // Server is still booting; retry briefly.
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`Embedded server did not become ready at ${this.baseUrl}`);
  }

  stop(): void {
    if (this.child && !this.child.killed) {
      this.child.kill();
      this.child = null;
    }
  }
}
