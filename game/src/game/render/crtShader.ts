// High-Performance, Easily Tunable WebGL CRT Raster Shader (with automatic CSS fallback)
// Inspired by reference CRT post-processing (scanlines synced to native C64 200-line pixel grid,
// beam-width bloom, staggered rectangular RGB slot mask, horizontal phosphor halation & bezel vignette).
// Runs strictly on-demand on Phaser's POST_RENDER (0% GPU/CPU when idle, <0.3ms per active frame).
import { C64_CRT_PALETTES, CURRENT_C64_PALETTE, paletteUniformData, type C64CrtPalette } from './crtPalette'
import { perfStart, perfEnd } from '../perfProbe'

export interface CrtShaderParams {
  enabled: boolean;
  /** Keep CRT glass effects independently switchable from palette remapping. */
  effectsEnabled?: boolean;
  /** Gamma-aware edge smoothing in the existing CRT render pass. */
  antialiasing?: boolean;
  colorMode?: 'color' | 'bw' | 'mono';
  palette?: C64CrtPalette;
  /**
   * Raster width multiplier relative to 1 native C64 pixel line (0.5 .. 2.5, default 1.4).
   * At 1.0x on a 900-1000px display, each C64 pixel line (~4.5-5.0px) gets one crisp CRT scanline
   * with zero moire interference.
   */
  rasterWidth: number;
  /** Overall CRT raster & phosphor intensity (0.0 .. 1.0, default 0.70) */
  intensity: number;
  /** Current CSS-pixel height of 1 native C64 pixel (computed by WozzleScene layout) */
  c64PixelSize?: number;
  /** Vertical CSS-pixel origin of the C64 playfield so scanlines lock cleanly onto pixel rows */
  c64OriginY?: number;
}

/**
 * Easy-to-edit visual tuning constants for the CRT fragment shader.
 * Tweak these values to customize the Commodore 1084S / 1702 monitor look.
 */
export const CRT_SHADER_TUNING = {
  /** Subtle CRT glass barrel curvature (0.0 = flat, 0.03 = gentle 1084S curve) */
  curvature: 0.025,
  /** Maximum darkness of the gap between scanlines at intensity=1.0 (0.0 .. 0.95) */
  scanlineDepth: 0.90,
  /** Sharpness of the bright phosphor beam core (higher = thicker black gap) */
  beamHardness: 2.35,
  /** How much bright colors widen their CRT electron beam (authentic beam bloom) */
  beamBloom: 0.42,
  /** RGB staggered slot-mask strength */
  phosphorMaskStrength: 0.30,
  /** Horizontal phosphor glow / halation weight */
  halationStrength: 0.28,
  /** Soft corner bezel vignette weight */
  vignetteStrength: 0.28,
  /** Brightness compensation so scanlines glow vividly without looking dim */
  brightnessGain: 0.46,
} as const;

const VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const CURRENT_PALETTE_MATCHES = CURRENT_C64_PALETTE.map((hex, index) => {
  const component = (shift: number) => (((hex >>> shift) & 0xff) / 255).toFixed(8)
  return `  {
    vec3 delta = color - vec3(${component(16)}, ${component(8)}, ${component(0)});
    float paletteDistance = dot(delta, delta);
    if (paletteDistance < 0.000001) return u_targetPalette[${index}];
    if (paletteDistance < bestDistance) {
      bestDistance = paletteDistance;
      mapped = u_targetPalette[${index}];
    }
  }`
}).join('\n')

