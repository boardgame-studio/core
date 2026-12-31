import type { BrowserHost, RendererSession } from '@boardgame-studio/renderer-protocol';
import { chooseFile, findStart, toEffect, toGain, type EffectInput } from './effects.js';
import { Music } from './music.js';

/**
 * What happens to the player who looks, besides the events of the game. They need an update with
 * events, so that an undo and a jump in a replay stay silent.
 */
export interface Moments {
  /** The player may act now, and could not before. */
  readonly turn?: EffectInput;
  readonly won?: EffectInput;
  readonly lost?: EffectInput;
}

export interface SoundOptions<Name extends string> {
  /** The effects by the `type` of an event of the game, or by any name for `play`. */
  readonly effects: Readonly<Partial<Record<Name, EffectInput>>>;
  readonly moments?: Moments;
  /** The first track, as the ID of an asset. Without it, there is no music until `setMusic`. */
  readonly music?: string;
  /**
   * A sound of the place that never ends, such as the sea or a tavern, as the ID of an asset. It
   * loops beside the music, and follows the volume of the effects.
   */
  readonly ambience?: string;
}

/** The sound of a match. It says nothing that the picture does not, as a player can turn it off. */
export interface Sound<Name extends string> {
  /** Plays an effect now, such as when a card lands. */
  readonly play: (name: Name) => void;
  /**
   * Plays the effects for the events of each update, and the moments. Use `play` instead for an
   * effect that must wait for its animation.
   */
  readonly follow: (session: Pick<RendererSession, 'onMessage'>) => void;
  /** Changes the track, as the ID of an asset. With `null`, the music fades out. */
  readonly setMusic: (id: string | null, volume?: number) => void;
  /** Changes the sound of the place, as the ID of an asset. With `null`, it fades out. */
  readonly setAmbience: (id: string | null, volume?: number) => void;
  /**
   * Settles when the music and the sound of the place play, or after a moment when they cannot now.
   * Wait for it before a long piece of work, such as building a 3D scene: a busy page starts no sound.
   */
  readonly ready: Promise<void>;
  /** Ends all sound. Call it from `stop` of the renderer. */
  readonly stop: () => void;
}

type Host = Pick<BrowserHost, 'assets' | 'sound' | 'getAnimationSpeed' | 'reportNotice'>;

/** Faster than this, effects would become noise. */
const FASTEST = 2;
/** The effects of one update start one after the other, in seconds. */
const STEP = 0.09;
/** The same effect does not start twice within this time, in seconds. */
const REPEAT = 0.04;
/** What is left of the music during an important effect. */
const DUCKED = 0.25;
/** How long `ready` takes at most, in milliseconds: before the first tap, nothing plays. */
const LONGEST_START = 400;
/** A browser starts sound only after one of these. */
const TAPS = ['pointerdown', 'pointerup', 'keydown'] as const;

/** What exists only as long as the player wants to hear something. */
interface Engine {
  readonly context: AudioContext;
  readonly effects: GainNode;
  readonly music: GainNode;
  readonly duck: GainNode;
  readonly player: Music;
  /** The sound of the place. */
  readonly place: Music;
  /** The files of the effects, by their asset IDs. */
  readonly buffers: Map<string, { readonly buffer: AudioBuffer; readonly start: number }>;
}

/**
 * Makes the sound of a match. The page around the game has the volumes, and a renderer needs no
 * controls. It is silent until the player has tapped once, and while the page is hidden.
 */
