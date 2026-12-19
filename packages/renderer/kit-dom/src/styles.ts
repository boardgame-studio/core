/** The few styles that the parts of the kit need. The renderer adds them once to its root. */
export const KIT_STYLES = `
.bgs-panel > summary { cursor: pointer; }
.bgs-panel.is-pinned > summary { cursor: default; list-style: none; }
.bgs-panel.is-pinned > summary::-webkit-details-marker { display: none; }
[data-thing], [data-place] { touch-action: none; }
[data-thing].is-dragging { position: relative; z-index: 10; opacity: 0.85; pointer-events: none; }
:where([data-thing], [data-place], .bgs-panel > summary):focus-visible {
  outline: 3px solid #f7c948;
  outline-offset: 2px;
}
.bgs-missing-asset { display: inline-block; padding: 2px 4px; border: 1px dashed currentColor; }
`;

/** Adds styles to an element, as a `style` element. Returns the element. */
export function addStyles(root: Element, css: string): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);
  return style;
}
