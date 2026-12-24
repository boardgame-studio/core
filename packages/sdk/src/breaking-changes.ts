/** What decides whether two builds of a game are played by the same people, in the same way. */
export interface GameFacts {
  readonly players: { readonly min: number; readonly max: number };
  /** The `version` of the rules, which says whether a saved match still fits. */
  readonly rulesVersion: number;
  /** From `describeOptions`. `null` when the options have no JSON Schema, so nobody can compare them. */
  readonly optionsSchema: Readonly<Record<string, unknown>> | null;
}

/**
 * What changed between two builds so that people must know: a sentence for each, such as "The
 * players changed from 2–4 to 2–5". Such a change needs another major version. A new option with a
 * default is none, as settings from before still work.
 */
export function findBreakingChanges(before: GameFacts, after: GameFacts): readonly string[] {
  const changes: string[] = [];
  const [playersBefore, playersAfter] = [rangeOf(before.players), rangeOf(after.players)];
  if (playersBefore !== playersAfter) {
    changes.push(`The players changed from ${playersBefore} to ${playersAfter}`);
  }
  if (before.rulesVersion !== after.rulesVersion) {
    changes.push(
      `The version of the rules changed from ${String(before.rulesVersion)} to ${String(after.rulesVersion)}`,
    );
  }
  if (before.optionsSchema !== null && after.optionsSchema !== null) {
    changes.push(...compareOptions(before.optionsSchema, after.optionsSchema));
  }
  return changes;
}

/**
 * Whether a build may break with one before it, going by their versions, such as `1.2.0`: the major
 * version is higher. Below 1.0.0 a game is not finished, and a higher minor version is enough.
 */
export function mayBreak(before: string, after: string): boolean {
  const [majorBefore, minorBefore] = partsOf(before);
  const [major, minor] = partsOf(after);
  return major > majorBefore || (major === 0 && majorBefore === 0 && minor > minorBefore);
}

/** The lowest version that may break with this one: `2.0.0` after `1.2.0`, `0.4.0` after `0.3.1`. */
export function nextBreakingVersion(version: string): string {
  const [major, minor] = partsOf(version);
  return major === 0 ? `0.${String(minor + 1)}.0` : `${String(major + 1)}.0.0`;
}

function partsOf(version: string): readonly [major: number, minor: number] {
  const [major = 0, minor = 0] = version.split('.').map(Number);
  return [major, minor];
}

function rangeOf({ min, max }: GameFacts['players']): string {
  return min === max ? String(min) : `${String(min)}–${String(max)}`;
}

type Schema = Readonly<Record<string, unknown>>;

function compareOptions(before: Schema, after: Schema): string[] {
  const [had, has] = [propertiesOf(before), propertiesOf(after)];
  const changes = [...had].flatMap(([name, schema]) => {
    const now = has.get(name);
    if (now === undefined) return [`The option "${name}" is gone`];
    return meaningOf(now) === meaningOf(schema) ? [] : [`The option "${name}" changed`];
  });
  const [needed, needs] = [requiredOf(before), requiredOf(after)];
  for (const name of needs) {
    if (needed.has(name)) continue;
    changes.push(
      had.has(name)
        ? `The option "${name}" has no default any more`
        : `The option "${name}" is new and has no default`,
    );
  }
  return changes;
}

const isObject = (value: unknown): value is Schema =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const propertiesOf = ({ properties }: Schema) =>
  new Map(Object.entries(isObject(properties) ? properties : {}));

const requiredOf = ({ required }: Schema) =>
  new Set(Array.isArray(required) ? required.filter((name) => typeof name === 'string') : []);

/** Only for people, or for a choice that nobody made: a change of these breaks nothing. */
const TEXTS = new Set(['title', 'description', 'default', 'examples']);

/** A schema as text, without its texts and without the order of its keys. */
function meaningOf(schema: unknown): string {
  return JSON.stringify(simplify(schema, false));
}

function simplify(value: unknown, isNames: boolean): unknown {
  if (Array.isArray(value)) return value.map((item) => simplify(item, false));
  if (!isObject(value)) return value;
  return Object.entries(value)
    .filter(([key]) => isNames || !TEXTS.has(key))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, item]) => [
      key,
      // The keys of `properties` are names that the designer chose, such as "title". The values of
      // `const` and `enum` are data.
      key === 'const' || key === 'enum' ? item : simplify(item, !isNames && key === 'properties'),
    ]);
}
