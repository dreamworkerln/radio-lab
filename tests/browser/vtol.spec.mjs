import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const rootPath = '/radio-lab/preview/others/vtol/';
const path = rootPath + 'campaign/hovering/';

test('single scene, stop, latest recording, replay and file round trip', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(path);
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    const toolbar = panel.locator('.vtol-toolbar');
    const canvas = panel.locator('.vtol-stage canvas');
    const time = panel.locator('.vtol-readouts strong').first();
    const mode = panel.locator('.vtol-mode');
    const replayButton = mode.getByRole('button', { name: 'Flight Recorder' });
    const records = panel.locator('.vtol-recorder');
    await expect(canvas).toHaveCount(1);
    await expect(time).toHaveText('0.00 с');
    await expect(panel.getByTestId('height-readout')).toHaveText('0.500 м');
    await expect(panel.getByTestId('saturation')).toHaveText('—');
    await expect(replayButton).toBeDisabled();
    const originalCanvas = await canvas.boundingBox();
    await panel.locator('.vtol-display summary').click();
    expect((await canvas.boundingBox()).height).toBe(originalCanvas.height);
    await panel.locator('.vtol-display summary').click();
    const play = toolbar.getByRole('button', { name: 'Запустить', exact: true });
    const playBounds = await play.boundingBox();
    const stop = toolbar.getByRole('button', { name: 'Stop', exact: true });
    const stopBounds = await stop.boundingBox();
    await play.click();
    await expect.poll(async () => parseFloat(await time.innerText())).toBeGreaterThan(0.1);
    await expect(replayButton).toBeDisabled();
    await expect(panel.getByTestId('limited-command')).toHaveText('0.0 %');
    await expect(panel.getByTestId('actual-force')).toHaveText('0.000 Н');
    await expect(panel.getByTestId('saturation')).toHaveText('Нет');
    const pause = toolbar.getByRole('button', { name: 'Пауза', exact: true });
    expect((await pause.boundingBox()).width).toBe(playBounds.width);
    expect((await stop.boundingBox()).x).toBe(stopBounds.x);
    await pause.click();
    const pausedAt = await time.innerText();
    await page.waitForTimeout(200);
    await expect(time).toHaveText(pausedAt);
    await stop.click();
    await expect(panel.locator('.vtol-status')).toHaveText('Остановлено');
    await expect(panel.getByTestId('level-result')).toContainText('STOP');
    await expect(panel.getByTestId('attempt-overlay')).toHaveCount(0);
    await expect(time).toHaveText(pausedAt);
    await expect(replayButton).toBeEnabled();

    const jsonPromise = page.waitForEvent('download');
    await records.getByRole('button', { name: 'JSON', exact: true }).click();
    const jsonPath = await (await jsonPromise).path();
    const saved = JSON.parse(await readFile(jsonPath, 'utf8'));
    expect(saved.format).toBe('radio-lab.hovering');
    expect(saved.version).toBe(8);
    expect(saved.record.metadata.heightReference).toBe('center');
    expect(saved.record.metadata.lidarReference).toBe('hitbox-bottom');
    expect(saved.record.metadata.config.plant.gravity).toBe(10);
    expect(saved.record.metadata.actuatorMaxForce).toBe(15);
    expect(saved.record.metadata.impactLimit).toBe(600);
    expect(saved.record.metadata.objective.id).toBe('hovering-01');
    expect(saved.record.metadata.target).toBe(10);
    expect(saved.record.samples[1].pid.actuation).toEqual({rawCommand:0,command:0,actualForce:0,saturated:false});
    expect(saved.record.summary.reason).toBe('stopped');
    expect(saved.record.samples.length).toBeGreaterThan(1);
    const csvPromise = page.waitForEvent('download');
    await records.getByRole('button', { name: 'CSV', exact: true }).click();
    const csv = await readFile(await (await csvPromise).path(), 'utf8');
    expect(csv).toContain('pid_time_s');
    expect(csv).toContain('raw_command_pct,limited_command_pct,actual_force_n,saturated');
    expect(csv.trimEnd().split(/\r?\n/)).toHaveLength(saved.record.samples.length + 1);

    await replayButton.click();
    await expect(canvas).toHaveCount(1);
    expect((await canvas.boundingBox()).height).toBe(originalCanvas.height);
    await expect(panel.getByRole('spinbutton', { name: 'kp — значение' })).toBeDisabled();
    const range = panel.getByRole('slider', { name: 'Перемотка записи' });
    await expect(range).toHaveValue('0');
    await toolbar.getByRole('button', { name: 'Следующий отсчёт' }).click();
    await expect(range).toHaveValue('1');
    await expect(panel.getByTestId('limited-command')).toHaveText('0.0 %');
    await expect(panel.getByTestId('actual-force')).toHaveText('0.000 Н');
    await expect(panel.getByTestId('saturation')).toHaveText('Нет');
    await range.press('End');
    await expect(range).toHaveValue(String(saved.record.samples.length - 1));
    await expect(panel.getByTestId('attempt-overlay')).toHaveCount(0);
    await stop.click();
    await expect(range).toHaveValue('0');
    await expect(panel.getByTestId('level-result')).toHaveText('Вне допуска');
    await expect(panel.locator('.uplot')).toHaveCount(7);
    await expect(panel.locator('[data-plot-id="command"]')).toContainText('Raw Command');
    await expect(panel.locator('[data-plot-id="command"]')).toContainText('Limited Command');
    await expect(panel.locator('[data-plot-id="force"]')).toHaveCount(0);
    await expect(panel.locator('[data-plot-id="acceleration"]')).toContainText('Ускорение, м/с²');
    await mode.getByRole('button', { name: 'Simulation', exact: true }).click();
    await expect(time).toHaveText(pausedAt);
    await expect(panel.getByRole('spinbutton', { name: 'kp — значение' })).toBeEnabled();

    await toolbar.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(time).toHaveText('0.00 с');
    await expect(replayButton).toBeEnabled();
    await records.locator('input[type=file]').setInputFiles(jsonPath);
    await expect(records).toContainText('Запись импортирована.');
    await expect(records.locator('.vtol-record-row')).toHaveCount(1);
    await toolbar.getByRole('button', { name: 'Запустить', exact: true }).click();
    await expect(replayButton).toBeDisabled();
    await expect(records.locator('input[type=file]')).toBeDisabled();
    await stop.click();
    await expect(replayButton).toBeEnabled();
    expect(errors).toEqual([]);
});

