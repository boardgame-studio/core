import {
  ChevronsUpDown,
  LayoutGrid,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, Popover, Slot } from 'radix-ui';
import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { SidePanel, type KeptPanel } from './side-panel.js';
import { arrange, DEFAULT_CHOICE } from './ui/project-list.js';
import { toneOf, type Tone } from './ui/tone.js';

/** The keys that lead somewhere, as text such as `⌘1`, and for `aria-keyshortcuts` such as `Meta+1`. */
export interface Shortcut {
  readonly text: string;
  readonly keys: string;
}

/** A page of a game, as the menu shows it. */
export interface MenuPage {
  readonly id: string;
  readonly title: string;
  readonly icon: LucideIcon;
  /** What the page is for, as the color of its icon. */
  readonly tone?: Tone;
  /** What waits there. A dot shows it, and a screen reader reads it. */
  readonly note?: string | undefined;
  /** Something runs there, as `note` says. A light goes around the item, instead of the dot. */
  readonly isRunning?: boolean;
  /** It is not there yet. */
  readonly isSoon?: boolean;
  /** It shows on hover. The page that has the menu listens for it. */
  readonly shortcut?: Shortcut;
}

/** Another game of the designer. */
export interface OtherGame {
  readonly id: string;
  readonly title: string;
  /** Its picture. Without one, the first letter of its name stands there. */
  readonly cover?: ReactNode;
  /** A link or a button to it, with `content` in it. */
  readonly link: (content: ReactNode) => ReactElement;
}

interface Props {
  title: string;
  /** The picture of the game. */
  cover?: ReactNode;
  /** The other games. The page opens them on the page that is open now. */
  others: readonly OtherGame[];
  /** A link or a button to the list of all games, with `content` in it. */
  all: (content: ReactNode) => ReactElement;
  pages: readonly MenuPage[];
  /** The `id` of the open page. */
  shown: string | null;
  /** A link or a button to a page, with `content` in it. */
  linkTo: (page: MenuPage, content: ReactNode) => ReactElement;
  /** Those of the choice of another game, of the list of all games, and of folding. */
  shortcuts?: Partial<Readonly<Record<'games' | 'all' | 'fold', Shortcut>>>;
}

/** The keys at the end of an item, while the pointer or the focus is on it. */
const Keys = ({ of }: { of: Shortcut | undefined }) =>
  of && (
    <kbd aria-hidden className="keys">
      {of.text}
    </kbd>
  );
/** Where no room is for the keys, the tooltip has them. */
const withKeys = (text: string, shortcut: Shortcut | undefined) =>
  shortcut ? `${text} (${shortcut.text})` : text;

/**
 * The menu of a game at the side: the game on top, then its pages. It folds to icons, and only the
 * designer folds or opens it: it is the same on every page and beside a match. The Studio and the
 * website show the same one, so that you find your way in both.
 */
export function ProjectMenu({
  hasDrawer = false,
  kept,
  ...menu
}: Props & {
  /** In a narrow window, a bar with a button opens the menu over the page. */
  hasDrawer?: boolean;
  /** Where the choice is kept, when the page is first drawn on a server. */
  kept?: KeptPanel;
}) {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  return (
    <>
      {hasDrawer && <Drawer {...menu} place={place} />}
      <SidePanel
        name="menu"
        side="left"
        label="the menu"
        className={hasDrawer ? 'menu has-drawer' : 'menu'}
        {...(kept && { kept })}
      >
        {(isCollapsed, toggle) => (
          <>
            <Head {...menu} isCollapsed={isCollapsed} place={place} />
            <Pages {...menu} isCollapsed={isCollapsed} />
            <button
              type="button"
              className="item fold"
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? 'Open the menu' : undefined}
              aria-keyshortcuts={menu.shortcuts?.fold?.keys}
              title={isCollapsed ? withKeys('Open the menu', menu.shortcuts?.fold) : undefined}
              onClick={toggle}
            >
              {isCollapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
              <span className="name">Fold the menu</span>
              <Keys of={menu.shortcuts?.fold} />
            </button>
          </>
        )}
      </SidePanel>
      {/* What opens over the page. `tools.css` has a style only for what is inside `studio-tools`. */}
      <div className="studio-tools" style={{ display: 'contents' }}>
        <div ref={setPlace} style={{ display: 'contents' }} />
      </div>
    </>
  );
}

