/** The page of the game. It stays in the document, because it also knows the game's options. */
export function GameFrame({
  url,
  name,
  attach,
}: {
  url: string;
  name: string;
  /** Receives the frame, and returns a function that lets it go. */
  attach: (frame: HTMLIFrameElement | null) => () => void;
}) {
  return <iframe ref={attach} src={url} title={name} className="game-frame" />;
}