test('mobile layout and display preferences survive reload', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    const canvas = panel.locator('.vtol-stage canvas');
    await expect(canvas).toBeVisible();
    const height = (await canvas.boundingBox()).height;
    await panel.locator('.vtol-display summary').click();
    expect((await canvas.boundingBox()).height).toBe(height);
    const grid = panel.getByRole('checkbox', { name: 'Сетка', exact: true });
    await expect(grid).toBeChecked();
    await grid.uncheck();
    for (const key of ['kp', 'ki', 'kd']) {
        const field = panel.getByRole('spinbutton', { name: key + ' — значение' });
        await field.fill('2');
        await expect(field).toHaveValue('2');
    }
    await page.reload();
    for (const key of ['kp', 'ki', 'kd']) {
        await expect(panel.getByRole('spinbutton', { name: key + ' — значение' })).toHaveValue('0');
        await expect(panel.getByRole('slider', { name: key + ' — ползунок' })).toHaveValue('0');
    }
    await expect(panel.locator('.vtol-pid-readout')).toContainText('10.00 м');
    await panel.locator('.vtol-display summary').click();
    await expect(grid).not.toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
});

test('live plots use a shared rolling window and survive mode changes', async ({ page }) => {
    await page.goto(path);
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    const toolbar = panel.locator('.vtol-toolbar');
    const charts = panel.getByRole('region', { name: 'Графики', exact: true });
    const firstPlot = charts.locator('.uplot').first();
    await expect(charts.locator('.uplot')).toHaveCount(7);
    const handle = await firstPlot.elementHandle();
    await expect(charts).toHaveAttribute('data-x-min', '0');
    await expect(charts).toHaveAttribute('data-x-max', '10');
    const host = charts.locator('.vtol-plot-host').first();
    await charts.getByRole('combobox', { name: 'Временное окно' }).selectOption('5');
    await expect(host).toHaveAttribute('data-x-max', '5');
    await charts.getByRole('combobox', { name: 'Временное окно' }).selectOption('10');
    await expect(host).toHaveAttribute('data-x-max', '10');
    await toolbar.getByRole('combobox').selectOption('10');
    await toolbar.getByRole('button', { name: 'Запустить', exact: true }).click();
    await expect.poll(async () => Number(await charts.getAttribute('data-x-min'))).toBeGreaterThan(0);
    const min = Number(await charts.getAttribute('data-x-min'));
    const max = Number(await charts.getAttribute('data-x-max'));
    expect(max - min).toBeCloseTo(10, 0);
    // Не соревнуемся с автоматическим завершением при скорости 10×.
    // Ручной Stop проверяется в первом тесте; здесь нужна готовая полная запись.
    await expect(panel.getByRole('button', { name: 'Flight Recorder', exact: true })).toBeEnabled();
    await expect(panel.getByTestId('attempt-overlay')).toContainText('FAIL');
    await expect(panel.locator('.vtol-readouts strong').first()).toHaveText('30.00 с');
    await expect(panel.locator('.vtol-status')).toHaveText('Готовность',{timeout:10000});
    await expect(panel.getByTestId('attempt-overlay')).toHaveCount(0);
    await expect(panel.locator('.vtol-readouts strong').first()).toHaveText('0.00 с');
    await charts.getByRole('button', { name: 'Full', exact: true }).click();
    await expect(charts.getByRole('checkbox', { name: 'Auto Follow' })).not.toBeChecked();
    await expect(charts).toHaveAttribute('data-x-min', '0');
    await panel.getByRole('button', { name: 'Flight Recorder', exact: true }).click();
    await expect(charts.locator('.uplot')).toHaveCount(7);
    expect(await handle.evaluate(element => element.isConnected)).toBe(true);
    await expect(charts.getByRole('checkbox', { name: 'Auto Follow' })).toBeChecked();
    await expect(charts).toHaveAttribute('data-x-min', '0');
    await charts.getByRole('combobox', { name: 'Временное окно' }).selectOption('5');
    await expect(charts).toHaveAttribute('data-x-max', '5');
});

