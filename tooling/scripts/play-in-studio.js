/** Uses the Studio with a new game from the template, like the developer of a game. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

/** `project` is a folder from `bgs create` with installed packages. */
export async function playInStudio(project) {
  // `game.json` lies at the root of the project, with the core and the clients below it.
  await useStudio(project, '.', async (studio) => {
    const { page } = studio;
    await startForTwo(studio);
    await playToTheEnd(studio);
    console.log('- A complete match works.');
    await page.getByRole('button', { name: 'Leave match' }).click();
    await startForTwo(studio);
    await act(studio, 'ROLL', 1);
    await changeThePicture(studio, project);
    console.log('- The match continues after a change of the code.');
    await act(studio, 'ROLL', 2);
    await inspect(studio);
    console.log('- The inspectors show the match.');
    await saveAndLoad(studio);
    console.log('- A saved match can be loaded.');
    await watchReplay(studio);
    console.log('- A saved match can be watched.');
    await useThePixiClient(studio);
    console.log('- The match continues with the Pixi client.');
  });
}

/** Plays the bundle that `bgs build` wrote for the version of the project. */
export async function playBundleInStudio(project) {
  const { version = '0.0.0' } = JSON.parse(readFileSync(path.join(project, 'game.json'), 'utf8'));
  await useStudio(project, `.bgs/${version}/build`, async (studio) => {
    await startForTwo(studio);
    await playToTheEnd(studio);
    console.log('- A complete match works with the bundle.');
  });
}

/** Opens `folder` of the project with `bgs dev`, and runs `steps` with the page of the Studio. */
async function useStudio(project, folder, steps) {
  const main = path.join(project, 'node_modules/@boardgame-studio/studio-cli/dist/main.js');
  const server = spawn(process.execPath, [main, 'dev', folder, '--no-open'], {
    cwd: project,
    env: { ...process.env, BGS_HOME: path.join(project, '.bgs') },
  });
  const output = [];
  server.stdout.on('data', (data) => output.push(data));
  server.stderr.on('data', (data) => output.push(data));
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--site-per-process'],
  });
  let page = null;
  const failed = [];
  try {
    const url = await readUrl(server, output);
    page = await browser.newPage();
    page.on('response', (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') console.log(`The browser says: ${message.text()}`);
    });
    page.setDefaultTimeout(30_000);
    await page.goto(url);
    await steps({ page, game: page.frameLocator('iframe') });
    assert.deepEqual(failed, [], 'The browser could not load everything.');
  } catch (error) {
    if (page) console.log(`The Studio shows:\n${await page.locator('body').innerText()}`);
    console.log(`The server says:\n${output.join('')}`);
    throw error;
  } finally {
    await browser.close();
    server.kill();
    if (server.exitCode === null) await new Promise((resolve) => server.once('exit', resolve));
  }
}

function readUrl(server, output) {
  return new Promise((resolve, reject) => {
    server.stdout.on('data', () => {
      const found = /http:\/\/localhost:\d+\/\S*(?=\s)/.exec(output.join(''));
      if (found) resolve(found[0]);
    });
    server.once('exit', () => {
      reject(new Error(`The Studio did not start.\n${output.join('')}`));
    });
  });
}

/** Chooses an option of a dropdown, by its text. */
async function choose(select, name) {
  await select.click();
  await select.page().getByRole('option', { name, exact: true }).click();
  // The dropdown gets the focus back in a timer that starts when its list closes.
  await select.page().getByRole('listbox').waitFor({ state: 'detached' });
  await select.page().evaluate(() => new Promise((resolve) => globalThis.setTimeout(resolve)));
}

/** The tools start as icons in each match and replay. */
async function openTools(page) {
  await page.getByRole('button', { name: 'Open the tools' }).click();
}

async function startForTwo({ page }) {
  await choose(page.getByLabel('Who plays as player 2'), 'You');
  await page.getByLabel('target').fill('10');
  // The form lies over the frame of the game. Chrome gives a click to the frame as long as it has not
  // painted the form, but a key always reaches the button.
  await page.getByRole('button', { name: 'Start the playtest' }).press('Enter');
  await openTools(page);
  await page.getByText('Move 1: Player 1').waitFor();
}