function Head({
  title,
  cover,
  others,
  all,
  shortcuts,
  isCollapsed,
  place,
}: Props & { isCollapsed: boolean; place: HTMLElement | null }) {
  const [search, setSearch] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const found = arrange(
    others,
    ({ title: name }) => ({
      name,
      description: null,
      tags: [],
      players: null,
      status: '',
      changedAt: null,
    }),
    { ...DEFAULT_CHOICE, sort: 'name', search },
  );
  /** Goes through the games with the arrows, and from the search to the first one with Enter. */
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const games = [...(list.current?.querySelectorAll<HTMLElement>('a, button') ?? [])];
    const at = games.indexOf(event.target as HTMLElement);
    if (event.key === 'ArrowDown') games[at + 1]?.focus();
    else if (event.key === 'ArrowUp') games[Math.max(at - 1, 0)]?.focus();
    else if (event.key === 'Enter' && at === -1 && search.trim() !== '') games[0]?.click();
    else return;
    event.preventDefault();
  };
  return (
    // As it also opens above the drawer, which holds the focus.
    <Popover.Root
      modal
      onOpenChange={() => {
        setSearch('');
      }}
    >
      <Popover.Trigger
        className="project"
        aria-label={`${title}. Choose another game`}
        aria-keyshortcuts={shortcuts?.games?.keys}
        title={
          shortcuts?.games
            ? withKeys(isCollapsed ? title : 'Choose another game', shortcuts.games)
            : isCollapsed
              ? title
              : undefined
        }
      >
        <span aria-hidden className="project-cover" style={toneStyle(toneOf(title))}>
          {cover ?? title.charAt(0).toUpperCase()}
        </span>
        <strong className="name">{title}</strong>
        <ChevronsUpDown aria-hidden className="name" />
      </Popover.Trigger>
      <Popover.Portal container={place}>
        <Popover.Content
          className="project-list"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Other games"
          onKeyDown={press}
        >
          {others.length > 0 && (
            <input
              type="search"
              aria-label="Find a project"
              placeholder="Find a project"
              value={search}
              onChange={({ target }) => {
                setSearch(target.value);
              }}
            />
          )}
          <div ref={list}>
            <div className="games">
              {found.map(({ id, title: name, cover: picture, link }) => (
                <Popover.Close key={id} asChild>
                  {link(
                    <>
                      <span aria-hidden className="project-cover" style={toneStyle(toneOf(name))}>
                        {picture ?? name.charAt(0).toUpperCase()}
                      </span>
                      {name}
                    </>,
                  )}
                </Popover.Close>
              ))}
              {others.length > 0 && found.length === 0 && <p role="status">No project fits.</p>}
            </div>
            <Popover.Close asChild>
              {all(
                <>
                  <LayoutGrid aria-hidden />
                  All your projects
                  <Keys of={shortcuts?.all} />
                </>,
              )}
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const toneStyle = (tone: Tone | undefined) =>
  tone && ({ '--tone': `var(--${tone}-ink)` } as CSSProperties);

function Pages({
  title,
  pages,
  shown,
  linkTo,
  isCollapsed,
  onOpen,
}: Props & { isCollapsed: boolean; onOpen?: () => void }) {
  return (
    <nav aria-label={`Pages of ${title}`}>
      {pages.map((page) => {
        const {
          id,
          title: name,
          icon: Icon,
          tone,
          note,
          isRunning = false,
          isSoon = false,
          shortcut,
        } = page;
        const isShown = id === shown;
        return (
          <Slot.Root
            key={id}
            className={isRunning ? 'item has-light' : 'item'}
            aria-label={isCollapsed ? name : undefined}
            aria-description={note}
            aria-keyshortcuts={shortcut?.keys}
            title={isCollapsed ? withKeys(name, shortcut) : undefined}
            aria-current={isShown ? 'page' : undefined}
            style={toneStyle(tone)}
            onClick={onOpen}
          >
            {linkTo(
              page,
              <>
                <Icon aria-hidden />
                <span className="name">{name}</span>
                {isSoon && <span className="soon">Soon</span>}
                <Keys of={shortcut} />
                {note !== undefined && !isRunning && (
                  <span aria-hidden className="note" title={note} />
                )}
              </>,
            )}
          </Slot.Root>
        );
      })}
    </nav>
  );
}

function Drawer({ place, ...menu }: Props & { place: HTMLElement | null }) {
  const [isOpen, setOpen] = useState(false);
  const page = menu.pages.find(({ id }) => id === menu.shown);
  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <div className="menu-bar">
        <Dialog.Trigger className="item">
          <MenuIcon aria-hidden />
          <span>
            {menu.title}
            {page && `, ${page.title}`}
          </span>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal container={place}>
        <Dialog.Overlay className="menu-shade" />
        <Dialog.Content className="menu menu-drawer" aria-describedby={undefined}>
          <Dialog.Title className="only-read">Menu of {menu.title}</Dialog.Title>
          <Dialog.Close className="item close" aria-label="Close the menu">
            <X aria-hidden />
          </Dialog.Close>
          <Head {...menu} isCollapsed={false} place={place} />
          <Pages
            {...menu}
            isCollapsed={false}
            onOpen={() => {
              setOpen(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
