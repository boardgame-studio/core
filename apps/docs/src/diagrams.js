const blocks = [...document.querySelectorAll('pre[data-language="mermaid"]')];

if (blocks.length > 0) {
  const { default: mermaid } = await import('mermaid');
  const sources = blocks.map((block) =>
    [...block.querySelectorAll('.ec-line')].map((line) => line.textContent).join('\n'),
  );
  const figures = blocks.map((block) => {
    const figure = document.createElement('div');
    figure.className = 'diagram not-content';
    // So that the arrow keys can scroll a wide one.
    figure.tabIndex = 0;
    (block.closest('.expressive-code') ?? block).replaceWith(figure);
    return figure;
  });

  const draw = async () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? 'dark' : 'neutral',
      // In its own size, so that the text can be read. A wide one scrolls.
      flowchart: { useMaxWidth: false },
    });
    for (const [index, figure] of figures.entries()) {
      const { svg } = await mermaid.render(`diagram-${index}`, sources[index]);
      figure.innerHTML = svg;
    }
  };
  await draw();
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
}
