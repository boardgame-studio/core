import type { GameCommand, RandomState } from '@boardgame-studio/sdk';

/** The page asks a worker for the move of one computer player. */
export interface AgentRequest {
  readonly id: number;
  /** The name of the export of the agent. */
  readonly agent: string;
  readonly playerId: string;
  readonly view: unknown;
  readonly actions: readonly GameCommand[];
  readonly random: RandomState;
  readonly timeLimit: number;
}

/** The answer of the worker, with the state of the random numbers after the move. */
export type AgentResponse =
  | { readonly id: number; readonly command: GameCommand; readonly random: RandomState }
  | { readonly id: number; readonly error: { readonly message: string; readonly stack?: string } };
