import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const path = '/radio-lab/preview/others/vtol/';

test('flat educational experiment: run, pause, recording, replay and file round trip', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(path);
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    const toolbar = panel.locator('.vtol-toolbar');
    const readouts = panel.locator('.vtol-layout .vtol-readouts');
    const time = readouts.locator('strong').first();
    const records = panel.locator('.vtol-recorder');
    await expect(panel.locator('.vtol-layout canvas')).toBeVisible();
    await expect(time).toHaveText('0.00 с');
    await toolbar.getByRole('button', { name: 'Запустить', exact: true }).click();
    await expect.poll(async () => parseFloat(await time.innerText())).toBeGreaterThan(0.1);
    await toolbar.getByRole('button', { name: 'Пауза', exact: true }).click();
    const pausedAt = await time.innerText();
    await page.waitForTimeout(200);
    await expect(time).toHaveText(pausedAt);
    await toolbar.getByRole('combobox').selectOption('10');
    await toolbar.getByRole('button', { name: 'Продолжить', exact: true }).click();
    await expect(panel.locator('.vtol-status')).toHaveText('Демонстрация завершена');
    const row = records.locator('.vtol-record-row').first();
    await expect(row).toContainText('2001 отсч.');
    await expect(row).toContainText('Завершено');

    const jsonPromise = page.waitForEvent('download');
    await row.getByRole('button', { name: 'JSON', exact: true }).click();
    const jsonDownload = await jsonPromise;
    const jsonPath = await jsonDownload.path();
    const saved = JSON.parse(await readFile(jsonPath, 'utf8'));
    expect(saved.format).toBe('radio-lab.hovering');
    expect(saved.version).toBe(1);
    expect(saved.record.samples).toHaveLength(2001);
    expect(saved.record.events.map(event => event.kind)).toContain('pause');
    expect(saved.record.events.map(event => event.kind)).toContain('resume');

    const csvPromise = page.waitForEvent('download');
    await row.getByRole('button', { name: 'CSV', exact: true }).click();
    const csv = await readFile(await (await csvPromise).path(), 'utf8');
    expect(csv).toContain('pid_time_s');
    expect(csv.trimEnd().split(/\r?\n/)).toHaveLength(2002);

    await row.getByRole('button', { name: 'Replay / графики' }).click();
    const replay = panel.getByRole('region', { name: 'Воспроизведение записи' });
    const range = replay.getByRole('slider');
    await expect(replay.locator('canvas').first()).toBeVisible();
    await expect(replay.locator('.uplot')).toHaveCount(5);
    await expect(range).toHaveValue('0');
    await replay.getByRole('button', { name: 'Отсчёт →', exact: true }).click();
    await expect(range).toHaveValue('1');
    await range.press('End');
    await expect(range).toHaveValue('2000');
    await replay.getByRole('button', { name: 'В начало', exact: true }).click();
    await expect(range).toHaveValue('0');
    await replay.getByRole('button', { name: 'Воспроизвести', exact: true }).click();
    await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(0);
    await replay.getByRole('button', { name: 'Пауза', exact: true }).click();
    const replayAt = await range.inputValue();
    await page.waitForTimeout(200);
    await expect(range).toHaveValue(replayAt);
    const graph = replay.locator('.u-over').first();
    await graph.scrollIntoViewIfNeeded();
    const bounds = await graph.boundingBox();
    expect(bounds).not.toBeNull();
    await graph.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
    await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(500);
    await replay.getByRole('button', { name: 'Вся запись' }).click();
    await records.getByRole('button', { name: 'Закрыть Replay' }).click();
    await expect(replay).toHaveCount(0);

    await records.locator('input[type=file]').setInputFiles(jsonPath);
    await expect(records.locator('.vtol-record-row')).toHaveCount(2);
    const imported = records.locator('.vtol-record-row').last();
    await imported.getByRole('button', { name: 'Переименовать' }).click();
    await imported.getByRole('textbox', { name: 'Новое имя записи' }).fill('Импортированный тест');
    await imported.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(imported).toContainText('Импортированный тест');
    await imported.getByRole('button', { name: 'Удалить', exact: true }).click();
    await expect(records.locator('.vtol-record-row')).toHaveCount(1);

    await toolbar.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(time).toHaveText('0.00 с');
    await expect(records.locator('.vtol-record-row')).toHaveCount(1);
    expect(errors).toEqual([]);
});

test('mobile layout and display preferences survive reload', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    await expect(panel.locator('.vtol-layout canvas')).toBeVisible();
    await panel.locator('.vtol-display summary').click();
    const grid = panel.getByRole('checkbox', { name: 'Сетка', exact: true });
    await expect(grid).toBeChecked();
    await grid.uncheck();
    await page.reload();
    await panel.locator('.vtol-display summary').click();
    await expect(grid).not.toBeChecked();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
});
