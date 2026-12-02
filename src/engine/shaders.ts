/**
 * Shaders for the pour. Written for this piece; the method (closed-form grain
 * paths, a forward-scatter sheen while grains are airborne, volumetric haze in a
 * spot cone, a bright-pass bloom chain and a filmic tonemap) follows the physical
 * lighting studies cited in the README.
 */

const PATH = /* glsl */ `
uniform vec4 uPhys;   // g, y0, vy0, k
uniform vec4 uGrain;  // s, radius, H, hw (world px)
uniform float uDrain; // set time the floor opens, or a large number

vec2 pathAt(float t) {
  float g = uPhys.x;
  if (t < aA.w) {
    float u = max(t - aA.x, 0.0);
    return vec2(aA.y + aA.z * u, uPhys.y + uPhys.z * u - 0.5 * g * u * u);
  }
  float t1 = aC.x;
  if (t < t1) {
    float u = t - aA.w;
    return vec2(aB.x + aB.z * u, aB.y + aB.w * u - 0.5 * g * u * u);
  }
  float h1 = t1 - aA.w;
  vec2 p1 = vec2(aB.x + aB.z * h1, aB.y + aB.w * h1 - 0.5 * g * h1 * h1);
  float t2 = aC.w;
  if (t < t2) {
    float u = t - t1;
    return vec2(p1.x + aC.y * u, p1.y + aC.z * u - 0.5 * g * u * u);
  }
  float h2 = t2 - t1;
  float x2 = p1.x + aC.y * h2;
  if (t < aD.z) {
    float u = (t - t2) / max(aD.z - t2, 1e-4);
    float u2 = u * u;
    float u3 = u2 * u;
    float dx = aD.x - x2;
    float x = x2 + (u3 - 2.0 * u2 + u) * aD.w + (-2.0 * u3 + 3.0 * u2) * dx;
    float K = aD.y + uPhys.w * abs(aD.x);
    float bumps = min(6.0, floor(abs(dx) / (10.0 * uGrain.x)));
    float bump = 0.8 * uGrain.x * pow(1.0 - u, 1.5) * abs(sin(3.14159265 * bumps * u));
    return vec2(x, max(0.0, K - uPhys.w * abs(x)) + bump);
  }
  return aD.xy;
}

// The floor opens: the bottom goes first, the centre a touch before the edges.
float drainTime() {
  return uDrain + 0.45 * clamp(aD.y / uGrain.z, 0.0, 1.0) + 0.12 * clamp(abs(aD.x) / uGrain.w, 0.0, 1.0) + 0.08 * aF.z;
}

vec2 posAt(float t, float td) {
  if (t <= td) return pathAt(t);
  vec2 p = pathAt(td);
  vec2 v = (p - pathAt(td - 0.01)) * 100.0;
  float u = t - td;
  float spread = (fract(aF.z * 97.31) - 0.5) * 36.0;
  return vec2(p.x + (v.x + spread) * u, p.y + v.y * u - 0.5 * uPhys.x * u * u);
}
`

export const GRAIN_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA; // tE, xE, vx0, tI
layout(location = 1) in vec4 aB; // xI, yI, vx1, vy1
layout(location = 2) in vec4 aC; // t1, vx2, vy2, t2
layout(location = 3) in vec4 aD; // xT, yT, tA, m0
layout(location = 4) in vec4 aE; // rgb (glow for lights), kind
layout(location = 5) in vec4 aF; // nx, shade, seed, tOn

uniform float uTime;
uniform vec4 uView;   // width, height, floor (css px), device px per css px
uniform float uScale; // world px to screen px
uniform vec4 uSpot;   // source height, tan inner, tan outer, intensity
uniform vec3 uSpotColor;
uniform vec3 uAmbient;
uniform float uAlpha;
uniform float uShutter;
uniform sampler2D uLight;

out vec3 vColor;
out float vAlpha;
out vec2 vP;
out vec3 vSeg;

${PATH}

vec2 toDevice(vec2 w) {
  return vec2(uView.x * 0.5 + w.x * uScale, uView.z - w.y * uScale) * uView.w;
}

vec3 spot(vec2 w) {
  vec2 v = w - vec2(0.0, uSpot.x);
  float down = max(-v.y, 1.0);
  float off = abs(v.x) / down;
  float cone = 1.0 - smoothstep(uSpot.y, uSpot.z, off);
  float d = length(v) / uSpot.x;
  float fall = 1.0 / (1.0 + 0.35 * d * d);
  float floorShadow = smoothstep(-36.0, 0.0, w.y);
  return uSpotColor * (uSpot.w * cone * fall * floorShadow);
}

