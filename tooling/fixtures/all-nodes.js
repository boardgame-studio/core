/**
 * An example with every node, layout, interaction, and effect of the contract. The reference games
 * need only some of them.
 */
const card = { kind: 'card', width: 60, height: 84 };

const button = (id, text, more = {}) => ({
  kind: 'button',
  id,
  text,
  interaction: { activate: true },
  ...more,
});

const square = (id, x, fill) => ({
  kind: 'shape',
  id,
  x,
  form: { type: 'rectangle', width: 30, height: 30 },
  fill,
});

const previous = {
  version: 1,
  revision: 1,
  world: {
    background: '#20303c',
    camera: {
      bounds: { x: -300, y: -200, width: 600, height: 400 },
      insets: { top: 60, right: 20, bottom: 150, left: 20 },
      maxZoom: 3,
      resetKey: 'round-1',
    },
    children: [
      {
        kind: 'shape',
        id: 'triangle',
        label: 'Triangle',
        x: -220,
        y: -120,
        form: {
          type: 'polygon',
          points: [
            { x: 0, y: -50 },
            { x: 50, y: 40 },
            { x: -50, y: 40 },
          ],
        },
        fill: '#3e6b89',
        stroke: { color: '#f5f7fa', width: 3 },
      },
      {
        kind: 'shape',
        id: 'circle',
        label: 'Circle',
        x: -80,
        y: -120,
        form: { type: 'circle', radius: 45 },
        stroke: { color: '#f7c948', width: 6 },
      },
      {
        kind: 'shape',
        id: 'rounded',
        x: 60,
        y: -120,
        rotation: 15,
        form: { type: 'rectangle', width: 110, height: 70, radius: 16 },
        fill: '#8a5a34',
      },
      {
        kind: 'shape',
        id: 'piece',
        label: 'Piece',
        x: -220,
        y: 0,
        layer: 2,
        form: { type: 'circle', radius: 25 },
        fill: '#e66a6a',
        interaction: {
          select: { selected: false },
          drag: { targets: ['triangle', 'circle'] },
        },
      },
      {
        kind: 'group',
        id: 'turned-group',
        x: 210,
        y: -110,
        rotation: 45,
        scale: 1.5,
        opacity: 0.8,
        children: [
          square('in-group-1', -20, '#62b0e8'),
          {
            kind: 'group',
            id: 'inner-group',
            x: 20,
            scale: 0.5,
            children: [square('in-group-2', 0, '#f7c948')],
          },
        ],
      },
      { ...square('covered', -70, '#54705a'), y: 10, layer: 1 },
      { ...square('covering', -85, '#b0d8b9'), y: 20, layer: 1 },
      {
        ...square('hidden', 0, '#ff0000'),
        label: 'Hidden',
        visible: false,
        interaction: { activate: true },
      },
      {
        kind: 'sprite',
        id: 'token',
        label: 'Token',
        asset: 'token',
        x: 60,
        y: 10,
        width: 60,
        height: 60,
        outline: { color: '#f5f7fa', width: 3 },
      },
      {
        kind: 'text',
        id: 'long-text',
        text: 'A longer text continues on the next line.',
        x: 200,
        y: 20,
        size: 18,
        color: '#f5f7fa',
        maxWidth: 160,
        align: 'left',
      },
      {
        ...card,
        id: 'deck',
        label: 'Deck',
        x: -220,
        y: 130,
        face: null,
        back: { asset: 'playing-cards:card-back' },
      },
      { ...card, id: 'flipped', x: -60, y: 130, face: null, back: { color: '#7b2d3b' } },
      {
        ...card,
        id: 'discarded',
        x: 20,
        y: 130,
        face: { text: '2', symbol: '♣', color: '#1f2933' },
      },
      {
        ...card,
        id: 'picture',
        label: 'Picture card',
        x: 100,
        y: 130,
        face: { asset: 'token' },
        outline: { color: '#62b0e8', width: 3 },
      },
      { ...button('board-button', 'On the board', { x: 220, y: 130, width: 130, height: 44 }) },
    ],
  },
  screen: {
    panels: [
      {
        kind: 'container',
        id: 'title-bar',
        layout: 'row',
        anchor: 'top',
        margin: 8,
        width: 500,
        padding: 10,
        justify: 'space-between',
        background: { fill: '#323f4b', stroke: { color: '#52606d', width: 1 }, radius: 8 },
        children: [
          {
            kind: 'text',
            id: 'title',
            text: 'All nodes',
            size: 20,
            weight: 'bold',
            color: '#f5f7fa',
          },
          { kind: 'text', id: 'subtitle', text: 'Example', size: 14, color: '#cbd2d9' },
        ],
      },
      {
        kind: 'container',
        id: 'buttons',
        layout: 'column',
        anchor: 'bottom-right',
        margin: 12,
        gap: 8,
        align: 'end',
        children: [
          button('primary', 'Primary', { tone: 'primary' }),
          button('neutral', 'Neutral'),
          button('disabled', 'Disabled', { interaction: { activate: true, disabled: true } }),
        ],
      },
      {
        kind: 'container',
        id: 'hand',
        label: 'Hand',
        layout: 'row',
        anchor: 'bottom-left',
        margin: 12,
        width: 240,
        overlap: true,
        children: ['3', '4', '5', '6', '7', '8'].map((text, index) => ({
          ...card,
          id: `hand-${text}`,
          label: `${text} of hearts`,
          y: index === 1 ? -12 : 0,
          face: { text, symbol: '♥', color: '#c0392b', background: '#fdfaf5' },
          interaction: { select: { selected: index === 1 } },
        })),
      },
      {
        kind: 'container',
        id: 'scores',
        layout: 'column',
        anchor: 'left',
        margin: 12,
        children: [
          {
            kind: 'table',
            id: 'score-table',
            label: 'Scores',
            background: '#fdfaf5',
            columns: [{ title: 'Player' }, { title: 'Coins' }, { title: 'Points' }],
            rows: [
              { cells: ['Ana', { icon: 'token', text: '3' }, '12'], highlight: true },
              { cells: ['Boris', { icon: 'token', text: '5' }, '9'] },
              { cells: ['Total', '8', '21'], bold: true },
            ],
          },
        ],
      },
      {
        kind: 'container',
        id: 'badge',
        layout: 'absolute',
        anchor: 'right',
        margin: 12,
        width: 60,
        height: 60,
        background: { fill: '#52606d', radius: 30 },
        children: [
          { kind: 'text', id: 'badge-text', text: '12', x: 30, y: 30, size: 22, color: '#f5f7fa' },
        ],
      },
    ],
  },
};

