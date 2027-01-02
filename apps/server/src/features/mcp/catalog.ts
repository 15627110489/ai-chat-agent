export interface McpCatalogTemplate {
  id: string;
  name: string;
  category: 'dev' | 'data' | 'web';
  description: string;
  transport: 'stdio' | 'http';
  command: string;
  args: string[];
  envKeys: string[];
}

export const MCP_CATALOG_TEMPLATES: ReadonlyArray<McpCatalogTemplate> = [
  {
    id: 'filesystem',
    name: 'Filesystem',
    category: 'dev',
    description: '读写并检索本地授权目录中的文件',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
    envKeys: [],
  },
  {
    id: 'git',
    name: 'Git',
    category: 'dev',
    description: '读取 Git 提交历史、Diff 与分支状态',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-git'],
    envKeys: [],
  },
  {
    id: 'github',
    name: 'GitHub',
    category: 'dev',
    description: '查询仓库、Issue 与 Pull Request',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    envKeys: ['GITHUB_PERSONAL_ACCESS_TOKEN'],
  },
  {
    id: 'sqlite',
    name: 'SQLite',
    category: 'data',
    description: '检查 SQLite 表结构并执行受控查询',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-sqlite', '--db-path', './data/app.db'],
    envKeys: [],
  },
  {
    id: 'postgres',
    name: 'PostgreSQL',
    category: 'data',
    description: '只读检视 PostgreSQL Schema 与查询分析',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-postgres'],
    envKeys: ['POSTGRES_URL'],
  },
  {
    id: 'fetch',
    name: 'Fetch',
    category: 'web',
    description: '抓取网页正文并转换为简洁 Markdown',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-fetch'],
    envKeys: [],
  },
  {
    id: 'playwright',
    name: 'Playwright',
    category: 'web',
    description: '浏览器自动化检查、截图与交互验证',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@playwright/mcp@latest'],
    envKeys: [],
  },
];
