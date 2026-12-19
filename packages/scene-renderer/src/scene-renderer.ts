import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import {
  isIntentOffered,
  type GamePresentationModel,
  type GameRenderer as SceneDrawerContract,
  type InteractionIntent,
  type Size,
} from '@boardgame-studio/presentation-contract';
import {
  buildModel,
  type GamePresentationAdapter,
  type PresentationInput,
} from '@boardgame-studio/presentation-sdk';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import {
  defineRenderer,
  type BrowserHost,
  type GameRenderer,
  type RendererUpdate,
} from '@boardgame-studio/renderer-protocol';

/** Draws the models of an adapter. `PixiRenderer` is one. */
export type SceneDrawer = Pick<
  SceneDrawerContract<HTMLElement>,
  'mount' | 'render' | 'onIntent' | 'resize' | 'destroy'
> & {
  /** How fast animations run. 1 is normal. */
  readonly setAnimationSpeed?: (speed: number) => void;
};

export interface SceneRendererOptions {
  /** Makes what draws the models. The default is a `PixiRenderer`. */
  readonly createDrawer?: (host: BrowserHost) => SceneDrawer;
  /**
   * Calls `onSize` when the size of the element changes, and returns a function that stops. The
   * default uses a `ResizeObserver`.
   */
  readonly observeSize?: (element: HTMLElement, onSize: () => void) => () => void;
}

/**
 * Turns a presentation adapter into a renderer of the protocol (ADR 8). It keeps the choice in
 * progress, turns intents into commands, builds a model for each update, and animates the events.
 *
 * It is the scene toolkit: a game that likes the presentation contract uses it, and other renderers
 * do not need it.
 */
export function createSceneRenderer<
  View,
  Command extends GameCommand,
  Event extends GameEvent,
  Interaction,
>(
  adapter: GamePresentationAdapter<View, Command, Event, Interaction>,
  {
    createDrawer = createPixiDrawer,
    observeSize = observeWithResizeObserver,
  }: SceneRendererOptions = {},
): GameRenderer<View, Command, Event, BrowserHost> {
  return defineRenderer({
    async start(host, session) {
      const { element } = host;
      const drawer = createDrawer(host);
      await drawer.mount(element);

      let update: RendererUpdate<View, Command, Event> | null = null;
      let interaction = adapter.initialInteraction;
      let model: GamePresentationModel | null = null;
      let screen: Size = measure(element);
      let isStopped = false;

      const createInput = (
        current: RendererUpdate<View, Command, Event>,
      ): PresentationInput<View, Command, Interaction> => ({
        playerId: current.playerId,
        view: current.view,
        actions: current.actions,
        interaction,
        pendingCommand: null,
        activePlayers: current.activePlayers,
        result: current.result,
        names: current.names,
        screen,
      });

      /** A bug in the adapter stops the renderer, and the host learns about it. */
      const attempt = (step: () => void) => {
        if (isStopped) return;
        try {
          step();
        } catch (error) {
          host.reportError(error);
        }
      };

      /** Draws the current update. With events, it animates them and then reports `shown`. */
      const draw = (events: readonly Event[], reportsShown: boolean) => {
        if (!update) return;
        const { revision } = update;
        const input = createInput(update);
        const previous = model;
        const next = buildModel(adapter, input, revision);
        model = next;
        const effect =
          previous && events.length > 0
            ? (adapter.mapEvents?.(events, { previous, next, input }) ?? null)
            : null;
        drawer.setAnimationSpeed?.(host.getAnimationSpeed());
        drawer.render(next, effect).then(
          () => {
            if (reportsShown && !isStopped) session.reportShown(revision);
          },
          (error: unknown) => {
            if (!isStopped) host.reportError(error);
          },
        );
      };

      const handleIntent = (intent: InteractionIntent) => {
        // The player may have acted on an older picture.
        if (!update || !model || !isIntentOffered(model, intent)) return;
        const outcome = adapter.mapIntent(intent, createInput(update));
        if (outcome && 'command' in outcome) {
          // The next update, or a refusal, draws again.
          session.send(outcome.command);
          return;
        }
        if (outcome) interaction = outcome.interaction;
        // Also without a change, because a dragged node waits for the next picture.
        draw([], false);
      };

      const removeIntents = drawer.onIntent((intent) => {
        attempt(() => {
          handleIntent(intent);
        });
      });
      const removeMessages = session.onMessage((message) => {
        attempt(() => {
          if (message.type === 'refused') {
            // A dragged node returns to its place.
            draw([], false);
            return;
          }
          const isOtherPlayer = update?.playerId !== message.playerId;
          update = message;
          interaction =
            isOtherPlayer || !adapter.updateInteraction
              ? adapter.initialInteraction
              : adapter.updateInteraction(createInput(message));
          // The picture of another player does not continue the picture before it.
          if (isOtherPlayer) model = null;
          draw(message.events, true);
        });
      });
      const stopObserving = observeSize(element, () => {
        attempt(() => {
          screen = measure(element);
          drawer.resize(screen);
          draw([], false);
        });
      });

      return {
        async stop() {
          isStopped = true;
          stopObserving();
          removeMessages();
          removeIntents();
          await drawer.destroy();
        },
      };
    },
  });
}

function measure(element: HTMLElement): Size {
  return { width: element.clientWidth, height: element.clientHeight };
}

function createPixiDrawer(host: BrowserHost): SceneDrawer {
  return new PixiRenderer({
    label: host.label,
    assets: host.assets,
    onError: (error) => {
      host.reportNotice(error.message);
    },
  });
}

function observeWithResizeObserver(element: HTMLElement, onSize: () => void): () => void {
  const observer = new ResizeObserver(() => {
    onSize();
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}
