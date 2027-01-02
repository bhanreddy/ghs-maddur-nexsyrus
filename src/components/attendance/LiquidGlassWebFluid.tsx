import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

interface Props {
  isDark: boolean;
  primaryHex: string;
}

const VERTEX_SHADER = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Fluid liquid-glass ambient world adapted from liquid-glass-skill
// (sampleBackgroundFluid + cosine thinFilmPalette + soft studio glow).
const FRAGMENT_SHADER = `
precision mediump float;
uniform vec2 iResolution;
uniform float iTime;
uniform vec3 uPrimary;
uniform float uDark;

const float TWO_PI = 6.2831853;

vec3 thinFilmPalette(float phase) {
  vec3 a = vec3(0.5);
  vec3 b = vec3(0.5);
  vec3 c = vec3(1.0);
  vec3 d = vec3(0.00, 0.33, 0.67);
  return a + b * cos(TWO_PI * (c * phase + d));
}

vec3 sampleBackgroundFluid(vec2 p, float t) {
  vec2 uv = p;
  uv.x += sin(uv.y * 2.8 + t * 0.45) * 0.24;
  uv.y += cos(uv.x * 2.1 - t * 0.36) * 0.24;

  float mix1 = smoothstep(-0.85, 0.85, sin(uv.x * 3.1 + uv.y * 1.9 + t * 0.22));
  float mix2 = smoothstep(-0.65, 0.65, cos(uv.y * 3.6 - uv.x * 2.4 + t * 0.34));
  float fold = smoothstep(-0.2, 0.9, sin(uv.x * 4.4 - uv.y * 3.2 - t * 0.18));

  vec3 lightA = vec3(0.91, 0.95, 1.00);
  vec3 lightB = mix(vec3(0.86, 0.92, 0.99), uPrimary, 0.16);
  vec3 lightC = vec3(0.89, 0.97, 0.96);

  vec3 darkA = vec3(0.028, 0.046, 0.105);
  vec3 darkB = mix(vec3(0.058, 0.088, 0.195), uPrimary, 0.22);
  vec3 darkC = vec3(0.045, 0.125, 0.165);

  vec3 col = mix(mix(lightA, lightB, mix1), mix(darkA, darkB, mix1), uDark);
  vec3 accent = mix(lightC, darkC, uDark);
  col = mix(col, accent, mix2 * 0.55);

  float orb1 = smoothstep(0.95, 0.0, length(p - vec2(-0.55 + sin(t * 0.16) * 0.09, 0.52)));
  float orb2 = smoothstep(0.9, 0.0, length(p - vec2(0.58, -0.35 + cos(t * 0.14) * 0.08)));
  float orb3 = smoothstep(0.75, 0.0, length(p - vec2(0.15, 0.12)));

  vec3 iri = thinFilmPalette(fold * 0.42 + p.x * 0.16 - t * 0.03);
  vec3 glowLight = uPrimary * orb1 * 0.13 + vec3(0.24, 0.72, 0.88) * orb2 * 0.12 + iri * orb3 * 0.05;
  vec3 glowDark = uPrimary * orb1 * 0.34 + vec3(0.12, 0.58, 0.78) * orb2 * 0.24 + iri * fold * 0.09;

  col += mix(glowLight, glowDark, uDark);
  return clamp(col, 0.0, 1.0);
}

void main() {
  vec2 res = max(iResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  vec3 col = sampleBackgroundFluid(uv, iTime);
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgbTuple(hex: string): [number, number, number] {
  let clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0.31, 0.27, 0.9];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export default function LiquidGlassWebFluid({ isDark, primaryHex }: Props) {
  const hostRef = useRef<View | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || failed) return;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host || typeof host.appendChild !== 'function') return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    if (!gl) {
      host.removeChild(canvas);
      setFailed(true);
      return;
    }

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !program) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      host.removeChild(canvas);
      setFailed(true);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      host.removeChild(canvas);
      setFailed(true);
      return;
    }

    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(program, 'iResolution');
    const timeLoc = gl.getUniformLocation(program, 'iTime');
    const primaryLoc = gl.getUniformLocation(program, 'uPrimary');
    const darkLoc = gl.getUniformLocation(program, 'uDark');

    const [pr, pg, pb] = hexToRgbTuple(primaryHex);
    gl.uniform3f(primaryLoc, pr, pg, pb);
    gl.uniform1f(darkLoc, isDark ? 1 : 0);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const targetW = Math.max(160, Math.min(640, Math.round(rect.width * 0.45)));
      const aspect = rect.height > 0 && rect.width > 0 ? rect.height / rect.width : 1.7;
      const targetH = Math.max(160, Math.min(720, Math.round(targetW * aspect)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
    };
    resize();

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = 0;
    let disposed = false;
    const start = performance.now();

    const renderFrame = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 33 || lastDraw === 0) {
        lastDraw = now;
        gl.uniform1f(timeLoc, (now - start) * 0.001);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const onVisibility = () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && !reducedMotion && !rafId && !disposed) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const onLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      setFailed(true);
    };

    renderFrame(start);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [isDark, primaryHex, failed]);

  if (Platform.OS !== 'web' || failed) return null;
  return <View ref={hostRef} pointerEvents="none" style={StyleSheet.absoluteFill} />;
}
