import {
  Camera,
  connectPointer,
  createAccessLayer,
  describeTurn,
  loadAssets,
  prefersReducedMotion,
  startPixi,
  tween,
  type AccessItem,
  type Point,
  type Rectangle,
} from '@boardgame-studio/renderer-kit-pixi';
import type { BrowserHost, HostMessage, RendererUpdate } from '@boardgame-studio/renderer-protocol';
import type { Command, Event, State } from 'my-game/rules';
import { Container, Graphics, Sprite, Text } from 'pixi.js';

type Update = RendererUpdate<State, Command, Event>;

/** How long the die rolls, at the normal speed. */
const DURATION = 300;
/** The world is 400 wide. Everything has a fixed place in it. */
const WIDTH = 400;
const HEIGHT = 440;
const DIE = { x: 130, y: 90, width: 140, height: 140 };
const BUTTONS: Record<Command['type'], Rectangle> = {
  ROLL: { x: 70, y: 370, width: 120, height: 48 },
  HOLD: { x: 210, y: 370, width: 120, height: 48 },
};
const COLORS = {
  background: '#3b2f4a',
  text: '#f5f7fa',
  current: '#f7c948',
  primary: '#f7c948',
  dark: '#1f2430',
} as const;
const HIDDEN =
  'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap';

export interface Board {
  /** Shows a message of the core. Resolves with the revision when it is shown. */
  readonly receive: (message: HostMessage<State, Command, Event>) => Promise<number | null>;
  readonly stop: () => void;
}

const contains = (rect: Rectangle, { x, y }: Point) =>
  x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;

/**
 * The board of one player, drawn with Pixi: whose turn it is, the die, the points at risk, the scores
 * and two buttons. Invisible elements over the canvas let the keyboard and screen readers play.
 */
