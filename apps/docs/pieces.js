/**
 * Parts of real files, for the page "A whole game". When a file changes so that a part is not found,
 * the build of the website fails, so the page cannot show code that is gone.
 */

/** The lines from the one that starts with `from` to the one before `to`, or to the end. */
export function piece(source, from, to) {
  const lines = source.split('\n');
  const find = (text, after) => {
    const index = lines.findIndex((line, at) => at >= after && line.startsWith(text));
    if (index < 0) throw new Error(`The code has no line that starts with "${text}".`);
    return index;
  };
  const start = find(from, 0);
  const end = to === undefined ? lines.length : find(to, start + 1);
  const indent = /^ */.exec(lines[start])[0];
  return lines
    .slice(start, end)
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
    .join('\n')
    .trimEnd();
}

/** The sample of a guide that contains this text. */
export function guideSample(guide, text) {
  const samples = [...guide.matchAll(/^```[jt]s\n(.*?)^```$/gms)].map(([, code]) => code.trimEnd());
  const sample = samples.find((code) => code.includes(text));
  if (sample === undefined) throw new Error(`The guide has no sample with "${text}".`);
  return sample;
}
