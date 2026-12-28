import { Fragment } from 'react';
import { isContainer } from '../inspect/tree.js';
import { TreeBranch } from '../inspect/json-tree.js';
import { PlayerName, usePlayers } from './player-name.js';
import { typeOf } from './search.js';
import { cssOf } from './type-colors.js';

/** Marks each place with the text, in any case. */
export function Marked({ text, wanted }: { text: string; wanted: string }) {
  const looked = wanted.trim().toLowerCase();
  if (looked === '') return text;
  const parts = [];
  let from = 0;
  const lower = text.toLowerCase();
  for (let at = lower.indexOf(looked); at !== -1; at = lower.indexOf(looked, from)) {
    parts.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + looked.length)}</mark>);
    from = at + looked.length;
  }
  return [...parts, text.slice(from)];
}

/** A list of short values fits in the line. */
const LINE = 48;

/**
 * A command or an event as its name and its fields, with the names of the players for their IDs. A larger value opens as a tree, and what is not an
 * object stays JSON.
 */
export function Readable({
  value,
  wanted,
  color,
}: {
  value: unknown;
  wanted: string;
  /** The color of its type. */
  color?: string | undefined;
}) {
  const getPlayer = usePlayers();
  if (!isContainer(value) || Array.isArray(value)) {
    return (
      <code>
        <Marked text={JSON.stringify(value)} wanted={wanted} />
      </code>
    );
  }
  const type = typeOf(value);
  const fields = Object.entries(value as Readonly<Record<string, unknown>>).filter(
    ([key]) => type === null || key !== 'type',
  );
  return (
    <span className="readable">
      {type !== null && (
        <b>
          {color !== undefined && (
            <i className="type-dot" style={{ background: cssOf(color) }} aria-hidden />
          )}
          <Marked text={type} wanted={wanted} />
        </b>
      )}
      {fields.map(([key, field]) => {
        const ids = (Array.isArray(field) ? field : [field]) as unknown[];
        const short = shorten(field);
        return short === null ? (
          <TreeBranch key={key} name={key} value={field} text={wanted.trim()} />
        ) : (
          <span key={key} className="field-of">
            <i>
              <Marked text={key} wanted={wanted} />:
            </i>{' '}
            {ids.length > 0 && ids.every((id) => getPlayer(id)) ? (
              ids.map((id, index) => (
                <Fragment key={index}>
                  {index > 0 && ', '}
                  <PlayerName id={String(id)} />
                </Fragment>
              ))
            ) : (
              <Marked text={short} wanted={wanted} />
            )}
          </span>
        );
      })}
    </span>
  );
}

/** The value in a few words, or `null` when it needs a tree. */
function shorten(value: unknown): string | null {
  if (!isContainer(value)) return typeof value === 'string' ? value : JSON.stringify(value);
  const items = Object.values(value) as unknown[];
  if (items.length === 0) return Array.isArray(value) ? 'none' : '{}';
  if (!Array.isArray(value) || items.some(isContainer)) return null;
  const text = items.map((item) => shorten(item)).join(', ');
  return text.length <= LINE ? text : null;
}
