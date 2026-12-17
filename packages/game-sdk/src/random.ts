/** The only source of randomness that game rules may use. */
export interface Random {
  /** Returns an integer between `min` and `max`, including both. */
  integer(min: number, max: number): number;
}
