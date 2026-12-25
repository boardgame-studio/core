import {
  getGamePage,
  SETTINGS_PAGE,
  type GameEntry,
  type LibraryFolder,
} from '@boardgame-studio/studio-protocol';
import { useEffect, useState, type ReactNode } from 'react';
import { TopBar } from '@boardgame-studio/studio-pages';
import { Link, navigate } from '../navigation.js';
import { useLibrary, type LibraryState } from './use-library.js';

/** The list of all games of the developer. */
export function GamesPage() {
  const library = useLibrary();
  const { folders, error } = library;
  useEffect(() => {
    document.title = 'Games - Boardgame Studio';
  }, []);
  return (
    <>
      <TopBar>
        <Link to={SETTINGS_PAGE}>Settings</Link>
      </TopBar>
      <main className="games">
        <h1>Games</h1>
        {error !== null && (
          <pre role="alert" className="problem">
            {error}
          </pre>
        )}
        {folders === null && error === null && <p role="status">Looking for games…</p>}
        {folders?.length === 0 && <p>There are no games yet. Add the folder of your first game.</p>}
        {folders?.map((folder) => (
          <Folder key={folder.folder} folder={folder} library={library} />
        ))}
        <AddFolder library={library} />
      </main>
    </>
  );
}

function Folder({
  folder: { folder, games },
  library,
}: {
  folder: LibraryFolder;
  library: LibraryState;
}) {
  const remove = (
    <button
      type="button"
      aria-label={`Remove ${folder} from the list`}
      title="The files stay as they are"
      disabled={library.isBusy}
      onClick={() => void library.remove(folder)}
    >
      Remove
    </button>
  );
  const [first] = games;
  if (first?.folder === folder) return <Game game={first} library={library} remove={remove} />;
  return (
    <section aria-label={folder}>
      <div className="folder">
        <h2>{folder}</h2>
        {remove}
      </div>
      {games.length === 0 && <p>There are no games in this folder anymore.</p>}
      {games.map((game) => (
        <Game key={game.folder} game={game} library={library} />
      ))}
    </section>
  );
}

function Game({
  game: { id, folder, name, description, problem },
  library,
  remove,
}: {
  game: GameEntry;
  library: LibraryState;
  /** The button that removes the game, when the game itself was added. */
  remove?: ReactNode;
}) {
  const title = name ?? folder.split(/[/\\]/).at(-1) ?? folder;
  return (
    <article className="card game">
      <div>
        <h2>{title}</h2>
        {description !== null && <p>{description}</p>}
        <p className="hint">{folder}</p>
      </div>
      <div className="actions">
        {remove}
        <button
          type="button"
          className="primary"
          aria-label={`Open ${title}`}
          disabled={problem !== null || library.isBusy}
          onClick={() => {
            navigate(getGamePage(id));
          }}
        >
          Open
        </button>
      </div>
      {problem !== null && <pre className="problem">{problem}</pre>}
    </article>
  );
}

/** A browser does not tell a page where a chosen folder is, so the developer writes the path. */
function AddFolder({ library }: { library: LibraryState }) {
  const [folder, setFolder] = useState('');
  return (
    <form
      className="card add-folder"
      onSubmit={(event) => {
        event.preventDefault();
        void library.add(folder).then((isAdded) => {
          if (isAdded) setFolder('');
        });
      }}
    >
      <label htmlFor="folder">Add a game, or a folder with several games</label>
      <div>
        <input
          id="folder"
          value={folder}
          placeholder="~/games/my-game"
          autoComplete="off"
          spellCheck={false}
          required
          onChange={({ target }) => {
            setFolder(target.value);
          }}
        />
        <button type="submit" disabled={library.isBusy}>
          Add
        </button>
      </div>
    </form>
  );
}
