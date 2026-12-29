import type { GameManifest } from '@boardgame-studio/sdk';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useGameApi } from '../api/client.js';
import { useHost } from '../host.js';
import { parseMarkdown, type Block, type Inline } from './markdown.js';

/** The buttons that open the guides of the game, such as the rules. */
export function GuideButtons({
  guides,
  open,
  onOpen,
}: {
  guides: GameManifest['guides'];
  open: number | null;
  onOpen: (index: number | null) => void;
}) {
  if (guides.length === 0) return null;
  return (
    <div className="guide-buttons">
      {guides.map(({ title }, index) => (
        <button
          key={title}
          type="button"
          aria-pressed={open === index}
          onClick={() => {
            onOpen(open === index ? null : index);
          }}
        >
          {title}
        </button>
      ))}
    </div>
  );
}

/** Shows a guide of the game next to the table. On a narrow screen, it covers the table. */
export function GuideDrawer({ index, onClose }: { index: number; onClose: () => void }) {
  const api = useGameApi();
  const [guide, setGuide] = useState<{ index: number; title: string; blocks: Block[] } | null>(
    null,
  );
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    api.readGuide(index).then(
      ({ title, text }) => {
        // The head of the drawer names the guide, so a first heading of level 1 is not repeated.
        const blocks = parseMarkdown(text);
        const [first] = blocks;
        if (first?.kind === 'heading' && first.level === 1) blocks.shift();
        if (isCurrent) setGuide({ index, title, blocks });
      },
      (error: unknown) => {
        if (isCurrent) setProblem(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [api, index]);
  const shown = guide?.index === index ? guide : null;

  return (
    <aside className="guide-drawer" aria-label={shown?.title ?? 'Guide'}>
      <div className="guide-head">
        <h2>{shown?.title ?? 'Guide'}</h2>
        <button type="button" className="close" aria-label="Close the guide" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="guide-text">
        {problem !== null && <p role="alert">{problem}</p>}
        {!shown && problem === null && <p role="status">Loading…</p>}
        {shown?.blocks.map((block, at) => (
          <BlockView key={at} block={block} getAssetUrl={api.getAssetUrl} />
        ))}
      </div>
    </aside>
  );
}

/** Shows a text in Markdown as a guide of the game looks, for pages of the host. It has no images. */
export function GuideText({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return blocks.map((block, at) => <BlockView key={at} block={block} getAssetUrl={null} />);
}

/** Gives the address of an image, or `null` where there are none. */
type AssetUrl = ((asset: string) => string) | null;

function BlockView({ block, getAssetUrl }: { block: Block; getAssetUrl: AssetUrl }) {
  const inline = (content: readonly Inline[]) => renderInline(content, getAssetUrl);
  const below = (blocks: readonly Block[]) =>
    blocks.map((child, at) => <BlockView key={at} block={child} getAssetUrl={getAssetUrl} />);
  switch (block.kind) {
    case 'code':
      return (
        <pre tabIndex={0}>
          <code>{block.text}</code>
        </pre>
      );
    case 'quote':
      return <blockquote>{below(block.children)}</blockquote>;
    case 'heading': {
      const Heading = `h${Math.min(block.level + 1, 5)}` as 'h2' | 'h3' | 'h4' | 'h5';
      return <Heading>{inline(block.content)}</Heading>;
    }
    case 'paragraph':
      return <p>{inline(block.content)}</p>;
    case 'list': {
      const items = block.items.map(({ content, children }, at) => (
        <li key={at}>
          {inline(content)}
          {below(children)}
        </li>
      ));
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'table':
      return (
        <table>
          <thead>
            <tr>
              {block.head.map((cell, at) => (
                <th key={at}>{inline(cell)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, at) => (
              <tr key={at}>
                {row.map((cell, column) => (
                  <td key={column}>{inline(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'rule':
      return <hr />;
  }
}

function renderInline(content: readonly Inline[], getAssetUrl: AssetUrl): ReactNode[] {
  return content.map((part, at): ReactNode => {
    switch (part.kind) {
      case 'text':
        return part.text;
      case 'bold':
        return <strong key={at}>{renderInline(part.children, getAssetUrl)}</strong>;
      case 'italic':
        return <em key={at}>{renderInline(part.children, getAssetUrl)}</em>;
      case 'code':
        return <code key={at}>{part.text}</code>;
      case 'image':
        return getAssetUrl === null ? (
          part.alt
        ) : (
          <img key={at} src={getAssetUrl(part.asset)} alt={part.alt} />
        );
      case 'link':
        return /^https?:\/\//.test(part.href) ? (
          <Website key={at} url={part.href}>
            {renderInline(part.children, getAssetUrl)}
          </Website>
        ) : (
          <span key={at}>{renderInline(part.children, getAssetUrl)}</span>
        );
    }
  });
}

/** A guide links only to websites, and not to other pages of the Studio. */
function Website({ url, children }: { url: string; children: ReactNode }) {
  const { openWebsite } = useHost();
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      onClick={(event) => {
        if (!openWebsite) return;
        event.preventDefault();
        openWebsite(url);
      }}
    >
      {children}
    </a>
  );
}
