import { z } from 'zod';
import { walkNodes, type GamePresentationModel } from './model.js';
import type { ModelNode, ScreenNode, WorldNode } from './nodes.js';

const size = z.number().positive();
const id = z
  .string()
  .min(1)
  .refine((value) => !value.includes('~'), {
    error: 'An ID must not contain "~", which the platform uses for the parts that it adds.',
  });
const color = z.string().regex(/^#[0-9a-f]{6}$/i, { error: 'Expected a color such as "#1a2b3c".' });
const point = z.strictObject({ x: z.number(), y: z.number() });
const stroke = z.strictObject({ color, width: size });

const base = {
  id,
  x: z.number().optional(),
  y: z.number().optional(),
  rotation: z.number().optional(),
  scale: size.optional(),
  opacity: z.number().min(0).max(1).optional(),
  visible: z.boolean().optional(),
  layer: z.number().optional(),
  label: z.string().min(1).optional(),
  interaction: z
    .strictObject({
      activate: z.boolean().optional(),
      select: z.strictObject({ selected: z.boolean() }).optional(),
      drag: z.strictObject({ targets: z.array(id) }).optional(),
      disabled: z.boolean().optional(),
    })
    .refine(({ activate, select }) => !(activate && select), {
      error: 'A node can be activated or selected, but not both, because both use a click.',
    })
    .optional(),
};

const sprite = z.strictObject({
  ...base,
  kind: z.literal('sprite'),
  asset: id,
  width: size,
  height: size,
  outline: stroke.optional(),
});
const shape = z.strictObject({
  ...base,
  kind: z.literal('shape'),
  form: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('rectangle'),
      width: size,
      height: size,
      radius: z.number().min(0).optional(),
    }),
    z.strictObject({ type: z.literal('circle'), radius: size }),
    z.strictObject({ type: z.literal('polygon'), points: z.array(point).min(3) }),
  ]),
  fill: color.optional(),
  stroke: stroke.optional(),
});
const text = z.strictObject({
  ...base,
  kind: z.literal('text'),
  text: z.string(),
  size,
  color,
  weight: z.enum(['normal', 'bold']).optional(),
  font: id.optional(),
  maxWidth: size.optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
});
const button = z.strictObject({
  ...base,
  kind: z.literal('button'),
  text: z.string().min(1),
  tone: z.enum(['primary', 'neutral']).optional(),
  width: size.optional(),
  height: size.optional(),
});
const card = z.strictObject({
  ...base,
  kind: z.literal('card'),
  width: size,
  height: size,
  face: z
    .strictObject({
      asset: id.optional(),
      text: z.string().optional(),
      symbol: z.string().optional(),
      color: color.optional(),
      background: color.optional(),
    })
    .nullable(),
  back: z.strictObject({ asset: id.optional(), color: color.optional() }).optional(),
  outline: stroke.optional(),
});

const group = z.strictObject({
  ...base,
  kind: z.literal('group'),
  get children(): z.ZodArray<z.ZodType<WorldNode>> {
    return z.array(worldNode);
  },
});
const worldNode: z.ZodType<WorldNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [group, sprite, shape, text, button, card]),
) as z.ZodType<WorldNode>;

