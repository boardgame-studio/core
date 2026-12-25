import type {
  KeyName,
  KeyStatus,
  LocalSettings,
  SettingsInfo,
} from '@boardgame-studio/studio-protocol';
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';

/** Reads and changes the settings on this computer. A key goes there, and never comes back. */
export interface SettingsApi {
  read(): Promise<SettingsInfo>;
  change(change: Partial<LocalSettings>): Promise<SettingsInfo>;
  setKey(name: KeyName, key: string): Promise<void>;
  removeKey(name: KeyName): Promise<void>;
}

/** The settings of the developer, for all games. */
export function SettingsView({
  api,
  inApp = false,
  openWebsite,
  children,
}: {
  api: SettingsApi;
  /** Is a page of a game then, and leaves out what only concerns the Studio in a browser. */
  inApp?: boolean;
  /** Without it, a link to a website opens another tab. */
  openWebsite?: (url: string) => void;
  /** More below the settings. */
  children?: ReactNode;
}) {
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    api.read().then(setInfo, (reason: unknown) => {
      setError(describeError(reason));
    });
  }, [api]);

  /** Says whether it worked. */
  const run = async (action: () => Promise<SettingsInfo | null>, done: string) => {
    setIsBusy(true);
    try {
      setInfo((await action()) ?? (await api.read()));
      setError(null);
      setNotice(done);
      return true;
    } catch (reason) {
      setError(describeError(reason));
      setNotice(null);
      return false;
    } finally {
      setIsBusy(false);
    }
  };
  const keyForm = (name: KeyName) => ({
    status: info?.keys[name] ?? 'none',
    isBusy,
    save: (key: string) => run(() => api.setKey(name, key).then(() => null), 'The key is stored.'),
    remove: () => run(() => api.removeKey(name).then(() => null), 'The key is removed.'),
  });
  const keysPage = info?.platform == null ? null : `${info.platform}/settings`;

  return (
    <div className="settings-page">
      {inApp ? <h2>Settings</h2> : <h1>Settings</h1>}
      {error !== null && (
        <pre role="alert" className="problem">
          {error}
        </pre>
      )}
      {notice !== null && <p role="status">{notice}</p>}
      {info === null && error === null && <p role="status">Reading the settings…</p>}
      {info && (
        <>
          <KeyForm
            title="Uploads"
            label="Upload key"
            variable="BGS_UPLOAD_KEY"
            {...keyForm('platform')}
          >
            <p>
              Sends your builds and simulation results to the platform.{' '}
              {keysPage !== null && (
                <>
                  Make a key at{' '}
                  <a
                    href={keysPage}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => {
                      if (!openWebsite) return;
                      event.preventDefault();
                      openWebsite(keysPage);
                    }}
                  >
                    {keysPage.replace('https://', '')}
                  </a>{' '}
                  and paste it here.
                </>
              )}
            </p>
          </KeyForm>
          <SettingsForm
            key={JSON.stringify(info.settings)}
            settings={info.settings}
            inApp={inApp}
            isBusy={isBusy}
            save={(change) => run(() => api.change(change), 'The settings are saved.')}
          />
          {!inApp && (
            <KeyForm
              title="Anthropic"
              label="API key"
              variable="ANTHROPIC_API_KEY"
              {...keyForm('anthropic')}
            >
              <p>
                For the AI features of the Studio. Without a key, sign in with{' '}
                <code>ant auth login</code> in a terminal.
              </p>
            </KeyForm>
          )}
        </>
      )}
      {children}
    </div>
  );
}

function describeError(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function SettingsForm({
  settings,
  inApp,
  isBusy,
  save,
}: {
  settings: LocalSettings;
  inApp: boolean;
  isBusy: boolean;
  save: (change: Partial<LocalSettings>) => Promise<boolean>;
}) {
  const [port, setPort] = useState(String(settings.port));
  const [seconds, setSeconds] = useState(String(settings.botTimeLimit / 1000));
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save({
      botTimeLimit: Math.round(Number(seconds) * 1000),
      ...(!inApp && { port: Number(port), aiModel: aiModel.trim() }),
    });
  };
  return (
    <form className="card" aria-label="Running games" onSubmit={submit}>
      <h2>Running games</h2>
      {!inApp && (
        <>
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
        </>
      )}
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
      {!inApp && (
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
      )}
      <div className="actions">
        <button type="submit" disabled={isBusy}>
          Save settings
        </button>
      </div>
    </form>
  );
}

function describeStatus(status: KeyStatus, variable: string): string {
  if (status === 'none') return 'No key is stored.';
  if (status === 'file')
    return 'A key is stored in ~/.boardgame-studio/.env, which only you can read.';
  return `The key comes from ${variable} of the terminal that started the Studio. It wins over a stored key.`;
}

function KeyForm({
  title,
  label,
  variable,
  status,
  isBusy,
  save,
  remove,
  children,
}: {
  title: string;
  label: string;
  /** The variable of the environment that can give the key too. */
  variable: string;
  status: KeyStatus;
  isBusy: boolean;
  save: (key: string) => Promise<boolean>;
  remove: () => Promise<boolean>;
  /** What the key is for. */
  children: ReactNode;
}) {
  const id = useId();
  const [key, setKey] = useState('');
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(key).then((isStored) => {
      if (isStored) setKey('');
    });
  };
  return (
    <form className="card" aria-labelledby={id} onSubmit={submit}>
      <h2 id={id}>{title}</h2>
      {children}
      <p>{describeStatus(status, variable)}</p>
      <label>
        {label}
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
      <p className="hint">
        The key stays on this computer. It is not shown again, and no game can read it.
      </p>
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
