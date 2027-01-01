import type { AnalysisRow } from '@boardgame-studio/core-engine';
import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { Crown, ZoomIn, ZoomOut } from 'lucide-react';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { ToolButton } from '../tool-button.js';
import {
  arrangeRows,
  changesOf,
  defaultGraphs,
  leadersAt,
  pathOf,
  rangeOf,
  showValue,
  type AnalysisState,
} from './analysis.js';
import { GraphChoice, useGraphChoice } from './graph-choice.js';
import { PlayerName, usePlayers } from './player-name.js';
import { getPlayerName } from './players.js';
import { Readable } from './readable.js';
import { isSearching, type Search } from './search.js';
import type { TimelineEntry } from './timeline.js';
import { bandsOf, cssOf, PLAYER_BAND, type MoveColors } from './type-colors.js';

/** In a zoomed match, at least so many moves stay in view. */
const FEWEST = 10;
const HEIGHT = 56;
/** From where to where a mark goes in its row. */
const [TOP, BOTTOM] = [0.15, 0.85];
const WHOLE = [0, 100] as const;

/** A line of the mark of a move, from and to a percentage of its height. */
const lineOf = (revision: number, from: number, to: number) => {
  const [start, end] = [from, to].map((part) => TOP + ((BOTTOM - TOP) * part) / 100);
  return `M${revision} ${start}V${end}`;
};

/** What the pointer is over. */
interface Hover {
  readonly revision: number;
  /** The metric below the pointer, or `null` over the moves. */
  readonly metric: string | null;
  readonly x: number;
  readonly y: number;
}

