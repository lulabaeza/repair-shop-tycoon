import { importCode } from '../../src/core/save';
import { expect, openGame, test } from './helpers';

test('bug reports include a save code only after opting in', async ({ page }) => {
  const reports: string[] = [];
  await page.exposeFunction('recordReport', (text: string) => reports.push(text));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: ({ text }: ShareData) =>
        (window as unknown as { recordReport: (report: string) => Promise<void> }).recordReport(text ?? ''),
    });
  });
  await openGame(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Report a bug' }).click();

  const report = page.getByRole('dialog', { name: 'Report a bug' });
  const include = report.getByRole('checkbox', { name: /include my save code/i });
  const send = report.getByRole('button', { name: 'Send…' });
  await expect(include).not.toBeChecked();
  await report.getByRole('textbox', { name: 'What happened' }).fill('The shop window flickered.');
  await send.click();
  await expect.poll(() => reports.length).toBe(1);
  expect(reports[0]).toContain('The shop window flickered.');
  expect(reports[0]).not.toContain('Save code:');
  expect(reports[0]).not.toContain('RST1:');

  await include.check();
  await send.click();
  await expect.poll(() => reports.length).toBe(2);
  const code = reports[1]?.match(/^Save code:\n(RST1:[^\n]+)$/m)?.[1];
  expect(code).toBeDefined();
  expect(() => importCode(code!)).not.toThrow();
});
