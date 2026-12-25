import {
  createOptionForm,
  type GameInfo,
  type MatchSettings,
  type Seat,
} from '@boardgame-studio/studio-protocol';
import { useId, useMemo, useState } from 'react';
import { ColorSelect } from './color-select.js';
import { JsonOptions, OptionInput } from './option-input.js';
import { RendererSelect } from './renderer-select.js';
import { chooseColor, createSeed, resizeSeats, restoreSettings } from './settings.js';

const PERSON = '';

/** Asks for everything that a match needs. */
export function MatchSetup({
  game,
  gameKey,
  refusal,
  renderer,
  onRenderer,
  onStart,
}: {
  game: GameInfo;
  /** The local key of the game, under which the settings are kept. */
  gameKey: string;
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
  const { seats, seed } = settings;
  const options = settings.options as Readonly<Record<string, unknown>>;
  const { min, max } = game.players;
  const countId = useId();
  const seedId = useId();

  const change = (changes: Partial<MatchSettings>) => {
    setSettings((current) => ({ ...current, ...changes }));
  };
  const changeSeat = (index: number, changes: Partial<Seat>) => {
    change({ seats: seats.map((seat, at) => (at === index ? { ...seat, ...changes } : seat)) });
  };

  return (
    <form
      className="setup"
      aria-label="New match"
      onSubmit={(event) => {
        event.preventDefault();
        localStorage.setItem(storageKey, JSON.stringify(settings));
        onStart(settings);
      }}
    >
      <h2>New match</h2>
      {refusal !== null && (
        <p role="alert" className="problem">
          {refusal}
        </p>
      )}
      {min !== max && (
        <div className="field">
          <label htmlFor={countId}>Players</label>
          <input
            id={countId}
            type="number"
            min={min}
            max={max}
            required
            value={seats.length}
            onChange={({ target }) => {
              const count = target.valueAsNumber;
              if (count >= min && count <= max) change({ seats: resizeSeats(game, seats, count) });
            }}
          />
        </div>
      )}
      <fieldset>
        <legend>Seats</legend>
        {seats.map(({ name, bot, color }, index) => (
          <div key={index} className={game.colors.length > 0 ? 'seat has-color' : 'seat'}>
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
            <select
              aria-label={`Who plays as player ${index + 1}`}
              value={bot ?? PERSON}
              onChange={({ target }) => {
                changeSeat(index, { bot: target.value === PERSON ? null : target.value });
              }}
            >
              <option value={PERSON}>Person</option>
              {game.bots.map(({ id, name: botName, description }) => (
                <option key={id} value={id} title={description ?? undefined}>
                  Computer: {botName}
                </option>
              ))}
            </select>
            {game.colors.length > 0 && (
              <ColorSelect
                label={`Color of player ${index + 1}`}
                colors={game.colors}
                chosen={color ?? null}
                ownerOf={(id) => {
                  const owner = seats.findIndex((seat, at) => at !== index && seat.color === id);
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
      {fields === null ? (
        <JsonOptions
          value={options}
          onChange={(value) => {
            setJsonValid(value !== null);
            if (value !== null) change({ options: value });
          }}
        />
      ) : (
        fields.length > 0 && (
          <fieldset>
            <legend>Options</legend>
            {fields.map((field) => (
              <OptionInput
                key={field.name}
                field={field}
                value={options[field.name]}
                onChange={(value) => {
                  change({ options: { ...options, [field.name]: value } });
                }}
              />
            ))}
          </fieldset>
        )
      )}
      <div className="field">
        <label htmlFor={seedId}>Seed</label>
        <input
          id={seedId}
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
      </div>
      <p className="hint">The same seed and settings always give the same start.</p>
      <div className="field">
        <RendererSelect game={game} value={renderer} onChange={onRenderer} />
      </div>
      <button type="submit" className="primary" disabled={!isJsonValid}>
        Start match
      </button>
    </form>
  );
}