test('plot settings overlay does not move plots, fixed Y and height persist', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.log('plot settings pageerror:', error.stack ?? error.message); });
    await page.goto(path);
    const plot = page.locator('[data-plot-id="distance"]');
    const neighbor = page.locator('[data-plot-id="velocity"]');
    const gear = plot.getByRole('button', { name: 'Настройки Высота, м' });
    await gear.scrollIntoViewIfNeeded();
    const before = await plot.boundingBox();
    const nextBefore = await neighbor.boundingBox();
    await gear.click();
    const dialog = plot.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect((await plot.boundingBox()).height).toBe(before.height);
    expect((await neighbor.boundingBox()).y).toBe(nextBefore.y);
    const inspect = async label => console.log('plot settings', label, await plot.evaluate(element => ({
        mode: element.dataset.yMode,
        min: element.querySelector('.vtol-plot-host')?.dataset.yMin,
        max: element.querySelector('.vtol-plot-host')?.dataset.yMax,
        fields: [...element.querySelectorAll('[data-plot-settings] select,[data-plot-settings] input')].map(input => ({ value: input.value, disabled: input.disabled })),
        stored: JSON.parse(localStorage.getItem('radio-lab.vtol.plot-preferences.v2') ?? '{}').distance,
    })));
    await dialog.getByRole('combobox', { name: 'Масштаб Y' }).selectOption('fixed');
    await inspect('selected fixed');
    await expect(dialog.getByRole('combobox', { name: 'Масштаб Y' })).toHaveValue('fixed');
    await expect(dialog.getByRole('spinbutton', { name: 'Y min' })).toBeEnabled();
    await dialog.getByRole('spinbutton', { name: 'Y min' }).fill('-2');
    await inspect('filled min');
    await expect(dialog.getByRole('spinbutton', { name: 'Y min' })).toHaveValue('-2');
    await dialog.getByRole('spinbutton', { name: 'Y max' }).fill('3');
    await inspect('filled max');
    await expect(dialog.getByRole('spinbutton', { name: 'Y max' })).toHaveValue('3');
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();
    await inspect('after OK');
    expect(errors).toEqual([]);
    await expect(dialog).toHaveCount(0);
    const host = plot.locator('.vtol-plot-host');
    await expect(host).toHaveAttribute('data-y-min', '-2');
    await expect(host).toHaveAttribute('data-y-max', '3');
    await expect(plot).toHaveAttribute('data-y-mode', 'fixed');
    const panel = page.getByRole('region', { name: 'Учебный стенд Hovering' });
    const toolbar = panel.locator('.vtol-toolbar');
    const time = panel.locator('.vtol-readouts strong').first();
    await toolbar.getByRole('button', { name: 'Запустить', exact: true }).click();
    await expect.poll(async () => parseFloat(await time.innerText())).toBeGreaterThan(0.1);
    await expect(host).toHaveAttribute('data-y-min', '-2');
    await expect(host).toHaveAttribute('data-y-max', '3');
    await toolbar.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(host).toHaveAttribute('data-y-min', '-2');
    await expect(host).toHaveAttribute('data-y-max', '3');
    await expect.poll(() => page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('radio-lab.vtol.plot-preferences.v2'));
        return [saved.distance.mode, saved.distance.min, saved.distance.max];
    })).toEqual(['fixed', -2, 3]);
    await gear.click();
    await expect(dialog.getByRole('spinbutton', { name: 'Y min' })).toHaveValue('-2');
    await expect(dialog.getByRole('spinbutton', { name: 'Y max' })).toHaveValue('3');
    await dialog.getByRole('spinbutton', { name: 'Y min' }).fill('4');
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(host).toHaveAttribute('data-y-min', '-2');
    await dialog.getByRole('spinbutton', { name: 'Y min' }).fill('-2');
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const resize = plot.getByRole('separator');
    await resize.scrollIntoViewIfNeeded();
    const box = await resize.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    await expect(plot).toHaveAttribute('data-height', '360');
    await gear.click();
    await dialog.getByRole('checkbox', { name: 'Текущая', exact: true }).uncheck();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(plot).toHaveAttribute('data-height', '360');
    await expect(host).toHaveAttribute('data-y-min', '-2');
    await expect(host).toHaveAttribute('data-y-max', '3');
    await gear.click();
    await expect(dialog.getByRole('checkbox', { name: 'Текущая', exact: true })).not.toBeChecked();
    await gear.click();
    await expect(dialog).toHaveCount(0);
    await plot.getByRole('button', { name: 'Свернуть Высота, м' }).click();
    await expect(plot.locator('.vtol-plot-body')).toBeHidden();
    await page.reload();
    await expect(plot.locator('.vtol-plot-body')).toBeHidden();
    await plot.getByRole('button', { name: 'Развернуть Высота, м' }).click();
    await expect(plot.locator('.vtol-plot-body')).toBeVisible();
});