export function createSound<Name extends string>(
  host: Host,
  { effects, moments = {}, music, ambience }: SoundOptions<Name>,
): Sound<Name> {
  const table = new Map<string, ReturnType<typeof toEffect>>();
  for (const [name, input] of Object.entries<EffectInput | undefined>(effects)) {
    if (input !== undefined) table.set(`effect:${name}`, toEffect(input));
  }
  for (const [name, input] of Object.entries<EffectInput | undefined>({ ...moments })) {
    if (input !== undefined) table.set(`moment:${name}`, toEffect(input));
  }
  /** The last start and the last file of each effect. */
  const played = new Map<string, { readonly at: number; readonly file: string }>();
  const missing = new Set<string>();
  const removers: (() => void)[] = [];
  let track: { readonly id: string | null; readonly volume: number } = {
    id: music ?? null,
    volume: 1,
  };
  let place: { readonly id: string | null; readonly volume: number } = {
    id: ambience ?? null,
    volume: 1,
  };
  let engine: Engine | null = null;
  let isStopped = false;

  const report = (id: string) => {
    if (missing.has(id) || isStopped) return;
    missing.add(id);
    host.reportNotice(`The sound "${id}" could not load.`);
  };
  const findUrl = (id: string) => {
    const url = host.assets[id];
    if (url === undefined) report(id);
    return url;
  };

  const start = (): Engine => {
    const context = new AudioContext();
    const effectsGain = context.createGain();
    const musicGain = context.createGain();
    const duck = context.createGain();
    effectsGain.connect(context.destination);
    duck.connect(musicGain).connect(context.destination);
    const started: Engine = {
      context,
      effects: effectsGain,
      music: musicGain,
      duck,
      player: new Music(context, duck, findUrl, report),
      place: new Music(context, effectsGain, findUrl, report),
      buffers: new Map(),
    };
    for (const id of new Set([...table.values()].flatMap(({ files }) => files))) {
      void load(started, id);
    }
    started.player.choose(track.id, track.volume);
    started.place.choose(place.id, place.volume);
    return started;
  };

  const load = async ({ context, buffers }: Engine, id: string) => {
    const url = findUrl(id);
    if (url === undefined) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const bytes = await response.arrayBuffer();
      if (context.state === 'closed') return;
      const buffer = await context.decodeAudioData(bytes);
      buffers.set(id, { buffer, start: findStart(buffer.getChannelData(0), buffer.sampleRate) });
    } catch {
      report(id);
    }
  };

  /** Does what the volumes, the page and the browser allow now. */
  const adjust = () => {
    if (isStopped) return;
    const { volumes } = host.sound;
    if (!engine && volumes.effects === 0 && volumes.music === 0) return;
    engine ??= start();
    const { context, effects: effectsGain, music: musicGain, player, place: around } = engine;
    // A sudden change would click.
    effectsGain.gain.setTargetAtTime(toGain(volumes.effects), context.currentTime, 0.02);
    musicGain.gain.setTargetAtTime(toGain(volumes.music), context.currentTime, 0.02);
    player.setPaused(document.hidden || volumes.music === 0);
    around.setPaused(document.hidden || volumes.effects === 0);
    // Before the first tap, the browser waits with it.
    const change = document.hidden ? context.suspend() : context.resume();
    // It fails when the match ends while the browser still waits.
    change.catch(() => undefined);
  };

  const playAt = (key: string, delay: number) => {
    const effect = table.get(key);
    if (!effect || !engine || host.sound.volumes.effects === 0) return;
    const { context, buffers, duck, effects: output } = engine;
    // An effect that waits for the first tap would come at a wrong time.
    if (context.state !== 'running' || host.getAnimationSpeed() > FASTEST) return;
    const at = context.currentTime + delay;
    const last = played.get(key);
    if (last && at - last.at < REPEAT) return;
    const file = chooseFile(effect.files, last?.file);
    const loaded = file === undefined ? undefined : buffers.get(file);
    if (file === undefined || !loaded) return;
    const { buffer, start: offset } = loaded;
    played.set(key, { at, file });
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * effect.pitch;
    const gain = context.createGain();
    gain.gain.value = toGain(effect.volume);
    source.connect(gain).connect(output);
    source.addEventListener('ended', () => {
      gain.disconnect();
    });
    source.start(at, offset);
    if (effect.isImportant) lower(duck, at, buffer.duration - offset);
  };

  const follow = (session: Pick<RendererSession, 'onMessage'>) => {
    let before: { readonly player: string; readonly isActive: boolean; readonly isOver: boolean };
    let revision: number | null = null;
    removers.push(
      session.onMessage((message) => {
        if (message.type !== 'update') return;
        const { playerId, activePlayers, result, events, names } = message;
        const now = {
          player: playerId,
          isActive: activePlayers.includes(playerId),
          isOver: result !== null,
        };
        // After an undo, a jump or a change of the seat, nothing has happened just now.
        const isNext = revision !== null && message.revision > revision;
        const isSame = isNext && before.player === playerId && events.length > 0;
        const keys = events.map((event) => `effect:${typeOf(event)}`);
        if (isSame && now.isActive && !before.isActive) keys.push('moment:turn');
        if (isSame && now.isOver && !before.isOver && playerId in names) {
          const { winners } = result ?? { winners: [] };
          // After a draw, nobody has won or lost.
          if (winners.length > 0) {
            keys.push(winners.includes(playerId) ? 'moment:won' : 'moment:lost');
          }
        }
        if (revision === null || isNext) {
          const heard = [...new Set(keys)].filter((key) => table.has(key));
          for (const [index, key] of heard.entries()) playAt(key, index * STEP);
        }
        before = now;
        ({ revision } = message);
      }),
    );
  };

  removers.push(host.sound.onChange(adjust));
  for (const type of TAPS) {
    // The first of all, as a game can stop an event on its way.
    window.addEventListener(type, adjust, { capture: true, passive: true });
    removers.push(() => {
      window.removeEventListener(type, adjust, { capture: true });
    });
  }
  document.addEventListener('visibilitychange', adjust);
  removers.push(() => {
    document.removeEventListener('visibilitychange', adjust);
  });
  adjust();
  const startSound = async () => {
    if (!engine) return;
    const { context, player, place: around } = engine;
    await Promise.all([context.resume(), player.started, around.started]);
  };
  const ready = Promise.race([
    // It fails when the match ends while the browser still waits.
    startSound().catch(() => undefined),
    new Promise<void>((resolve) => {
      setTimeout(resolve, LONGEST_START);
    }),
  ]);

  return {
    ready,
    play: (name) => {
      playAt(`effect:${name}`, 0);
    },
    follow,
    setMusic: (id, volume = 1) => {
      track = { id, volume };
      engine?.player.choose(id, volume);
    },
    setAmbience: (id, volume = 1) => {
      place = { id, volume };
      engine?.place.choose(id, volume);
    },
    stop: () => {
      isStopped = true;
      for (const remove of removers) remove();
      engine?.player.stop();
      engine?.place.stop();
      void engine?.context.close();
      engine = null;
    },
  };
}

/** Lowers the music for some seconds. */
function lower({ gain }: GainNode, at: number, seconds: number): void {
  gain.cancelScheduledValues(at);
  gain.setTargetAtTime(DUCKED, at, 0.05);
  gain.setTargetAtTime(1, at + seconds, 0.4);
}

/** The events of a game are any objects with a `type`. */
function typeOf(event: unknown): string {
  return typeof event === 'object' && event !== null && 'type' in event ? String(event.type) : '';
}
