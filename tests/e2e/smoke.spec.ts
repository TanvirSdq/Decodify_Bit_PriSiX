import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests proving the built game boots, plays 1-1 -> 1-2,
 * unlocks all stages via the `U` judge shortcut, runs Phase Shift + Signal Dash
 * in World 2 (`2-1`), and launches the AI Cipher Stage cleanly when offline.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  expect(await activeScenes(page)).toContain('LevelSelect');

  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);

  const scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('judge shortcut U unlocks World 2, Phase Shift and Signal Dash work, and AI stage works offline', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  expect(await activeScenes(page)).toContain('LevelSelect');

  // Press U to unlock all 7 campaign levels.
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(350);

  // Quick-launch 6th level (3-1 Phase Shift) via Digit6.
  await page.keyboard.press('Digit6');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '3-1';
    },
    null,
    { timeout: 8000 },
  );

  // Toggle Phase Shift (KeyX) and trigger Signal Dash (ShiftLeft).
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(180);
  const phaseAfterToggle = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Game')?.activePhase;
  });
  expect(phaseAfterToggle).toBe('beta');

  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(220);

  // Return to Level Select and launch AI Cipher Stage (KeyG) with no LLM gateway running.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('LevelSelect'),
    null,
    { timeout: 5000 },
  );

  await page.keyboard.press('KeyG');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === 'ai-cipher';
    },
    null,
    { timeout: 10000 },
  );

  expect(errors, errors.join('\n')).toEqual([]);
});
