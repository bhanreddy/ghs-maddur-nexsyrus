// Shadertoy-compatible Liquid Glass pill shader for the geofencing attendance CTA.
// Built with liquid-glass-skill (glsl-glassmorphism + glsl-liquid-glass).
// Uses only iResolution, iTime, and iMouse; GLSL ES 1.00 portable.

#define MAX_STEPS 100
#define MAX_DIST 10.0
#define SURF_DIST 0.001
#define F0_GLASS 0.04
#define BEER_ABSORB vec3(0.0)
#define WL_BODY_STEPS 7
#define GLASS_OPACITY 0.20
#define LUMINOUS_INTERIOR 1

float gEng;

vec3 spectrumWeight(float u) {
    float a = (u - 0.12) / 0.22, a2 = (u - 0.90) / 0.12;
    float g = (u - 0.45) / 0.22, b = (u - 0.80) / 0.21;
    float r = exp(-a * a) + 0.26 * exp(-a2 * a2);
    return max(vec3(r, exp(-g * g), exp(-b * b)), 0.0);
}

vec3 softShoulder(vec3 x, float knee, float maxVal) {
    vec3 over = max(x - knee, vec3(0.0));
    vec3 compressed = knee + (maxVal - knee) * (1.0 - exp(-over / (maxVal - knee)));
    return mix(x, compressed, step(vec3(knee), x));
}

float sdCard(vec3 p) {
    vec2 b2 = vec2(0.9, 0.32);
    float z = 0.055, cornerR = 0.32, bevelR = 0.045;
    vec2 q = abs(p.xy) - b2 + cornerR;
    float d2 = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - cornerR;
    vec2 w = vec2(d2, abs(p.z) - z + bevelR);
    return length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - bevelR;
}

vec3 calcNormal(vec3 p) {
    const float h = 0.0008;
    const vec2 k = vec2(1.0, -1.0);
    return normalize(
        k.xyy * sdCard(p + k.xyy * h) +
        k.yyx * sdCard(p + k.yyx * h) +
        k.yxy * sdCard(p + k.yxy * h) +
        k.xxx * sdCard(p + k.xxx * h)
    );
}

void intersectCard(vec3 ro, vec3 rd, float signDir, out float tRes) {
    float t = 0.0;
    tRes = -1.0;
    for (int i = 0; i < MAX_STEPS; i++) {
        float d = sdCard(ro + rd * t) * signDir;
        if (d < SURF_DIST) { tRes = t; break; }
        if (t > MAX_DIST) break;
        t += max(d, SURF_DIST);
    }
}

void marchEntry(vec3 ro, vec3 rd, out float tHit, out float minD, out float tMin) {
    float t = 0.0;
    tHit = -1.0; minD = 1e9; tMin = 0.0;
    for (int i = 0; i < MAX_STEPS; i++) {
        float d = sdCard(ro + rd * t);
        if (d < minD) { minD = d; tMin = t; }
        if (d < 0.0004) { tHit = t; return; }
        t += max(d, 0.0004);
        if (t > MAX_DIST) return;
    }
}

float rectPanel(vec3 rd, vec3 centerDir, vec3 upHint, vec2 halfSize, vec2 softness) {
    vec3 f = normalize(centerDir);
    vec3 r = normalize(cross(f, upHint));
    vec3 u = cross(r, f);
    float fDot = dot(rd, f);
    if (fDot <= 0.0) return 0.0;
    vec2 uv = vec2(dot(rd, r), dot(rd, u)) / max(fDot, 0.15);
    vec2 d = abs(uv) - halfSize;
    float sx = 1.0 - smoothstep(0.0, softness.x, d.x);
    float sy = 1.0 - smoothstep(0.0, softness.y, d.y);
    return sx * sy * smoothstep(0.0, 0.35, fDot);
}