const changeNode = {
  piece: (node) => ({ ...node, x: -80, y: -120 }),
  flipped: (node) => ({ ...node, face: { text: 'Q', symbol: '♠', color: '#1f2933' } }),
};

const drawn = {
  ...card,
  id: 'drawn',
  label: 'New card',
  x: -140,
  y: 130,
  face: { text: 'K', symbol: '♦', color: '#c0392b' },
};

export const allNodes = {
  description: 'Every node, layout, interaction, and effect of the contract.',
  screen: { width: 1000, height: 700 },
  previous,
  model: {
    ...previous,
    revision: 2,
    world: {
      ...previous.world,
      children: [
        ...previous.world.children
          .filter(({ id }) => id !== 'discarded' && id !== 'covered')
          .map((node) => changeNode[node.id]?.(node) ?? node),
        drawn,
      ],
    },
  },
  effect: {
    kind: 'sequence',
    effects: [
      { kind: 'move', nodeId: 'piece', duration: 400 },
      {
        kind: 'parallel',
        effects: [
          { kind: 'move', nodeId: 'drawn', from: 'deck' },
          { kind: 'move', nodeId: 'discarded', to: 'hand-8' },
          { kind: 'fade', nodeId: 'covered' },
        ],
      },
      { kind: 'wait', duration: 100 },
      { kind: 'flip', nodeId: 'flipped' },
      { kind: 'highlight', nodeId: 'circle', color: '#f7c948', duration: 500 },
    ],
  },
};