test('command limits are drawn in Auto Y and Fixed Y respects manual bounds', async ({page}) => {
    await page.goto(path);
    const plot = page.locator('[data-plot-id="command"]');
    const host = plot.locator('.vtol-plot-host');
    await expect(host).toHaveAttribute('data-command-limits','-100,100');
    expect(Number(await host.getAttribute('data-y-min'))).toBeLessThanOrEqual(-110);
    expect(Number(await host.getAttribute('data-y-max'))).toBeGreaterThanOrEqual(110);
    const gear = plot.getByRole('button',{name:'Настройки Command, %'});
    await gear.click();
    const dialog = plot.getByRole('dialog');
    await dialog.getByRole('combobox',{name:'Масштаб Y'}).selectOption('fixed');
    await dialog.getByRole('spinbutton',{name:'Y min'}).fill('-10');
    await dialog.getByRole('spinbutton',{name:'Y max'}).fill('10');
    await dialog.getByRole('button',{name:'OK',exact:true}).click();
    await expect(host).toHaveAttribute('data-y-min','-10');
    await expect(host).toHaveAttribute('data-y-max','10');
    await expect(host).toHaveAttribute('data-command-limits','');
    await gear.click();
    await dialog.getByRole('combobox',{name:'Масштаб Y'}).selectOption('auto');
    await dialog.getByRole('button',{name:'OK',exact:true}).click();
    await expect(host).toHaveAttribute('data-command-limits','-100,100');
});