vec3 sampleBackgroundFluid(vec3 rd) {
    vec2 uv = rd.xy;
    float t = iTime * 0.38;
    uv.x += sin(uv.y * 3.4 + t) * 0.28;
    uv.y += cos(uv.x * 2.4 - t) * 0.28;

    // Shared school-indigo / crystalline-sky / mint pastel world
    vec3 col1 = vec3(0.76, 0.85, 0.99);
    vec3 col2 = vec3(0.84, 0.81, 0.99);
    vec3 col3 = vec3(0.80, 0.95, 0.93);
    float mix1 = smoothstep(-0.8, 0.8, sin(uv.x * 3.6 + uv.y * 2.0));
    float mix2 = smoothstep(-0.5, 0.5, cos(uv.y * 4.5 - uv.x * 2.8 + t * 1.3));
    vec3 bg = mix(col1, col2, mix1);
    bg = mix(bg, col3, mix2);

    // Subtle concentric geofence pulse rings refracted through the glass pill
    float dist = length(rd.xy);
    float pulse = fract(iTime * 0.22);
    float ring = smoothstep(0.025, 0.0, abs(dist - mix(0.12, 0.58, pulse))) * (1.0 - pulse);
    float fence = smoothstep(0.012, 0.0, abs(dist - 0.34));
    bg += vec3(0.16, 0.68, 0.58) * (ring * 0.22 + fence * 0.14);

    float orb1 = smoothstep(0.45, 0.0, length(rd.xy - vec2(0.42, 0.28)));
    float orb2 = smoothstep(0.35, 0.0, length(rd.xy - vec2(-0.48, -0.36)));
    bg += vec3(0.92, 0.95, 1.0) * orb1 * 0.36;
    bg += vec3(0.42, 0.62, 0.96) * orb2 * 0.24;
    return bg;
}

vec3 sampleStudioEnv(vec3 rd, bool isBackground) {
    vec3 bg = sampleBackgroundFluid(rd);
    if (isBackground) return bg;
    vec3 panels = vec3(0.0);
    panels += vec3(1.0) * rectPanel(rd, vec3(-0.5, 0.5, -0.5), vec3(0.0, 1.0, 0.0), vec2(0.3, 0.2), vec2(0.1)) * 2.0;
    panels += vec3(0.9, 0.95, 1.0) * rectPanel(rd, vec3(0.8, 0.2, -0.4), vec3(0.0, 1.0, 0.0), vec2(0.1, 0.6), vec2(0.1)) * 1.5;
    return bg + panels;
}

vec3 traceWavelength(vec3 pEntry, vec3 nEntry, vec3 rdIn, float ior) {
    vec3 rd = refract(rdIn, nEntry, 1.0 / ior);
    if (length(rd) < 0.001) return sampleStudioEnv(reflect(rdIn, nEntry), false);

    vec3 p = pEntry - nEntry * 0.0025;
    float totalDist = 0.0;
    vec3 envColor = vec3(0.0);

    for (int bounce = 0; bounce < 3; bounce++) {
        float tExit;
        intersectCard(p, rd, -1.0, tExit);
        if (tExit < 0.0) { envColor = sampleStudioEnv(rd, false); break; }

        totalDist += tExit;
        p += rd * tExit;

        vec3 nExit = -calcNormal(p);
        vec3 rdOut = refract(rd, nExit, ior);

        if (length(rdOut) > 0.001) {
#if LUMINOUS_INTERIOR
            float cosI = clamp(dot(-rd, -nExit), 0.0, 1.0);
#else
            float cosI = clamp(dot(-rd, nExit), 0.0, 1.0);
#endif
            float om = 1.0 - cosI;
            float om2 = om * om;
            float fInternal = F0_GLASS + (1.0 - F0_GLASS) * (om2 * om2 * om);
            vec3 transmitted = sampleStudioEnv(normalize(rdOut), true);
            vec3 internalRefl = sampleStudioEnv(reflect(rd, nExit), false);
            envColor = mix(transmitted, internalRefl, fInternal);
            break;
        } else {
            rd = reflect(rd, nExit);
            p += nExit * 0.0025;
            if (bounce == 2) envColor = sampleStudioEnv(rd, true);
        }
    }
    return envColor * exp(-BEER_ABSORB * totalDist);
}

