import type { MatchReport } from '@boardgame-studio/studio-protocol';

/** What the learner reads now. It lies above the game, so it covers nothing. */
export function LessonCard({ lesson }: { lesson: NonNullable<MatchReport['lesson']> }) {
  const { step, steps, title, text, isOver } = lesson;
  return (
    <section className="lesson" aria-label="Tutorial" aria-live="polite">
      <p className="hint">{isOver ? 'The end' : `Step ${step} of ${steps}`}</p>
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  );
}
