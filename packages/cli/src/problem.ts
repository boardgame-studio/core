/** A problem that the developer can solve. The CLI shows only its message, and no stack. */
export class Problem extends Error {
  override readonly name = 'Problem';
}