vec3 shadeGlass(vec3 rd, vec3 pEntry, vec3 bgCol) {
    vec3 N = calcNormal(pEntry);
    if (dot(N, rd) > 0.0) N = -N;
    vec3 V = -rd;
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float om = 1.0 - NdotV;
    float om2 = om * om;
    float fresnel = F0_GLASS + (1.0 - F0_GLASS) * (om2 * om2 * om);

    vec3 reflCol = sampleStudioEnv(reflect(rd, N), false);
    vec3 refrCol = vec3(0.0), sumWeights = vec3(0.0);
    float iorBase = 1.15;
    float dispersion = 0.015 * (1.0 + 0.35 * gEng);
    for (int i = 0; i < WL_BODY_STEPS; i++) {
        float u = float(i) / float(WL_BODY_STEPS - 1);
        vec3 w = spectrumWeight(u);
        float ior = iorBase + (1.0 - u) * dispersion;
        refrCol += traceWavelength(pEntry, N, rd, ior) * w;
        sumWeights += w;
    }
    refrCol /= sumWeights;

    float epsEdge = 0.002;
    vec3 nShiftX = calcNormal(pEntry + vec3(epsEdge, 0.0, 0.0));
    vec3 nShiftY = calcNormal(pEntry + vec3(0.0, epsEdge, 0.0));
    float curvature = clamp((length(N - nShiftX) + length(N - nShiftY)) * 12.0, 0.0, 1.0);

    vec3 body = mix(refrCol, reflCol, fresnel);
    vec3 col = mix(bgCol, body, clamp(GLASS_OPACITY + 0.65 * curvature, 0.0, 1.0));

    vec3 keyLightDir = normalize(vec3(-0.5, 0.5, -0.5));
    vec3 H = normalize(keyLightDir + V);
    float lift = 1.0 + 0.35 * gEng;
    float specBase = max(dot(N, H), 0.0);
    float specBand = pow(specBase, 42.0) * (0.18 + 0.85 * curvature);
    col += vec3(0.95, 0.97, 1.00) * specBand * 0.8 * lift;

    float rim4 = om2 * om2;
    float crispRim = (rim4 * rim4) * (0.45 + 0.55 * curvature);
    col += vec3(0.92, 0.96, 1.00) * crispRim * 0.65 * lift;
    return col;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    gEng = clamp(iMouse.z, 0.0, 1.0);

    float P = min(iResolution.x * 0.84 / 1.8, iResolution.y * 0.24);
    float K = iResolution.y / (3.0 * P);
    float pw = 1.0 / P;

    vec2 px = fragCoord - 0.5 * iResolution.xy;
    vec3 ro = vec3(0.0, 0.0, -3.0);
    vec3 rd = normalize(vec3(px / iResolution.y * K, 1.0));

    float tHit, minD, tMin;
    marchEntry(ro, rd, tHit, minD, tMin);

    vec3 world = sampleBackgroundFluid(rd);
    float sh = max(sdCard(vec3(ro.xy + rd.xy * 3.0 - vec2(0.0, -0.09), 0.0)), 0.0);
    vec3 col = world * (1.0 - 0.08 * exp(-sh * 7.0));

    if (tHit >= 0.0) {
        col = shadeGlass(rd, ro + rd * tHit, world);
    } else {
        float cov = clamp(0.5 - minD / pw, 0.0, 1.0);
        if (cov > 0.0) col = mix(col, shadeGlass(rd, ro + rd * tMin, world), cov);
    }

    fragColor = vec4(softShoulder(col, 0.8, 1.5), 1.0);
}
