import { slotRegistry } from '../../core/slots/registry';
import { ProjectFilesPanel } from './components/ProjectFilesPanel';

let registered = false;

export function registerProjectsSlots(): void {
  if (registered) {
    return;
  }
  registered = true;
  slotRegistry.register('workbench-panel', {
    id: 'files',
    label: 'Files',
    order: 20,
    render: () => <ProjectFilesPanel />,
  });
}