/** The moves of each player, and a graph for each chosen metric, over the same line of time. */
export function ReplayRows({
  settings,
  match,
  last,
  entries,
  hits,
  search,
  colors,
  analysis,
  analytics,
  buttons,
  name: place,
  slider,
  onAnalyze,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  last: number;
  entries: readonly TimelineEntry[];
  hits: ReadonlySet<number>;
  search: Search;
  colors: MoveColors;
  analysis: AnalysisState | null;
  analytics: unknown;
  /** The controls of the replay, for the bar. */
  buttons: ReactNode;
  /** The name of the slider, with the revision. */
  name: ReactNode;
  /** It stands over the rows, with its knob over the line of the move on the screen. */
  slider: ReactNode;
  /** Measures the match. Without it, there are only the moves. */
  onAnalyze?: () => void;
  onShow: (revision: number) => void;
}) {
  const { saved, revision } = match;
  const isNew = analysis === null;
  useEffect(() => {
    if (isNew) onAnalyze?.();
  }, [isNew, onAnalyze]);
  const result = analysis?.result ?? null;
  const problem = analysis?.problem ?? null;
  const sections = useMemo(
    () => (result ? arrangeRows(result.rows, analytics) : []),
    [result, analytics],
  );
  const [choice, setChoice] = useGraphChoice(saved.game.id);
  const chosen = choice ?? defaultGraphs(sections);
  const graphs = sections.flatMap(({ rows }) => rows).filter(({ id }) => chosen.includes(id));

  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<Hover | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const names = saved.players.map((id) => getPlayerName(settings, match, id));
  const getPlayer = usePlayers();
  const tones = saved.players.map((id) => getPlayer(id)?.color ?? 'var(--quiet)');

  // A replay that plays must not leave the part that a zoomed drawer shows.
  useLayoutEffect(() => {
    const [box, line] = [area.current, time.current];
    if (!box || !line || zoom === 1) return;
    const labels = line.offsetLeft;
    const at = labels + (revision / Math.max(1, last)) * line.clientWidth;
    const [from, to] = [box.scrollLeft + labels, box.scrollLeft + box.clientWidth];
    if (at < from + 16 || at > to - 16) {
      box.scrollLeft = at - labels - (box.clientWidth - labels) / 2;
    }
  }, [revision, zoom, last]);

  const placeOf = ({ clientX }: PointerEvent): number | null => {
    const box = time.current?.getBoundingClientRect();
    if (!box || box.width === 0 || clientX < box.left - 8) return null;
    const part = (clientX - box.left) / box.width;
    return Math.round(Math.min(1, Math.max(0, part)) * last);
  };
  const leave = () => {
    setHover(null);
  };
  const share = (at: number) => `${(at / Math.max(1, last)) * 100}%`;
  const hovered = hover && entries.find((entry) => entry.revision === hover.revision);
  const hoveredRow = hover && graphs.find(({ id }) => id === hover.metric);
  const lanes = [
    ...saved.players.map((id, seat) => ({ id, name: names[seat] ?? id, color: tones[seat] ?? '' })),
    ...(entries.some(({ player }) => player === null)
      ? [{ id: null, name: 'Nobody', color: 'var(--quiet)' }]
      : []),
  ];

  return (
    <>
      <div className="replay-bar">
        {buttons}
        <div className="rows-tools">
          {sections.length > 0 && (
            <GraphChoice sections={sections} chosen={chosen} onChange={setChoice} />
          )}
          {onAnalyze && !result && problem === null && (
            <p role="status" className="hint">
              Measuring the match…
            </p>
          )}
          <span className="zoom">
            <ToolButton
              icon={ZoomOut}
              name="Show more of the match"
              isCollapsed
              disabled={zoom === 1}
              onClick={() => {
                setZoom(zoom / 2);
              }}
            />
            <ToolButton
              icon={ZoomIn}
              name="Zoom in"
              isCollapsed
              disabled={last / (zoom * 2) < FEWEST}
              onClick={() => {
                setZoom(zoom * 2);
              }}
            />
          </span>
        </div>
      </div>
      {problem !== null && onAnalyze && (
        <div role="alert" className="problem">
          <p>The match could not be measured: {problem}</p>
          <button type="button" onClick={onAnalyze}>
            Try again
          </button>
        </div>
      )}
      {result && result.problem !== null && (
        <p role="alert" className="problem">
          The metrics of the game could not be loaded: {result.problem}
        </p>
      )}
      <div ref={area} className="rows">
        {/* The replay has a slider for the keyboard. */}
        <div
          className="rows-inside"
          style={{ '--zoom': zoom } as CSSProperties}
          onPointerDown={(event) => {
            const at = placeOf(event);
            if (event.button !== 0 || at === null || isLabel(event)) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            isDragging.current = true;
            onShow(at);
          }}
          onPointerMove={(event) => {
            const at = placeOf(event);
            if (at === null || (!isDragging.current && isLabel(event))) {
              leave();
              return;
            }
            if (isDragging.current && at !== revision) onShow(at);
            const { target, clientX: x, clientY: y } = event;
            const row = target instanceof Element ? target.closest('[data-metric]') : null;
            const metric = row?.getAttribute('data-metric') ?? null;
            setHover({ revision: at, metric, x, y });
          }}
          onPointerUp={() => {
            isDragging.current = false;
          }}
          onPointerCancel={() => {
            isDragging.current = false;
            leave();
          }}
          onPointerLeave={leave}
        >
          <div className="time" ref={time} aria-hidden>
            {hover && <i className="hovered" style={{ left: share(hover.revision) }} />}
            <i className="now" style={{ left: share(revision) }} />
          </div>
          <div className="lane slider-lane">
            <div className="row-label">{place}</div>
            <div className="plot">{slider}</div>
          </div>
          {lanes.map(({ id, name, color }) => (
            <Row key={id ?? ''} label={<Swatch color={color} name={name} />}>
              <Moves
                {...{ entries, name, color, last, colors }}
                player={id}
                hits={isSearching(search) ? hits : null}
              />
            </Row>
          ))}
          {graphs.map((row) => (
            <Row
              key={row.id}
              metric={row.id}
              label={
                <>
                  <b title={row.description}>{row.name}</b>
                  {row.problem === null && <Values {...{ row, names, tones, revision }} />}
                </>
              }
            >
              {row.problem === null ? (
                <Graph {...{ row, names, tones, last }} />
              ) : (
                <p className="problem">{row.problem}</p>
              )}
            </Row>
          ))}
        </div>
      </div>
      {hover && (
        <div
          className="rows-tip"
          role="presentation"
          style={{
            // It stays in the window: near the right, it is left of the pointer.
            ...(hover.x > window.innerWidth / 2
              ? { right: window.innerWidth - hover.x + 14 }
              : { left: hover.x + 14 }),
            bottom: window.innerHeight - hover.y + 10,
          }}
        >
          <b>{hover.revision === 0 ? 'The start' : `Revision ${hover.revision}`}</b>
          {hoveredRow ? (
            <Values {...{ names, tones }} row={hoveredRow} revision={hover.revision} />
          ) : (
            hovered && (
              <p>
                {hovered.player !== null && (
                  <>
                    <PlayerName id={hovered.player} />{' '}
                  </>
                )}
                {hovered.command === null ? (
                  hovered.title
                ) : (
                  <Readable value={hovered.command} wanted={[]} />
                )}
                {hovered.isUndone && ' (undone)'}
              </p>
            )
          )}
        </div>
      )}
    </>
  );
}

/** Whether the pointer is over a name, which stays in place over a zoomed time, or over the slider. */
const isLabel = ({ target }: PointerEvent) =>
  target instanceof Element && target.closest('.row-label, .slider-lane') !== null;

function Row({
  label,
  metric,
  children,
}: {
  label: ReactNode;
  metric?: string;
  children: ReactNode;
}) {
  return (
    <div className={metric === undefined ? 'lane' : 'lane graph'} data-metric={metric}>
      <div className="row-label">{label}</div>
      <div className="plot">{children}</div>
    </div>
  );
}

function Swatch({ color, name }: { color: string; name: string }) {
  return (
    <span className="swatch">
      <i style={{ background: color }} aria-hidden />
      {name}
    </span>
  );
}

