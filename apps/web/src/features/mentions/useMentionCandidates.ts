import type { SessionSummary } from '@app/contracts';
import { useEffect, useState } from 'react';
import { extractMentionQuery, type MentionItem } from './logic';

interface SearchFileEntry {
  name: string;
  path: string;
}

export function useMentionCandidates(params: {
  draftText: string;
  projectId: string | null;
  sessions: SessionSummary[];
  searchProjectFiles: (projectId: string, query: string) => Promise<SearchFileEntry[]>;
}) {
  const { draftText, projectId, sessions, searchProjectFiles } = params;
  const query = extractMentionQuery(draftText);
  const [items, setItems] = useState<MentionItem[]>([]);

  useEffect(() => {
    if (query === null) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const needle = query.trim().toLowerCase();
    const sessionMatches: MentionItem[] = sessions
      .filter((s) => !s.is_archived)
      .filter((s) => !needle || s.title.toLowerCase().includes(needle))
      .slice(0, 6)
      .map((s) => ({
        id: `session:${s.id}`,
        kind: 'session' as const,
        label: s.title,
        sessionId: s.id,
      }));

    if (!projectId) {
      setItems(sessionMatches);
      return;
    }

    void searchProjectFiles(projectId, query)
      .then((files) => {
        if (cancelled) return;
        const fileMatches: MentionItem[] = files.slice(0, 10).map((f) => ({
          id: `file:${f.path}`,
          kind: 'file' as const,
          label: f.path,
          refPath: f.path,
        }));
        setItems([...fileMatches, ...sessionMatches]);
      })
      .catch(() => {
        if (!cancelled) setItems(sessionMatches);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, query, searchProjectFiles, sessions]);

  return { mentionQuery: query, mentionCandidates: items };
}
