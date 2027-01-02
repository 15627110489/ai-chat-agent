import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), '.artifacts', 'ui-check');

const VIEWPORTS = [
  { name: 'desktop-1280x820', width: 1280, height: 820 },
  { name: 'compact-960x640', width: 960, height: 640 },
] as const;

const THEMES = ['dark', 'light'] as const;

function composerInput(page: Page): Locator {
  return page.locator('[data-testid="composer-input"], [data-testid="chat-input"]').first();
}

function sendBtn(page: Page): Locator {
  return page.locator('[data-testid="composer-send-btn"], [data-testid="send-button"]').first();
}

function newChatBtn(page: Page): Locator {
  return page.locator('[data-testid="new-chat-btn"], [data-testid="new-session-button"]').first();
}

function reasoningLocator(page: Page): Locator {
  return page.locator('[data-testid="reasoning-card"], [data-testid="reasoning-toggle"]').first();
}

async function sendPrompt(page: Page, text: string): Promise<void> {
  const input = composerInput(page);
  await expect(input).toBeVisible();
  await input.fill(text);
  await sendBtn(page).click();
  await expect(sendBtn(page)).toBeVisible({ timeout: 15_000 });
}

async function assertNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `[${label}] 页面出现横向溢出 (${overflow}px)`).toBeLessThanOrEqual(0);
}

test.describe('链路 C：MOCK_ENGINE=1 确定性回放与四宫格视觉自检', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];

  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test.beforeEach(async ({ page }) => {
    consoleErrors = [];
    pageErrors = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(composerInput(page)).toBeVisible();
  });

  test.afterEach(() => {
    expect(consoleErrors, `Console 出现报错:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `页面出现未捕获异常:\n${pageErrors.join('\n')}`).toEqual([]);
  });

  test('跑通 4 个确定性剧本、键盘聚焦检查与双主题×双视口截图', async ({ page }) => {
    // 1. /mock-reasoning：思考链折叠卡 + Markdown 表格与代码块
    await sendPrompt(page, '/mock-reasoning');
    await expect(reasoningLocator(page)).toBeVisible();
    await expect(page.getByText('思考完成')).toBeVisible();

    // 2. /mock-tools：工具调用折叠卡片
    await sendPrompt(page, '/mock-tools');
    await expect(page.getByTestId('tool-card').first()).toBeVisible();
    await expect(page.getByText('workspace.list_files')).toBeVisible();

    // 3. /mock-canvas：右侧工作台 / Canvas 产物触发
    await sendPrompt(page, '/mock-canvas');
    await expect(page.getByText('Greeting Helper').first()).toBeVisible();

    // 4. 键盘可访问性检查：Tab 聚焦存在活跃焦点元素
    await page.keyboard.press('Tab');
    const activeTag = await page.evaluate(() => document.activeElement?.tagName ?? 'BODY');
    expect(activeTag).not.toBe('BODY');

    // 5. 四宫格截图与零横向溢出断言（1280x820 & 960x640 × dark & light）
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const theme of THEMES) {
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);
        await page.waitForTimeout(150);
        const tag = `${vp.name}-${theme}`;
        await assertNoHorizontalOverflow(page, tag);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `${tag}.png`),
          fullPage: false,
        });
      }
    }

    // 6. /mock-error：验证中途断流错误横幅正常展示且无未捕获异常
    await newChatBtn(page).click();
    await sendPrompt(page, '/mock-error');
    await expect(page.getByText('Mock 模拟中途断流失败')).toBeVisible();
  });
});
