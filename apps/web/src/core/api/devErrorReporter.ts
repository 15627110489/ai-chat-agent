const DEV_LOG_URL = '/api/dev/client-log';

function sendClientLog(payload: {
  level: 'info' | 'warn' | 'error';
  message: string;
  code?: string;
  module?: string;
  stack?: string;
}): void {
  try {
    void fetch(DEV_LOG_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Ignore reporting failures during shutdown or offline dev.
    });
  } catch {
    // Never throw from global error handler.
  }
}

export function installDevErrorReporter(): void {
  if (!import.meta.env.DEV) {
    return;
  }

  window.addEventListener('error', (event) => {
    sendClientLog({
      level: 'error',
      module: 'web.window',
      code: 'ERR_WEB_UNCAUGHT_ERROR',
      message: event.message || 'Uncaught window error',
      stack: event.error instanceof Error ? event.error.stack : undefined,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : undefined;
    sendClientLog({
      level: 'error',
      module: 'web.promise',
      code: 'ERR_WEB_UNHANDLED_REJECTION',
      message: message || 'Unhandled promise rejection',
      stack,
    });
  });
}
