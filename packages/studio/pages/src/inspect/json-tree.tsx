import { useId, useState } from 'react';
import {
  createTree,
  getChildren,
  isContainer,
  isHit,
  matches,
  summarize,
  type TreeFilter,
  type TreeNode,
} from './tree.js';

/** Shows JSON data as a tree that can be searched. Changes are marked. It is read-only. */
export function JsonTree({
  label,
  value,
  before,
}: {
  label: string;
  value: unknown;
  /** The same data at the revision before, or `null` at the start. */
  before: { readonly value: unknown } | null;
}) {
  const searchId = useId();
  const [text, setText] = useState('');
  const [onlyChanges, setOnlyChanges] = useState(false);
  const filter = { text: text.trim(), onlyChanges };
  const root = createTree(value, before);
  const isVisible = matches(root, filter);
  return (
    <section className="json-tree" aria-label={label}>
      <div className="tree-tools">
        <label htmlFor={searchId}>Search</label>
        <input
          id={searchId}
          type="search"
          value={text}
          onChange={({ target }) => {
            setText(target.value);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={onlyChanges}
            onChange={({ target }) => {
              setOnlyChanges(target.checked);
            }}
          />{' '}
          Only changes
        </label>
      </div>
      {!isVisible && (
        <p className="hint">{filter.text === '' ? 'Nothing has changed.' : 'Nothing found.'}</p>
      )}
      {isVisible &&
        (isContainer(value) ? (
          <Children node={root} filter={filter} depth={0} />
        ) : (
          <code>{summarize(value)}</code>
        ))}
    </section>
  );
}

/** One value with a tree inside, without a search of its own. `text` marks what is looked for. */
export function TreeBranch({ name, value, text }: { name: string; value: unknown; text: string }) {
  const node: TreeNode = { key: name, value, before: undefined, change: 'none' };
  // It opens only when the text is inside.
  const isInside = text !== '' && matches(node, { text, onlyChanges: false });
  return (
    <span className="json-tree">
      <ul>
        <Item node={node} filter={{ text: isInside ? text : '', onlyChanges: false }} depth={1} />
      </ul>
    </span>
  );
}

function Children({ node, filter, depth }: { node: TreeNode; filter: TreeFilter; depth: number }) {
  const children = getChildren(node).filter((child) => matches(child, filter));
  return (
    <ul>
      {children.map((child) => (
        <Item key={child.key} node={child} filter={filter} depth={depth} />
      ))}
    </ul>
  );
}

function Item({ node, filter, depth }: { node: TreeNode; filter: TreeFilter; depth: number }) {
  const { key, value, before, change } = node;
  /** `null` until somebody opens or closes the item. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const isHitItself = isHit(node, filter.text);
  // Inside of a hit, everything is visible again, so that its content can be read.
  const inner = isHitItself ? { ...filter, text: '' } : filter;
  const isFiltered = filter.onlyChanges || filter.text !== '';
  const isOpen = choice ?? (isFiltered ? !isHitItself : depth === 0);
  const canOpen = isContainer(value) && Object.keys(value).length > 0;
  const content = (
    <>
      <span className={isHitItself ? 'key hit' : 'key'}>{key}</span> <code>{summarize(value)}</code>
    </>
  );
  return (
    <li className={change}>
      {canOpen ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            setChoice(!isOpen);
          }}
        >
          {content}
        </button>
      ) : (
        <span className="leaf">{content}</span>
      )}
      {change !== 'none' && (
        <span className="change">
          {change === 'changed' && !isContainer(value) && before !== undefined
            ? `changed, was ${summarize(before)}`
            : change}
        </span>
      )}
      {canOpen && isOpen && <Children node={node} filter={inner} depth={depth + 1} />}
    </li>
  );
}
