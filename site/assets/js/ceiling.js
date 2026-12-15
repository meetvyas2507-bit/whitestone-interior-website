// The ceiling: one fragment shader that draws Whitestone's coffered ceiling as a reflected
// ceiling plan, lights it, and lays the drawing over the photograph of the built ceiling.
//
// Geometry was measured from the project photo (assets/img/coffered-ceiling.*): the outer cove,
// the lit tray, 3 x 5 coffers and 6 downlights, back-projected to a flat plan with a homography.
// Plan units: x 0..1 across the ceiling, y 0..A along it (A = 1.586, coffers come out square).
// Tonemapping is AgX (Blender, via Filament and three.js). Dither after Godot's tonemap.glsl.

export const A = 1.586;
export const COF_X = [0.2655, 0.5, 0.7345];
export const COF_Y = [0.2895, 0.5266, 0.7637, 1.0008, 1.2379];
export const COF_H = 0.1;
export const LIGHTS = [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]].map(([c, r]) => [COF_X[c], COF_Y[r]]);
export const TRAY = { c: [0.5, 0.7652], h: [0.388, 0.6383], r: 0.07 };
// Outer cove line on the photo (736 x 1104 px), clockwise from top-left
export const PHOTO_SIZE = [736, 1104];
export const PHOTO_QUAD = [[26, 65], [710, 65], [566, 860], [163, 860]];

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform mat3 uHinv;
uniform float uDraw;
uniform float uLine;
uniform vec3 uLineCol;
uniform float uCove;
uniform float uTray;
uniform float uLights[6];
uniform vec3 uTemp;
uniform float uExposure;
uniform vec3 uBg;
uniform float uPhoto;
uniform vec4 uPhotoRect;
uniform sampler2D uTex;
uniform float uFill;
out vec4 outColor;

const float A = ${A.toFixed(4)};
const float PI = 3.14159265;
const vec2 OC = vec2(0.5, A * 0.5);
const vec2 OH = vec2(0.5, A * 0.5);
const vec2 TC = vec2(${TRAY.c[0]}, ${TRAY.c[1]});
const vec2 TH = vec2(${TRAY.h[0]}, ${TRAY.h[1]});
const float TR = ${TRAY.r};
const float CH = ${COF_H};
const float CR = 0.028;
const float CX[3] = float[3](${COF_X.join(',')});
const float CY[5] = float[5](${COF_Y.join(',')});
const vec2 LP[6] = vec2[6](${LIGHTS.map(([x, y]) => `vec2(${x},${y})`).join(',')});

float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

// position 0..1 along a box outline, clockwise from the top-left corner (y points down)
float perim(vec2 q, vec2 h){ float a = atan(q.y / h.y, q.x / h.x); return fract((a + 0.75 * PI) / (2.0 * PI)); }

// pen reveal of an outline: shows the part of the outline already drawn at progress pr
float reveal(float t, float pr){ if (pr >= 1.0) return 1.0; if (pr <= 0.0) return 0.0; return 1.0 - smoothstep(pr - 0.004, pr + 0.004, t); }

float hair(float d, float w){ float fw = max(fwidth(d), 1e-6); return 1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, abs(d) / fw); }

// --- AgX (three.js tonemapping_pars_fragment, from Filament / Blender) ---
const mat3 SRGB_TO_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
const mat3 R2020_TO_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
vec3 agxContrast(vec3 x){ vec3 x2 = x * x; vec3 x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c){
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  const float minEv = -12.47393; const float maxEv = 4.026069;
  c = SRGB_TO_2020 * c; c = inset * c;
  c = clamp((log2(max(c, 1e-10)) - minEv) / (maxEv - minEv), 0.0, 1.0);
  c = agxContrast(c); c = outset * c;
  c = pow(max(vec3(0.0), c), vec3(2.2));
  c = R2020_TO_SRGB * c;
  return clamp(c, 0.0, 1.0);
}
vec3 toSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
// Godot screen_space_dither (Iestyn's RGB dither)
vec3 dither(vec2 fc){ vec3 d = vec3(dot(vec2(171.0, 231.0), fc)); d = fract(d / vec3(103.0, 71.0, 97.0)); return (d - 0.5) / 255.0; }

