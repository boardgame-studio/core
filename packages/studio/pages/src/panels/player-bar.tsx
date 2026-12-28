import type { PieceColor } from '@boardgame-studio/sdk';
import { ChevronDown, Eye } from 'lucide-react';
import { Popover } from 'radix-ui';
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { playerColor } from './player-name.js';

export interface BarPlayer {
  readonly id: string;
  readonly name: string;
  /** What to know about them now, such as "Your turn". */
  readonly note: ReactNode;
  /** Of their pieces. */
  readonly color?: Pick<PieceColor, 'name' | 'value'> | null | undefined;
  /** The match waits for them. */
  readonly isActive: boolean;
  /** Who looks at the page plays this seat. */
  readonly isYou?: boolean;
  readonly isWinner?: boolean;
  /** Nobody plays this seat any more. */
  readonly isGone?: boolean;
}

interface SeatedPlayer extends BarPlayer {
  readonly tone: string;
}

const toStyle = ({ tone }: SeatedPlayer) => ({ '--player': tone }) as CSSProperties;

/**
 * Who plays, in the order of the seats, and whose turn it is: the current player has their color of the
 * timeline and the graphs. It takes the room that its row has left
 * and never a second row: when not all fit, it shows the current player, and a click lists the others.
 */
export function PlayerBar({
  players: seats,
  shown = null,
  onShow,
}: {
  players: readonly BarPlayer[];
  /** The player whose picture of the game is on the screen. */
  shown?: string | null;
  /** Shows the game as a player sees it. Without it, a click on a player does nothing. */
  onShow?: ((player: string) => void) | undefined;
}) {
  const players = seats.map((player, seat): SeatedPlayer => ({
    ...player,
    tone: playerColor(seat, player.color?.value),
  }));
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const isFolded = useOverflow(list, players.map(({ id }) => id).join()) && players.length > 1;
  const at = findCurrent(players);
  const current = players[at];
  // Who comes next is first.
  const others = [...players.slice(at + 1), ...players.slice(0, at)];
  // With a list to choose from, the current player is in it too.
  const listed = onShow && current ? [current, ...others] : others;
  const view = { shown, onShow };
  return (
    // `tools.css` has a style only for what is inside `studio-tools`, so the list is in here too.
    // That style cannot reach this element itself.
    <div
      ref={setPlace}
      className="studio-tools player-bar"
      style={{ flex: '1 1 170px', minWidth: 64 }}
    >
      <div className={isFolded ? 'row folded' : 'row'}>
        <ul ref={list} aria-label="Players" className="seats">
          {players.map((player) => (
            <PlayerItem key={player.id} player={player} {...view} />
          ))}
        </ul>
        {isFolded && current && (
          <Popover.Root>
            <Popover.Trigger
              className={`current ${toClass(current)}`}
              style={toStyle(current)}
              title="Show the other players"
            >
              <PlayerCard player={current} />
              <span className="more">
                <span aria-hidden>+{others.length}</span>
                <span className="only-read">
                  and {others.length} {others.length === 1 ? 'other player' : 'other players'}
                </span>
                <ChevronDown aria-hidden size={16} />
              </span>
            </Popover.Trigger>
            <Popover.Portal container={place}>
              <Popover.Content
                className="other-players"
                align="start"
                sideOffset={6}
                collisionPadding={8}
                aria-label={onShow ? 'All players' : 'Other players'}
              >
                <ul aria-label={onShow ? 'All players' : 'Other players'} className="seats">
                  {listed.map((player) => (
                    <PlayerItem key={player.id} player={player} {...view} />
                  ))}
                </ul>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
    </div>
  );
}

/** Whether the row of players is wider than its room. A hidden one still tells. */
function useOverflow(list: RefObject<HTMLUListElement | null>, ids: string): boolean {
  const [isOver, setIsOver] = useState(false);
  useLayoutEffect(() => {
    const row = list.current;
    if (!row) return;
    const measure = () => {
      setIsOver(row.scrollWidth > row.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    // A note or a font can change the width of a player too.
    for (const part of [row, ...row.children]) observer.observe(part);
    return () => {
      observer.disconnect();
    };
  }, [list, ids]);
  return isOver;
}

/** Several can be at turn at once: then you come first. */
function findCurrent(players: readonly BarPlayer[]): number {
  const tests: ((player: BarPlayer) => boolean | undefined)[] = [
    ({ isActive, isYou }) => isActive && isYou,
    ({ isActive }) => isActive,
    ({ isWinner }) => isWinner,
    ({ isYou }) => isYou,
  ];
  for (const test of tests) {
    const index = players.findIndex(test);
    if (index !== -1) return index;
  }
  return 0;
}

function PlayerItem({
  player,
  shown,
  onShow,
}: {
  player: SeatedPlayer;
  shown: string | null;
  onShow: ((player: string) => void) | undefined;
}) {
  const current = player.isActive ? 'step' : undefined;
  const look = { className: toClass(player), style: toStyle(player) };
  if (!onShow) {
    return (
      <li {...look} aria-current={current}>
        <PlayerCard player={player} />
      </li>
    );
  }
  const isShown = player.id === shown;
  return (
    <li aria-current={current}>
      <button
        type="button"
        {...look}
        aria-pressed={isShown}
        title={isShown ? `You see the game as ${player.name}` : `See the game as ${player.name}`}
        onClick={() => {
          onShow(player.id);
        }}
      >
        <PlayerCard player={player} />
        {isShown && <Eye aria-hidden size={16} />}
      </button>
    </li>
  );
}

function toClass({ isActive, isWinner = false, isGone = false }: BarPlayer): string {
  return [
    'player',
    ...(isActive ? ['active'] : []),
    ...(isWinner ? ['winner'] : []),
    ...(isGone ? ['gone'] : []),
  ].join(' ');
}

function PlayerCard({ player: { name, note, color } }: { player: BarPlayer }) {
  return (
    <>
      <span aria-hidden className="avatar">
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="who">
        <strong>
          {color && (
            <>
              <span
                aria-hidden
                className="color-dot"
                title={color.name}
                style={{ background: color.value }}
              />
              <span className="only-read">{color.name}, </span>
            </>
          )}
          <span className="name">{name}</span>
        </strong>
        <span className="note">{note}</span>
      </span>
    </>
  );
}
