import * as pc from 'playcanvas';
import { Motion } from './motion.js';
import type { Ray } from './pick.js';
import { toRgb, type Paint } from './shaper.js';

export interface Look {
  /** Straight above, and what the ground gives back from below. */
  readonly sky: Paint;
  readonly ground: Paint;
  /** The far end of the table, where everything gets lost. */
  readonly horizon: Paint;
  readonly sun: Paint;
  readonly sunStrength: number;
  readonly skyStrength: number;
  /** Where the sun stands, in degrees: around the table, and above it. */
  readonly sunAt: readonly [number, number];
  /** Where the haze begins and ends, as a multiple of the distance of the camera. */
  readonly haze: readonly [number, number];
}

export const DAYLIGHT: Look = {
  sky: '#8fc2ea',
  ground: '#b7a98a',
  horizon: '#e9e2d0',
  sun: '#ffe2b8',
  sunStrength: 1.75,
  skyStrength: 0.42,
  sunAt: [-38, 48],
  haze: [1.5, 4.5],
};

/** 0 is for weak devices, and 2 has everything. */
export type Quality = 0 | 1 | 2;

export interface StageOptions {
  /** The stage fills this element, and follows its size. */
  readonly element: HTMLElement;
  readonly look?: Partial<Look>;
  /** How fast animations run, as the host of a renderer says it. */
  readonly getAnimationSpeed?: () => number;
  /** `auto` begins with everything, and takes away what the device is too slow for. */
  readonly quality?: Quality | 'auto';
  /**
   * Soft shade in corners, worked out for each picture. On a laptop with a sharp screen it costs as
   * much as all the rest together, so the default is `false`. Shade that is painted into the
   * meshes looks as good, and costs nothing.
   */
  readonly occlusion?: boolean;
}

/** What the last pictures cost. */
export interface StageStats {
  readonly quality: Quality;
  /** The pictures of each second, over the last ones. */
  readonly fps: number;
  readonly drawCalls: number;
}

export interface Stage {
  readonly app: pc.AppBase;
  readonly canvas: HTMLCanvasElement;
  readonly camera: pc.Entity;
  readonly sun: pc.Entity;
  readonly motion: Motion;
  /** What lies in front of the picture, measured in CSS pixels from the corner at the top left. */
  readonly overlay: Overlay;
  readonly stats: StageStats;
  /** Calls the function before each picture, with the seconds since the last one. */
  readonly onFrame: (step: (seconds: number) => void) => () => void;
  /** Shows a mesh. It casts and takes shadows, unless the options say otherwise. */
  readonly show: (
    mesh: pc.Mesh,
    material: pc.Material,
    options?: {
      readonly parent?: pc.Entity;
      readonly name?: string;
      readonly castsShadow?: boolean;
      readonly takesShadow?: boolean;
    },
  ) => pc.Entity;
  /** The line from the eye through a place of the page. */
  readonly rayAt: (clientX: number, clientY: number) => Ray;
  /** Where a place of the table is in the element, in CSS pixels. */
  readonly project: (
    x: number,
    y: number,
    z: number,
  ) => { x: number; y: number; isBehind: boolean };
  /** Something moves, so the pictures come at the full rate for a while. */
  readonly wake: () => void;
  readonly stop: () => void;
}

export interface Overlay {
  /** Put an entity in here. x goes right, y goes up, so a place on the page has a negative y. */
  readonly root: pc.Entity;
  /** Shows an entity with all that is in it on the overlay and not on the table. */
  readonly adopt: (entity: pc.Entity) => void;
}

/** A small round picture of the sky, which gives the light from all sides and the reflections. */
function createSky(device: pc.GraphicsDevice, look: Look): pc.Texture {
  const [width, height] = [128, 64];
  const [sky, ground, horizon, sun] = [look.sky, look.ground, look.horizon, look.sun].map((paint) =>
    toRgb(paint).map((part) => part ** 2.2),
  ) as [number[], number[], number[], number[]];
  const [turn, up] = look.sunAt.map((angle) => (angle * Math.PI) / 180) as [number, number];
  const towards = [Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)];
  const data = new Float32Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const rise = Math.PI * (0.5 - (row + 0.5) / height);
    for (let column = 0; column < width; column++) {
      const around = ((column + 0.5) / width) * Math.PI * 2 - Math.PI;
      const y = Math.sin(rise);
      const toSun =
        Math.sin(around) * Math.cos(rise) * (towards[0] ?? 0) +
        y * (towards[1] ?? 0) +
        Math.cos(around) * Math.cos(rise) * (towards[2] ?? 0);
      const glow = Math.max(0, toSun) ** 24 * 2.2;
      const share = Math.abs(y) ** 0.6;
      const end = y > 0 ? sky : ground;
      const at = (row * width + column) * 4;
      for (const part of [0, 1, 2]) {
        const base = (horizon[part] ?? 0) * (1 - share) + (end[part] ?? 0) * share;
        data[at + part] = base + glow * (sun[part] ?? 0);
      }
      data[at + 3] = 1;
    }
  }
  const source = new pc.Texture(device, {
    name: 'stage-sky',
    width,
    height,
    format: pc.PIXELFORMAT_RGBA32F,
    projection: pc.TEXTUREPROJECTION_EQUIRECT,
    addressU: pc.ADDRESS_REPEAT,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    minFilter: pc.FILTER_NEAREST,
    magFilter: pc.FILTER_NEAREST,
    mipmaps: false,
    levels: [data],
  });
  const lighting = pc.EnvLighting.generateLightingSource(source);
  const atlas = pc.EnvLighting.generateAtlas(lighting);
  lighting.destroy();
  source.destroy();
  return atlas;
}