void main(){
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec3 hp = uHinv * vec3(sp, 1.0);
  vec2 p = hp.xy / hp.z;
  bool front = hp.z > 0.0;

  float dO = sdBox(p - OC, OH, 0.012);
  float dT = sdBox(p - TC, TH, TR);

  // nearest coffer
  float dC = 1e3; int ci = 0;
  for (int j = 0; j < 5; j++) for (int i = 0; i < 3; i++) {
    float d = sdBox(p - vec2(CX[i], CY[j]), vec2(CH), CR);
    if (d < dC) { dC = d; ci = j * 3 + i; }
  }

  // ---------- light (linear, scene referred) ----------
  vec3 rad = vec3(0.0);
  if (front) {
    if (dO < 0.0) {
      float din = -dO;
      float E = uFill;
      E += uCove * (0.95 * exp(-din / 0.02) + 0.15 * exp(-din / 0.085));
      E += uTray * (0.7 * exp(-abs(dT + 0.008) / 0.011) + 0.1 * exp(-abs(dT) / 0.055));
      for (int k = 0; k < 6; k++) { float r = length(p - LP[k]); E += uLights[k] * (0.5 * exp(-r / 0.018) + 0.08 * exp(-r / 0.075)); }
      float alb = 0.8;
      alb *= 1.0 - 0.3 * exp(-pow(dC / 0.0045, 2.0));       // coffer groove
      alb += 0.09 * exp(-pow((dC + 0.009) / 0.004, 2.0));     // lit lip just inside it
      alb *= 1.0 - 0.18 * exp(-pow(dT / 0.006, 2.0));         // tray step shadow
      rad = alb * E * uTemp;
      rad += uTemp * uCove * 3.2 * exp(-pow((dO + 0.005) / 0.0022, 2.0));   // LED slot, perimeter
      rad += uTemp * uTray * 1.8 * exp(-pow((dT - 0.004) / 0.002, 2.0));    // LED slot, tray
      for (int k = 0; k < 6; k++) { float r = length(p - LP[k]); rad += uTemp * uLights[k] * 18.0 * exp(-pow(r / 0.0055, 2.0)); }
    } else {
      rad = uTemp * uCove * 0.03 * exp(-dO / 0.012);           // a little spill past the edge
    }
  }
  vec3 lit = toSrgb(agx(rad * uExposure));
  vec3 col = 1.0 - (1.0 - uBg) * (1.0 - lit);

  // ---------- photograph of the built ceiling ----------
  vec2 uv = (sp - uPhotoRect.xy) / uPhotoRect.zw;
  if (uPhoto > 0.0) {
    vec2 e = smoothstep(vec2(0.0), 1.5 / uPhotoRect.zw, uv) * smoothstep(vec2(0.0), 1.5 / uPhotoRect.zw, 1.0 - uv);
    float inside = e.x * e.y;
    vec3 ph = texture(uTex, clamp(uv, 0.0, 1.0)).rgb;
    col = mix(col, ph, uPhoto * inside);
  }

  // ---------- the drawing ----------
  if (front && uLine > 0.0 && uDraw > 0.0) {
    float w = 1.15 * uDpr;
    float L = 0.0;
    L = max(L, hair(dO, w) * reveal(perim(p - OC, OH), uDraw / 0.42));
    L = max(L, hair(dT, w) * reveal(perim(p - TC, TH), (uDraw - 0.1) / 0.42));
    vec2 cc = vec2(CX[ci % 3], CY[ci / 3]);
    float st = 0.24 + float(ci) * 0.03;
    L = max(L, 0.85 * hair(dC, w) * reveal(perim(p - cc, vec2(CH)), (uDraw - st) / 0.26));
    // downlight symbol: circle with a cross
    float sym = smoothstep(0.84, 0.97, uDraw);
    for (int k = 0; k < 6; k++) {
      vec2 q = p - LP[k];
      float rr = length(q);
      float cir = hair(rr - 0.022, w);
      float crs = max(hair(q.x, w), hair(q.y, w)) * step(rr, 0.034);
      L = max(L, sym * max(cir, crs * 0.8));
    }
    col = mix(col, uLineCol, clamp(L, 0.0, 1.0) * uLine);
  }

  col += dither(gl_FragCoord.xy);
  outColor = vec4(col, 1.0);
}`;

export class CeilingGL {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {};
    for (const n of ['uRes', 'uDpr', 'uHinv', 'uDraw', 'uLine', 'uLineCol', 'uCove', 'uTray', 'uLights', 'uTemp', 'uExposure', 'uBg', 'uPhoto', 'uPhotoRect', 'uTex', 'uFill']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 190, 175, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.u.uTex, 0);
    this.dpr = 1;
  }

  setImage(img) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  resize(w, h, dpr) {
    this.dpr = dpr;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W; this.canvas.height = H;
    }
    this.gl.viewport(0, 0, W, H);
  }

  render(s) {
    const { gl, u } = this;
    const m = s.Hinv; // row-major -> column-major
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniformMatrix3fv(u.uHinv, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
    gl.uniform1f(u.uDraw, s.draw);
    gl.uniform1f(u.uLine, s.line);
    gl.uniform3fv(u.uLineCol, s.lineCol);
    gl.uniform1f(u.uCove, s.cove);
    gl.uniform1f(u.uTray, s.tray);
    gl.uniform1fv(u.uLights, s.lights);
    gl.uniform3fv(u.uTemp, s.temp);
    gl.uniform1f(u.uExposure, s.exposure);
    gl.uniform3fv(u.uBg, s.bg);
    gl.uniform1f(u.uPhoto, s.photo);
    gl.uniform4fv(u.uPhotoRect, s.photoRect);
    gl.uniform1f(u.uFill, s.fill);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
