import type { ReactNode } from 'react';

export interface SlotItem {
  id: string;
  label: string;
  order?: number;
  render: () => ReactNode;
}

class UISlotRegistry {
  private readonly slots = {
    'input-toolbar': new Map<string, SlotItem>(),
    'workbench-panel': new Map<string, SlotItem>(),
    'settings-tab': new Map<string, SlotItem>(),
  };

  register(name: keyof typeof this.slots, item: SlotItem): void {
    this.slots[name].set(item.id, item);
  }

  getAll(name: keyof typeof this.slots): SlotItem[] {
    return Array.from(this.slots[name].values()).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }
}

export const slotRegistry = new UISlotRegistry();
