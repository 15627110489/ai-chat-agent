import type { ToolRiskLevel } from '@app/contracts';

const HIGH_RISK_PATTERN = /(delete|remove|drop|rm|destroy|exec|shell|sudo|push|deploy|write_file|format)/i;
const MEDIUM_RISK_PATTERN = /(write|edit|update|patch|create|install|fetch|http|post|put)/i;

export function classifyToolRisk(toolName: string): ToolRiskLevel {
  const normalized = toolName.trim();
  if (HIGH_RISK_PATTERN.test(normalized)) {
    return 'high';
  }
  if (MEDIUM_RISK_PATTERN.test(normalized)) {
    return 'medium';
  }
  return 'low';
}

export function parseKeyValueLines(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    const idx = trimmed.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (key) {
      out[key] = val;
    }
  }
  return out;
}
