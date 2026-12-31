import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { ProjectGitSummary } from '../types';

export function useProjectGit(projectId: string | null, watch: boolean) {
  const [snapshot, setSnapshot] = useState<{id: string; data: ProjectGitSummary} | null>(null);
  const [gitLoading, setLoading] = useState(false);
  const [fileRevision, setFileRevision] = useState(0);
  const request = useRef(0);
  const refreshGit = useCallback(async () => {
    if (!projectId) return;
    const id = ++request.current;
    setLoading(true);
    try {
      const data = await api.getProjectGit(projectId);
      if (id === request.current) setSnapshot({id: projectId, data});
    } catch {
      if (id === request.current) setSnapshot(null);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) {
      setSnapshot(null);
      setLoading(false);
      return;
    }
    const initial = window.setTimeout(refreshGit, 0);
    window.addEventListener('focus', refreshGit);
    return () => {
      request.current++;
      window.clearTimeout(initial);
      window.removeEventListener('focus', refreshGit);
    };
  }, [projectId, refreshGit, watch]);

  useEffect(() => {
    if (!projectId || !watch) return;
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(protocol + '//' + location.host + '/api/projects/' + encodeURIComponent(projectId) + '/watch');
    let timer: number | undefined;
    socket.onmessage = event => {
      if (JSON.parse(event.data).type !== 'fs_changed') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setFileRevision(n => n + 1);
        void refreshGit();
      }, 250);
    };
    return () => {
      window.clearTimeout(timer);
      socket.onmessage = null;
      socket.close();
    };
  }, [projectId, refreshGit, watch]);

  return { gitInfo: snapshot?.id === projectId ? snapshot.data : null, gitLoading, refreshGit, fileRevision };
}
