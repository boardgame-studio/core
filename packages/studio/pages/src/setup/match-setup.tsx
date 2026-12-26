import {
  createOptionForm,
  type GameInfo,
  type MatchSettings,
  type Seat,
} from '@boardgame-studio/studio-protocol';
import { Bot, Play, Users } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { BuildSelect } from '../builds.js';
import { ColorSelect } from './color-select.js';
import { JsonOptions, OptionInput } from './option-input.js';
import { RendererSelect } from './renderer-select.js';
import {
  chooseColor,
  chooseCompany,
  createSeed,
  readCompany,
  resizeSeats,
  restoreSettings,
  type Company,
} from './settings.js';
import { Select } from '../select.js';

const PERSON = '';

const CHOICES = [
  {
    company: 'bots',
    icon: Bot,
    title: 'With bots',
    text: 'Bots take the other seats.',
  },
  {
    company: 'yourself',
    icon: Users,
    title: 'Against yourself',
    text: 'You control all the seats, one after the other.',
  },
] as const;

/** Asks for everything that a match needs. What most matches do not change is in "More settings". */
export function MatchSetup({
  game,
  gameKey,
  isBundle,
  refusal,
  renderer,
  onRenderer,
  onStart,
}: {
  game: GameInfo;
  /** The local key of the game, under which the settings are kept. */
  gameKey: string;
  isBundle: boolean;
  /** Why the last start was not possible. */
  refusal: string | null;
  /** The chosen renderer, or `null` for the default. It does not change the match. */
  renderer: string | null;
  onRenderer: (renderer: string | null) => void;
  onStart: (settings: MatchSettings) => void;
}) {
  const storageKey = `bgs:settings:${gameKey}`;
  const { defaults, fields } = useMemo(() => createOptionForm(game.optionsSchema), [game]);
  const [settings, setSettings] = useState(() =>
    restoreSettings(game, defaults, localStorage.getItem(storageKey)),
  );
  const [isJsonValid, setJsonValid] = useState(true);
  // A bot in the seat of the designer would be a surprise.
  const [showsMore, setShowsMore] = useState(settings.seats[0]?.bot != null);
  const { seats, seed } = settings;
  const options = settings.options as Readonly<Record<string, unknown>>;
  const { min, max } = game.players;
  const id = useId();
  const [firstSeat, ...otherSeats] = seats;

  const change = (changes: Partial<MatchSettings>) => {
    setSettings((current) => ({ ...current, ...changes }));
  };
  const changeSeat = (index: number, changes: Partial<Seat>) => {
    change({ seats: seats.map((seat, at) => (at === index ? { ...seat, ...changes } : seat)) });
  };
  const selectPlayer = (index: number, { bot }: Seat) => (
    <div key={index} className="field">
      <label htmlFor={`${id}-seat-${index}`}>Player {index + 1}</label>
      <Select
        id={`${id}-seat-${index}`}
        label={`Who plays as player ${index + 1}`}
        value={bot ?? PERSON}
        options={[
          { value: PERSON, label: 'You' },
          ...game.bots.map(({ id: botId, name, description }) => ({
            value: botId,
            label: `Bot: ${name}`,
            hint: description ?? undefined,
          })),
        ]}
        onChange={(next) => {
          changeSeat(index, { bot: next === PERSON ? null : next });
        }}
      />
    </div>
  );

  return (
    <form
      className="setup"
      aria-label="New playtest"
      onSubmit={(event) => {
        event.preventDefault();
        localStorage.setItem(storageKey, JSON.stringify(settings));
        onStart(settings);
      }}
    >
      <h3>New playtest</h3>
      {refusal !== null && (
        <p role="alert" className="problem">
          {refusal}
        </p>
      )}
      {!isBundle && <BuildSelect />}
      <fieldset className="choices">
        <legend>How do you want to play?</legend>
        {CHOICES.map(({ company, icon: Icon, title, text }) => {
          const missing = whyNot(company, game);
          // Without bots, one person plays such a game alone.
          const isAlone =
            company === 'bots' && missing === null && (max < 2 || game.bots.length === 0);
          return (
            <label key={company}>
              <input
                type="radio"
                name={`${id}-company`}
                disabled={missing !== null}
                checked={readCompany(seats) === company}
                onChange={() => {
                  change({ seats: chooseCompany(game, seats, company) });
                }}
              />
              <Icon aria-hidden />
              <strong>{isAlone ? 'On your own' : title}</strong>
              <span>{missing ?? (isAlone ? 'One player, and nobody else.' : text)}</span>
            </label>
          );
        })}
      </fieldset>
      {min !== max && (
        <div className="field">
          <label htmlFor={`${id}-count`}>Players</label>
          <Select
            id={`${id}-count`}
            value={String(seats.length)}
            options={Array.from({ length: max - min + 1 }, (_item, index) => min + index).map(
              (count) => ({
                value: String(count),
                label: count === 1 ? '1 player' : `${count} players`,
              }),
            )}
            onChange={(next) => {
              change({ seats: resizeSeats(game, seats, Number(next)) });
            }}
          />
        </div>
      )}
      {game.bots.length > 0 && otherSeats.map((seat, index) => selectPlayer(index + 1, seat))}
      {fields === null ? (
        <JsonOptions
          value={options}
          onChange={(value) => {
            setJsonValid(value !== null);
            if (value !== null) change({ options: value });
          }}
        />
      ) : (
        fields.map((field) => (
          <OptionInput
            key={field.name}
            field={field}
            value={options[field.name]}
            onChange={(value) => {
              change({ options: { ...options, [field.name]: value } });
            }}
          />
        ))
      )}
      <div className="field">
        <RendererSelect game={game} value={renderer} onChange={onRenderer} />
      </div>
      <details
        className="more"
        open={showsMore}
        onToggle={({ currentTarget }) => {
          setShowsMore(currentTarget.open);
        }}
        onInvalidCapture={({ currentTarget }) => {
          // The browser cannot show what is wrong with an input that nobody sees.
          currentTarget.open = true;
        }}
      >
        <summary>More settings</summary>
        <div className="settings">
          {game.bots.length > 0 && firstSeat && selectPlayer(0, firstSeat)}
          <fieldset>
            <legend>{game.colors.length > 0 ? 'Names and colors' : 'Names'}</legend>
            {seats.map(({ name, color }, index) => (
              <div key={index} className="seat">
                <input
                  aria-label={`Name of player ${index + 1}`}
                  value={name}
                  required
                  maxLength={40}
                  pattern=".*\S.*"
                  onChange={({ target }) => {
                    changeSeat(index, { name: target.value });
                  }}
                />
                {game.colors.length > 0 && (
                  <ColorSelect
                    label={`Color of player ${index + 1}`}
                    colors={game.colors}
                    chosen={color ?? null}
                    ownerOf={(wanted) => {
                      const owner = seats.findIndex(
                        (seat, at) => at !== index && seat.color === wanted,
                      );
                      return seats[owner]?.name ?? null;
                    }}
                    onChoose={(next) => {
                      change({ seats: chooseColor(seats, index, next) });
                    }}
                  />
                )}
              </div>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor={`${id}-seed`}>Seed</label>
            <input
              id={`${id}-seed`}
              value={seed}
              required
              maxLength={200}
              onChange={({ target }) => {
                change({ seed: target.value });
              }}
            />
            <button
              type="button"
              onClick={() => {
                change({ seed: createSeed() });
              }}
            >
              New seed
            </button>
            <span className="hint">The same seed and settings always give the same start.</span>
          </div>
        </div>
      </details>
      <button type="submit" className="primary" disabled={!isJsonValid}>
        <Play aria-hidden size={18} />
        Start the playtest
      </button>
      <p className="hint">Nobody else sees it.</p>
    </form>
  );
}

/** Why a game cannot be played like this, or `null`. */
function whyNot(company: Company, { bots, players: { min, max } }: GameInfo): string | null {
  if (company === 'yourself') return max < 2 ? 'This game is for one player.' : null;
  return bots.length === 0 && min > 1 ? 'This game has no bots.' : null;
}
