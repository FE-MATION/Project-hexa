import * as THREE from 'three'
import type { EffectValues } from './camera-effects'

/**
 * Camera effects as a single full-screen shader pass. The scene is rendered as
 * usual, the result is copied into a texture and redrawn through the shader, so
 * preview, photo export and video export all look the same.
 */
const material = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    map: { value: null }, res: { value: new THREE.Vector2() }, time: { value: 0 },
    brightness: { value: 1 }, contrast: { value: 1 }, saturation: { value: 1 }, sepia: { value: 0 },
    grayscale: { value: 0 }, hue: { value: 0 }, blur: { value: 0 }, vignette: { value: 0 },
    grain: { value: 0 }, scanlines: { value: 0 }, fisheye: { value: 0 }, glitch: { value: 0 }, rgbSplit: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform vec2 res;
    uniform float time, brightness, contrast, saturation, sepia, grayscale, hue, blur;
    uniform float vignette, grain, scanlines, fisheye, glitch, rgbSplit;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    vec3 soft(vec2 uv, float scale) {
      vec3 c = texture2D(map, uv).rgb;
      if (blur <= 0.0) return c;
      vec2 r = blur * scale / res;
      c *= 2.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853982;
        c += texture2D(map, uv + vec2(cos(a), sin(a)) * r * (mod(float(i), 2.0) < 0.5 ? 1.0 : 2.0)).rgb;
      }
      return c / 10.0;
    }

    void main() {
      // Pixel sizes are relative to 720p so every output resolution matches.
      float scale = res.y / 720.0;
      vec2 uv = vUv;
      if (fisheye > 0.0) {
        vec2 p = uv - 0.5;
        float k = fisheye * 1.2;
        uv = p * (1.0 + k * dot(p, p)) / (1.0 + k * 0.5) + 0.5;
      }
      if (glitch > 0.0) {
        float step_ = floor(time * 12.0);
        float row = floor(uv.y * 24.0);
        if (hash(vec2(row, step_)) < glitch * 0.35) uv.x += (hash(vec2(row + 7.0, step_)) - 0.5) * 0.2 * glitch;
      }
      float split = (rgbSplit + glitch * 6.0) * scale / res.x;
      vec3 c = soft(uv, scale);
      if (split > 0.0) {
        c.r = soft(uv + vec2(split, 0.0), scale).r;
        c.b = soft(uv - vec2(split, 0.0), scale).b;
      }

      c = clamp(c * brightness, 0.0, 1.0);
      c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);
      float l = dot(c, vec3(0.213, 0.715, 0.072));
      c = clamp(mix(vec3(l), c, saturation), 0.0, 1.0);
      vec3 sep = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
      c = clamp(mix(c, sep, sepia), 0.0, 1.0);
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), grayscale);
      if (hue != 0.0) {
        // Rotate around the grey axis.
        vec3 k = vec3(0.57735);
        c = clamp(c * cos(hue) + cross(k, c) * sin(hue) + k * dot(k, c) * (1.0 - cos(hue)), 0.0, 1.0);
      }

      c *= 1.0 - vignette * 0.9 * smoothstep(0.3, 1.0, length(vUv - 0.5) * 1.414);
      c *= 1.0 - scanlines * 0.5 * step(0.6, fract(vUv.y * res.y / max(3.0 * scale, 2.0)));
      if (grain > 0.0) {
        vec2 cell = floor(vUv * res / max(scale, 1.0));
        c += (hash(cell + fract(time * 7.31) * 91.0) - 0.5) * grain * 0.3;
      }
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
})

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
quad.frustumCulled = false
const camera = new THREE.Camera()
const origin = new THREE.Vector2()
let texture: THREE.FramebufferTexture | null = null

/**
 * Apply effects to the area just rendered. `x`, `y`, `width`, `height` are in
 * device pixels; the renderer viewport must already cover that same area.
 */
export function applyEffects(
  gl: THREE.WebGLRenderer,
  values: EffectValues,
  x: number,
  y: number,
  width: number,
  height: number,
  time: number,
) {
  if (width < 1 || height < 1) return
  if (!texture || texture.image.width !== width || texture.image.height !== height) {
    texture?.dispose()
    texture = new THREE.FramebufferTexture(width, height)
    texture.magFilter = texture.minFilter = THREE.LinearFilter
  }
  gl.copyFramebufferToTexture(texture, origin.set(x, y))

  const u = material.uniforms
  u.map.value = texture
  u.res.value.set(width, height)
  u.time.value = time
  for (const key of ['brightness', 'contrast', 'saturation', 'sepia', 'grayscale', 'vignette', 'grain', 'scanlines', 'fisheye', 'glitch'] as const) {
    u[key].value = values[key] / 100
  }
  u.hue.value = THREE.MathUtils.degToRad(values.hue)
  u.blur.value = values.blur
  u.rgbSplit.value = values.rgbSplit
  gl.render(quad, camera)
}

export function disposeEffects() {
  texture?.dispose()
  texture = null
}
