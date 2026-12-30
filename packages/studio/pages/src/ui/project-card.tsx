import type { ReactElement, ReactNode } from 'react';
import { Badge, Tag } from './badge.js';
import { cn } from './cn.js';
import { Cover } from './cover.js';
import type { ListChoice } from './project-list.js';
import { Loading, Skeleton } from './state.js';

type View = ListChoice['view'];

const GRID = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3';

/** The place of the cards, or of the rows. The site and the Studio have the same one. */
export function ProjectGrid({ view, children }: { view: View; children: ReactNode }) {
  return <ul className={view === 'board' ? GRID : 'grid gap-2.5'}>{children}</ul>;
}

/** The shapes of the cards while they load. */
export function ProjectShapes({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <Loading label={label} className={GRID}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="overflow-hidden rounded-xl border border-line bg-surface">
          <Skeleton className="aspect-[16/10] rounded-none" />
          <div className="grid h-44 content-start gap-2.5 p-4.5">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-11" />
          </div>
        </div>
      ))}
    </Loading>
  );
}

/** The first tags of a game in one line, and how many more there are. */
export function Tags({ tags, most = 3 }: { tags: readonly string[]; most?: number }) {
  if (tags.length === 0) return null;
  const more = tags.slice(most);
  return (
    <span className="flex min-w-0 gap-1.5 overflow-hidden">
      {tags.slice(0, most).map((tag) => (
        <Tag key={tag}>{tag}</Tag>
      ))}
      {more.length > 0 && (
        <Badge title={more.join(', ')} className="shrink-0">
          <span aria-hidden>+{more.length}</span>
          <span className="sr-only">and {more.join(', ')}</span>
        </Badge>
      )}
    </span>
  );
}

/** A game on the board, or in a row of the list. All of it leads to the game; the title is the link. */
export function ProjectCard({
  view,
  title,
  link,
  cover,
  description = null,
  facts,
  detail,
  badges,
  tags,
  problem = null,
  actions,
}: {
  view: View;
  title: string;
  /** A link or a button to the game, with this content and these classes. */
  link: (content: ReactNode, className: string) => ReactElement;
  cover: string | null;
  description?: string | null;
  /** Short facts, such as `2 to 4 players`. */
  facts?: ReactNode;
  /** One more line, such as the folder of the game. */
  detail?: ReactNode;
  /** The state of the game. */
  badges?: ReactNode;
  tags: readonly string[];
  /** What is wrong with the game. */
  problem?: string | null;
  /** Buttons beside the link. */
  actions?: ReactNode;
}) {
  const isRow = view === 'list';
  const heading = (
    <h2 className={cn('leading-tight wrap-anywhere', isRow ? 'text-base' : 'text-xl')}>
      {link(
        title,
        "cursor-pointer text-left outline-none after:absolute after:inset-0 after:content-['']",
      )}
    </h2>
  );
  const lines = (
    <>
      {facts !== undefined && facts !== '' && <p className="text-sm text-quiet">{facts}</p>}
      {detail !== undefined && <p className="truncate text-xs text-quiet">{detail}</p>}
    </>
  );
  const trouble = problem !== null && (
    <pre className="font-sans text-sm wrap-anywhere whitespace-pre-wrap text-bad-ink">
      {problem}
    </pre>
  );
  // Above the link, which covers all of the card.
  const buttons = actions !== undefined && (
    <div className="relative z-10 flex shrink-0 items-center gap-1.5">{actions}</div>
  );
  const look =
    'relative overflow-hidden rounded-xl border border-line bg-surface hover:border-quiet has-[:is(a,button):focus-visible]:border-ink';
  if (isRow) {
    return (
      <li className={cn(look, 'flex items-center gap-4 pr-4 max-sm:flex-wrap max-sm:pb-3')}>
        <Cover src={cover} title={title} className="aspect-square w-20 shrink-0 self-stretch" />
        <div className="grid min-w-0 grow basis-40 gap-0.5 py-2.5">
          {heading}
          {lines}
          {trouble}
        </div>
        <div className="flex max-w-1/2 min-w-0 shrink-0 gap-1.5 max-sm:order-last max-sm:max-w-full max-sm:pl-4">
          {badges}
          <Tags tags={tags} most={2} />
        </div>
        {buttons}
      </li>
    );
  }
  return (
    <li className={cn(look, 'flex flex-col')}>
      <Cover src={cover} title={title} />
      <div className="flex grow flex-col gap-2.5 p-4.5">
        {heading}
        <div className="grow">
          <p className="line-clamp-2 text-[15px] text-quiet">{description}</p>
        </div>
        {lines}
        {trouble}
        <Tags tags={tags} />
        <div className="flex min-h-9 items-center justify-between gap-2">
          <span className="flex min-w-0 gap-1.5 overflow-hidden">{badges}</span>
          {buttons}
        </div>
      </div>
    </li>
  );
}