test('Hover Simulator catalog links through Campaign to level and back', async ({page}) => {
    await page.goto('/radio-lab/preview/others/');
    await page.getByRole('link',{name:/Hover Simulator/}).click();
    await expect(page).toHaveURL(new RegExp(rootPath+'$'));
    await expect(page.getByRole('heading',{name:'Hover Simulator',exact:true})).toBeVisible();
    await expect(page.locator('.vtol-stage canvas')).toHaveCount(0);
    await page.getByRole('link',{name:/Открыть кампанию/}).click();
    await expect(page).toHaveURL(new RegExp(rootPath+'campaign/$'));
    await page.locator('[data-level-id="hovering-01"]').click();
    await expect(page).toHaveURL(new RegExp(path+'$'));
    await expect(page.getByRole('heading',{name:'Hovering',exact:true})).toBeVisible();
    await expect(page.locator('.vtol-stage canvas')).toBeVisible();
    await page.getByRole('navigation',{name:'Навигационная цепочка'}).getByRole('link',{name:'Campaign',exact:true}).click();
    await expect(page).toHaveURL(new RegExp(rootPath+'campaign/$'));
});

test('chart navigation sticks above later plots on desktop and mobile', async ({page})=>{
    for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
        await page.setViewportSize(viewport);
        await page.goto(path);
        const tools=page.locator('.vtol-chart-tools');
        const plot=page.locator('[data-plot-id="acceleration"]');
        await expect(plot).toHaveAttribute('data-height','300');
        await expect(plot.locator('.vtol-plot-host')).toHaveAttribute('data-acceleration-limits','');
        await plot.evaluate(el=>window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-140,behavior:'instant'}));
        await expect.poll(async()=>Math.abs((await tools.boundingBox()).y)).toBeLessThanOrEqual(2);
        const above=await tools.evaluate(el=>{
            const r=el.getBoundingClientRect();
            const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            return top===el||el.contains(top);
        });
        expect(above).toBe(true);
        await tools.getByRole('button',{name:'Full',exact:true}).click();
        await expect(tools.getByRole('checkbox',{name:'Auto Follow'})).not.toBeChecked();
        await tools.getByRole('checkbox',{name:'Auto Follow'}).check();
    }
});
test('experimental mode permits contact recording and final result replay',async ({page})=>{
    await page.goto(path);
    const panel=page.getByRole('region',{name:'Учебный стенд Hovering'});
    await panel.getByRole('spinbutton',{name:'ki — значение'}).fill('10');
    await panel.locator('.vtol-toolbar').getByRole('combobox').selectOption('10');
    await panel.locator('.vtol-toolbar').getByRole('button',{name:'Запустить',exact:true}).click();
    await expect(panel.getByTestId('attempt-overlay')).toBeVisible();
    const result=await panel.getByTestId('attempt-overlay').textContent();
    await panel.getByRole('button',{name:'Flight Recorder',exact:true}).click();
    await expect(panel.getByTestId('attempt-overlay')).toHaveCount(0);
    await panel.getByRole('slider',{name:'Перемотка записи'}).press('End');
    await expect(panel.getByTestId('attempt-overlay')).toHaveText(result);
});


