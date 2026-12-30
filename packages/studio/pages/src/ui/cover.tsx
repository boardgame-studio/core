import { Dices } from 'lucide-react';
import { cn } from './cn.js';
import { TINT, toneOf } from './tone.js';

/** The picture of a game, or a stand-in in its color. The name is always beside it, so it has no text. */
export function Cover({
  src,
  title,
  className,
}: {
  src: string | null;
  /** The name of the game. The same name has the same color everywhere. */
  title: string;
  className?: string;
}) {
  const shape = cn('aspect-[16/10] w-full', className);
  if (src !== null) return <img src={src} alt="" className={cn('object-cover', shape)} />;
  return (
    <div aria-hidden className={cn('grid place-items-center', TINT[toneOf(title)], shape)}>
      <Dices className="size-[30%] max-h-20 opacity-70" strokeWidth={1.25} />
    </div>
  );
}
