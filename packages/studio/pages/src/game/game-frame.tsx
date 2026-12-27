import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { getScale, type Size } from './screens.js';

/** The page of the game. It stays in the document, because it also knows the game's options. */
export function GameFrame({
  url,
  name,
  screen,
  attach,
}: {
  url: string;
  name: string;
  /** The size of the simulated screen, or `null` for all available space. */
  screen: Size | null;
  /** Receives the frame, and returns a function that lets it go. */
  attach: (frame: HTMLIFrameElement | null) => () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setSpace({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const style: CSSProperties | undefined = screen
    ? { ...screen, transform: `scale(${getScale(screen, space)})` }
    : undefined;
  return (
    <div ref={container} className={screen ? 'game-space device' : 'game-space'}>
      <iframe
        key={url}
        ref={attach}
        src={url}
        title={name}
        style={style}
        // A click on this page allows the game to play sound, as if it was in the frame.
        allow="autoplay"
      />
    </div>
  );
}
