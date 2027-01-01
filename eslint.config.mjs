import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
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
  // 2. 后端垂直切片隔离红线：禁止 features/<A> 跨目录导入 features/<B>
  {
    files: ['apps/server/src/features/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../../*', '../*', '**/features/*/**'],
              message:
                '垂直切片之间严禁互相直接导入；请通过 core/ 注册表或 @app/contracts 解耦。',
            },
          ],
        },
      ],
    },
  },
  // 3. 前端垂直切片隔离红线：禁止前端 features 跨切片直接导入
  {
    files: ['apps/web/src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*', '**/features/*/**'],
              message:
                '前端垂直切片之间严禁互相直接导入；请通过 core/ UI Slot 注册表协作。',
            },
          ],
        },
      ],
    },
  },
  // 测试文件放宽行数限制，便于编写完整断言场景
  {
    files: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: {
      'max-lines': ['warn', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
);
