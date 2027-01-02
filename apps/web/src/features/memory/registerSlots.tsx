import { slotRegistry } from '../../core/slots/registry';
import { MemorySettingsTab } from './components/MemorySettingsTab';

let registered = false;

export function registerMemorySlots(): void {
  if (registered) {
    return;
  }
  registered = true;
  slotRegistry.register('settings-tab', {
    id: 'memory',
    label: '长期记忆',
    order: 20,
    render: () => <MemorySettingsTab />,
  });
}
