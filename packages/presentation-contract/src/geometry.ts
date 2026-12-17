/** A position. `x` grows to the right, and `y` grows downwards. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** `x` and `y` are the top left corner. */
export interface Rectangle extends Point {
  readonly width: number;
  readonly height: number;
}
