import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type FrameLocator, type Page, type Locator } from 'playwright';
import { afterAll, beforeAll, onTestFailed, onTestFinished } from 'vitest';
import { createFolder } from '../../../project/test/game-folder.js';

export const main = path.resolve(import.meta.dirname, '../../dist/main.js');

/**
 * Runs `bgs` as a developer would, and returns the address that it prints. `home` is the folder with
 * the list of games.
 */
export async function startStudio(
  folder: string,
  { command = 'dev', home = createFolder() } = {},
): Promise<string> {
  const child = spawn(process.execPath, [main, command, '--no-open'], {
    cwd: folder,
    env: { ...process.env, BGS_HOME: home },
  });
  onTestFinished(() => {
    child.kill();
  });
  let output = '';
  // What the server said helps to find the cause of a failure on CI.
  onTestFailed(() => {
    console.error(`The output of bgs ${command}:\n${output}`);
  });
  return new Promise<string>((resolve, reject) => {
    const read = (data: Buffer) => {
      output += data.toString();
      const found = /http:\/\/localhost:\d+\/\S*(?=\s)/.exec(output);
      if (found) resolve(found[0]);
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => {
      reject(new Error(output));
    });
  });
}

export interface StudioPage {
  readonly page: Page;
  /** The page of the game inside of the Studio. */
  readonly game: FrameLocator;
}

/** Opens one browser for the tests of a file, and returns a function that opens a new page in it. */
export function useBrowser(): (url: string) => Promise<StudioPage> {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        // Normal Chrome does this by default. It keeps the Studio alive when a game is stuck.
        '--site-per-process',
      ],
    });
  });
  afterAll(async () => {
    await browser.close();
  });
  return async (url) => {
    // Its own context, so that no settings of another test remain.
    const context = await browser.newContext();
    context.setDefaultTimeout(15_000);
    const page = await context.newPage();
    onTestFinished(async ({ task }) => {
      // What the Studio showed helps to find the cause of a failure on CI.
      if (task.result?.state === 'fail') {
        const alerts = await page.getByRole('alert').allTextContents();
        console.error(`The messages of the Studio:\n${alerts.join('\n---\n')}`);
      }
      await context.close();
    });
    await page.goto(url);
    return { page, game: page.frameLocator('iframe') };
  };
}

/** Shows the names, the colors, the seed and who plays as player 1. */
export async function showMoreSettings(page: Page): Promise<void> {
  await page.getByText('More settings').click();
}

/** Chooses an option of a dropdown, by its text. */
export async function choose(select: Locator, option: string | RegExp): Promise<void> {
  await select.click();
  await select.page().getByRole('option', { name: option, exact: true }).click();
  await waitForClosedList(select.page());
}

/** Opens a dropdown, reads the texts of its options, and closes it. */
export async function readOptions(select: Locator): Promise<string[]> {
  await select.click();
  const options = select.page().getByRole('option');
  await options.first().waitFor();
  const texts = await options.allInnerTexts();
  await select.page().keyboard.press('Escape');
  await waitForClosedList(select.page());
  return texts;
}

/**
 * The dropdown gets the focus back in a timer that starts when its list closes. A key that is pressed
 * before that would open the list again.
 */
async function waitForClosedList(page: Page): Promise<void> {
  await page.getByRole('listbox').waitFor({ state: 'detached' });
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

export async function startMatch({ page }: StudioPage): Promise<void> {
  // The form lies over the frame of the game. Chrome gives a click to the frame as long as it has not
  // painted the form, but a key always reaches the button.
  await page.getByRole('button', { name: 'Start the playtest' }).press('Enter');
  await openTools(page);
}

/** The tools start as icons in each match, so a test opens them to use the rest. */
export async function openTools(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Open the tools' }).click();
}

export function edit(file: string, from: string, to: string): void {
  const content = readFileSync(file, 'utf8');
  if (!content.includes(from)) throw new Error(`${file} does not contain "${from}".`);
  writeFileSync(file, content.replace(from, to));
}
