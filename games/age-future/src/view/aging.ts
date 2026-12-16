// Changes the photo to another age, on the graphics chip so the slider is smooth. Nothing leaves the device.
import { Change } from '../sim/age';
import { Dots, faceFrame, FaceFrame, invert, PHOTO_H, PHOTO_W } from '../sim/face';
import { Look, readLook } from './hair';
import { MAP, wrinkleMap } from './wrinkles';

const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const FRAG = `
precision highp float;
uniform sampler2D photo, hairMask, lines, clean;
uniform vec2 size;
uniform mat3 toFace, toPhoto;
uniform vec3 skin, hair;
uniform float baby, sag, first, deep, spots, grey, soften, darken, shave, beard;

// Make the bit around c bigger (k > 0) or smaller (k < 0).
vec2 grow(vec2 q, vec2 c, float r, float k) {
  vec2 v = q - c;
  return c + v * (1. - k * exp(-dot(v, v) / (r * r)));
}
vec2 uv(vec2 face) { return (toPhoto * vec3(face, 1.)).xy / size; }
vec3 lookup(vec2 face) { return texture2D(photo, uv(face)).rgb; }
float light(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Skin (0) or hair (1)? The same sum as hairness() in hair.ts, for every pixel.
float hairness(vec3 c) {
  vec3 axis = hair - skin, v = c - skin;
  float len2 = max(dot(axis, axis), .001), t = dot(v, axis) / len2;
  float reach = min(.24, .05 + .8 * sqrt(len2));
  return smoothstep(.38, .75, t) * (1. - smoothstep(reach, reach * 1.4, length(v - axis * t)));
}
// Where this bit of the new face comes from in the old one.
vec2 warp(vec2 p) {
  vec2 q = p;
  float sx = p.x < 0. ? -1. : 1.;
  float mid = exp(-pow(abs(p.x) / 1.6, 4.));
  // chin: longer for grown-ups, shorter for little kids
  q.y += baby * .12 * smoothstep(.5, 1.6, p.y) * (1. - smoothstep(1.9, 3.3, p.y)) * mid;
  // without its beard the jaw is slimmer
  q.x *= 1. + .06 * shave * beard * smoothstep(.5, 1.7, p.y) * (1. - smoothstep(1.9, 2.7, p.y)) * (1. - smoothstep(1., 2.4, abs(p.x)));
  // jowls and eyelids droop
  vec2 j = p - vec2(sx * .72, 1.25);
  q.y -= .09 * sag * exp(-dot(j, j) / .2);
  vec2 l = p - vec2(sx * .62, -.16);
  q.y -= .06 * sag * exp(-dot(l, l) / .045);
  // thinner lips
  vec2 m = (p - vec2(0., 1.1)) / vec2(.55, .25);
  q.y += (p.y - 1.1) * .28 * sag * exp(-dot(m, m));
  q = grow(q, vec2(sx * .5, 0.), .4, .09 * baby - .1 * sag);
  q = grow(q, vec2(0., .55), .36, .16 * sag - .1 * baby);
  q = grow(q, vec2(sx * .68, .85), .5, .06 * baby);
  return q;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 q = warp((toFace * vec3(px, 1.)).xy);
  vec3 c = lookup(q);

  float face = 1. - smoothstep(.78, 1.04, length(vec2(q.x / 1.12, (q.y - .35) / 1.5)));
  float neck = smoothstep(1.7, 1.9, q.y) * (1. - smoothstep(2.4, 2.6, q.y)) * (1. - smoothstep(.5, .8, abs(q.x)));
  vec4 where = texture2D(hairMask, uv(q));
  float matte = hairness(c);
  float hairy = smoothstep(.02, .2, where.r) * matte;
  // Skin or not? Coloured light (a screen, a sunset) changes its colour a lot, so on the face be relaxed.
  vec3 cn = c / (light(c) + .08), sn = skin / (light(skin) + .08);
  float shine = light(c) / max(light(skin), .02), tint = distance(cn, sn);
  float faceSkin = face * (1. - matte * .9) * (1. - smoothstep(.8, 1.4, tint)) * smoothstep(.15, .4, shine);
  float neckSkin = neck * (1. - matte) * (1. - smoothstep(.3, .6, tint)) * smoothstep(.2, .5, shine);
  float onSkin = max(faceSkin, neckSkin);
  vec2 ev = (vec2(abs(q.x), q.y) - vec2(.5, 0.)) / vec2(.3, .16), mv = (q - vec2(0., 1.12)) / vec2(.48, .15);
  float safe = (1. - exp(-pow(dot(ev, ev), 2.))) * (1. - exp(-pow(dot(mv, mv), 2.))); // not on the eyes and lips

  // Shave: put smooth skin where the beard is, with a little grain so it isn't plastic.
  float bare = shave * where.g;
  if (bare > .001) {
    vec3 smoothSkin = texture2D(clean, uv(q)).rgb * (1. + (noise(q * 60. + 50.) - .5) * .05);
    c = mix(c, smoothSkin, bare);
    hairy *= 1. - bare;
  }

  // Smooth old wrinkles away: average nearby pixels that are nearly the same colour, mostly the brighter
  // ones, because wrinkles are dark lines.
  if (soften > .01 && bare < .5) {
    vec3 sum = c * .5; float n = .5;
    for (int i = 0; i < 28; i++) {
      float a = float(i) * 2.4, r = .025 * sqrt(float(i) + 1.);
      vec3 o = lookup(q + vec2(cos(a), sin(a)) * r);
      float d = distance(o, c) / .24, w = exp(-d * d) * (.35 + smoothstep(-.04, .06, light(o) - light(c)));
      sum += o * w; n += w;
    }
    c = mix(c, sum / n, min(1., soften * 2.4) * faceSkin * safe * .92);
  }

  // Wrinkles: a dark crease with a light edge just below it.
  vec2 w = (q - vec2(${MAP.x.toFixed(2)}, ${MAP.y.toFixed(2)})) / vec2(${MAP.w.toFixed(2)}, ${MAP.h.toFixed(2)});
  vec3 a = texture2D(lines, w).rgb, b = texture2D(lines, w - vec2(0., .0065)).rgb;
  vec2 amount = vec2(first, deep);
  float crease = min(1., dot(a.rg, amount)), edge = min(1., dot(b.rg, amount)) * (1. - crease);
  c *= 1. - vec3(.36, .46, .5) * crease * onSkin;
  c += (1. - c) * .16 * edge * onSkin;
  float blotch = noise(q * 9. + 40.) * .6 + noise(q * 23. + 90.) * .4;
  c *= 1. - vec3(.26, .38, .46) * a.b * spots * onSkin;
  c *= 1. + (blotch - .5) * .07 * deep * onSkin;
  c = mix(c, mix(vec3(light(c)), c, .8) * 1.02, deep * onSkin);

  // Rosy cheeks for little kids.
  vec2 ch = vec2(abs(q.x) - .68, q.y - .62);
  c *= 1. - vec3(0., .1, .07) * max(baby, 0.) * exp(-dot(ch, ch) / .07) * faceSkin;

  // Hair, beard and eyebrows. Eyebrows are judged against the forehead just above them, whatever the light.
  vec2 br = (vec2(abs(q.x), q.y) - vec2(.53, -.34)) / vec2(.46, .2);
  float bd = dot(br, br);
  float above = (light(lookup(vec2(q.x, -.58))) + light(lookup(vec2(q.x * .9, -.64)))) * .5;
  float brow = exp(-bd * bd * bd) * (1. - smoothstep(.5, .82, light(c) / max(above, .05)));
  float h = max(hairy, brow * .6);
  if (grey > .001 && h > .001) {
    // Light strands go grey first, and the sides and beard go before the top.
    vec4 around = vec4(c, 1.) * .01;
    for (int i = 0; i < 8; i++) {
      vec3 o = lookup(q + vec2(cos(float(i) * .785), sin(float(i) * .785)) * .045);
      around += vec4(o, 1.) * hairness(o); // only compare hair with hair, not with the wall
    }
    float strand = light(c) - light(around.rgb / around.a);
    float early = .22 * smoothstep(.6, 1.1, abs(q.x)) + .15 * smoothstep(.9, 1.5, q.y);
    float g = smoothstep(.12, .85, grey * 1.25 + early * step(.02, grey) + strand * 2.5 - noise(q * 4. + 30.) * .25) * smoothstep(0., .15, grey);
    // As bright as the light on the face allows, and still showing every strand.
    float silver = light(skin) * mix(.7, 1.05, grey);
    float l = clamp(silver + (light(c) - light(hair)) * .7 + strand * 1.2, .06, .96);
    c = mix(c, vec3(1., .985, .97) * l, g * h);
  }
  c = mix(c, c * vec3(.62, .5, .4), darken * h * .8);

  gl_FragColor = vec4(c, 1.);
}`;

