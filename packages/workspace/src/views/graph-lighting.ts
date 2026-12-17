import type { GraphNode } from '@yapshelf/core/graph';
import type { initialOrbit, projectScene } from './graph-camera';

// Draw one tight quad per node. The fragment shader intersects the viewing ray
// with the solid and shades its surface with soft, diffuse light.
const vertex = `#version 300 es
layout(location=0) in vec4 placement;
layout(location=1) in vec4 material;
uniform vec2 viewport;
out vec2 uv;
flat out vec4 finish;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 pixel = placement.xy + uv * placement.z * 1.45;
  gl_Position = vec4(pixel / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  finish = material;
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec4 finish;
uniform vec2 angles;
out vec4 result;
mat2 turn(float t) {
  return mat2(cos(t), sin(t), -sin(t), cos(t));
}
float surface(vec3 p) {
  p.yz = turn(angles.y - .32) * p.yz;
  p.xz = turn(angles.x - .22) * p.xz;
  if (finish.x == 1.) {
    vec3 d = abs(p) - vec3(.66);
    return length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.) - .135;
  }
  return (dot(abs(p), vec3(1.)) - 1.26) * .57735 - .035;
}
void main() {
  vec2 xy = uv * 1.45;
  vec3 n;
  if (finish.x == 0.) {
    float z2 = 1. - dot(xy, xy);
    if (z2 <= 0.) discard;
    n = vec3(xy, sqrt(z2));
  } else {
    vec3 point = vec3(xy, 1.5);
    for (int i=0; i<32; i++) {
      float stepSize = surface(point);
      if (stepSize < .002) break;
      point.z -= stepSize;
      if (point.z < -1.5) discard;
    }
    if (surface(point) > .005) discard;
    vec2 e = vec2(.004, 0.);
    n = normalize(vec3(surface(point + e.xyy) - surface(point - e.xyy),
                       surface(point + e.yxy) - surface(point - e.yxy),
                       surface(point + e.yyx) - surface(point - e.yyx)));
  }
  vec3 light = normalize(vec3(-.5, -.8, .75));
  float diffuse = max(0., dot(n, light));
  vec3 tint = .59 + .30 * cos(6.283185 * (finish.y + vec3(0., .667, .333)));
  vec3 color = tint * (.56 + .48 * diffuse) + vec3(.06, .065, .08) * diffuse;
  result = vec4(color * finish.z, finish.w);
}`;

type Projected = ReturnType<typeof projectScene>;
interface Frame {
  points: Projected;
  nodes: Map<string, GraphNode>;
  dimmed: (node: GraphNode) => boolean;
  radius: (node: GraphNode) => number;
  hue: (node: GraphNode) => number;
  view: { x: number; y: number; k: number };
  orbit: typeof initialOrbit;
  width: number;
  height: number;
  dpr: number;
}

export function createLighting() {
  if (typeof WebGL2RenderingContext === 'undefined') return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false });
  if (!gl) return;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) return;
  const dispose = () => {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { dispose(); return; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const index of [0, 1]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
    gl.vertexAttribDivisor(index, 1);
  }
  const viewport = gl.getUniformLocation(program, 'viewport');
  const angles = gl.getUniformLocation(program, 'angles');
  let data = new Float32Array(0);
  function render(frame: Frame) {
    if (!gl || gl.isContextLost()) return;
    const { points, view, width, height, orbit } = frame;
    if (canvas.width !== Math.round(width * frame.dpr)) canvas.width = Math.round(width * frame.dpr);
    if (canvas.height !== Math.round(height * frame.dpr)) canvas.height = Math.round(height * frame.dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(viewport, width, height);
    gl.uniform2f(angles, orbit.yaw, orbit.pitch);
    if (data.length !== points.length * 8) data = new Float32Array(points.length * 8);
    points.forEach((p, index) => {
      const node = frame.nodes.get(p.id)!;
      const kind = node.kind === 'conversation' ? 0 : node.kind === 'project' ? 1 : 2;
      data.set([view.x + p.x * view.k, view.y + p.y * view.k, frame.radius(node) * view.k * p.scale, 0,
        kind, frame.hue(node) / 360, Math.min(1.15, p.scale), frame.dimmed(node) ? .22 : 1], index * 8);
    });
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, points.length);
    return canvas;
  }
  return { render, dispose };
}
