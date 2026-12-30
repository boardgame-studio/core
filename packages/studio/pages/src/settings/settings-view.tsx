import type {
  KeyName,
  KeyStatus,
  LocalSettings,
  SettingsInfo,
} from '@boardgame-studio/studio-protocol';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';
import { ConfirmButton } from '../confirm-button.js';

/** Reads and changes the settings on this computer. A key goes there, and never comes back. */
export interface SettingsApi {
  read(): Promise<SettingsInfo>;
  change(change: Partial<LocalSettings>): Promise<SettingsInfo>;
  setKey(name: KeyName, key: string): Promise<void>;
  removeKey(name: KeyName): Promise<void>;
  /** Moves a key from the file into the encrypted store of the app. Only the app has one. */
  moveKey?(name: KeyName): Promise<void>;
}

/** What happened, in the form where the developer did it. */
interface Message {
  readonly form: KeyName | 'settings';
  readonly text: string;
  readonly isProblem: boolean;
}

/** The settings of the developer, for all games. */
export function SettingsView({
  api,
  inApp = false,
  openWebsite,
  children,
}: {
  api: SettingsApi;
  /** In a window of the app, which has the title. It leaves out what only concerns a browser. */
  inApp?: boolean;
  /** Without it, a link to a website opens another tab. */
  openWebsite?: (url: string) => void;
  /** More below the settings. */
  children?: ReactNode;
}) {
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    api.read().then(setInfo, (reason: unknown) => {
      setError(describeError(reason));
    });
  }, [api]);

  /** Says whether it worked. */
  const run = async (
    form: Message['form'],
    action: () => Promise<SettingsInfo | null>,
    done: string,
  ) => {
    setIsBusy(true);
    try {
      setInfo((await action()) ?? (await api.read()));
      setError(null);
      setMessage({ form, text: done, isProblem: false });
      return true;
    } catch (reason) {
      setMessage({ form, text: describeError(reason), isProblem: true });
      // It may have changed a part.
      await api.read().then(setInfo, () => null);
      return false;
    } finally {
      setIsBusy(false);
    }
  };
  const showMessage = (form: Message['form']) =>
    message?.form === form && <MessageLine message={message} />;
  const keyForm = (name: KeyName) => ({
    status: info?.keys[name] ?? 'none',
    hasOther: info?.otherKeys?.includes(name) ?? false,
    isBusy,
    message: showMessage(name),
    save: (key: string) =>
      run(name, () => api.setKey(name, key).then(() => null), 'The key is stored.'),
    remove: () => run(name, () => api.removeKey(name).then(() => null), 'The key is removed.'),
    move: api.moveKey
      ? () =>
          run(
            name,
            () => api.moveKey?.(name).then(() => null) ?? Promise.resolve(null),
            'The stored key is encrypted now.',
          )
      : null,
  });
  const keysPage = info?.platform == null ? null : `${info.platform}/settings`;

  return (
    <div className="settings-page">
      {!inApp && <h1>Settings</h1>}
      {error !== null && (
        <pre role="alert" className="problem">
          {error}
        </pre>
      )}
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
            message={showMessage('settings')}
            save={(change) => run('settings', () => api.change(change), 'The settings are saved.')}
          />
          <KeyForm
            title="Anthropic"
            label="API key"
            variable="ANTHROPIC_API_KEY"
            {...keyForm('anthropic')}
          >
            <p>
              For the AI features of the Studio. Anthropic bills their use to your account there.
              Without a key, sign in with <code>ant auth login</code> in a terminal.
            </p>
          </KeyForm>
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
  message,
  save,
}: {
  settings: LocalSettings;
  inApp: boolean;
  isBusy: boolean;
  /** What happened to this form. */
  message: ReactNode;
  save: (change: Partial<LocalSettings>) => Promise<boolean>;
}) {
  const [port, setPort] = useState(String(settings.port));
  const [seconds, setSeconds] = useState(String(settings.botTimeLimit / 1000));
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save({
      botTimeLimit: Math.round(Number(seconds) * 1000),
      aiModel: aiModel.trim(),
      ...(!inApp && { port: Number(port) }),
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
      <p className="hint">
        claude-sonnet-5-6 is good for most games. An Opus model, such as claude-opus-5-6, can cost
        about three times as much for a game.
      </p>
      <div className="actions">
        <button type="submit" disabled={isBusy}>
          Save settings
        </button>
      </div>
      {message}
    </form>
  );
}

function describeStatus(status: KeyStatus, variable: string): string {
  if (status === 'none') return 'No key is stored.';
  if (status === 'file')
    return 'A key is stored in ~/.boardgame-studio/.env, as plain text that only you can read.';
  if (status === 'app')
    return 'A key is stored. The app keeps it encrypted, with the keychain of this computer.';
  return `The key comes from ${variable} of the terminal that started the Studio. It wins over a stored key.`;
}

function KeyForm({
  title,
  label,
  variable,
  status,
  hasOther,
  isBusy,
  message,
  save,
  remove,
  move,
  children,
}: {
  title: string;
  label: string;
  /** The variable of the environment that can give the key too. */
  variable: string;
  status: KeyStatus;
  /** There is also one in the file, for a terminal. */
  hasOther: boolean;
  isBusy: boolean;
  /** What happened to this form. */
  message: ReactNode;
  save: (key: string) => Promise<boolean>;
  remove: () => Promise<boolean>;
  /** `null` when there is no better place for it. */
  move: (() => Promise<boolean>) | null;
  /** What the key is for. */
  children: ReactNode;
}) {
  const id = useId();
  const [key, setKey] = useState('');
  const isStored = status === 'file' || status === 'app';
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(key).then((worked) => {
      if (worked) setKey('');
    });
  };
  return (
    <form className="card" aria-labelledby={id} onSubmit={submit}>
      <h2 id={id}>{title}</h2>
      {children}
      <KeySign status={status} />
      <p>{describeStatus(status, variable)}</p>
      {hasOther && (
        <p>
          The command <code>bgs</code> in a terminal has a key of its own, as plain text in{' '}
          <code>~/.boardgame-studio/.env</code>.
        </p>
      )}
      {status === 'file' && move !== null && (
        <>
          <p>
            The app can encrypt it. Then <code>bgs</code> in a terminal no longer finds it there.
          </p>
          <div className="actions">
            <button type="button" disabled={isBusy} onClick={() => void move()}>
              Encrypt the stored key
            </button>
          </div>
        </>
      )}
      <label>
        {isStored ? `Another ${label.replace(/^U/, 'u')}` : label}
        <input
          type="password"
          placeholder={isStored ? '•••••••• (stored, not shown)' : 'Paste the key here'}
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
          {isStored ? 'Replace key' : 'Store key'}
        </button>
        {isStored && (
          <ConfirmButton
            disabled={isBusy}
            title="Remove this key?"
            text="It is removed from this computer. To use it again, you have to enter it again."
            action="Remove it"
            onConfirm={() => void remove()}
          >
            Remove key
          </ConfirmButton>
        )}
      </div>
      {message}
    </form>
  );
}

/** Shows at a glance whether there is a key. */
function KeySign({ status }: { status: KeyStatus }) {
  if (status === 'none') return null;
  const isPlain = status === 'file';
  const Icon = isPlain ? TriangleAlert : CircleCheck;
  return (
    <p className={isPlain ? 'key-sign plain' : 'key-sign'}>
      <Icon aria-hidden size={28} />
      {status === 'app'
        ? 'Key stored and encrypted'
        : isPlain
          ? 'Key stored, not encrypted'
          : 'Key found'}
    </p>
  );
}

function MessageLine({ message }: { message: Message }) {
  return message.isProblem ? (
    <pre role="alert" className="problem">
      {message.text}
    </pre>
  ) : (
    <p role="status">{message.text}</p>
  );
}