const containerShape = {
  id,
  x: base.x,
  y: base.y,
  opacity: base.opacity,
  visible: base.visible,
  layer: base.layer,
  label: base.label,
  interaction: base.interaction,
  kind: z.literal('container'),
  layout: z.enum(['row', 'column', 'absolute']),
  gap: z.number().min(0).optional(),
  padding: z.number().min(0).optional(),
  width: size.optional(),
  height: size.optional(),
  justify: z.enum(['start', 'center', 'end', 'space-between']).optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  overlap: z.boolean().optional(),
  background: z
    .strictObject({
      fill: color.optional(),
      stroke: stroke.optional(),
      radius: z.number().min(0).optional(),
    })
    .optional(),
};
const container = z.strictObject({
  ...containerShape,
  get children(): z.ZodArray<z.ZodType<ScreenNode>> {
    return z.array(screenNode);
  },
});
const tableCell = z.union([
  z.string(),
  z.strictObject({ text: z.string().optional(), icon: id.optional(), color: color.optional() }),
]);
const table = z.strictObject({
  id,
  x: base.x,
  y: base.y,
  opacity: base.opacity,
  visible: base.visible,
  layer: base.layer,
  label: base.label,
  interaction: base.interaction,
  kind: z.literal('table'),
  columns: z
    .array(
      z.strictObject({
        title: z.string(),
        align: z.enum(['left', 'center', 'right']).optional(),
        minWidth: z.number().min(0).optional(),
      }),
    )
    .min(1),
  rows: z.array(
    z.strictObject({
      cells: z.array(tableCell),
      highlight: z.boolean().optional(),
      bold: z.boolean().optional(),
    }),
  ),
  maxRows: z.int().positive().optional(),
  size: size.optional(),
  color: color.optional(),
  background: color.optional(),
});
const screenNode: z.ZodType<ScreenNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [container, sprite, shape, text, button, card, table]),
) as z.ZodType<ScreenNode>;
const overlay = z.strictObject({
  id,
  kind: z.literal('overlay'),
  style: z.enum(['drawer', 'dialog']),
  side: z.enum(['left', 'right', 'bottom']).optional(),
  title: z.string().min(1),
  children: z.array(screenNode),
  width: size.optional(),
  height: size.optional(),
  gap: z.number().min(0).optional(),
  dismissible: z.boolean().optional(),
});
const panel = z.strictObject({
  ...containerShape,
  children: z.array(screenNode),
  anchor: z
    .enum([
      'top-left',
      'top',
      'top-right',
      'left',
      'center',
      'right',
      'bottom-left',
      'bottom',
      'bottom-right',
    ])
    .optional(),
  margin: z.number().min(0).optional(),
});

const insets = z.strictObject({
  top: z.number().min(0).optional(),
  right: z.number().min(0).optional(),
  bottom: z.number().min(0).optional(),
  left: z.number().min(0).optional(),
});

const modelSchema = z.strictObject({
  version: z.literal(1),
  revision: z.int().min(0),
  world: z.strictObject({
    background: color.optional(),
    camera: z
      .strictObject({
        bounds: z.strictObject({ x: z.number(), y: z.number(), width: size, height: size }),
        insets: insets.optional(),
        maxZoom: z.number().min(1).optional(),
        resetKey: z.string().optional(),
      })
      .optional(),
    children: z.array(worldNode),
  }),
  screen: z.strictObject({ panels: z.array(panel), overlays: z.array(overlay).optional() }),
});

/** Returns one message for each problem in a model. A valid model has none. */
export function findModelProblems(model: unknown): string[] {
  const parsed = modelSchema.safeParse(model);
  if (!parsed.success) {
    return parsed.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
  }
  const nodes = new Map<string, ModelNode>();
  const problems: string[] = [];
  for (const node of walkNodes(parsed.data as GamePresentationModel)) {
    if (nodes.has(node.id)) problems.push(`The ID "${node.id}" is used twice.`);
    nodes.set(node.id, node);
  }
  const needsLabel = new Set<string>();
  for (const node of nodes.values()) {
    const nodeId = node.id;
    const interaction = 'interaction' in node ? node.interaction : undefined;
    if (interaction) needsLabel.add(nodeId);
    for (const target of interaction?.drag?.targets ?? []) {
      if (nodes.has(target)) needsLabel.add(target);
      else problems.push(`"${nodeId}" can be dragged to "${target}", which does not exist.`);
    }
  }
  for (const nodeId of needsLabel) {
    const node = nodes.get(nodeId);
    if (node && !('label' in node && node.label) && !('text' in node)) {
      problems.push(`Players can use "${nodeId}", so it needs a label.`);
    }
  }
  return problems;
}
