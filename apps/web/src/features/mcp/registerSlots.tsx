import { slotRegistry } from '../../core/slots/registry';
import { McpSettingsTab } from './components/McpSettingsTab';

let registered = false;

export function registerMcpSlots(): void {
  if (registered) {
    return;
  }
  registered = true;
  slotRegistry.register('settings-tab', {
    id: 'mcp',
    label: 'MCP 插件',
    order: 30,
    render: () => <McpSettingsTab />,
  });
}
