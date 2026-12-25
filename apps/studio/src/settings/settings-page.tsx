import {
  GAMES_PAGE,
  type KeyStatus,
  type LocalSettings,
  type SettingsInfo,
} from '@boardgame-studio/studio-protocol';
import { TopBar } from '@boardgame-studio/studio-pages';
import { useEffect, useState, type SubmitEvent } from 'react';
import { settingsApi as api } from '../api.js';
import { Link } from '../navigation.js';

const KEY_STATUS: Record<KeyStatus, string> = {
  none: 'No key is stored. Store one here, or sign in with `ant auth login` in a terminal.',
  file: 'A key is stored in ~/.boardgame-studio/.env, which only you can read.',
  environment:
    'The key comes from ANTHROPIC_API_KEY of the terminal that started the Studio. It wins over a stored key.',
};

/** The settings of the local server, for all games. */
export function SettingsPage() {
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    document.title = 'Settings - Boardgame Studio';
    api.read().then(setInfo, (reason: unknown) => {
      setError(reason instanceof Error ? reason.message : String(reason));
    });
  }, []);

  const run = async (action: () => Promise<SettingsInfo | null>, done: string) => {
    setIsBusy(true);
    try {
      setInfo((await action()) ?? (await api.read()));
      setError(null);
      setNotice(done);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setNotice(null);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <TopBar>
        <Link to={GAMES_PAGE}>Games</Link>
      </TopBar>
      <main className="games settings">
        <h1>Settings</h1>
        {error !== null && (
          <pre role="alert" className="problem">
            {error}
          </pre>
        )}
        {notice !== null && <p role="status">{notice}</p>}
        {info === null && error === null && <p role="status">Reading the settings…</p>}
        {info && (
          <>
            <SettingsForm
              key={JSON.stringify(info.settings)}
              settings={info.settings}
              isBusy={isBusy}
              save={(change) => run(() => api.change(change), 'The settings are saved.')}
            />
            <KeyForm
              status={info.keys.anthropic}
              isBusy={isBusy}
              save={(key) =>
                run(async () => {
                  await api.setKey('anthropic', key);
                  return null;
                }, 'The key is stored.')
              }
              remove={() =>
                run(async () => {
                  await api.removeKey('anthropic');
                  return null;
                }, 'The key is removed.')
              }
            />
          </>
        )}
      </main>
    </>
  );
}

function SettingsForm({
  settings,
  isBusy,
  save,
}: {
  settings: LocalSettings;
  isBusy: boolean;
  save: (change: Partial<LocalSettings>) => Promise<void>;
}) {
  const [port, setPort] = useState(String(settings.port));
  const [seconds, setSeconds] = useState(String(settings.botTimeLimit / 1000));
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save({
      port: Number(port),
      botTimeLimit: Math.round(Number(seconds) * 1000),
      aiModel: aiModel.trim(),
    });
  };
  return (
    <form className="card" aria-label="Running games" onSubmit={submit}>
      <h2>Running games</h2>
      <label>
        Port of the Studio
        <input
          type="number"
          min={1}
          max={65535}
          required
          value={port}
          onChange={({ target }) => {
            setPort(target.value);
          }}
        />
      </label>
      <p className="hint">
        The port applies the next time the Studio starts, unless --port names one.
      </p>
      <label>
        Time for one move of a computer player, in seconds
        <input
          type="number"
          min={0.1}
          max={600}
          step={0.1}
          required
          value={seconds}
          onChange={({ target }) => {
            setSeconds(target.value);
          }}
        />
      </label>
      <p className="hint">A computer player that takes longer plays a random move.</p>
      <label>
        AI model
        <input
          required
          value={aiModel}
          onChange={({ target }) => {
            setAiModel(target.value);
          }}
        />
      </label>
      <div className="actions">
        <button type="submit" disabled={isBusy}>
          Save settings
        </button>
      </div>
    </form>
  );
}

function KeyForm({
  status,
  isBusy,
  save,
  remove,
}: {
  status: KeyStatus;
  isBusy: boolean;
  save: (key: string) => Promise<void>;
  remove: () => Promise<void>;
}) {
  const [key, setKey] = useState('');
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(key).then(() => {
      setKey('');
    });
  };
  return (
    <form className="card" aria-label="Anthropic" onSubmit={submit}>
      <h2>Anthropic</h2>
      <p>{KEY_STATUS[status]}</p>
      <p className="hint">
        Only the local server uses the key. The Studio never gets it back, and no game page can use
        it.
      </p>
      <label>
        API key
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          value={key}
          onChange={({ target }) => {
            setKey(target.value);
          }}
        />
      </label>
      <div className="actions">
        <button type="submit" disabled={isBusy}>
          Store key
        </button>
        {status === 'file' && (
          <button type="button" disabled={isBusy} onClick={() => void remove()}>
            Remove key
          </button>
        )}
      </div>
    </form>
  );
}
