// Draws the final overlay on the OffscreenCanvas that finalOverlay.ts hands over: a capture of the
// old page, cut into tiles with a border inset into each, which turn edge-on to reveal the new page
// beneath. The worker runs its own requestAnimationFrame loop, so the animation's frames don't wait
// on the page's main thread while the new route mounts.
//
// Each frame is one instanced draw call with no vertex buffers: a tile's corners come from
// gl_VertexID and the tile itself from gl_InstanceID, and the vertex shader works out its timing,
// easing, rotation and perspective. The worker's part of a frame stays a fraction of a millisecond
// from 300 tiles to 25,000 (a page zoomed out to 25%). This is raw WebGL2: one program, one
// texture and one draw call, which a wrapper such as twgl.js or OGL would add a dependency to
// without removing any of.
//
// At rest the tiles, borders included, land on exactly the pixels the sleight overlay drew
// (tileGrid.ts), so the final overlay can replace it in one frame unnoticed. The motion is the DOM
// version's (src/components/ui/vtwrapper/vtwrapper.tsx as of fb2c345) without its outline phase:
// the tile at diagonal index k = column + row turns 90° about the (-1, 1, 0) axis under
// perspective(1000px) over FLIP_MS from STAGGER_MS × k, easing out. Unlike the DOM version's, each
// tile then starts up to JITTER_MS sooner or later, by a fixed amount from its position (all three
// in tileGrid.ts). Tiles are drawn column by column, so a later tile covers an earlier one where a
// turning tile overlaps its neighbour, as in the DOM version.

import {
  BORDER_ALPHA,
  BORDER_GREY,
  FLIP_MS,
  JITTER_MS,
  STAGGER_MS,
  borderPixels,
  devicePixels,
  gridFor,
  type Viewport,
} from "./tileGrid";
import type { FromWorker, ToWorker } from "./finalOverlay";

/** The distance of perspective(), in CSS pixels, from each tile's centre. */
const PERSPECTIVE = 1000;
/** CSS's `ease-out`, cubic-bezier(0, 0, 0.58, 1), as CSS Easing Functions Level 1 defines it. */
const EASE_OUT = [0, 0, 0.58, 1] as const;

/** How long a reveal lasts on a grid of this size, at most: until the last diagonal's latest tile has turned. */
function duration(columns: number, rows: number): number {
  return STAGGER_MS * (columns + rows - 2) + JITTER_MS + FLIP_MS;
}

const glsl = (n: number) => n.toFixed(6);

const VERTEX_SHADER = `#version 300 es
precision highp float;

uniform ivec2 u_size;        // the canvas, in device pixels
uniform ivec2 u_grid;        // columns, rows
uniform float u_time;        // ms since the reveal began; negative before it
uniform float u_perspective; // device pixels

out vec2 v_local;            // device pixels from the tile's centre, before rotation
out vec2 v_uv;
flat out vec2 v_halfTile;

// tileGrid.ts's edge(), in the same integer arithmetic
int edge(int i, int count, int length) {
  return (2 * i * length + count) / (2 * count);
}

// Solves a CSS cubic-bezier() timing function by bisection on its x polynomial.
float ease(float x) {
  const vec4 p = vec4(${EASE_OUT.map(glsl).join(", ")});
  float lo = 0.0, hi = 1.0, t = x;
  for (int n = 0; n < 16; n++) {
    t = 0.5 * (lo + hi);
    float u = 1.0 - t;
    float bx = 3.0 * u * u * t * p.x + 3.0 * u * t * t * p.z + t * t * t;
    if (bx < x) lo = t; else hi = t;
  }
  float u = 1.0 - t;
  return 3.0 * u * u * t * p.y + 3.0 * u * t * t * p.w + t * t * t;
}

// lowbias32, a 32-bit integer hash from Chris Wellons' hash-prospector (its README at ddb158c,
// public domain under the Unlicense). Integer arithmetic is exact on every GPU, so every device
// gets the same delays, where the usual fract(sin(...)) varies with the GPU's sin().
uint hash(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}

// rotate3d() as CSS Transforms 2 defines it, by Rodrigues' formula.
vec3 rotate(vec3 v, vec3 axis, float angle) {
  float c = cos(angle);
  return v * c + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - c);
}

void main() {
  int column = gl_InstanceID / u_grid.y;
  int row = gl_InstanceID - column * u_grid.y;
  vec2 lo = vec2(edge(column, u_grid.x, u_size.x), edge(row, u_grid.y, u_size.y));
  vec2 hi = vec2(edge(column + 1, u_grid.x, u_size.x), edge(row + 1, u_grid.y, u_size.y));
  vec2 centre = (lo + hi) * 0.5;
  vec2 halfTile = (hi - lo) * 0.5;

  // The tile's share of the jitter, in [-1, 1]: the hash's top 16 bits, which a float holds exactly.
  float jitter = float(hash(uint(column) | (uint(row) << 16)) >> 16) / 65535.0 * 2.0 - 1.0;
  // Never before the reveal begins, so no tile has turned part of the way on its first frame
  float start = max(0.0, ${glsl(STAGGER_MS)} * float(column + row) + ${glsl(JITTER_MS)} * jitter);
  float flip = ease(clamp((u_time - start) / ${glsl(FLIP_MS)}, 0.0, 1.0));

  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 local = (corner * 2.0 - 1.0) * halfTile;
  vec3 turned = rotate(vec3(local, 0.0), normalize(vec3(-1.0, 1.0, 0.0)), radians(90.0) * flip);
  float w = 1.0 - turned.z / u_perspective;
  vec2 size = vec2(u_size);
  vec2 screen = centre + turned.xy / w;
  vec2 ndc = vec2(screen.x / size.x * 2.0 - 1.0, 1.0 - screen.y / size.y * 2.0);
  // Multiplying through by w keeps the texture perspective-correct across the turned tile.
  gl_Position = vec4(ndc * w, 0.0, w);

  v_local = local;
  v_uv = (centre + local) / size;
  v_halfTile = halfTile;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_page;
uniform float u_border; // device pixels

in vec2 v_local;
in vec2 v_uv;
flat in vec2 v_halfTile;

out vec4 colour; // premultiplied; the capture is opaque

void main() {
  vec4 page = texture(u_page, v_uv);
  vec2 inside = v_halfTile - abs(v_local);
  colour = min(inside.x, inside.y) < u_border
    ? vec4(mix(page.rgb, vec3(${glsl(BORDER_GREY / 0xff)}), ${glsl(BORDER_ALPHA)}), 1.0)
    : page;
}
`;

