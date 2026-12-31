import {
  createSession,
  createSoundControl,
  type RendererUpdate,
  type SoundVolumes,
} from '@boardgame-studio/renderer-protocol';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createSound, type SoundOptions } from '../../src/audio/index.js';

/** A tone as a WAV file, so that the tests need no files. */
function tone(seconds: number): string {
  const rate = 8000;
  const count = Math.round(rate * seconds);
  const view = new DataView(new ArrayBuffer(44 + count * 2));
  const write = (at: number, text: string) => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(at + index, text.charCodeAt(index));
    }
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + count * 2, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, count * 2, true);
  for (let index = 0; index < count; index++) {
    view.setInt16(44 + index * 2, Math.sin((index / rate) * 440 * 2 * Math.PI) * 20000, true);
  }
  return URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }));
}

type Name = 'CARD_PLAYED' | 'TRICK_TAKEN';
type Update = RendererUpdate<unknown, unknown, { readonly type: string }>;

/** The length of each effect that started, which tells them apart. */
let started: number[] = [];
let contexts: AudioContext[] = [];

beforeEach(() => {
  started = [];
  contexts = [];
  // eslint-disable-next-line @typescript-eslint/unbound-method -- It is called with its node.
  const { start } = AudioBufferSourceNode.prototype;
  vi.spyOn(AudioBufferSourceNode.prototype, 'start').mockImplementation(function (
    this: AudioBufferSourceNode,
    ...input
  ) {
    started.push(Math.round((this.buffer?.duration ?? 0) * 10) / 10);
    start.apply(this, input);
  });
  const Real = AudioContext;
  vi.stubGlobal(
    'AudioContext',
    class extends Real {
      constructor() {
        super();
        contexts.push(this);
      }
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const LOUD: SoundVolumes = { effects: 1, music: 1 };

function open(
  options: Partial<SoundOptions<Name>> = {},
  { volumes = LOUD, assets = {} }: { volumes?: SoundVolumes; assets?: Record<string, string> } = {},
) {
  const control = createSoundControl(volumes);
  const notices: string[] = [];
  let speed = 1;
  const decoded = vi.spyOn(AudioContext.prototype, 'decodeAudioData');
  const sound = createSound<Name>(
    {
      assets: { card: tone(0.1), trick: tone(0.2), turn: tone(0.3), won: tone(0.4), ...assets },
      sound: control.sound,
      getAnimationSpeed: () => speed,
      reportNotice: (notice) => notices.push(notice),
    },
    {
      effects: { CARD_PLAYED: 'card', TRICK_TAKEN: 'trick' },
      moments: { turn: 'turn', won: { files: 'won', isImportant: true } },
      ...options,
    },
  );
  onTestFinished(() => {
    sound.stop();
  });
  const link = createSession<unknown, unknown, { readonly type: string }>(() => undefined);
  sound.follow(link.session);
  let revision = 0;
  const update = (change: Partial<Update>) => {
    link.deliver({
      type: 'update',
      playerId: 'ana',
      revision: ++revision,
      view: {},
      actions: [],
      events: [],
      activePlayers: [],
      result: null,
      names: { ana: 'Ana', ben: 'Ben' },
      remainingMs: null,
      commandId: null,
      ...change,
    });
    started.sort();
  };
  const tap = async () => {
    await userEvent.click(document.body);
    // A busy computer can take a while to open its audio.
    await vi.waitFor(() => {
      expect(contexts[0]?.state).toBe('running');
    }, 10_000);
    await vi.waitFor(() => {
      expect(decoded.mock.settledResults.filter(({ type }) => type === 'fulfilled')).toHaveLength(
        4,
      );
    });
  };
  return {
    sound,
    control,
    notices,
    update,
    tap,
    setSpeed: (next: number) => {
      speed = next;
    },
  };
}

const played = { type: 'CARD_PLAYED' };
const taken = { type: 'TRICK_TAKEN' };

it('plays the effects of the events, and each of them once', async () => {
  const { update, tap } = open();
  await tap();
  update({ events: [played, played, taken, { type: 'UNKNOWN' }] });
  expect(started).toEqual([0.1, 0.2]);
});

it('plays the moments of the player who looks', async () => {
  const { update, tap } = open();
  await tap();
  update({ activePlayers: ['ben'] });
  update({ activePlayers: ['ana'], events: [played] });
  expect(started).toEqual([0.1, 0.3]);
  update({ activePlayers: ['ana'], events: [{ type: 'UNKNOWN' }] });
  expect(started).toHaveLength(2);
  const winners = ['ana'];
  update({ result: { winners }, events: [{ type: 'UNKNOWN' }] });
  expect(started).toEqual([0.1, 0.3, 0.4]);
});

it('is silent after an undo, a jump, a change of the seat, and in a fast replay', async () => {
  const { update, tap, setSpeed } = open();
  await tap();
  update({ activePlayers: ['ben'] });
  update({ activePlayers: ['ana'] });
  update({ activePlayers: ['ben'], events: [{ type: 'UNKNOWN' }] });
  update({ playerId: 'ben', activePlayers: ['ben'], events: [{ type: 'UNKNOWN' }] });
  update({ revision: 1, events: [played] });
  setSpeed(4);
  update({ revision: 20, events: [played] });
  expect(started).toEqual([]);
  setSpeed(2);
  update({ revision: 21, events: [played] });
  expect(started).toEqual([0.1]);
});

it('starts nothing while the sound is off, and follows the volumes', async () => {
  const { update, control } = open({}, { volumes: { effects: 0, music: 0 } });
  await userEvent.click(document.body);
  update({ events: [played] });
  expect(contexts).toEqual([]);
  control.set({ effects: 1, music: 0 });
  expect(contexts).toHaveLength(1);
});

it('plays one track in a loop, changes it, and stops', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  const { sound, control, tap } = open(
    { music: 'song' },
    { assets: { song: tone(0.5), other: tone(0.5) } },
  );
  await tap();
  const track = play.mock.contexts[0] as HTMLAudioElement;
  await vi.waitFor(() => {
    expect(track.paused).toBe(false);
  });
  expect(track.loop).toBe(true);
  control.set({ effects: 1, music: 0 });
  expect(track.paused).toBe(true);
  control.set(LOUD);
  expect(track.paused).toBe(false);
  sound.setMusic('other');
  const next = play.mock.contexts.at(-1) as HTMLAudioElement;
  expect(next).not.toBe(track);
  await vi.waitFor(
    () => {
      expect(track.paused).toBe(true);
    },
    { timeout: 3000 },
  );
  sound.stop();
  expect(next.paused).toBe(true);
  expect(contexts[0]?.state).toBe('closed');
});

it('says when the music plays, and does not wait for what cannot play', async () => {
  const silent = open({}, { volumes: { effects: 0, music: 0 } });
  await silent.sound.ready;
  expect(contexts).toHaveLength(0);
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  const { sound } = open({ music: 'card' });
  await sound.ready;
  const [player] = play.mock.contexts as HTMLMediaElement[];
  // Without a tap, the browser can refuse it. Then the wait has an end too.
  if (contexts[0]?.state === 'running') expect(player?.paused).toBe(false);
});

it('says once which sound is missing, and plays the others', async () => {
  const { notices, update, sound } = open({
    effects: { CARD_PLAYED: 'card', TRICK_TAKEN: ['lost', 'lost'] },
  });
  await userEvent.click(document.body);
  await vi.waitFor(() => {
    expect(notices).toEqual(['The sound "lost" could not load.']);
  });
  await vi.waitFor(() => {
    sound.play('CARD_PLAYED');
    expect(started).toContain(0.1);
  });
  update({ events: [taken] });
  expect(notices).toHaveLength(1);
});

it('plays the sound of the place beside the music, with the volume of the effects', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
  const { control, tap, sound } = open(
    { music: 'song', ambience: 'sea' },
    { assets: { song: tone(0.5), sea: tone(0.5) } },
  );
  await tap();
  expect(new Set(play.mock.contexts).size).toBe(2);
  control.set({ effects: 1, music: 0 });
  const [music] = play.mock.contexts;
  expect(pause.mock.contexts).toContain(music);
  pause.mockClear();
  control.set({ effects: 0, music: 0 });
  expect(new Set(pause.mock.contexts).size).toBe(2);
  sound.setAmbience(null);
});
