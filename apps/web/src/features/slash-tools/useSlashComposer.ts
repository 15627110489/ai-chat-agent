import type { SlashToolId } from '@app/contracts';
import { useState, type KeyboardEvent } from 'react';
import {
  cycleSlashIndex,
  DEFAULT_SLASH_TOOLS,
  extractSlashQuery,
  filterSlashActions,
  filterSlashTools,
} from './logic';
import { useSlashToolsStore } from './store';

export function useSlashComposer() {
  const [draftText, setDraftText] = useState('');
  const {
    selectedTools,
    manualOpen,
    highlightedIndex,
    addTool,
    removeTool,
    clearTools,
    setManualOpen,
    toggleManualOpen,
    setHighlightedIndex,
  } = useSlashToolsStore();

  const slashQuery = extractSlashQuery(draftText);
  const filteredTools =
    slashQuery !== null
      ? filterSlashTools(DEFAULT_SLASH_TOOLS, slashQuery)
      : manualOpen
        ? [...DEFAULT_SLASH_TOOLS]
        : [];
  const filteredActions =
    slashQuery !== null
      ? filterSlashActions(slashQuery)
      : manualOpen
        ? filterSlashActions('')
        : [];
  const isMenuVisible =
    (filteredTools.length > 0 || filteredActions.length > 0) && (slashQuery !== null || manualOpen);
  const safeIndex = filteredTools.length > 0 ? highlightedIndex % filteredTools.length : 0;

  const selectTool = (id: SlashToolId) => {
    addTool(id);
    if (slashQuery !== null) {
      setDraftText('');
    }
  };

  const handleBeforeKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!isMenuVisible) {
      return false;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex(cycleSlashIndex(safeIndex, filteredTools.length, 1));
      return true;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex(cycleSlashIndex(safeIndex, filteredTools.length, -1));
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      const target = filteredTools[safeIndex];
      if (target) {
        event.preventDefault();
        selectTool(target.id);
        return true;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setManualOpen(false);
      if (slashQuery !== null) {
        setDraftText('');
      }
      return true;
    }
    return false;
  };

  return {
    draftText,
    setDraftText,
    selectedTools,
    isMenuVisible,
    filteredTools,
    filteredActions,
    highlightedIndex: safeIndex,
    setHighlightedIndex,
    toggleManualOpen,
    selectTool,
    removeTool,
    clearTools,
    handleBeforeKeyDown,
  };
}