interface WorkerScope {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage(message: FromWorker): void;
  requestAnimationFrame(callback: FrameRequestCallback): number;
}

const scope = self as unknown as WorkerScope;

interface Renderer {
  canvas: OffscreenCanvas;
  gl: WebGL2RenderingContext;
  uniforms: Record<"size" | "grid" | "time" | "perspective" | "border", WebGLUniformLocation>;
}

/** The capture once prepared, and the reveal once it plays. */
interface Showing {
  texture: WebGLTexture;
  viewport: Viewport;
  columns: number;
  rows: number;
  /** The request a finished reveal answers, once it plays. */
  play: { id: number; start: number | null } | null;
}

let renderer: Renderer | null = null;
let showing: Showing | null = null;
let frameRequested = false;

function fail(message: string): void {
  scope.postMessage({ type: "failed", message });
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  return shader;
}

function init(canvas: OffscreenCanvas): Renderer {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false });
  if (!gl) throw new Error("no WebGL2 context");
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    renderer = null;
    fail("WebGL context lost");
  });

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(program)}`);
  gl.useProgram(program);
  // The tiles take no attributes, but a draw call needs a vertex array bound.
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  // The capture is already in the page's colour space; converting it would only slow the upload.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const uniform = (name: string) => gl.getUniformLocation(program, name)!;
  const uniforms = {
    size: uniform("u_size"),
    grid: uniform("u_grid"),
    time: uniform("u_time"),
    perspective: uniform("u_perspective"),
    border: uniform("u_border"),
  };

  // Drivers can put off compiling a program until its first draw, which would otherwise be the
  // click's. The canvas is hidden until a capture is shown, so this draw is never seen.
  gl.uniform2i(uniforms.size, 1, 1);
  gl.uniform2i(uniforms.grid, 1, 1);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  return { canvas, gl, uniforms };
}

function draw(time: number): void {
  if (!renderer || !showing) return;
  const { canvas, gl, uniforms } = renderer;
  const { viewport, columns, rows } = showing;
  const size = devicePixels(viewport);
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width;
    canvas.height = size.height;
  }
  gl.viewport(0, 0, size.width, size.height);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2i(uniforms.size, size.width, size.height);
  gl.uniform2i(uniforms.grid, columns, rows);
  gl.uniform1f(uniforms.time, time);
  gl.uniform1f(uniforms.perspective, PERSPECTIVE * viewport.dpr);
  gl.uniform1f(uniforms.border, borderPixels(viewport.dpr));
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, columns * rows);
}

/** Clears the canvas and forgets the capture, answering a reveal that was still playing. */
function clear(): void {
  if (renderer) {
    const { gl } = renderer;
    if (showing) gl.deleteTexture(showing.texture);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  if (showing?.play) scope.postMessage({ type: "done", id: showing.play.id });
  showing = null;
}

function requestFrame(): void {
  if (frameRequested) return;
  frameRequested = true;
  scope.requestAnimationFrame(frame);
}

function frame(now: DOMHighResTimeStamp): void {
  frameRequested = false;
  if (!showing) return;
  const { play } = showing;
  if (!play) {
    draw(-1);
    return;
  }
  play.start ??= now;
  const time = now - play.start;
  draw(time);
  if (time >= duration(showing.columns, showing.rows)) {
    clear();
  } else {
    requestFrame();
  }
}

scope.onmessage = ({ data: message }) => {
  try {
    switch (message.type) {
      case "init": {
        renderer = init(message.canvas);
        scope.postMessage({ type: "ready", maxTextureSize: renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE) });
        break;
      }
      case "prepare": {
        if (!renderer) throw new Error("no renderer");
        clear();
        const { gl } = renderer;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, message.page);
        message.page.close();
        const { columns, rows } = gridFor(message.viewport);
        showing = { texture, viewport: message.viewport, columns, rows, play: null };
        // Answered from the frame that draws the capture, once it's on its way to the screen.
        scope.requestAnimationFrame((now) => {
          frame(now);
          scope.postMessage({ type: "done", id: message.id });
        });
        break;
      }
      case "play": {
        if (!showing) throw new Error("nothing to play");
        showing.play = { id: message.id, start: null };
        requestFrame();
        break;
      }
      case "hide": {
        clear();
        break;
      }
    }
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
};