test('PID numeric fields allow clearing and normalize only on commit', async ({page}) => {
    await page.goto(path);
    const panel = page.getByRole('region', {name:'Учебный стенд Hovering'});
    for (const key of ['kp','ki','kd']) {
        const field = panel.getByRole('spinbutton',{name:key+' — значение'});
        const slider = panel.getByRole('slider',{name:key+' — ползунок'});
        await field.fill('2');
        await expect(slider).toHaveValue('2');
        await field.press('End');
        await field.press('Backspace');
        await expect(field).toHaveValue('');
        await expect(slider).toHaveValue('2');
        await field.pressSequentially('3.2');
        await expect(field).toHaveValue('3.2');
        await expect(slider).toHaveValue('3.2');
        await field.fill('');
        await field.press('Enter');
        await expect(field).toHaveValue('0');
        await expect(slider).toHaveValue('0');
        await field.fill('-2');
        await field.press('Tab');
        await expect(field).toHaveValue('0');
        await field.fill('15');
        await field.press('Enter');
        await expect(field).toHaveValue('10');
        await expect(slider).toHaveValue('10');
        await slider.focus();
        await slider.press('Home');
        await expect(field).toHaveValue('0');
    }
});


test('campaign displays saved medal and clears only progress after confirmation',async ({page})=>{
    await page.goto(rootPath+'campaign/');
    await page.evaluate(()=>{
        localStorage.setItem('radio-lab.vtol.campaign-progress.v1',JSON.stringify({'hovering-01':{medal:'silver',bestTime:12}}));
        localStorage.setItem('radio-lab.vtol.hovering.v1',JSON.stringify({display:{grid:false}}));
    });
    await page.reload();
    await expect(page.locator('[data-level-id="hovering-01"]')).toContainText('Пройден · Серебро');
    await expect(page.locator('[data-level-id="hovering-01"]')).toContainText('12,00 с');
    page.once('dialog',dialog=>dialog.dismiss());
    await page.getByRole('button',{name:'Сбросить прогресс'}).click();
    await expect(page.locator('[data-level-id="hovering-01"]')).toContainText('Пройден · Серебро');
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Сбросить прогресс'}).click();
    await expect(page.locator('[data-level-id="hovering-01"]')).toContainText('Не пройден');
    expect(await page.evaluate(()=>localStorage.getItem('radio-lab.vtol.hovering.v1'))).not.toBeNull();
});


test('sticky transport uses the same controls and state in Simulation and Replay', async ({page}) => {
    await page.goto(path);
    const panel=page.getByRole('region',{name:'Учебный стенд Hovering'});
    const main=panel.locator('.vtol-toolbar');
    const sticky=panel.getByRole('group',{name:'Управление у графиков'});
    const time=panel.locator('.vtol-readouts strong').first();
    await sticky.getByRole('combobox',{name:'Скорость'}).selectOption('2');
    await expect(main.getByRole('combobox')).toHaveValue('2');
    await sticky.getByRole('button',{name:'Запустить',exact:true}).click();
    await expect(main.getByRole('button',{name:'Пауза',exact:true})).toBeEnabled();
    await sticky.getByRole('button',{name:'Пауза',exact:true}).click();
    await expect(main.getByRole('button',{name:'Продолжить',exact:true})).toBeEnabled();
    await sticky.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(main.getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await expect(panel.getByTestId('level-result')).toContainText('STOP');
    await sticky.getByRole('button',{name:'Сбросить',exact:true}).click();
    await expect(time).toHaveText('0.00 с');
    await panel.getByRole('button',{name:'Flight Recorder',exact:true}).click();
    await expect(sticky.getByRole('button',{name:'В начало',exact:true})).toBeEnabled();
    await sticky.getByRole('combobox',{name:'Скорость'}).selectOption('5');
    await expect(main.getByRole('combobox')).toHaveValue('5');
    await sticky.getByRole('button',{name:'В начало',exact:true}).click();
    await expect(time).toHaveText('0.00 с');
});

test('finishing a synchronized plot drag clears selection rectangles on every graph', async ({page})=>{
    await page.goto(path);
    const charts=page.getByRole('region',{name:'Графики',exact:true});
    const over=charts.locator('[data-plot-id="velocity"] .u-over');
    await over.scrollIntoViewIfNeeded();
    const box=await over.boundingBox();
    await page.mouse.move(box.x+box.width*.25,box.y+box.height*.65);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.7,box.y+box.height*.65,{steps:10});
    await page.mouse.up();
    await expect(charts.getByRole('checkbox',{name:'Auto Follow'})).not.toBeChecked();
    await expect.poll(async()=>Number(await charts.getAttribute('data-x-min'))).toBeGreaterThan(0);
    await expect.poll(async()=>Number(await charts.getAttribute('data-x-max'))).toBeLessThan(10);
    await expect.poll(async()=>charts.locator('.u-select').evaluateAll(elements=>elements.every(el=>el.getBoundingClientRect().width<1||el.getBoundingClientRect().height<1))).toBe(true);
    const min=await charts.getAttribute('data-x-min'),max=await charts.getAttribute('data-x-max');
    await expect.poll(async()=>charts.locator('.vtol-plot-host').evaluateAll(hosts=>hosts.map(host=>[host.dataset.xMin,host.dataset.xMax]))).toEqual(Array.from({length:7},()=>[min,max]));
});