void main() {
  float t = uTime;
  int corner = gl_VertexID;
  float td = drainTime();
  bool hidden = t < aA.x || aA.x > uDrain;

  vec2 p0 = posAt(t, td);
  vec2 p1 = posAt(max(t - uShutter, aA.x), td);
  vec2 a = toDevice(p1);
  vec2 b = toDevice(p0);
  vec2 d = b - a;
  float len = length(d);
  vec2 dir = len > 1e-3 ? d / len : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float rTrue = uGrain.y * uScale * uView.w;
  float r = max(rTrue, 0.75);
  float pad = r + 1.0;
  vec2 c = vec2(float(corner & 1) * 2.0 - 1.0, float(corner >> 1) * 2.0 - 1.0);
  vec2 pos = (a + b) * 0.5 + dir * c.x * (len * 0.5 + pad) + nrm * c.y * pad;
  vP = pos - a;
  vSeg = vec3(d, r);

  // below the canvas: nothing to draw
  if (b.y > (uView.y * uView.w + 40.0) && a.y > (uView.y * uView.w + 40.0)) hidden = true;

  vec2 clip = pos / (uView.xy * uView.w) * 2.0 - 1.0;
  gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip.x, -clip.y, 0.0, 1.0);

  // ---- light
  vec2 w = p0 * uScale;
  vec3 L = spot(w);
  vec2 uv = vec2(b.x / (uView.x * uView.w), 1.0 - b.y / (uView.y * uView.w));
  vec3 field = textureLod(uLight, uv, 0.0).rgb;
  int kind = int(aE.w + 0.5);
  float seed = aF.z;

  // light while falling, sand once it lands: the sheen fades on impact
  float airborne = 1.0 - smoothstep(aA.w - 0.03, aA.w + 0.3, t);
  // a draining grain keeps its colour until it is visibly falling, then joins the light
  float drained = smoothstep(td + 0.1, td + 0.55, t);
  airborne = max(airborne, drained);
  float spin = t < aD.z || t > td ? t : aD.z;
  float glint = pow(0.5 + 0.5 * sin(spin * (9.0 + 14.0 * seed) + seed * 40.0), 16.0);

  vec3 alb = aE.rgb;
  float on = 0.0;
  if (kind == 2 || kind == 3 || kind == 4) {
    float ramp = kind == 3 ? 1.1 : (kind == 4 ? 0.5 : 0.3);
    on = smoothstep(aF.w, aF.w + ramp, t) * (1.0 - smoothstep(td + 0.1, td + 0.4, t));
    alb = kind == 4 ? vec3(0.06, 0.05, 0.035) : (kind == 3 ? vec3(0.62, 0.56, 0.44) : vec3(0.7, 0.63, 0.5));
  }

  float facing = 1.0 + 0.28 * aF.x * clamp(-w.x / uSpot.x * 3.0, -1.0, 1.0);
  vec3 matter = alb * (L * aF.y * facing + field + uAmbient);
  float shine = kind == 1 ? 3.2 : (kind == 6 ? 0.75 : (kind == 5 ? 0.7 : 0.35));
  vec3 tint = kind == 1 ? alb * 1.6 + 0.1 : (kind == 6 ? mix(alb * 2.2, vec3(1.0), 0.4) : vec3(1.0));
  // a glint needs the surface to face the beam, so shaded grains don't sparkle
  matter += tint * L * glint * shine * 0.55 * pow(clamp(aF.y, 0.0, 1.0), 1.5);
  matter += kind == 1 ? alb * field * 0.6 : vec3(0.0);
  matter = mix(matter, aE.rgb, on);

  // most grains in the air sit in their own shadow; a few catch the beam
  float catchLight = 0.16 + 1.5 * pow(fract(seed * 13.17), 2.4);
  vec3 light = L * vec3(1.0, 0.88, 0.68) * (0.34 * catchLight + 2.8 * glint) + alb * L * 0.12;
  vColor = mix(matter, light, airborne);

  float area = 3.14159 * rTrue * rTrue;
  float energy = pow(area / (area + 2.0 * rTrue * len), 0.55);
  float subPixel = min(1.0, (rTrue * rTrue) / (r * r));
  vAlpha = uAlpha * energy * subPixel * mix(1.0, 0.42, airborne);
}
`

export const GRAIN_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in vec2 vP;
in vec3 vSeg;
out vec4 o;
void main() {
  vec2 d = vSeg.xy;
  float h = clamp(dot(vP, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  float dist = length(vP - d * h);
  float a = clamp(vSeg.z + 0.5 - dist, 0.0, 1.0) * vAlpha;
  if (a < 0.003) discard;
  o = vec4(vColor * a, a);
}
`

