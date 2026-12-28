import { ChevronsUpDown, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, DropdownMenu, Slot } from 'radix-ui';
import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import { SidePanel, type KeptPanel } from './side-panel.js';
import type { Tone } from './ui/tone.js';

/** A page of a game, as the menu shows it. */
export interface MenuPage {
  readonly id: string;
  readonly title: string;
  readonly icon: LucideIcon;
  /** What the page is for. Its icon has this color while the page is open. */
  readonly tone?: Tone;
  /** Something goes on there. A dot shows it, and a screen reader reads it. */
  readonly note?: string | undefined;
  /** It is not there yet. */
  readonly isSoon?: boolean;
  /** A line above it. */
  readonly isApart?: boolean;
}

interface Props {
  title: string;
  /** The picture of the game. */
  cover?: ReactNode;
  /** The other games and the way to all of them, each a link or a button. */
  others: readonly ReactElement[];
  pages: readonly MenuPage[];
  /** The `id` of the open page. */
  shown: string | null;
  /** A link or a button to a page, with `content` in it. */
  linkTo: (page: MenuPage, content: ReactNode) => ReactElement;
}

/**
 * The menu of a game at the side: the game on top, then its pages. It folds to icons. The Studio and
 * the website show the same one, so that you find your way in both.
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
        foldsForMatch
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
              title={isCollapsed ? 'Open the menu' : undefined}
              onClick={toggle}
            >
              {isCollapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
              <span className="name">Fold the menu</span>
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
  isCollapsed,
  place,
}: Props & { isCollapsed: boolean; place: HTMLElement | null }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="project"
        aria-label={`${title}. Choose another game`}
        title={isCollapsed ? title : undefined}
      >
        <span aria-hidden className="project-cover">
          {cover ?? title.charAt(0).toUpperCase()}
        </span>
        <strong className="name">{title}</strong>
        <ChevronsUpDown aria-hidden className="name" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal container={place}>
        <DropdownMenu.Content
          className="project-list"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Other games"
        >
          {others.map((game, index) => (
            <DropdownMenu.Item key={game.key ?? index} asChild>
              {game}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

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
        const { id, title: name, icon: Icon, tone, note, isSoon = false, isApart = false } = page;
        const isShown = id === shown;
        return (
          <Fragment key={id}>
            {isApart && <hr />}
            <Slot.Root
              className="item"
              aria-label={isCollapsed ? name : undefined}
              aria-description={note}
              title={isCollapsed ? name : undefined}
              aria-current={isShown ? 'page' : undefined}
              onClick={onOpen}
            >
              {linkTo(
                page,
                <>
                  <Icon
                    aria-hidden
                    {...(isShown && tone && { style: { color: `var(--${tone}-ink)` } })}
                  />
                  <span className="name">{name}</span>
                  {isSoon && <span className="soon">Soon</span>}
                  {note !== undefined && <span aria-hidden className="note" title={note} />}
                </>,
              )}
            </Slot.Root>
          </Fragment>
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