test('Landing opens from Campaign with its own initial height and objective',async ({page})=>{
    await page.goto(rootPath+'campaign/');
    await expect(page.locator('[data-level-id="landing-02"]')).toBeVisible();
    await page.locator('[data-level-id="landing-02"]').click();
    await expect(page).toHaveURL(new RegExp(rootPath+'campaign/landing/$'));
    await expect(page.getByRole('heading',{name:'Landing',exact:true})).toBeVisible();
    const panel=page.getByRole('region',{name:'Учебный стенд Landing'});
    await expect(panel.getByTestId('height-readout')).toHaveText('10.000 м');
    await expect(panel.getByText(/Опустите ховер на высоту/)).toBeVisible();
    await expect(panel.getByText(/0,4–0,6/)).toBeVisible();
});


test('Platform exposes two axes and switches telemetry groups',async ({page})=>{
    await page.goto(rootPath+'campaign/platform/');
    const panel=page.getByRole('region',{name:'Учебный стенд Landing on Platform'});
    await expect(panel.getByRole('group',{name:'Hor',exact:true})).toBeVisible();
    await expect(panel.locator('[data-plot-id]')).toHaveCount(15);
    const common=panel.locator('[data-plot-id="acceleration-magnitude"]');
    await expect(common).toBeVisible();
    for(const mode of ['Hor','Vert']){
        await panel.getByRole('button',{name:mode,exact:true}).click();
        await expect(panel.locator('[data-plot-id]:visible')).toHaveCount(8);
        await expect(common).toBeVisible();
    }
    await panel.getByRole('button',{name:'Vert + Hor',exact:true}).click();
    await expect(panel.locator('[data-plot-id]:visible')).toHaveCount(15);
    await expect(common).toBeVisible();
    await expect(common).toHaveClass(/vtol-plot-common/);
    await expect(panel.getByTestId('acceleration-magnitude-readout')).toHaveText('0.00 м/с²');
});


test('one-axis levels have no horizontal GUI or extra charts',async ({page})=>{
    for(const route of ['hovering/','landing/']){
        await page.goto(rootPath+'campaign/'+route);
        await expect(page.getByRole('group',{name:'Hor',exact:true})).toHaveCount(0);
        await expect(page.getByRole('group',{name:'Оси графиков'})).toHaveCount(0);
        await expect(page.locator('[data-plot-id]')).toHaveCount(7);
    }
});


test('Platform desktop keeps compact PID panels to the right of the scene',async ({page})=>{
    await page.setViewportSize({width:1440,height:1000});
    await page.goto(rootPath+'campaign/platform/');
    const stage=page.locator('.vtol-stage'), sidebar=page.locator('.vtol-sidebar-horizontal');
    const vert=sidebar.getByRole('group',{name:'Vert',exact:true});
    const hor=sidebar.getByRole('group',{name:'Hor',exact:true});
    await expect(vert).toBeVisible();await expect(hor).toBeVisible();
    const [s,p,v,h]=await Promise.all([stage.boundingBox(),sidebar.boundingBox(),vert.boundingBox(),hor.boundingBox()]);
    expect(p.x).toBeGreaterThanOrEqual(s.x+s.width-1);
    expect(p.width).toBeLessThanOrEqual(381);
    expect(h.x).toBeGreaterThan(v.x);
    expect(Math.abs(h.y-v.y)).toBeLessThan(3);
});


