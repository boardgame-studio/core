import { ChevronUp } from 'lucide-react';
import {
  createContext,
  use,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

/** What the designer chose for a panel. Without a size, the style decides. */
export interface PanelChoice {
  readonly isCollapsed: boolean;
  readonly width?: number;
  readonly height?: number;
}

/** Another place for the choice than the browser's storage, which a server cannot read. */
export interface KeptPanel {
  readonly start: PanelChoice;
  readonly save: (choice: PanelChoice) => void;
}

/** The match on the screen, another object for each one, or `null`. */
export const ShownMatchContext = createContext<object | null>(null);

/**
 * Whether the panels of a match are folded, by their names. A playtest that waits during a replay finds
 * them as they were when it comes back.
 */
const foldedPanels = new WeakMap<object, Map<string, boolean>>();

/** In pixels. Dragging below `collapse` leaves only the icons. */
interface Limits {
  readonly min: number;
  readonly max: number;
  readonly collapse: number;
}

/** Where the edge is that moves. What is below the game has it on top. */
type Edge = 'left' | 'right' | 'top';

const LIMITS: Readonly<Record<Edge, Limits>> = {
  right: { min: 84, max: 360, collapse: 72 },
  left: { min: 280, max: 720, collapse: 200 },
  top: { min: 200, max: 900, collapse: 130 },
};
/** How far a key moves the edge, in pixels. */
const STEP = 16;
/** A shorter way of the pointer is a click, in pixels. */
const CLICK = 3;

/**
 * A panel at the side, whose edge the designer can drag. Past a point, or after a double click on the
 * edge, only its icons are left. The browser remembers it.
 */
export function SidePanel({
  name,
  side,
  label,
  className,
  isInert = false,
  foldsForMatch = false,
  startsOpen = false,
  tongue,
  kept,
  children,
}: {
  /** The name under which the choice is kept. */
  name: string;
  /** The side of the window. */
  side: 'left' | 'right' | 'bottom';
  /** What the panel is, in the name of its edge. */
  label: string;
  className: string;
  isInert?: boolean;
  /**
   * A match needs the room, so the panel folds when one opens, and is as before when it closes. Who
   * opens the panel during a match has it open until the end of that match.
   */
  foldsForMatch?: boolean;
  /** With `foldsForMatch`: a match does not fold it at first. */
  startsOpen?: boolean;
  /**
   * The names of a small tab in the middle of the edge. A click on it opens or folds the panel, and a drag
   * changes the size. Without it, the panel has its own button.
   */
  tongue?: { readonly open: string; readonly fold: string };
  kept?: KeptPanel;
  children: (isCollapsed: boolean, toggle: () => void) => ReactNode;
}) {
  const key = `bgs:side:${name}`;
  const [chosen, setChosen] = useState(() => kept?.start ?? readChoice(key));
  const shownMatch = use(ShownMatchContext);
  const match = foldsForMatch ? shownMatch : null;
  const [, setDuringMatch] = useState<object>();
  const choice: PanelChoice = match
    ? {
        ...chosen,
        isCollapsed: foldedPanels.get(match)?.get(name) ?? !startsOpen,
      }
    : chosen;
  const { isCollapsed, width, height } = choice;
  const panel = useRef<HTMLDivElement>(null);
  /** The edge stays the same one during a drag, also when the panel moves to another place. */
  const drag = useRef<{
    edge: Edge;
    box: DOMRect;
    x: number;
    y: number;
    moved: boolean;
    before: PanelChoice;
  } | null>(null);
  const [isDragging, setDragging] = useState(false);
  /** The click that ends a drag of the tab does not fold the panel. */
  const wasDragged = useRef(false);
  const edge: Edge = ({ left: 'right', right: 'left', bottom: 'top' } as const)[side];

  const choose = (next: PanelChoice) => {
    if (match) {
      const panels = foldedPanels.get(match) ?? new Map<string, boolean>();
      foldedPanels.set(match, panels.set(name, next.isCollapsed));
      setDuringMatch({});
    }
    // What a match changes is only for that match.
    const lasting = match ? { ...next, isCollapsed: chosen.isCollapsed } : next;
    setChosen(lasting);
    if (kept) kept.save(lasting);
    else localStorage.setItem(key, JSON.stringify(lasting));
  };
  /** Gives the panel a size, as the edge asks for it. */
  const resize = (edge: Edge, wanted: number) => {
    const { min, max, collapse } = LIMITS[edge];
    if (wanted < collapse) {
      // The way there went through small sizes. It opens again with the size from before.
      choose({ ...(drag.current?.before ?? choice), isCollapsed: true });
      return;
    }
    const size = Math.round(Math.min(Math.max(wanted, min), max));
    choose({ ...choice, isCollapsed: false, [edge === 'top' ? 'height' : 'width']: size });
  };
  const toggle = () => {
    choose({ ...choice, isCollapsed: !isCollapsed });
  };

  const move = ({ clientX, clientY }: PointerEvent) => {
    const { current } = drag;
    if (!current) return;
    const { edge, box, x, y } = current;
    current.moved ||= Math.hypot(clientX - x, clientY - y) > CLICK;
    if (!current.moved) return;
    wasDragged.current = true;
    // As far as the pointer went, so that the panel does not jump to it at the start.
    if (edge === 'right') resize(edge, box.width + clientX - x);
    else if (edge === 'left') resize(edge, box.width - (clientX - x));
    else resize(edge, box.height - (clientY - y));
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      toggle();
      return;
    }
    const [more, less] = {
      right: ['ArrowRight', 'ArrowLeft'],
      left: ['ArrowLeft', 'ArrowRight'],
      top: ['ArrowUp', 'ArrowDown'],
    }[edge];
    if (event.key !== more && event.key !== less) return;
    event.preventDefault();
    if (isCollapsed) {
      if (event.key === more) toggle();
      return;
    }
    const box = panel.current?.getBoundingClientRect();
    const size = (edge === 'top' ? box?.height : box?.width) ?? 0;
    // From the smallest size, one more step collapses it.
    if (event.key === less && size <= LIMITS[edge].min) toggle();
    else resize(edge, Math.max(size + (event.key === more ? STEP : -STEP), LIMITS[edge].min));
  };
  const stop = () => {
    drag.current = null;
    setDragging(false);
  };

  /** What drags the edge: the edge itself, and the tab in the middle of it. */
  const handle = {
    onPointerDown: (event: PointerEvent) => {
      const box = panel.current?.getBoundingClientRect();
      wasDragged.current = false;
      if (event.button !== 0 || !box) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        edge,
        box,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        before: choice,
      };
      setDragging(true);
    },
    onPointerMove: move,
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
  };

  return (
    <div
      ref={panel}
      className={`${className}${isCollapsed ? ' collapsed' : ''}`}
      inert={isInert}
      style={
        {
          ...(width !== undefined && { '--chosen-width': `${width}px` }),
          ...(height !== undefined && { '--chosen-height': `${height}px` }),
        } as CSSProperties
      }
    >
      {tongue && (
        <button
          type="button"
          className={`tongue ${edge}`}
          aria-label={isCollapsed ? tongue.open : tongue.fold}
          title={isCollapsed ? tongue.open : tongue.fold}
          {...handle}
          onClick={() => {
            if (wasDragged.current) wasDragged.current = false;
            else toggle();
          }}
        >
          <ChevronUp aria-hidden size={14} />
        </button>
      )}
      {children(isCollapsed, toggle)}
      <div
        role="separator"
        tabIndex={0}
        aria-label={`Edge of ${label}`}
        aria-orientation={edge === 'top' ? 'horizontal' : 'vertical'}
        aria-valuetext={!isCollapsed ? 'Open' : side === 'bottom' ? 'Folded' : 'Only icons'}
        title={`Drag to change the size. Double-click to ${isCollapsed ? 'open' : 'collapse'}`}
        className={`edge ${edge}${isDragging ? ' dragging' : ''}`}
        {...handle}
        onDoubleClick={toggle}
        onKeyDown={press}
      />
    </div>
  );
}

/** Whether the window has no room beside the game, so that everything is below it. */
export const useNarrow = (): boolean => useMedia(NARROW);

/**
 * Whether this is a phone, upright or sideways. It plays and playtests, and has no room for the tools
 * of a designer.
 */
export const usePhone = (): boolean => useMedia(PHONE);

const NARROW = '(max-width: 800px)';
const PHONE = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)';

function useMedia(media: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const query = window.matchMedia(media);
      query.addEventListener('change', listener);
      return () => {
        query.removeEventListener('change', listener);
      };
    },
    [media],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(media).matches,
    () => false,
  );
}

function readChoice(key: string): PanelChoice {
  try {
    const { isCollapsed, width, height } = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<
      string,
      unknown
    >;
    return {
      isCollapsed: isCollapsed === true,
      ...(typeof width === 'number' && { width }),
      ...(typeof height === 'number' && { height }),
    };
  } catch {
    return { isCollapsed: false };
  }
}