const mat3 = (m: FaceFrame) => new Float32Array([m.a, m.b, 0, m.c, m.d, 0, m.e, m.f, 1]);

export class Aging {
  private gl: WebGLRenderingContext | null;
  private prog: WebGLProgram | null = null;
  private source: { photo: HTMLCanvasElement; frame: FaceFrame; look: Look } | null = null;
  private last: Change | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    // iOS can drop the graphics while the app is in the background: set it all up again when it's back.
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      this.setup();
      this.upload();
      if (this.last) this.draw(this.last);
    });
    this.setup();
  }

  get works() { return !!this.prog; }

  private setup() {
    const gl = this.gl;
    if (!gl) return;
    const prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(prog);
    this.prog = gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
    if (!this.prog) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['photo', 'hairMask', 'lines', 'clean'].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    });
    this.image(2, wrinkleMap());
    gl.uniform2f(gl.getUniformLocation(prog, 'size'), PHOTO_W, PHOTO_H);
    gl.viewport(0, 0, PHOTO_W, PHOTO_H);
  }

  private image(unit: number, src: TexImageSource) {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  /** Use this photo, with the dots saying where the face is. */
  setPhoto(photo: HTMLCanvasElement, dots: Dots) {
    const frame = faceFrame(dots);
    this.source = { photo, frame, look: readLook(photo, frame) };
    this.upload();
  }

  private upload() {
    const { gl, prog, source } = this;
    if (!gl || !prog || !source) return;
    this.image(0, source.photo);
    this.image(1, source.look.mask);
    this.image(3, source.look.clean);
    const at = (name: string) => gl.getUniformLocation(prog, name);
    gl.uniformMatrix3fv(at('toPhoto'), false, mat3(source.frame));
    gl.uniformMatrix3fv(at('toFace'), false, mat3(invert(source.frame)));
    gl.uniform3fv(at('skin'), source.look.skin);
    gl.uniform3fv(at('hair'), source.look.hair);
    gl.uniform1f(at('beard'), source.look.bearded ? 1 : 0);
  }

  draw(c: Change) {
    this.last = c;
    const { gl, prog } = this;
    if (!gl || !prog) return;
    const set = (name: string, v: number) => gl.uniform1f(gl.getUniformLocation(prog, name), v);
    set('baby', c.baby); set('sag', c.sag); set('first', c.lines); set('deep', c.deep);
    set('spots', c.spots); set('grey', c.grey); set('soften', c.soften); set('darken', c.darken); set('shave', c.shave);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
