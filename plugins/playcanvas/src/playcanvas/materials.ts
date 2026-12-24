import * as pc from 'playcanvas';
import { toRgb, type Paint } from './shaper.js';

/** Bends what has an alpha in its vertex color, in gusts that travel over the table. */
const WIND = `
uniform float uStageTime;
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
	vec4 posW = modelMatrix * vec4(getLocalPosition(vertexPosition), 1.0);
	#ifdef VERTEX_COLOR
		float gust = 0.6 + 0.4 * sin(uStageTime * 0.45 + posW.x * 0.35 + posW.z * 0.2);
		float wave = sin(uStageTime * 1.7 + posW.x * 2.1 + posW.z * 1.3) + 0.4 * sin(uStageTime * 4.3 + posW.x * 5.0 - posW.z * 4.0);
		posW.xz += vec2(0.05, 0.022) * vertex_color.a * gust * (wave + 0.5) * length(modelMatrix[0].xyz);
	#endif
	return posW;
}
vec4 getPosition() {
	dModelMatrix = getModelMatrix();
	vec4 posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
	dPositionW = posW.xyz;
	return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
	return dPositionW;
}
`;

export interface PaintOptions {
  /** From 0 for a mirror to 1 for chalk. */
  readonly roughness?: number;
  /** The wind moves the vertices with an alpha. */
  readonly hasWind?: boolean;
  /** Multiplies the colors of the vertices. */
  readonly tint?: Paint;
  /** Below 1 the thing is glass, such as a preview. */
  readonly opacity?: number;
  /** Light of its own, for something that glows. */
  readonly glow?: Paint;
  readonly glowStrength?: number;
  /** The alpha of the vertices makes the thing fade, in place of the wind. */
  readonly fades?: boolean;
  /** The colors of the vertices are sRGB, as a `Shaper` writes them. A GLB file has linear ones. */
  readonly isLinear?: boolean;
}

/** A material that shows the colors of the vertices. */
export function createPaint(options: PaintOptions = {}): pc.StandardMaterial {
  const { roughness = 0.92, hasWind = false, tint = '#ffffff', opacity = 1 } = options;
  const material = new pc.StandardMaterial();
  material.diffuse = new pc.Color(...toRgb(tint));
  material.diffuseVertexColor = true;
  material.vertexColorGamma = !options.isLinear;
  material.useMetalness = true;
  material.metalness = 0;
  material.gloss = 1 - roughness;
  if (options.glow !== undefined) {
    material.emissive = new pc.Color(...toRgb(options.glow));
    material.emissiveIntensity = options.glowStrength ?? 1;
  }
  if (options.fades) material.opacityVertexColor = true;
  if (opacity < 1 || options.fades) {
    material.opacity = opacity;
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
  }
  if (hasWind) {
    material.shaderChunksVersion = CHUNKS;
    material.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set('transformVS', WIND);
  }
  material.update();
  return material;
}

/** The version of the shaders that ours replace parts of. */
export const CHUNKS = '2.25';

/**
 * Water that flows along `v` of its mesh, with foam at the banks where `u` is 0 or 1. Where the
 * alpha of a vertex is above 0 it falls, and gets white.
 */
const WATER_COLOR = `
uniform float uStageTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
float waterHash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float waterNoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void getAlbedo() {
	float bank = min(vUv0.x, 1.0 - vUv0.x) * 2.0;
	float fall = vVertexColor.a;
	float speed = mix(0.35, 1.9, fall);
	vec2 flow = vec2(vUv0.x * 5.0, vUv0.y * mix(2.6, 1.4, fall) - uStageTime * speed);
	float ripple = waterNoise(flow * vec2(1.0, 1.6)) * 0.6 + waterNoise(flow * vec2(2.3, 3.1) + 7.0) * 0.4;
	vec3 body = mix(uShallow, uDeep, smoothstep(0.05, 0.85, bank + (ripple - 0.5) * 0.35));
	float edge = smoothstep(0.34, 0.05, bank + (ripple - 0.5) * 0.4);
	float streak = smoothstep(0.66, 0.78, ripple);
	float foam = max(edge * 0.75, streak * mix(0.35, 0.95, fall));
	foam = max(foam, fall * 0.35);
	dAlbedo = mix(body, vec3(0.93, 0.98, 1.0), foam);
}
`;
const WATER_NORMAL = `
void getNormal() {
	vec2 p = vPositionW.xz * 7.0;
	float t = uStageTimeN * 1.4;
	vec3 wave = vec3(sin(p.x * 1.7 + p.y * 0.9 + t) + sin(p.y * 2.6 - t * 1.3), 0.0, cos(p.y * 1.5 - p.x * 1.1 + t * 0.9) + sin(p.x * 3.1 + t * 1.6));
	dNormalW = normalize(dVertexNormalW + wave * 0.055);
}
`;

export interface WaterOptions {
  readonly shallow: Paint;
  readonly deep: Paint;
  readonly opacity?: number;
}

export function createWater(
  device: pc.GraphicsDevice,
  { shallow, deep, opacity = 0.93 }: WaterOptions,
): pc.StandardMaterial {
  const material = new pc.StandardMaterial();
  const linear = (paint: Paint) => toRgb(paint).map((part) => part ** 2.2);
  material.diffuseVertexColor = true;
  material.useMetalness = true;
  material.metalness = 0;
  material.gloss = 0.88;
  material.specularityFactor = 0.8;
  material.opacity = opacity;
  material.blendType = pc.BLEND_NORMAL;
  // The depth keeps the light under trees and bridges right.
  material.depthWrite = true;
  material.shaderChunksVersion = CHUNKS;
  const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL);
  chunks.set('diffusePS', WATER_COLOR);
  chunks.set('normalMapPS', `uniform float uStageTimeN;\n${WATER_NORMAL}`);
  // The engine passes on the uv of a mesh only for a texture, so there is one that changes nothing.
  material.diffuseMap = new pc.Texture(device, {
    name: 'water-uv',
    width: 1,
    height: 1,
    mipmaps: false,
    levels: [new Uint8Array([255, 255, 255, 255])],
  });
  material.setParameter('uShallow', linear(shallow));
  material.setParameter('uDeep', linear(deep));
  material.update();
  return material;
}