/** The value of each player at a move. It is the legend of the graph too. */
function Values({
  row,
  names,
  tones,
  revision,
}: {
  row: AnalysisRow;
  names: readonly string[];
  /** The colors of the players. */
  tones: readonly string[];
  revision: number;
}) {
  const values = row.values[Math.min(revision, row.values.length - 1)] ?? [];
  if (!row.perPlayer) return <span className="values">{showValue(values[0])}</span>;
  const leaders = leadersAt(row, revision);
  return (
    <ul className="values">
      {names.map((name, seat) => (
        <li key={seat}>
          <Swatch color={tones[seat] ?? ''} name={name} />
          <b>{showValue(values[seat])}</b>
          {leaders.includes(seat) && (
            <span title="Ahead">
              <Crown aria-hidden size={12} />
              <span className="only-read">Ahead</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * A mark for each move of a player. With a search, the others step back. A move whose types have
 * colors shows these, with the color of the player in the middle.
 */
const Moves = memo(function Moves({
  entries,
  player,
  name,
  color,
  last,
  hits,
  colors,
}: {
  entries: readonly TimelineEntry[];
  player: string | null;
  name: string;
  color: string;
  last: number;
  hits: ReadonlySet<number> | null;
  colors: MoveColors;
}) {
  const own = entries.filter((entry) => entry.player === player);
  const isPlain = ({ revision, isUndone }: TimelineEntry) =>
    !isUndone && (hits === null || hits.has(revision));
  const draw = (list: readonly TimelineEntry[]) =>
    list
      .map(({ revision }) => {
        const [from, to] = colors.has(revision) ? PLAYER_BAND : WHOLE;
        return lineOf(revision, from, to);
      })
      .join('');
  const colored = own.filter(({ revision }) => colors.has(revision));
  /** The lines of each color. The colors of one move are below each other. */
  const bands = new Map<string, string>();
  for (const entry of colored) {
    const { revision } = entry;
    for (const { color: type, from, to } of bandsOf(colors.get(revision) ?? [])) {
      const key = `${isPlain(entry) ? '' : 'faint'} ${type}`;
      bands.set(key, (bands.get(key) ?? '') + lineOf(revision, from, to));
    }
  }
  const found = hits && own.filter(({ revision }) => hits.has(revision)).length;
  return (
    <svg
      role="img"
      aria-label={`${name}: ${own.length} moves${found === null ? '' : `, ${found} found`}${colored.length === 0 ? '' : `, ${colored.length} with a color`}`}
      viewBox={`0 0 ${Math.max(1, last)} 1`}
      preserveAspectRatio="none"
      style={{ '--mark': color, '--count': last } as CSSProperties}
    >
      <path className="faint" d={draw(own.filter((entry) => !isPlain(entry)))} />
      <path d={draw(own.filter(isPlain))} />
      {[...bands].map(([key, lines]) => {
        const [className = '', type = ''] = key.split(' ');
        return (
          <path
            key={key}
            className={className}
            style={{ '--mark': cssOf(type) } as CSSProperties}
            d={lines}
          />
        );
      })}
    </svg>
  );
});

const Graph = memo(function Graph({
  row,
  names,
  tones,
  last,
}: {
  row: AnalysisRow;
  names: readonly string[];
  tones: readonly string[];
  last: number;
}) {
  const range = row.kind === 'number' ? rangeOf(row) : null;
  const seats = row.perPlayer ? names.map((_, seat) => seat) : [0];
  const colorFor = (seat: number) => (row.perPlayer ? (tones[seat] ?? '') : 'var(--ink)');
  const width = Math.max(1, last);
  if (!range) {
    // A value that is no number has a mark where it changes.
    return (
      <svg
        role="img"
        aria-label={`${row.name}: when it changes`}
        viewBox={`0 0 ${width} ${seats.length}`}
        preserveAspectRatio="none"
        style={{ '--count': last } as CSSProperties}
      >
        {seats.map((seat) => (
          <path
            key={seat}
            style={{ '--mark': colorFor(seat) } as CSSProperties}
            d={changesOf(row, seat)
              .map((revision) => `M${revision} ${seat + 0.15}V${seat + 0.85}`)
              .join('')}
          />
        ))}
      </svg>
    );
  }
  const end = row.values.at(-1) ?? [];
  const ends = seats.map(
    (seat) => `${row.perPlayer ? `${names[seat] ?? ''} ` : ''}${showValue(end[seat])}`,
  );
  return (
    <>
      <span className="scale">{showValue(range.high)}</span>
      {range.high !== range.low && <span className="scale low">{showValue(range.low)}</span>}
      <svg
        className="lines"
        role="img"
        aria-label={`${row.name}, from ${showValue(range.low)} to ${showValue(range.high)}. At the end: ${ends.join(', ')}`}
        viewBox={`0 0 ${width} 1`}
        preserveAspectRatio="none"
        height={HEIGHT}
      >
        {seats.map((seat) => (
          <path
            key={seat}
            style={{ '--mark': colorFor(seat) } as CSSProperties}
            d={pathOf(row, seat)}
          />
        ))}
      </svg>
    </>
  );
});