export async function createBoard(
  host: BrowserHost,
  send: (command: Command) => void,
): Promise<Board> {
  const root = document.createElement('div');
  root.style.cssText = 'position: relative; width: 100%; height: 100%; overflow: hidden';
  const alert = document.createElement('p');
  alert.setAttribute('role', 'alert');
  alert.style.cssText = HIDDEN;
  const announcer = document.createElement('p');
  announcer.setAttribute('aria-live', 'polite');
  announcer.style.cssText = HIDDEN;
  host.element.append(root);

  const assets = await loadAssets(host.assets, {
    onError: (error) => {
      host.reportNotice(error.message);
    },
  });
  const camera = new Camera();
  const world = new Container();
  const pixi = await startPixi(root, {
    background: COLORS.background,
    onResize: () => {
      paint();
    },
  });
  pixi.stage.addChild(world);
  const layer = createAccessLayer({
    label: 'Board',
    onActivate: (id) => {
      sendOnce(id as Command['type']);
    },
  });
  root.append(layer.element, alert, announcer);

  const die = new Sprite();
  die.anchor.set(0.5);
  die.position.set(DIE.x + DIE.width / 2, DIE.y + DIE.height / 2);
  const status = new Text({
    text: '',
    style: { fill: COLORS.text, fontSize: 24, fontWeight: '700', align: 'center' },
  });
  status.anchor.set(0.5, 0);
  status.position.set(WIDTH / 2, 16);
  const risk = new Text({ text: '', style: { fill: COLORS.text, fontSize: 22 } });
  risk.anchor.set(0.5, 0);
  risk.position.set(WIDTH / 2, 250);
  const scores = new Container();
  const buttons = new Container();
  world.addChild(status, die, risk, scores, buttons);

  let update: Update | null = null;
  let isWaiting = false;
  let isStopped = false;
  const abort = new AbortController();
  const nameOf = (id: string) => update?.names[id] ?? id;
  const can = (type: Command['type']) =>
    !isWaiting && (update?.actions.some((action) => action.type === type) ?? false);
  const buttonText = (type: Command['type']) =>
    type === 'ROLL' ? 'Roll' : `Keep ${String(update?.view.atRisk ?? 0)}`;

  /** Sends a command once: the buttons wait for the answer of the core. */
  function sendOnce(type: Command['type']): void {
    const command = update?.actions.find((action) => action.type === type);
    if (!command || isWaiting) return;
    isWaiting = true;
    alert.textContent = '';
    send(command);
    paint();
  }

  /** Whose turn it is, with the name, or how the match ended. */
  function describeStatus(current: Update): string {
    const isOwnTurn = !current.result && current.activePlayers.includes(current.playerId);
    return isOwnTurn ? `Your turn, ${nameOf(current.playerId)}.` : describeTurn(current);
  }

  function paint(): void {
    const current = update;
    if (!current || isStopped) return;
    const { view } = current;
    camera.update({ bounds: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, maxZoom: 2 }, pixi.size);
    status.text = describeStatus(current);
    const texture = assets.getTexture(`die-${String(view.lastRoll ?? 6)}`);
    if (texture) die.texture = texture;
    die.width = DIE.width;
    die.height = DIE.height;
    risk.text = `${String(view.atRisk)} points at risk`;

    for (const child of scores.removeChildren()) child.destroy();
    Object.entries(view.scores).forEach(([id, score], index) => {
      const line = new Text({
        text: `${nameOf(id)}${id === current.playerId ? ' (you)' : ''}: ${String(score)}`,
        style: {
          fill: current.activePlayers.includes(id) ? COLORS.current : COLORS.text,
          fontSize: 18,
          fontWeight: current.activePlayers.includes(id) ? '700' : '400',
        },
      });
      line.anchor.set(0.5, 0);
      line.position.set(WIDTH / 2, 294 + index * 24);
      scores.addChild(line);
    });

    for (const child of buttons.removeChildren()) child.destroy();
    for (const type of ['ROLL', 'HOLD'] as const) {
      const { x, y, width, height } = BUTTONS[type];
      const isPrimary = type === 'ROLL';
      const button = new Graphics()
        .roundRect(x, y, width, height, 8)
        .fill(isPrimary ? COLORS.primary : COLORS.background)
        .stroke({ width: 2, color: isPrimary ? COLORS.primary : COLORS.text });
      button.alpha = can(type) ? 1 : 0.4;
      const label = new Text({
        text: buttonText(type),
        style: { fill: isPrimary ? COLORS.dark : COLORS.text, fontSize: 18, fontWeight: '700' },
      });
      label.anchor.set(0.5);
      label.position.set(x + width / 2, y + height / 2);
      label.alpha = button.alpha;
      buttons.addChild(button, label);
    }
    place();
  }

  /** Puts the world where the camera says, and the invisible elements over the things. */
  function place(): void {
    const current = update;
    if (!current) return;
    const { x, y, scale } = camera.view;
    world.position.set(x, y);
    world.scale.set(scale);
    const visit = (node: Container) => {
      if (node instanceof Text) node.resolution = window.devicePixelRatio * scale;
      for (const child of node.children) visit(child);
    };
    visit(world);
    const toScreen = (rect: Rectangle): Rectangle => ({
      ...camera.toScreen(rect),
      width: rect.width * scale,
      height: rect.height * scale,
    });
    const { view } = current;
    const items: AccessItem[] = [
      {
        id: 'status',
        label: status.text,
        bounds: toScreen({ x: 0, y: 0, width: WIDTH, height: 60 }),
      },
      {
        id: 'die',
        label: view.lastRoll === null ? 'The die' : `The die shows ${String(view.lastRoll)}`,
        bounds: toScreen(DIE),
      },
      {
        id: 'risk',
        label: risk.text,
        bounds: toScreen({ x: 0, y: 250, width: WIDTH, height: 30 }),
      },
      ...(['ROLL', 'HOLD'] as const).map((type) => ({
        id: type,
        label: buttonText(type),
        bounds: toScreen(BUTTONS[type]),
        isUsable: true,
        isDisabled: !can(type),
      })),
    ];
    layer.update(items);
    pixi.redraw();
  }

  const buttonAt = (point: Point) =>
    (['ROLL', 'HOLD'] as const).find((type) => contains(BUTTONS[type], camera.toWorld(point)));
  const stopPointer = connectPointer(pixi.canvas, {
    hover: (point) => {
      const type = point ? buttonAt(point) : undefined;
      pixi.canvas.style.cursor = type && can(type) ? 'pointer' : 'default';
    },
    press: () => 'pan',
    click: (point) => {
      const type = buttonAt(point);
      if (type) sendOnce(type);
    },
    drag: () => undefined,
    drop: () => undefined,
    cancel: () => undefined,
    panBy: (x, y) => {
      camera.panBy(x, y);
      place();
    },
    zoomBy: (factor, around) => {
      camera.zoomBy(factor, around);
      place();
    },
    canMove: () => camera.canMove,
  });

  /** What happened, in words, for screen readers. */
  const describeEvent = (event: Event) =>
    event.type === 'DIE_ROLLED'
      ? `${nameOf(event.playerId)} rolled a ${String(event.value)}`
      : `${nameOf(event.playerId)} kept ${String(event.points)} points`;

  return {
    async receive(message) {
      if (message.type === 'refused') {
        isWaiting = false;
        alert.textContent = message.refusal.message;
        paint();
        return null;
      }
      const isFirst = update === null;
      update = message;
      isWaiting = false;
      alert.textContent = '';
      const said = message.events.map(describeEvent);
      if (message.result) said.push(describeTurn(message));
      if (said.length > 0) announcer.textContent = said.join('. ');
      paint();
      // After a jump, as in a replay, nothing moves: the board is simply as it is.
      const rolled = message.events.some(({ type }) => type === 'DIE_ROLLED');
      const duration = DURATION / Math.max(host.getAnimationSpeed(), 0.1);
      if (!isFirst && rolled && duration >= 4 && !prefersReducedMotion()) {
        await tween({
          duration,
          signal: abort.signal,
          onUpdate: (progress) => {
            die.rotation = (1 - progress) * -Math.PI;
            die.scale.set((DIE.width / die.texture.width) * (0.6 + 0.4 * progress));
            pixi.redraw();
          },
        });
        die.rotation = 0;
        paint();
      }
      if (isStopped) return null;
      pixi.draw();
      return message.revision;
    },
    stop() {
      isStopped = true;
      abort.abort();
      stopPointer();
      layer.stop();
      pixi.stop();
      assets.destroy();
      root.remove();
    },
  };
}
