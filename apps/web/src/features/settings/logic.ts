export type SettingsSectionId =
  | 'general'
  | 'personalization'
  | 'memory'
  | 'mcp'
  | 'codex'
  | 'providers';

export interface SettingsNavItem {
  id: SettingsSectionId;
  group: '应用' | '数据与隐私' | '集成' | '模型端点';
  label: string;
  keywords: string;
}

export const SETTINGS_NAV_ITEMS: ReadonlyArray<SettingsNavItem> = [
  { id: 'general', group: '应用', label: '常规与外观', keywords: 'theme dark light 主题 浅色 深色 默认模型 沙盒' },
  { id: 'personalization', group: '数据与隐私', label: '个性化指令', keywords: 'nickname tone 昵称 语气 风格 指令' },
  { id: 'memory', group: '数据与隐私', label: '已保存的记忆', keywords: 'memory 长期记忆 置顶 隐私' },
  { id: 'mcp', group: '集成', label: 'MCP 服务器', keywords: 'mcp plugin 插件 探活 工具' },
  { id: 'codex', group: '模型端点', label: 'Codex 引擎状态', keywords: 'codex cli status 版本 认证' },
  { id: 'providers', group: '模型端点', label: '自定义端点', keywords: 'provider api key url 端点 模型' },
];

export const SETTINGS_GROUP_ORDER: ReadonlyArray<SettingsNavItem['group']> = [
  '应用',
  '数据与隐私',
  '集成',
  '模型端点',
];

export function filterSettingsNav(
  items: ReadonlyArray<SettingsNavItem>,
  query: string,
): SettingsNavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...items];
  }
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.keywords.toLowerCase().includes(q),
  );
}