/**
 * Presses a button of the game with a key, and waits until the Studio knows the new revision. Both
 * clients have the buttons "Roll" and "Keep …": the HTML client draws them, and the Pixi client has
 * invisible buttons over its canvas.
 */
async function act({ page, game }, button, revision) {
  await findButton(game, button).press('Enter');
  await page
    .getByText(new RegExp(`^(Move ${revision + 1}:|Over after ${revision} moves)`))
    .waitFor();
}

async function playToTheEnd({ page, game }) {
  const status = page.getByText(/^(Move \d+:|Over after)/);
  for (let revision = 1; revision < 500; revision++) {
    const text = await status.innerText();
    if (text.startsWith('Over')) {
      assert.match(text, /Winner: Player \d/);
      return;
    }
    // The picture of the next player comes after the animation.
    const player = text.replace(/^Move \d+: /, '');
    await game.getByText(`Your turn, ${player}.`).waitFor({ state: 'attached' });
    const canKeep = await isEnabled(findButton(game, 'HOLD'));
    await act({ page, game }, canKeep ? 'HOLD' : 'ROLL', revision);
  }
  throw new Error('The match does not end.');
}

const findButton = (game, button) =>
  game.getByRole('button', { name: button === 'ROLL' ? 'Roll' : /^Keep \d+$/ });

/** The HTML client disables a button, and the Pixi client marks its invisible button. */
const isEnabled = (button) =>
  button.evaluate(
    (element) => !element.disabled && element.getAttribute('aria-disabled') !== 'true',
  );

async function changeThePicture({ page, game }, project) {
  // The client is a package of its own in the game.
  const file = path.join(project, 'client/dom/src/board.ts');
  const code = readFileSync(file, 'utf8');
  assert.ok(code.includes('points at risk`'));
  writeFileSync(file, code.replace('points at risk`', 'points in danger`'));
  await game.getByText('points in danger').waitFor({ state: 'attached' });
  await page.getByText('Move 2:').waitFor();
}

async function inspect({ page }) {
  await page.getByRole('tab', { name: 'State' }).click();
  await page.getByRole('region', { name: 'Complete state' }).getByText('lastRoll').waitFor();
  await page
    .getByText(/^changed/)
    .first()
    .waitFor();
  await page.getByRole('tab', { name: 'Player view' }).click();
  await page.getByRole('region', { name: 'View of the player' }).getByText('atRisk').waitFor();
  await page.getByRole('tab', { name: 'Timeline' }).click();
  await page
    .getByText(/DIE_ROLLED/)
    .first()
    .waitFor();
}

async function saveAndLoad({ page }) {
  await page.getByRole('tab', { name: 'Saves' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Two rolls');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Saved "Two rolls" at revision 2.').waitFor();
  await page.getByRole('button', { name: 'Leave match' }).click();
  await page.getByRole('button', { name: 'Continue Two rolls' }).press('Enter');
  await openTools(page);
  await page.getByText('Move 3:').waitFor();
}

async function watchReplay({ page }) {
  await page.getByRole('tab', { name: 'Saves' }).click();
  await page.getByRole('button', { name: 'Replay Two rolls' }).click();
  await openTools(page);
  await page.getByText('Revision 0 of 2').waitFor();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByText('Revision 2 of 2').waitFor();
}

async function useThePixiClient(studio) {
  const { page, game } = studio;
  // The match waited while the replay was open, and goes on.
  await page.getByRole('button', { name: 'Close replay' }).click();
  await page.getByText('Move 3:').waitFor();
  await choose(page.getByLabel('Renderer'), 'Pixi');
  // The Pixi client says whose turn it is on its canvas, and to screen readers.
  await game.getByRole('img', { name: /^Your turn, Player \d\.$/ }).waitFor({ state: 'attached' });
  await act(studio, 'ROLL', 3);
}
