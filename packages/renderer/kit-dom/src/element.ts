/** What `h` accepts as a child. Empty values are left out, so conditions can be written inline. */
export type Child = Node | string | number | null | undefined | false;

/** Attributes, properties and event listeners of an element. */
export type Attributes = Readonly<
  Record<string, string | number | boolean | null | undefined | ((event: Event) => void)>
>;

/**
 * Creates an element. A function whose name starts with `on`, such as `onclick`, becomes a listener.
 * `true` sets an empty attribute, and `false`, `null` and `undefined` leave it out.
 */
export function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (value === true) {
      element.setAttribute(name, '');
    } else if (value !== false && value !== null && value !== undefined) {
      element.setAttribute(name, String(value));
    }
  }
  element.append(...toNodes(children));
  return element;
}

/** Turns children into nodes, without the empty ones. */
export function toNodes(children: readonly Child[]): (Node | string)[] {
  return children.flatMap((child) =>
    child === null || child === undefined || child === false
      ? []
      : typeof child === 'number'
        ? [String(child)]
        : [child],
  );
}