export const FULL_VS = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`

export const HAZE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec4 uView;   // width, height, floor, dpr
uniform vec4 uSpot;   // source height, tan inner, tan outer, intensity
uniform vec3 uSpotColor;
uniform float uDrift;
uniform float uHaze;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 css = vec2(vUv.x * uView.x, (1.0 - vUv.y) * uView.y);
  vec2 w = vec2(css.x - uView.x * 0.5, uView.z - css.y);
  vec2 v = w - vec2(0.0, uSpot.x);
  float down = max(-v.y, 1.0);
  float off = abs(v.x) / down;
  float cone = 1.0 - smoothstep(uSpot.y * 0.55, uSpot.z * 1.12, off);
  float d = length(v) / uSpot.x;
  float fall = 1.0 / (1.0 + 0.9 * d * d);
  float above = smoothstep(-2.0, 6.0, w.y);
  vec2 q = w / 210.0 + vec2(0.05, -0.16) * uDrift;
  float smoke = 0.45 + 0.9 * fbm(q + 0.6 * vec2(fbm(q * 1.7 + 3.1), fbm(q * 1.3 - 1.7)));
  float beam = cone * fall * above * smoke;

  float rx = uSpot.z * uSpot.x;
  float pool = exp(-pow(w.y / (0.018 * uSpot.x), 2.0)) * (1.0 - smoothstep(rx * 0.35, rx * 1.1, abs(w.x)));
  // haze scatters the beam's colour a little paler than the beam itself
  vec3 hc = mix(vec3(dot(uSpotColor, vec3(0.3333))), uSpotColor, 0.65);
  vec3 c = hc * uSpot.w * (beam * uHaze + pool * 0.09);
  o = vec4(c, 1.0);
}
`

export const LIGHT_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;   // x, y, r, reach (world px)
layout(location = 1) in vec4 aTime;  // tOn, ramp
layout(location = 2) in vec4 aGlow;  // rgb
uniform float uTime;
uniform float uDrain;
uniform vec4 uView;
uniform float uScale;
uniform float uPower;
out vec2 vD;
out float vReach;
out vec3 vGlow;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0);
  float ext = aPos.w * 4.0;
  vec2 w = aPos.xy + c * ext;
  vec2 css = vec2(uView.x * 0.5 + w.x * uScale, uView.z - w.y * uScale);
  vec2 clip = css / uView.xy * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vD = c * ext;
  vReach = aPos.w;
  float on = smoothstep(aTime.x, aTime.x + aTime.y, uTime) * (1.0 - smoothstep(uDrain, uDrain + 0.3, uTime));
  vGlow = aGlow.rgb * on * uPower;
}
`

export const LIGHT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vD;
in float vReach;
in vec3 vGlow;
out vec4 o;
void main() {
  float q = dot(vD, vD) / (vReach * vReach);
  float f = pow(1.0 + q, -1.5) * (1.0 - smoothstep(9.0, 16.0, q));
  o = vec4(vGlow * f, 1.0);
}
`

export const PREFILTER_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uThreshold;
void main() {
  vec3 c = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb
    + texture(uSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb);
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.5;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-5);
  float k = max(soft, br - uThreshold) / max(br, 1e-5);
  o = vec4(c * k, 1.0);
}
`

export const DOWN_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
vec3 s(vec2 d) { return texture(uSrc, vUv + uTexel * d).rgb; }
void main() {
  vec3 c = s(vec2(0.0)) * 0.125;
  c += (s(vec2(-2, 2)) + s(vec2(2, 2)) + s(vec2(-2, -2)) + s(vec2(2, -2))) * 0.03125;
  c += (s(vec2(0, 2)) + s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2))) * 0.0625;
  c += (s(vec2(-1, 1)) + s(vec2(1, 1)) + s(vec2(-1, -1)) + s(vec2(1, -1))) * 0.125;
  o = vec4(c, 1.0);
}
`

export const UP_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
vec3 s(vec2 d) { return texture(uSrc, vUv + uTexel * d).rgb; }
void main() {
  vec3 c = s(vec2(0.0)) * 4.0;
  c += (s(vec2(-1, 0)) + s(vec2(1, 0)) + s(vec2(0, -1)) + s(vec2(0, 1))) * 2.0;
  c += s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1));
  o = vec4(c / 16.0, 1.0);
}
`

export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uHazeTex;
uniform float uBloomK;
uniform float uExposure;
uniform vec3 uBg;
uniform float uRange;
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 encode(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  vec4 scene = texture(uScene, vUv);
  // half the haze hangs in front of the grains, half behind them
  vec3 haze = texture(uHazeTex, vUv).rgb * (1.0 - 0.5 * scene.a);
  vec3 hdr = (scene.rgb + haze + texture(uBloom, vUv).rgb * uBloomK) * uRange;
  vec3 tm = aces(hdr * uExposure);
  vec3 c = encode(uBg + (1.0 - uBg) * tm);
  c += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 7.1) - 1.0) / 255.0;
  o = vec4(c, 1.0);
}
`
