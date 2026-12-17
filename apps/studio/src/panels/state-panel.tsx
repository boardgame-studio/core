import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { JsonTree } from '../inspect/json-tree.js';

/** Shows the complete state with all secrets. */
export function StatePanel({ match: { state, before } }: { match: MatchReport }) {
  return (
    <JsonTree label="Complete state" value={state} before={before && { value: before.state }} />
  );
}
