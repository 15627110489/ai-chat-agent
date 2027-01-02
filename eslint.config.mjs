import path from 'node:path';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/;
const FUNC_COLOR_RE = /\b(?:rgb|rgba|hsl|hsla)\s*\(/;
const ARBITRARY_PX_RE = /\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|top|right|bottom|left)-\[\d+px\]/;
const SLICE_FILE_RE = /\/apps\/(web|server|desktop)\/src\/features\/([^/]+)\//;

const NODE_GLOBALS = {
  process: 'readonly',
  console: 'readonly',
  Buffer: 'readonly',
  URL: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
};

const architecturePlugin = {
  rules: {
    'no-cross-slice-imports': {
      meta: {
        type: 'problem',
        docs: {
          description:
            '允许同切片内部相对导入与导入 core/，严禁 features/<A> 直接导入 features/<B> 或跨 app 导入',
        },
        messages: {
          crossSlice:
            '垂直切片隔离违规：当前切片 "{{currentSlice}}" 严禁直接导入另一切片 "{{targetSlice}}"，请通过 core/ 注册表或 @app/contracts 解耦。',
          crossApp:
            '应用边界违规：当前应用 "apps/{{currentApp}}" 严禁通过相对路径跨应用导入 "{{importSource}}"。',
        },
        schema: [],
      },
      create(context) {
        const rawFilename = (context.filename ?? context.getFilename()).replace(/\\/g, '/');
        const fileMatch = rawFilename.match(SLICE_FILE_RE);
        if (!fileMatch) return {};
        const [, currentApp, currentSlice] = fileMatch;
        const fileDir = path.posix.dirname(rawFilename);

        function checkSource(node, importSource) {
          if (typeof importSource !== 'string' || !importSource) return;
          if (importSource.startsWith('.')) {
            const resolved = `${path.posix.resolve(fileDir, importSource)}/`;
            const appPrefix = `/apps/${currentApp}/src/`;
            if (!resolved.includes(appPrefix)) {
              context.report({
                node,
                messageId: 'crossApp',
                data: { currentApp, importSource },
              });
              return;
            }
            const targetMatch = resolved.match(SLICE_FILE_RE);
            if (targetMatch && targetMatch[2] !== currentSlice) {
              context.report({
                node,
                messageId: 'crossSlice',
                data: { currentSlice, targetSlice: targetMatch[2] },
              });
            }
            return;
          }
          const nonRelSlice = importSource.match(/(?:^|\/)features\/([^/]+)(?:\/|$)/);
          if (nonRelSlice && nonRelSlice[1] !== currentSlice) {
            context.report({
              node,
              messageId: 'crossSlice',
              data: { currentSlice, targetSlice: nonRelSlice[1] },
            });
          }
        }

        return {
          ImportDeclaration(node) {
            checkSource(node, node.source?.value);
          },
          ExportNamedDeclaration(node) {
            if (node.source) checkSource(node, node.source.value);
          },
          ExportAllDeclaration(node) {
            if (node.source) checkSource(node, node.source.value);
          },
          ImportExpression(node) {
            if (node.source?.type === 'Literal') {
              checkSource(node, node.source.value);
            }
          },
        };
      },
    },
  },
};

const designTokensPlugin = {
  rules: {
    'no-hardcoded-tokens': {
      meta: {
        type: 'problem',
        docs: {
          description: '禁止在前端业务切片中硬编码色值或非 4px 栅格魔法像素，必须使用 tokens.css 语义变量',
        },
        messages: {
          hardcodedColor:
            '禁止硬编码颜色 "{{value}}"，请改用 apps/web/src/core/styles/tokens.css 中的 var(--*) 语义变量。',
          arbitraryPx:
            '禁止使用魔法像素间距 "{{value}}"，请改用 Tailwind 4px 标准栅格或 chatgpt-tokens.md 规范 Token。',
        },
        schema: [],
      },
      create(context) {
        function checkText(node, raw) {
          if (typeof raw !== 'string' || raw.length === 0) return;
          const hexMatch = raw.match(HEX_COLOR_RE);
          if (hexMatch) {
            context.report({ node, messageId: 'hardcodedColor', data: { value: hexMatch[0] } });
            return;
          }
          const fnMatch = raw.match(FUNC_COLOR_RE);
          if (fnMatch) {
            context.report({ node, messageId: 'hardcodedColor', data: { value: fnMatch[0] } });
            return;
          }
          const pxMatch = raw.match(ARBITRARY_PX_RE);
          if (pxMatch) {
            context.report({ node, messageId: 'arbitraryPx', data: { value: pxMatch[0] } });
          }
        }
        return {
          Literal(node) {
            if (typeof node.value === 'string') {
              checkText(node, node.value);
            }
          },
          TemplateElement(node) {
            checkText(node, node.value?.raw ?? '');
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/.artifacts/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // 0. Node 脚本与根配置文件全局变量声明（防止 scripts/*.mjs 报 process/console no-undef）
  {
    files: ['scripts/**/*.mjs', '*.config.{ts,mjs}', 'apps/**/*.config.{ts,mjs}'],
    languageOptions: {
      globals: NODE_GLOBALS,
    },
  },
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}', 'e2e/**/*.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 10,
        },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // 1. 引擎防腐层红线：禁止业务代码直接导入 @openai/codex-sdk
  {
    files: ['apps/server/src/**/*.ts'],
    ignores: ['apps/server/src/core/engine/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@openai/codex-sdk',
              message:
                '禁止在业务代码或路由中直接导入 @openai/codex-sdk，请通过 core/engine/types.ts 的 AgentEngine 接口调用。',
            },
          ],
        },
      ],
    },
  },
  // 2. 后端与桌面端垂直切片隔离（放行同切片子目录与 ../../core/*，精准封杀跨切片 features/<B>）
  {
    files: ['apps/server/src/features/**/*.ts', 'apps/desktop/src/features/**/*.ts'],
    plugins: {
      architecture: architecturePlugin,
    },
    rules: {
      'architecture/no-cross-slice-imports': 'error',
    },
  },
  // 3. 前端垂直切片隔离 + 视觉 Token 死锁红线
  {
    files: ['apps/web/src/features/**/*.{ts,tsx}'],
    plugins: {
      architecture: architecturePlugin,
      design: designTokensPlugin,
    },
    rules: {
      'architecture/no-cross-slice-imports': 'error',
      'design/no-hardcoded-tokens': 'error',
    },
  },
  // 测试文件放宽行数上限
  {
    files: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: {
      'max-lines': ['warn', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
);
