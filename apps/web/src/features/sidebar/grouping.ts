import type { SessionSummary, SessionTimeGroup } from '@app/contracts';

export interface ProjectSessionBucket {
  projectId: string;
  sessions: SessionSummary[];
}

export interface TimeSessionBucket {
  key: SessionTimeGroup;
  label: string;
  sessions: SessionSummary[];
}

export interface GroupedSidebarSessions {
  pinned: SessionSummary[];
  projects: ProjectSessionBucket[];
  recent: TimeSessionBucket[];
}

const TIME_GROUP_ORDER: ReadonlyArray<{ key: SessionTimeGroup; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'previous_7_days', label: 'Previous 7 Days' },
  { key: 'previous_30_days', label: 'Previous 30 Days' },
  { key: 'older', label: 'Older' },
];

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function classifyTimeGroup(updatedAt: string, now: Date): SessionTimeGroup {
  const target = new Date(updatedAt);
  if (Number.isNaN(target.getTime())) {
    return 'older';
  }
  const diffDays = Math.floor((startOfLocalDay(now) - startOfLocalDay(target)) / 86_400_000);
  if (diffDays <= 0) {
    return 'today';
  }
  if (diffDays === 1) {
    return 'yesterday';
  }
  if (diffDays <= 7) {
    return 'previous_7_days';
  }
  if (diffDays <= 30) {
    return 'previous_30_days';
  }
  return 'older';
}

function filterAndSort(sessions: SessionSummary[], query?: string): SessionSummary[] {
  const trimmed = (query ?? '').trim().toLowerCase();
  return sessions
    .filter((session) => !session.is_archived)
    .filter((session) => !trimmed || session.title.toLowerCase().includes(trimmed))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function groupSessionsForSidebar(
  sessions: SessionSummary[],
  options?: { now?: Date; query?: string },
): GroupedSidebarSessions {
  const now = options?.now ?? new Date();
  const visible = filterAndSort(sessions, options?.query);

  const pinned: SessionSummary[] = [];
  const projectMap = new Map<string, SessionSummary[]>();
  const timeMap = new Map<SessionTimeGroup, SessionSummary[]>();

  for (const session of visible) {
    if (session.is_pinned) {
      pinned.push(session);
      continue;
    }
    if (session.project_id) {
      const list = projectMap.get(session.project_id) ?? [];
      list.push(session);
      projectMap.set(session.project_id, list);
      continue;
    }
    const bucketKey = classifyTimeGroup(session.updated_at, now);
    const list = timeMap.get(bucketKey) ?? [];
    list.push(session);
    timeMap.set(bucketKey, list);
  }

  const projects: ProjectSessionBucket[] = Array.from(projectMap.entries()).map(
    ([projectId, list]) => ({ projectId, sessions: list }),
  );

  const recent: TimeSessionBucket[] = [];
  for (const group of TIME_GROUP_ORDER) {
    const list = timeMap.get(group.key);
    if (list && list.length > 0) {
      recent.push({ key: group.key, label: group.label, sessions: list });
    }
  }

  return { pinned, projects, recent };
}

export function groupCodexSessions(
  sessions: SessionSummary[],
  query?: string,
  activeSessionId?: string | null,
  isStreaming?: boolean,
): { activeTasks: SessionSummary[]; worktreeSessions: SessionSummary[] } {
  const visible = filterAndSort(sessions, query);
  const activeTasks: SessionSummary[] = [];
  const worktreeSessions: SessionSummary[] = [];

  for (const session of visible) {
    if (isStreaming && session.id === activeSessionId) {
      activeTasks.push(session);
    } else {
      worktreeSessions.push(session);
    }
  }

  return { activeTasks, worktreeSessions };
}
