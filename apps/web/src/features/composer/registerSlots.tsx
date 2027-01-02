import { slotRegistry } from '../../core/slots/registry';
import { ReasoningSlider } from './components/ReasoningSlider';
import { TempChatToggle } from './components/TempChatToggle';

let registered = false;

export function registerComposerSlots(): void {
  if (registered) {
    return;
  }
  registered = true;
  slotRegistry.register('input-toolbar', {
    id: 'composer.reasoning-slider',
    label: '推理强度',
    order: 10,
    render: () => <ReasoningSlider />,
  });
  slotRegistry.register('input-toolbar', {
    id: 'composer.temp-chat',
    label: '临时对话',
    order: 20,
    render: () => <TempChatToggle />,
  });
}