test('Platform uses compact X then Y readouts with shared time and acceleration magnitude',async ({page})=>{
    await page.goto(rootPath+'campaign/platform/');
    const readouts=page.locator('.vtol-readouts-planar');
    const rows=readouts.locator('.vtol-readout-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute('data-axis','hor');
    await expect(rows.nth(1)).toHaveAttribute('data-axis','vert');
    await expect(readouts.getByText('Время',{exact:true})).toHaveCount(1);
    await expect(readouts.getByTestId('position-x-readout')).toHaveText('-20.000 м');
    await expect(readouts.getByTestId('height-readout')).toHaveText('10.000 м');
    await expect(readouts.getByTestId('acceleration-magnitude-readout')).toHaveText('0.00 м/с²');
    await expect(readouts.locator('table')).toHaveCount(0);
});


test('crash automatically resets live simulation and preserves failed replay',async ({page})=>{
    await page.goto(rootPath+'campaign/landing/');
    const panel=page.getByRole('region',{name:'Учебный стенд Landing'});
    const toolbar=panel.locator('.vtol-toolbar');
    await toolbar.getByRole('combobox').selectOption('10');
    await toolbar.getByRole('button',{name:'Запустить',exact:true}).click();
    const recorder=panel.getByRole('button',{name:'Flight Recorder',exact:true});
    await expect(recorder).toBeEnabled();
    await expect(panel.getByTestId('attempt-overlay')).toContainText('FAIL');
    await page.waitForTimeout(700);
    await expect(panel.getByTestId('attempt-overlay')).toContainText('FAIL');
    await expect(panel.locator('.vtol-status')).toHaveText('Готовность',{timeout:10000});
    await expect(panel.locator('.vtol-readouts strong').first()).toHaveText('0.00 с');
    await expect(panel.getByTestId('height-readout')).toHaveText('10.000 м');
    await expect(panel.getByTestId('attempt-overlay')).toHaveCount(0);
    await recorder.click();
    const timeline=panel.getByRole('slider',{name:'Перемотка записи'});
    await timeline.focus();
    await timeline.press('End');
    await expect(panel.getByTestId('attempt-overlay')).toContainText('FAIL');
    await expect(panel.getByTestId('attempt-overlay')).toContainText('Ховер разбился о поверхность');
});


test('Takeoff has a circular target and compact distance readout',async ({page})=>{
    await page.goto(rootPath+'campaign/takeoff/');
    const panel=page.getByRole('region',{name:'Учебный стенд Takeoff and Hover'});
    await expect(panel.getByText('зелёного круга (радиус 1 м)',{exact:false})).toBeVisible();
    await expect(panel.getByTestId('position-x-readout')).toHaveText('0.000 м');
    await expect(panel.getByTestId('height-readout')).toHaveText('0.500 м');
    await expect(panel.getByTestId('target-distance-readout')).toHaveText('17.61 м');
    await expect(panel.locator('[data-plot-id]')).toHaveCount(15);
});


test('Shaft opens from Campaign with world coordinates below ground',async ({page})=>{
    await page.goto(rootPath+'campaign/');
    await page.locator('[data-level-id="shaft-05"]').click();
    const panel=page.getByRole('region',{name:'Учебный стенд Landing in Shaft'});
    await expect(panel.getByTestId('position-x-readout')).toHaveText('0.000 м');
    await expect(panel.getByTestId('height-readout')).toHaveText('10.000 м');
    await expect(panel.getByTestId('target-distance-readout')).toHaveText('21.91 м');
    await expect(panel.getByText('Y = -9,5 м',{exact:false})).toBeVisible();
});