const SLOW = 1 / 42;
/** The most pixels of a picture at each quality, in millions. Smooth edges hide the difference. */
const PIXELS = [1.2, 2.2, 3.6] as const;

/** Makes a stage: a canvas with a table under a sun, ready for things to stand on it. */
export async function createStage(options: StageOptions): Promise<Stage> {
  const { element, getAnimationSpeed = () => 1 } = options;
  const look: Look = { ...DAYLIGHT, ...options.look };
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none';
  element.append(canvas);
  let device: pc.GraphicsDevice;
  try {
    device = await pc.createGraphicsDevice(canvas, {
      deviceTypes: [pc.DEVICETYPE_WEBGL2],
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    canvas.remove();
    throw new Error('This device cannot show 3D: it has no WebGL 2.', { cause: error });
  }
  const settings = new pc.AppOptions();
  settings.graphicsDevice = device;
  settings.componentSystems = [
    pc.RenderComponentSystem,
    pc.CameraComponentSystem,
    pc.LightComponentSystem,
    pc.AnimComponentSystem,
  ];
  settings.resourceHandlers = [
    pc.TextureHandler,
    pc.ContainerHandler,
    pc.RenderHandler,
    pc.AnimClipHandler,
    pc.AnimStateGraphHandler,
  ];
  const app = new pc.AppBase(canvas);
  app.init(settings);
  app.setCanvasFillMode(pc.FILLMODE_NONE);
  app.setCanvasResolution(pc.RESOLUTION_FIXED, 16, 16);

  // -- Light
  const atlas = createSky(device, look);
  app.scene.envAtlas = atlas;
  app.scene.skyboxIntensity = look.skyStrength;
  app.scene.exposure = 1;
  app.scene.ambientLight = new pc.Color(0, 0, 0);
  const sun = new pc.Entity('sun', app);
  sun.addComponent('light', {
    type: 'directional',
    color: new pc.Color(...toRgb(look.sun)),
    intensity: look.sunStrength,
    castShadows: true,
    shadowType: pc.SHADOW_PCF5_32F,
    shadowResolution: 2048,
    shadowBias: 0.25,
    normalOffsetBias: 0.04,
    shadowDistance: 40,
    shadowIntensity: 0.9,
  });
  // A light of the engine shines down, so it leans back from there.
  sun.setEulerAngles(90 - look.sunAt[1], look.sunAt[0], 0);
  app.root.addChild(sun);

  // -- The overlay, with a light of its own
  const overlayLayer = new pc.Layer({ name: 'overlay' });
  app.scene.layers.push(overlayLayer);
  const overlayRoot = new pc.Entity('overlay', app);
  app.root.addChild(overlayRoot);
  const overlaySun = new pc.Entity('overlay-sun', app);
  overlaySun.addComponent('light', {
    type: 'directional',
    color: new pc.Color(...toRgb(look.sun)),
    intensity: look.sunStrength,
    castShadows: false,
    layers: [overlayLayer.id],
  });
  overlaySun.setEulerAngles(50, -35, 0);
  app.root.addChild(overlaySun);

  // -- Cameras
  const horizon = new pc.Color(...toRgb(look.horizon));
  const camera = new pc.Entity('camera', app);
  camera.addComponent('camera', {
    clearColor: horizon,
    fov: 32,
    nearClip: 0.5,
    farClip: 160,
    layers: [pc.LAYERID_WORLD, pc.LAYERID_SKYBOX, pc.LAYERID_IMMEDIATE],
  });
  app.root.addChild(camera);
  const view = camera.camera;
  if (!view) throw new Error('The camera has no component.');
  view.fog = new pc.FogParams();
  view.fog.type = pc.FOG_LINEAR;
  view.fog.color = horizon;
  const overlayCamera = new pc.Entity('overlay-camera', app);
  overlayCamera.addComponent('camera', {
    projection: pc.PROJECTION_ORTHOGRAPHIC,
    clearColorBuffer: false,
    clearDepthBuffer: true,
    priority: 10,
    nearClip: 1,
    farClip: 4000,
    layers: [overlayLayer.id],
    toneMapping: pc.TONEMAP_ACES2,
  });
  app.root.addChild(overlayCamera);

  // -- Effects of the whole picture
  const frame = new pc.CameraFrame(app, view);
  frame.rendering.toneMapping = pc.TONEMAP_ACES2;
  frame.bloom.intensity = 0.012;
  frame.vignette.intensity = 0.32;
  frame.vignette.inner = 0.55;
  frame.vignette.outer = 1.35;
  frame.vignette.curvature = 0.6;
  frame.ssao.radius = 0.55;
  frame.ssao.intensity = 0.55;
  frame.ssao.power = 4;
  frame.ssao.samples = 12;
  frame.grading.saturation = 1.16;
  frame.grading.contrast = 1.05;

  let quality: Quality =
    options.quality === 'auto' || options.quality === undefined ? 2 : options.quality;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = element;
    if (width === 0 || height === 0) return;
    const most = Math.sqrt((PIXELS[quality] * 1e6) / (width * height));
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, most));
    app.setCanvasResolution(
      pc.RESOLUTION_FIXED,
      Math.round(width * ratio),
      Math.round(height * ratio),
    );
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    if (overlayCamera.camera) overlayCamera.camera.orthoHeight = height / 2;
    overlayCamera.setPosition(width / 2, -height / 2, 2000);
    wake();
  };
  const applyQuality = () => {
    frame.rendering.samples = quality === 0 ? 1 : 4;
    frame.ssao.type = quality > 0 && options.occlusion ? pc.SSAOTYPE_LIGHTING : pc.SSAOTYPE_NONE;
    frame.ssao.scale = quality === 2 ? 1 : 0.5;
    if (sun.light) sun.light.shadowResolution = quality === 0 ? 1024 : 2048;
    frame.update();
    resize();
  };

  // -- Time
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  // A hidden page draws nothing, so nothing there would ever end.
  const motion = new Motion(() =>
    document.hidden || calm.matches ? Infinity : getAnimationSpeed(),
  );
  const handleHidden = () => {
    if (document.hidden) motion.finish();
  };
  document.addEventListener('visibilitychange', handleHidden);
  const steps = new Set<(seconds: number) => void>();
  let average = 1 / 60;
  let settled = 0;
  let time = 0;
  let awakeUntil = 0;
  let isOdd = false;
  let drawCalls = 0;
  const wake = () => {
    awakeUntil = performance.now() + 2500;
  };
  const clock = device.scope.resolve('uStageTime');
  const clockOfNormals = device.scope.resolve('uStageTimeN');
  app.autoRender = false;
  app.on('update', (seconds: number) => {
    time = (time + Math.min(seconds, 0.1)) % 3600;
    clock.setValue(time);
    clockOfNormals.setValue(time);
    // A skipped picture has none.
    drawCalls = app.stats.drawCalls.total || drawCalls;
    if (motion.isMoving) wake();
    motion.advance(seconds * 1000);
    for (const step of steps) step(seconds);
    // Wind and water look the same at half the rate, and the device stays cool.
    isOdd = !isOdd;
    app.renderNextFrame = performance.now() < awakeUntil || isOdd;
    if (seconds > 0.5) return;
    average += (seconds - average) * 0.04;
    settled += seconds;
    // The first pictures prepare the shaders, so they say nothing about the device.
    if (options.quality !== undefined && options.quality !== 'auto') return;
    if (settled > 4 && average > SLOW && quality > 0) {
      quality = quality === 2 ? 1 : 0;
      settled = 0;
      average = 1 / 60;
      applyQuality();
    }
  });
  applyQuality();
  const observer = new ResizeObserver(resize);
  observer.observe(element);
  app.start();

  const adopt = (entity: pc.Entity) => {
    for (const render of entity.findComponents('render')) {
      render.layers = [overlayLayer.id];
      render.castShadows = false;
    }
  };
  const near = new pc.Vec3();
  const far = new pc.Vec3();
  const spot = new pc.Vec3();
  let isStopped = false;

  return {
    app,
    canvas,
    camera,
    sun,
    motion,
    overlay: { root: overlayRoot, adopt },
    get stats() {
      return { quality, fps: Math.round(1 / average), drawCalls };
    },
    onFrame(step) {
      steps.add(step);
      return () => {
        steps.delete(step);
      };
    },
    show(mesh, material, { parent, name = 'mesh', castsShadow = true, takesShadow = true } = {}) {
      const entity = new pc.Entity(name, app);
      entity.addComponent('render', {
        meshInstances: [new pc.MeshInstance(mesh, material)],
        castShadows: castsShadow,
        receiveShadows: takesShadow,
      });
      (parent ?? app.root).addChild(entity);
      return entity;
    },
    rayAt(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      const [x, y] = [clientX - box.left, clientY - box.top];
      view.screenToWorld(x, y, view.nearClip, near);
      view.screenToWorld(x, y, view.farClip, far);
      far.sub(near).normalize();
      return {
        origin: { x: near.x, y: near.y, z: near.z },
        direction: { x: far.x, y: far.y, z: far.z },
      };
    },
    project(x, y, z) {
      view.worldToScreen(spot.set(x, y, z), far);
      return { x: far.x, y: far.y, isBehind: far.z <= 0 };
    },
    wake,
    stop() {
      if (isStopped) return;
      isStopped = true;

      motion.finish();
      document.removeEventListener('visibilitychange', handleHidden);
      observer.disconnect();
      steps.clear();
      frame.destroy();
      app.scene.envAtlas = null;
      atlas.destroy();
      app.destroy();
      canvas.remove();
    },
  };
}