const FRAGMENT_SHADER_SRC = `
precision mediump float;

uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform vec2 u_sourceResolution;
uniform float u_scanPitchPx;
uniform float u_originYPx;
uniform float u_intensity;
uniform float u_effectsEnabled;
uniform float u_colorMode;
uniform float u_antialiasing;
uniform vec2 u_aaStep;
uniform float u_curvature;
uniform float u_scanlineDepth;
uniform float u_beamHardness;
uniform float u_beamBloom;
uniform float u_maskStrength;
uniform float u_halationStrength;
uniform float u_vignetteStrength;
uniform float u_brightnessGain;
uniform vec3 u_targetPalette[16];
uniform float u_paletteEnabled;

varying vec2 v_uv;

vec3 mapC64Palette(vec3 color) {
  if (u_paletteEnabled < 0.5) return color;
  float bestDistance = 0.002;
  vec3 mapped = color;
  ${CURRENT_PALETTE_MATCHES}
  return mapped;
}

vec2 applyCurvature(vec2 uv, float amount) {
  vec2 centered = uv * 2.0 - 1.0;
  vec2 offset = centered.yx * centered.yx;
  centered += centered * offset * amount;
  return centered * 0.5 + 0.5;
}

void main() {
  // Flip Y: HTML canvas origin is top-left while WebGL texture origin is bottom-left
  vec2 screenUv = vec2(v_uv.x, 1.0 - v_uv.y);

  float k = clamp(u_intensity, 0.0, 1.0) * u_effectsEnabled;
  vec2 uv = applyCurvature(screenUv, u_curvature * k);

  // Clean dark CRT bezel outside curved glass
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.01, 0.012, 0.025, 1.0);
    return;
  }

  vec2 texel = 1.0 / max(u_sourceResolution, vec2(1.0));
  float pitch = max(2.0, u_scanPitchPx);

  // Crisp center pixel + 5-tap horizontal phosphor halation (warm 1084S glow)
  vec3 c0 = mapC64Palette(texture2D(u_tex, uv).rgb);
  vec3 cL1 = mapC64Palette(texture2D(u_tex, vec2(max(0.0, uv.x - texel.x * 1.25), uv.y)).rgb);
  vec3 cR1 = mapC64Palette(texture2D(u_tex, vec2(min(1.0, uv.x + texel.x * 1.25), uv.y)).rgb);
  vec3 cL2 = mapC64Palette(texture2D(u_tex, vec2(max(0.0, uv.x - texel.x * 2.60), uv.y)).rgb);
  vec3 cR2 = mapC64Palette(texture2D(u_tex, vec2(min(1.0, uv.x + texel.x * 2.60), uv.y)).rgb);
  vec3 glow = c0 * 0.44 + (cL1 + cR1) * 0.20 + (cL2 + cR2) * 0.08;
  // Smooth source edges before scanlines/mask, never blur the glass pattern.
  // Uniform branch costs no extra texture reads while AA is disabled.
  if (u_antialiasing > 0.5) {
    vec3 a = mapC64Palette(texture2D(u_tex, clamp(uv + vec2(u_aaStep.x, u_aaStep.y), 0.0, 1.0)).rgb);
    vec3 b = mapC64Palette(texture2D(u_tex, clamp(uv + vec2(-u_aaStep.x, u_aaStep.y), 0.0, 1.0)).rgb);
    vec3 c = mapC64Palette(texture2D(u_tex, clamp(uv + vec2(u_aaStep.x, -u_aaStep.y), 0.0, 1.0)).rgb);
    vec3 d = mapC64Palette(texture2D(u_tex, clamp(uv - u_aaStep, 0.0, 1.0)).rgb);
    vec3 lo = min(c0, min(min(a, b), min(c, d)));
    vec3 hi = max(c0, max(max(a, b), max(c, d)));
    float edge = smoothstep(0.04, 0.22, max(max(hi.r - lo.r, hi.g - lo.g), hi.b - lo.b));
    // Approximate linear-light averaging (gamma 2), avoiding dark fringes.
    vec3 smoothColor = sqrt(c0 * c0 * 0.4 + (a*a + b*b + c*c + d*d) * 0.15);
    c0 = mix(c0, smoothColor, edge);
  }
  vec3 color = mix(c0, max(c0, glow * 1.18), u_halationStrength * k);

  // Per-pixel luminance drives subtle electron-beam widening (bright pixels bloom wider)
  float luma = dot(color, vec3(0.299, 0.587, 0.114));

  // Scanline phase locked cleanly to native C64 pixel rows (u_originYPx + N * pitch)
  float fragY = uv.y * u_resolution.y - u_originYPx;
  // dist = -0.5 .. +0.5 relative to scanline center (0.0 = bright phosphor center, +-0.5 = dark gap)
  float dist = fract(fragY / pitch) - 0.5;

  // Authentic Gaussian-like CRT beam profile: bright core, deep dark gap between rows
  float beamWidth = mix(u_beamHardness, u_beamHardness * (1.0 - u_beamBloom), luma);
  float beam = exp(-pow(abs(dist) * 2.0, 2.0) * beamWidth);
  float minGap = 1.0 - u_scanlineDepth * k;
  float scanline = mix(minGap, 1.0, beam);
  color *= scanline;

  // Arcade-style slot mask: tall RGB phosphor slots, not a square pixel grid.
  // Adjacent RGB groups are shifted by half a slot vertically (brick bond),
  // as in MAME's slot-mask patterns. The mask belongs to the glass, not the
  // curved source image: keeping it in output coordinates avoids mask warping.
  float slotWidth = max(1.0, floor(pitch * 0.23 + 0.5));
  float slotHeight = slotWidth * 6.0;
  vec2 glassPx = screenUv * u_resolution;
  float group = floor(glassPx.x / (slotWidth * 3.0));
  float stagger = mod(group, 2.0) * slotHeight * 0.5;
  vec2 slot = vec2(fract(glassPx.x / slotWidth),
                   fract((glassPx.y + stagger) / slotHeight));
  // Narrow vertical separators + wider horizontal bridges. The lower/right
  // edges have a soft shadow, giving each rectangular opening a recessed lip.
  float openingX = smoothstep(0.06, 0.20, slot.x)
                 * (1.0 - smoothstep(0.82, 0.98, slot.x));
  float openingY = smoothstep(0.05, 0.12, slot.y)
                 * (1.0 - smoothstep(0.84, 0.97, slot.y));
  float aperture = openingX * openingY;
  float lip = 1.0 - 0.20 * smoothstep(0.62, 0.90, slot.y);
  float triad = mod(floor(glassPx.x / slotWidth), 3.0);
  float mDark = 1.0 - u_maskStrength * k;
  float mHi = 1.0 + (u_maskStrength * 0.45) * k;
  vec3 mask = (triad < 0.5)
    ? vec3(mHi, mDark, mDark)
    : ((triad < 1.5) ? vec3(mDark, mHi, mDark) : vec3(mDark, mDark, mHi));
  color *= mask * mix(1.0, 0.42 + 0.58 * aperture * lip, u_maskStrength * k);

  // Compensate luminance so C64 blue-violet & cyan phosphor pops vibrantly
  color *= (1.0 + u_brightnessGain * k);

  // Soft CRT corner vignette
  vec2 vigUv = uv * (1.0 - uv.yx);
  float vig = clamp(pow(vigUv.x * vigUv.y * 16.0, 0.24), 0.0, 1.0);
  color *= mix(1.0, vig, u_vignetteStrength * k);

  // Uniform branch: COLOR skips conversion; no extra texture reads/pass.
  if (u_colorMode > 0.5) {
    float luminance = dot(clamp(color, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    color = luminance * ((u_colorMode > 1.5) ? vec3(0.18, 1.0, 0.28) : vec3(1.0));
  }
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export class WozzleCrtOverlay {
  private host: HTMLElement;
  private sourceCanvas: HTMLCanvasElement;
  private params: Required<CrtShaderParams>;

  // WebGL path
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private buffer: WebGLBuffer | null = null;
  private uniforms: {
    resolution: WebGLUniformLocation | null;
    sourceResolution: WebGLUniformLocation | null;
    scanPitchPx: WebGLUniformLocation | null;
    originYPx: WebGLUniformLocation | null;
    intensity: WebGLUniformLocation | null;
    effectsEnabled: WebGLUniformLocation | null;
    colorMode: WebGLUniformLocation | null;
    targetPalette: WebGLUniformLocation | null;
    paletteEnabled: WebGLUniformLocation | null;
    antialiasing: WebGLUniformLocation | null;
    aaStep: WebGLUniformLocation | null;
    curvature: WebGLUniformLocation | null;
    scanlineDepth: WebGLUniformLocation | null;
    beamHardness: WebGLUniformLocation | null;
    beamBloom: WebGLUniformLocation | null;
    maskStrength: WebGLUniformLocation | null;
    halationStrength: WebGLUniformLocation | null;
    vignetteStrength: WebGLUniformLocation | null;
    brightnessGain: WebGLUniformLocation | null;
  } | null = null;

  // Zero-WebGL fallback overlay
  private cssFallbackEl: HTMLDivElement | null = null;
  private lastW = 0;
  private lastH = 0;
  private lastSourceW = 0;
  private lastSourceH = 0;
  private destroyed = false;

  constructor(
    host: HTMLElement,
    sourceCanvas: HTMLCanvasElement,
    initialParams: CrtShaderParams,
  ) {
    this.host = host;
    this.sourceCanvas = sourceCanvas;
    this.params = {
      enabled: initialParams.enabled,
      effectsEnabled: initialParams.effectsEnabled ?? initialParams.enabled,
      antialiasing: initialParams.antialiasing ?? false,
      colorMode: initialParams.colorMode ?? 'color',
      palette: initialParams.palette ?? 'current',
      rasterWidth: Math.max(0.5, Math.min(2.5, initialParams.rasterWidth)),
      intensity: Math.max(0, Math.min(1, initialParams.intensity)),
      c64PixelSize: Math.max(2, initialParams.c64PixelSize ?? 4.5),
      c64OriginY: initialParams.c64OriginY ?? 0,
    };

    const pos = window.getComputedStyle(host).position;
    if (pos === 'static') {
      host.style.position = 'relative';
    }

    if (!this.initWebGL()) {
      this.initCssFallback();
    }
    this.applyVisibility();
  }

  /** Move the persistent GL overlay to a newly mounted game/menu canvas. This
   * avoids recompiling/linking the CRT program on every screen transition. */
  public retarget(host: HTMLElement, sourceCanvas: HTMLCanvasElement): void {
    if (this.host === host && this.sourceCanvas === sourceCanvas) return;
    this.sourceCanvas.style.filter = '';
    this.host = host;
    this.sourceCanvas = sourceCanvas;
    if (window.getComputedStyle(host).position === 'static') host.style.position = 'relative';
    if (this.glCanvas && this.glCanvas.parentElement !== host) host.appendChild(this.glCanvas);
    if (this.cssFallbackEl && this.cssFallbackEl.parentElement !== host) host.appendChild(this.cssFallbackEl);
    this.lastW = 0;
    this.lastH = 0;
    this.lastSourceW = 0;
    this.lastSourceH = 0;
    this.applyVisibility();
  }

  private computeCssPitchPx(): number {
    return Math.max(2.0, this.params.c64PixelSize * this.params.rasterWidth);
  }

  private initWebGL(): boolean {
    const canvas = document.createElement('canvas');
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5;display:none;image-rendering:pixelated;';
    canvas.setAttribute('aria-hidden', 'true');

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });

    if (!gl) return false;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }

    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, this.params.antialiasing ? gl.LINEAR : gl.NEAREST);

    const texLoc = gl.getUniformLocation(program, 'u_tex');
    gl.uniform1i(texLoc, 0);

    this.uniforms = {
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      sourceResolution: gl.getUniformLocation(program, 'u_sourceResolution'),
      scanPitchPx: gl.getUniformLocation(program, 'u_scanPitchPx'),
      originYPx: gl.getUniformLocation(program, 'u_originYPx'),
      intensity: gl.getUniformLocation(program, 'u_intensity'),
      effectsEnabled: gl.getUniformLocation(program, 'u_effectsEnabled'),
      colorMode: gl.getUniformLocation(program, 'u_colorMode'),
      targetPalette: gl.getUniformLocation(program, 'u_targetPalette[0]'),
      paletteEnabled: gl.getUniformLocation(program, 'u_paletteEnabled'),
      antialiasing: gl.getUniformLocation(program, 'u_antialiasing'),
      aaStep: gl.getUniformLocation(program, 'u_aaStep'),
      curvature: gl.getUniformLocation(program, 'u_curvature'),
      scanlineDepth: gl.getUniformLocation(program, 'u_scanlineDepth'),
      beamHardness: gl.getUniformLocation(program, 'u_beamHardness'),
      beamBloom: gl.getUniformLocation(program, 'u_beamBloom'),
      maskStrength: gl.getUniformLocation(program, 'u_maskStrength'),
      halationStrength: gl.getUniformLocation(program, 'u_halationStrength'),
      vignetteStrength: gl.getUniformLocation(program, 'u_vignetteStrength'),
      brightnessGain: gl.getUniformLocation(program, 'u_brightnessGain'),
    };

    gl.uniform1f(this.uniforms.curvature, CRT_SHADER_TUNING.curvature);
    gl.uniform1f(this.uniforms.scanlineDepth, CRT_SHADER_TUNING.scanlineDepth);
    gl.uniform1f(this.uniforms.beamHardness, CRT_SHADER_TUNING.beamHardness);
    gl.uniform1f(this.uniforms.beamBloom, CRT_SHADER_TUNING.beamBloom);
    gl.uniform1f(this.uniforms.maskStrength, CRT_SHADER_TUNING.phosphorMaskStrength);
    gl.uniform1f(this.uniforms.halationStrength, CRT_SHADER_TUNING.halationStrength);
    gl.uniform1f(this.uniforms.vignetteStrength, CRT_SHADER_TUNING.vignetteStrength);
    gl.uniform1f(this.uniforms.brightnessGain, CRT_SHADER_TUNING.brightnessGain);

    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.teardownWebGL();
        this.initCssFallback();
        this.applyVisibility();
      },
      false,
    );

    this.glCanvas = canvas;
    this.gl = gl;
    this.program = program;
    this.texture = texture;
    this.buffer = buffer;
    this.host.appendChild(canvas);
    this.uploadPaletteUniforms();
    return true;
  }

  private uploadPaletteUniforms(): void {
    if (!this.gl || !this.program || !this.uniforms) return;
    this.gl.useProgram(this.program);
    this.gl.uniform3fv(this.uniforms.targetPalette, paletteUniformData(C64_CRT_PALETTES[this.params.palette]));
    this.gl.uniform1f(this.uniforms.paletteEnabled,
      this.params.palette !== 'current' && this.params.colorMode === 'color' ? 1 : 0);
  }

  private initCssFallback(): void {
    if (this.cssFallbackEl) return;
    const el = document.createElement('div');
    el.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:5;display:none;';
    el.setAttribute('aria-hidden', 'true');
    this.cssFallbackEl = el;
    this.host.appendChild(el);
    this.updateCssFallbackStyle();
  }

  private updateCssFallbackStyle(): void {
    if (!this.cssFallbackEl) return;
    const pitch = this.computeCssPitchPx();
    const darkAlpha = Math.min(0.82, this.params.intensity * 0.72).toFixed(3);
    const vigAlpha = Math.min(0.6, this.params.intensity * 0.42).toFixed(3);
    const litEnd = (pitch * 0.48).toFixed(2);
    const originMod = (((this.params.c64OriginY % pitch) + pitch) % pitch).toFixed(2);
    // Same staggered, elongated slot geometry in the non-WebGL fallback.
    const slotWidth = Math.max(1, Math.floor(pitch * 0.23 + 0.5));
    const slotSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="6" height="12" viewBox="0 0 6 12"><path d="M0 .5h3M0 12.5h3M3 6.5h3" stroke="black" stroke-opacity="${this.params.intensity * 0.38}" stroke-width="1"/><path d="M0 0v12M1 0v12M2 0v12M3 0v12M4 0v12M5 0v12" stroke="black" stroke-opacity="${this.params.intensity * 0.16}" stroke-width=".18"/><path d="M0 11.5h3M3 5.5h3" stroke="black" stroke-opacity="${this.params.intensity * 0.16}" stroke-width=".6"/></svg>`;
    this.cssFallbackEl.style.backgroundImage = [
      `url("data:image/svg+xml,${encodeURIComponent(slotSvg)}")`,
      `repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0) ${litEnd}px, rgba(0,0,0,${darkAlpha}) ${litEnd}px, rgba(0,0,0,${darkAlpha}) ${pitch.toFixed(2)}px)`,
      `radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(0,0,0,${vigAlpha}) 100%)`,
    ].join(', ');
    this.cssFallbackEl.style.backgroundSize = `${slotWidth * 6}px ${slotWidth * 12}px, auto, auto`;
    this.cssFallbackEl.style.backgroundPosition = `0 0, 0 ${originMod}px, 0 0`;
  }

  private applyVisibility(): void {
    const crtActive = this.params.effectsEnabled && (this.params.intensity > 0.005 || this.params.colorMode !== 'color');
    const paletteActive = this.params.palette !== 'current' && this.params.colorMode === 'color';
    const active = this.params.enabled && (crtActive || paletteActive);
    // Browser-composited fallback only; never read pixels on the CPU.
    this.sourceCanvas.style.filter = !this.gl && this.params.enabled
      ? (this.params.colorMode === 'bw' ? 'grayscale(1)' : this.params.colorMode === 'mono'
        ? 'grayscale(1) sepia(1) saturate(5) hue-rotate(75deg)' : '') : '';
    if (this.glCanvas) {
      this.glCanvas.style.display = active ? 'block' : 'none';
      this.glCanvas.style.imageRendering = this.params.antialiasing ? 'auto' : 'pixelated';
    }
    if (this.cssFallbackEl) {
      this.cssFallbackEl.style.display = active ? 'block' : 'none';
      if (active) this.updateCssFallbackStyle();
    }
  }

  public updateParams(next: Partial<CrtShaderParams>): void {
    const paletteChanged = next.palette !== undefined && next.palette !== this.params.palette;
    const colorModeChanged = next.colorMode !== undefined && next.colorMode !== this.params.colorMode;
    this.params = {
      enabled: next.enabled ?? this.params.enabled,
      effectsEnabled: next.effectsEnabled ?? this.params.effectsEnabled,
      antialiasing: next.antialiasing ?? this.params.antialiasing,
      colorMode: next.colorMode ?? this.params.colorMode,
      palette: next.palette ?? this.params.palette,
      rasterWidth: Math.max(0.5, Math.min(2.5, next.rasterWidth ?? this.params.rasterWidth)),
      intensity: Math.max(0, Math.min(1, next.intensity ?? this.params.intensity)),
      c64PixelSize: Math.max(2, next.c64PixelSize ?? this.params.c64PixelSize),
      c64OriginY: next.c64OriginY ?? this.params.c64OriginY,
    };
    if (paletteChanged || colorModeChanged) this.uploadPaletteUniforms();
    this.applyVisibility();
    if (this.gl && this.texture) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER,
        this.params.antialiasing ? this.gl.LINEAR : this.gl.NEAREST);
    }
    const crtActive = this.params.effectsEnabled && (this.params.intensity > 0.005 || this.params.colorMode !== 'color');
    const paletteActive = this.params.palette !== 'current' && this.params.colorMode === 'color';
    if (this.params.enabled && (crtActive || paletteActive)) this.render();
  }

  public render(): void {
    const crtActive = this.params.effectsEnabled && (this.params.intensity > 0.005 || this.params.colorMode !== 'color');
    const paletteActive = this.params.palette !== 'current' && this.params.colorMode === 'color';
    if (this.destroyed || !this.params.enabled || (!crtActive && !paletteActive)) return;
    if (!this.gl || !this.glCanvas || !this.uniforms || !this.texture) return;

    const srcW = this.sourceCanvas.width;
    const srcH = this.sourceCanvas.height;
    if (srcW <= 0 || srcH <= 0) return;

    // Resolve the physical mask at display resolution, including the 320x200
    // intro canvas; stretching a native-resolution mask makes giant grid cells.
    const displayScale = Math.min(2, window.devicePixelRatio || 1);
    const outW = Math.max(1, Math.round((this.sourceCanvas.clientWidth || srcW) * displayScale));
    const outH = Math.max(1, Math.round((this.sourceCanvas.clientHeight || srcH) * displayScale));
    if (outW !== this.lastW || outH !== this.lastH) {
      this.glCanvas.width = outW;
      this.glCanvas.height = outH;
      this.gl.viewport(0, 0, outW, outH);
      this.lastW = outW;
      this.lastH = outH;
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    // Allocate storage only when the game canvas changes size. Re-specifying
    // the full texture with texImage2D on every frame can stall the browser's
    // WebGL upload path while the source canvas is being animated.
    if (srcW !== this.lastSourceW || srcH !== this.lastSourceH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, srcW, srcH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.lastSourceW = srcW;
      this.lastSourceH = srcH;
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.sourceCanvas);

    // Convert CSS-pixel C64 scanline pitch & vertical origin to canvas backing-store pixels
    const dpr = outH / Math.max(1, this.sourceCanvas.clientHeight || srcH);
    const scanPitchPx = this.computeCssPitchPx() * dpr;
    const originYPx = this.params.c64OriginY * dpr;

    gl.uniform2f(this.uniforms.resolution, outW, outH);
    gl.uniform2f(this.uniforms.sourceResolution, srcW, srcH);
    gl.uniform1f(this.uniforms.scanPitchPx, scanPitchPx);
    gl.uniform1f(this.uniforms.originYPx, originYPx);
    // Radius in CSS pixels: visible edge coverage independent of DPR/source size.
    const aaRadius = Math.max(0.75, Math.min(1.5, this.params.c64PixelSize * 0.35));
    gl.uniform2f(this.uniforms.aaStep, aaRadius * dpr / outW, aaRadius * dpr / outH);
    gl.uniform1f(this.uniforms.antialiasing, this.params.effectsEnabled && this.params.antialiasing ? 1 : 0);
    gl.uniform1f(this.uniforms.intensity, this.params.intensity);
    gl.uniform1f(this.uniforms.effectsEnabled, this.params.effectsEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms.colorMode, !this.params.effectsEnabled ? 0 : this.params.colorMode === 'bw' ? 1 : this.params.colorMode === 'mono' ? 2 : 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private teardownWebGL(): void {
    if (this.gl) {
      if (this.texture) this.gl.deleteTexture(this.texture);
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.glCanvas?.remove();
    this.glCanvas = null;
    this.gl = null;
    this.program = null;
    this.texture = null;
    this.buffer = null;
    this.uniforms = null;
    this.lastSourceW = 0;
    this.lastSourceH = 0;
  }

  public destroy(): void {
    this.destroyed = true;
    this.sourceCanvas.style.filter = '';
    this.teardownWebGL();
    this.cssFallbackEl?.remove();
    this.cssFallbackEl = null;
  }
}

type CachedCrtInstance = {
  effect: WozzleCrtOverlay
  canvas: HTMLCanvasElement
  host: HTMLElement
  enabled: boolean
  effectsEnabled: boolean
  antialiasing: boolean
  colorMode: 'color' | 'bw' | 'mono'
  palette: C64CrtPalette
  rasterWidth: number
  intensity: number
  c64PixelSize: number
  c64OriginY: number
  sourceClientWidth: number
  sourceClientHeight: number
  viewportWidth: number
  viewportHeight: number
}
// Menu and gameplay replace their source canvas when the screen changes. Keep
// one shader program/context and move its output canvas to the active host.
let crtEffect: WozzleCrtOverlay | null = null
let crtTarget: HTMLCanvasElement | null = null
let crtInstance: CachedCrtInstance | null = null

/** Apply CRT/palette processing while retaining one WebGL program across
 *  menu/game canvas swaps. Inactive HD passes do not allocate WebGL at all. */
export function renderC64Crt(canvas: HTMLCanvasElement, params: CrtShaderParams): void {
  const host = canvas.parentElement
  if (!host) return
  const sourceClientWidth = canvas.clientWidth
  const sourceClientHeight = canvas.clientHeight
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const effectsEnabled = params.effectsEnabled ?? params.enabled
  const antialiasing = params.antialiasing ?? false
  const colorMode = params.colorMode ?? 'color'
  const palette = params.palette ?? 'current'
  const wantsPass = params.enabled && (
    (effectsEnabled && (params.intensity > 0.005 || colorMode !== 'color')) ||
    (palette !== 'current' && colorMode === 'color')
  )
  // ROBOT HD passes current colors with effects disabled. Do not compile a
  // hidden WebGL shader for a pass that has no visible effect.
  if (!crtEffect && !wantsPass) return

  const targetChanged = crtTarget !== canvas || crtInstance?.host !== host
  const measureLayout = targetChanged || !crtInstance ||
    (params.c64PixelSize === undefined && sourceClientHeight !== crtInstance.sourceClientHeight) ||
    (params.c64OriginY === undefined && (
      sourceClientWidth !== crtInstance.sourceClientWidth ||
      sourceClientHeight !== crtInstance.sourceClientHeight ||
      viewportWidth !== crtInstance.viewportWidth ||
      viewportHeight !== crtInstance.viewportHeight
    ))
  let measuredTop = crtInstance?.c64OriginY ?? 0
  let measuredPixelSize = crtInstance?.c64PixelSize ?? 0
  if (measureLayout) {
    const bounds = canvas.getBoundingClientRect()
    measuredTop = bounds.top
    measuredPixelSize = Math.max(2, (bounds.height || sourceClientHeight || canvas.height) / 200)
  }
  const c64PixelSize = params.c64PixelSize ?? measuredPixelSize
  const c64OriginY = params.c64OriginY ?? measuredTop
  const resolved = {
    ...params,
    effectsEnabled,
    antialiasing,
    colorMode,
    palette,
    c64PixelSize,
    c64OriginY,
  }

  if (!crtEffect) {
    const shaderStartedAt = perfStart()
    crtEffect = new WozzleCrtOverlay(host, canvas, resolved)
    perfEnd('crt.initialize', shaderStartedAt, `canvas=${canvas.className}, palette=${palette}`)
  } else if (targetChanged) {
    crtEffect.retarget(host, canvas)
  }
  crtTarget = canvas

  const changed = targetChanged || !crtInstance ||
    crtInstance.enabled !== params.enabled ||
    crtInstance.effectsEnabled !== effectsEnabled ||
    crtInstance.antialiasing !== antialiasing ||
    crtInstance.colorMode !== colorMode ||
    crtInstance.palette !== palette ||
    crtInstance.rasterWidth !== params.rasterWidth ||
    crtInstance.intensity !== params.intensity ||
    crtInstance.c64PixelSize !== c64PixelSize ||
    crtInstance.c64OriginY !== c64OriginY
  if (changed && crtInstance) crtEffect.updateParams(resolved)
  crtInstance = {
    effect: crtEffect,
    canvas,
    host,
    enabled: params.enabled,
    effectsEnabled,
    antialiasing,
    colorMode,
    palette,
    rasterWidth: params.rasterWidth,
    intensity: params.intensity,
    c64PixelSize,
    c64OriginY,
    sourceClientWidth,
    sourceClientHeight,
    viewportWidth,
    viewportHeight,
  }
  crtEffect.render()
}
