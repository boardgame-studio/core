import { gameNames, loadGame } from './games.js';
import { find } from './page.js';
import { openTable } from './table.js';

const stage = find('#stage', HTMLElement);
const gameSelect = find('#game', HTMLSelectElement);
const peopleSelect = find('#people', HTMLSelectElement);
const problem = find('#problem', HTMLOutputElement);

let table: Awaited<ReturnType<typeof openTable>> | null = null;
/** Opening a table takes time, so each one waits for the one before. */
let opening = Promise.resolve();

function showError(error: unknown): void {
  console.error(error);
  problem.textContent = error instanceof Error ? error.message : String(error);
}

async function startMatch(): Promise<void> {
  problem.textContent = '';
  await table?.close();
  table = null;
  const game = await loadGame(gameSelect.value);
  // The page does not offer more than the smallest number of players.
  const { min } = game.rules.players;
  peopleSelect.replaceChildren(
    ...Array.from({ length: min }, (_item, index) => new Option(`${index + 1}`)),
  );
  const chosen = new URLSearchParams(location.hash.slice(1)).get('people') ?? '1';
  peopleSelect.value = Number(chosen) <= min ? chosen : '1';
  table = await openTable(stage, game, {
    people: Number(peopleSelect.value),
    playerCount: min,
    seed: crypto.randomUUID(),
    onError: showError,
  });
}

function restart(): void {
  opening = opening.then(startMatch).catch(showError);
}

function saveChoice(): void {
  location.hash = new URLSearchParams({
    game: gameSelect.value,
    people: peopleSelect.value,
  }).toString();
  restart();
}

gameSelect.append(...gameNames.map((name) => new Option(name)));
gameSelect.value = new URLSearchParams(location.hash.slice(1)).get('game') ?? gameNames[0] ?? '';
gameSelect.addEventListener('change', saveChoice);
peopleSelect.addEventListener('change', saveChoice);
find('#new-match', HTMLButtonElement).addEventListener('click', restart);
find('#fit', HTMLButtonElement).addEventListener('click', () => {
  table?.renderer.showWholeBoard();
});
restart();
