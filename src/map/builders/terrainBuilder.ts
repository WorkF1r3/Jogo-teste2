import * as THREE from 'three';
import {
  ROAD_NODES,
  ROAD_SEGMENTS,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
  getRoadInfo,
  getTerrainHeight,
  getTerrainNormal,
} from '../terrain';
import type { ProceduralTextures } from '../textures';
import { mergeStaticGroupMeshes } from './meshOptimizer';

export interface TerrainVisuals {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  updateWater: (elapsed: number, fogColor?: THREE.Color, fogDensity?: number) => void;
  setQuality: (realistic: boolean) => void;
}

/**
 * Creates a custom Gerstner-wave realistic tropical ocean ShaderMaterial with:
 * - 5-wave true 3D trochoidal Gerstner wave displacement (sharp rolling crests & broad troughs)
 * - Exact baked seabed height (`aGroundY`) for real-time water depth absorption (aqua shallows -> turquoise lagoon -> deep cobalt sea)
 * - Multi-band animated beach surf & shoreline foam washing onto every coast + lacy open-ocean whitecaps
 * - Subsurface emerald sunlight scattering glowing through raised wave crests
 * - Multi-octave scrolling micro-ripple normals + Schlick Fresnel tropical sky reflection + sparkling sun specular glints
 * - Sunlit shallow seabed caustics + Snell's window glow when diving underwater (`!gl_FrontFacing`)
 * - Seamless exponential fog matching both surface horizon and underwater diving haze
 */
function createRealisticOceanMaterial(
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uQuality: { value: number };
  },
  isOuterSkirt: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aGroundY;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vGroundY;
      varying float vCrest;
      varying float vDistCam;

      // True 3D Trochoidal Gerstner Wave helper (accumulates displacement, tangent & binormal)
      void addGerstnerWave(
        vec2 pos,
        vec2 dir,
        float steepness,
        float wavelength,
        float speed,
        float damp,
        inout vec3 disp,
        inout vec3 tangent,
        inout vec3 binormal,
        inout float crestAcc
      ) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.81 / k) * speed;
        vec2 d = normalize(dir);
        float f = k * (dot(d, pos) - c * uTime);
        float a = (steepness / k) * damp;
        float sf = sin(f);
        float cf = cos(f);

        disp.x += d.x * (a * cf);
        disp.y += a * sf;
        disp.z += d.y * (a * cf);

        float wa = k * a;
        tangent += vec3(
          -d.x * d.x * (wa * sf),
          d.x * (wa * cf),
          -d.x * d.y * (wa * sf)
        );
        binormal += vec3(
          -d.x * d.y * (wa * sf),
          d.y * (wa * cf),
          -d.y * d.y * (wa * sf)
        );

        crestAcc += max(0.0, sf) * steepness * damp;
      }

      void main() {
        vec4 worldBase = modelMatrix * vec4(position, 1.0);
        float rawDepth = max(0.0, worldBase.y - aGroundY);
        // Gentle shoaling damping right at the water's edge so waves lap realistically on sand without burying beaches
        float shoreDamp = ${isOuterSkirt ? '0.85' : 'smoothstep(0.0, 2.8, rawDepth)'};
        float waveScale = ${isOuterSkirt ? '0.55' : '1.0'} * (0.22 + 0.78 * shoreDamp);

        vec3 disp = vec3(0.0);
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        float crest = 0.0;

        vec2 p = worldBase.xz;
        // 5 layered calm tropical ocean swells (gentle, tranquil lagoon & bay water)
        addGerstnerWave(p, vec2(0.86, 0.51), 0.065, 48.0, 0.42, waveScale, disp, tangent, binormal, crest);
        addGerstnerWave(p, vec2(-0.42, 0.91), 0.052, 30.0, 0.46, waveScale, disp, tangent, binormal, crest);
        addGerstnerWave(p, vec2(0.58, -0.81), 0.040, 19.5, 0.50, waveScale, disp, tangent, binormal, crest);
        addGerstnerWave(p, vec2(-0.92, -0.39), 0.030, 13.0, 0.54, waveScale, disp, tangent, binormal, crest);
        addGerstnerWave(p, vec2(0.18, 0.98), 0.022, 8.4, 0.58, waveScale * 0.75, disp, tangent, binormal, crest);

        vec3 displacedWorld = worldBase.xyz + disp;
        vWorldPos = displacedWorld;
        vWaveNormal = normalize(cross(binormal, tangent));
        vGroundY = aGroundY;
        vCrest = crest;

        vec4 mvPos = viewMatrix * vec4(displacedWorld, 1.0);
        vDistCam = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uQuality;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vGroundY;
      varying float vCrest;
      varying float vDistCam;

      // Fast procedural value noise for organic lacy foam & water micro-ripples
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbmFoam(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 3; i++) {
          v += noise2D(p) * amp;
          p = p * 2.15 + vec2(17.1, 31.7);
          amp *= 0.48;
        }
        return v;
      }

      // Multi-octave animated capillary micro-ripples for crisp sunlight sparkles on calm water
      vec3 getRippleNormal(vec2 p, float t, float distFade) {
        float e = 0.22;
        vec2 p1 = p * 0.36 + vec2(t * 0.32, t * 0.20);
        vec2 p2 = p * 0.68 + vec2(-t * 0.26, t * 0.30);
        vec2 p3 = p * 1.35 + vec2(t * 0.42, -t * 0.36);

        float h0 =
          sin(p1.x * 1.9 + p1.y * 1.1) * 0.28 +
          cos(p2.x * 1.4 - p2.y * 2.1) * 0.22 +
          (noise2D(p3) - 0.5) * 0.32;
        float hx =
          sin((p1.x + e) * 1.9 + p1.y * 1.1) * 0.28 +
          cos((p2.x + e) * 1.4 - p2.y * 2.1) * 0.22 +
          (noise2D(p3 + vec2(e * 1.35, 0.0)) - 0.5) * 0.32;
        float hz =
          sin(p1.x * 1.9 + (p1.y + e) * 1.1) * 0.28 +
          cos(p2.x * 1.4 - (p2.y + e) * 2.1) * 0.22 +
          (noise2D(p3 + vec2(0.0, e * 1.35)) - 0.5) * 0.32;

        float strength = 0.11 * distFade;
        return normalize(vec3((h0 - hx) * strength, 1.0, (h0 - hz) * strength));
      }

      // Sample realistic atmospheric tropical sky + clouds for crisp Fresnel ocean reflections
      vec3 sampleTropicalSky(vec3 dir, vec3 sunDir, float t) {
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 horizon = vec3(0.76, 0.89, 0.96);
        vec3 midSky = vec3(0.28, 0.62, 0.90);
        vec3 zenith = vec3(0.08, 0.34, 0.74);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.30, h));
        col = mix(col, zenith, smoothstep(0.26, 0.86, h));

        // Warm Mie forward-scattering toward the sun near the horizon
        vec2 hDir = normalize(dir.xz + vec2(0.0001));
        vec2 sDir = normalize(sunDir.xz + vec2(0.0001));
        float sunAz = pow(max(dot(hDir, sDir), 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.45, h));
        col = mix(col, vec3(0.98, 0.86, 0.68), sunAz * 0.36);

        // Soft reflected cloud luminance
        if (dir.y > 0.03) {
          vec2 cUv = dir.xz / (dir.y + 0.16) * 0.85 + vec2(t * 0.012, -t * 0.005);
          float cN = fbmFoam(cUv * 1.4);
          float cMask = smoothstep(0.48, 0.78, cN) * smoothstep(0.03, 0.25, dir.y);
          col = mix(col, vec3(0.96, 0.97, 0.99), cMask * 0.48);
        }

        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 36.0) * 0.62;
        col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9985, 0.9996, sunAmt) * 1.1;
        return col;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float waterDepth = max(0.0, vWorldPos.y - vGroundY);

        // Soften far capillary ripples to prevent shimmering aliasing on distant horizon
        float distFade = 1.0 - smoothstep(140.0, 620.0, vDistCam);
        vec3 sunDir = normalize(uSunDir);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Combine true 3D Gerstner macro-normal with animated fragment micro-ripples (skip extra noise in fast mode)
        vec3 N = vWaveNormal;
        if (uQuality > 0.5) {
          vec3 microN = getRippleNormal(p, uTime, 0.35 + 0.65 * distFade);
          N = normalize(vec3(
            vWaveNormal.x + microN.x * 0.72,
            vWaveNormal.y,
            vWaveNormal.z + microN.z * 0.72
          ));
        }

        // === UNDERWATER VIEWING FROM BELOW (WHEN DIVING!) ===
        if (!gl_FrontFacing) {
          vec3 Ndown = -N;
          float ndotv = max(dot(Ndown, viewDir), 0.0);
          float snellWindow = smoothstep(0.32, 0.78, ndotv);
          float underCaustic = uQuality > 0.5 ? fbmFoam(p * 0.36 + vec2(uTime * 0.7, -uTime * 0.55)) : 0.45;
          vec3 deepUnder = vec3(0.04, 0.31, 0.44);
          vec3 brightWindow = vec3(0.38, 0.84, 0.92) + vec3(0.25, 0.35, 0.3) * underCaustic;
          vec3 underCol = mix(deepUnder, brightWindow, snellWindow);
          float fogFactor = 1.0 - exp(-pow(vDistCam * uFogDensity, 2.0));
          underCol = mix(underCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(underCol, 0.88);
          return;
        }

        // === 1. REAL BEER-LAMBERT WATER DEPTH COLOR GRADIENT ===
        vec3 shallowSandWater = vec3(0.22, 0.76, 0.74);
        vec3 turquoiseLagoon  = vec3(0.05, 0.56, 0.68);
        vec3 midOceanBlue     = vec3(0.02, 0.34, 0.56);
        vec3 deepCobalt       = vec3(0.012, 0.16, 0.34);

        float tTurq = smoothstep(0.15, 2.2, waterDepth);
        float tMid  = smoothstep(1.8, 5.2, waterDepth);
        float tDeep = smoothstep(4.2, 8.8, waterDepth);

        vec3 waterBody = mix(shallowSandWater, turquoiseLagoon, tTurq);
        waterBody = mix(waterBody, midOceanBlue, tMid);
        waterBody = mix(waterBody, deepCobalt, tDeep);

        // Sunlit dancing caustics visible through shallow coastal & lagoon water (high quality)
        if (uQuality > 0.5) {
          float shallowVis = 1.0 - smoothstep(0.2, 4.4, waterDepth);
          float c1 = noise2D(p * 0.55 + vec2(uTime * 0.85, uTime * 0.42));
          float c2 = noise2D(p * 0.85 - vec2(uTime * 0.62, -uTime * 0.74));
          float causticPattern = pow(clamp(1.0 - abs(c1 - c2) * 2.4, 0.0, 1.0), 3.0);
          waterBody += vec3(0.26, 0.44, 0.42) * causticPattern * shallowVis * 0.65;
        }

        // === 2. SUBSURFACE EMERALD SUNLIGHT SCATTERING THROUGH WAVE CRESTS! ===
        float sssView = pow(clamp(dot(viewDir, -sunDir + N * 0.45), 0.0, 1.0), 3.0);
        float crestHeight = smoothstep(0.08, 0.85, vCrest + max(0.0, vWorldPos.y) * 0.45);
        float sssGlow = (0.35 + 0.65 * sssView) * crestHeight * (0.45 + 0.55 * (1.0 - tDeep * 0.5));
        waterBody += vec3(0.06, 0.56, 0.52) * sssGlow * 0.55;

        float ndotl = clamp(dot(N, sunDir), 0.0, 1.0);
        waterBody *= (0.64 + 0.46 * ndotl);

        // === 3. SCHLICK FRESNEL SKY REFLECTION + SPARKLING SUN SPECULAR ===
        float ndotv = max(dot(N, viewDir), 0.001);
        float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 4.2);
        vec3 reflDir = reflect(-viewDir, N);
        reflDir.y = max(0.02, reflDir.y);
        vec3 skyRefl = uQuality > 0.5
          ? sampleTropicalSky(reflDir, sunDir, uTime)
          : mix(vec3(0.76, 0.89, 0.96), vec3(0.14, 0.45, 0.82), smoothstep(0.0, 0.7, reflDir.y));

        vec3 col = mix(waterBody, skyRefl, clamp(fresnel * 0.76, 0.0, 0.78));

        vec3 halfVec = normalize(sunDir + viewDir);
        float ndoth = max(dot(N, halfVec), 0.0);
        float sunSparkle = pow(ndoth, 280.0) * 2.8;
        float sunSheen = pow(ndoth, 34.0) * 0.34;
        col += vec3(1.0, 0.96, 0.86) * (sunSparkle + sunSheen);

        // === 4. ROLLING COASTAL SURF FOAM + OPEN-OCEAN WAVE WHITECAPS ===
        float foamTex = uQuality > 0.5
          ? fbmFoam(p * 0.36 + vec2(uTime * 0.48, -uTime * 0.35))
          : noise2D(p * 0.36 + vec2(uTime * 0.48, -uTime * 0.35));
        float fineFoam = uQuality > 0.5 ? noise2D(p * 1.45 - vec2(uTime * 0.9, uTime * 0.6)) : foamTex;

        float surfZone = 1.0 - smoothstep(0.05, 1.95, waterDepth);
        float surfWave = sin(waterDepth * 6.8 - uTime * 2.8 + foamTex * 3.6);
        float surfLines = smoothstep(0.32, 0.86, surfWave) * surfZone;
        float beachLip = (1.0 - smoothstep(0.0, 0.38, waterDepth)) * smoothstep(0.28, 0.65, foamTex + 0.25);

        float crestFoamMask = smoothstep(0.46, 0.86, vCrest + (foamTex - 0.5) * 0.36) * smoothstep(1.2, 3.2, waterDepth);
        float whitecap = crestFoamMask * smoothstep(0.34, 0.74, foamTex * 0.7 + fineFoam * 0.45) * 0.82;

        float totalFoam = clamp(max(max(surfLines * 0.78, beachLip * 0.92), whitecap), 0.0, 0.95);
        vec3 foamColor = vec3(0.95, 0.98, 1.0) * (0.82 + 0.18 * ndotl);
        col = mix(col, foamColor, totalFoam);

        // === 5. NATURAL DEPTH ALPHA + SEAMLESS HORIZON FOG ===
        float edgeAlpha = ${isOuterSkirt ? '0.96' : 'smoothstep(0.0, 0.24, waterDepth)'};
        float bodyAlpha = mix(0.68, 0.95, smoothstep(0.2, 3.8, waterDepth));
        float finalAlpha = clamp(max(edgeAlpha * bodyAlpha, totalFoam * 0.94), 0.0, 0.97);

        float fogFactor = 1.0 - exp(-pow(vDistCam * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, finalAlpha);
      }
    `,
  });
}

export function buildTerrainAndOcean(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  sunDir?: THREE.Vector3,
  theme: 'bermuda' | 'vale' | 'terra' | 'aurora' = 'bermuda',
): TerrainVisuals {
  const group = new THREE.Group();
  group.name = 'BermudaTerrain';

  // 1. Giant Wide Sculpted Island Terrain Mesh (1120m x 1120m)
  const size = WORLD_HALF_SIZE * 2;
  const segs = isSoftwareGl ? 128 : 160; // perf: 220 gerava ~97k tris so de chao
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  const cDeepSeabed = new THREE.Color(0x285662);
  const cShallowSand = new THREE.Color(0xc5b283);
  const cWetSand = new THREE.Color(0xbfa472);
  const cBeachSand = new THREE.Color(0xedd9a9);
  // Vale da Brasa: cinza, basalto e terra queimada (mesma geometria otimizada)
  // Terra Nova: parque verde vivo + concreto claro de cidade moderna
  const cLowGrass = new THREE.Color(theme === 'vale' ? 0x6b5a3e : (theme === 'terra' || theme === 'aurora') ? 0x3f9e4d : 0x4f8636);
  const cHighGrass = new THREE.Color(theme === 'vale' ? 0x4c3a2c : (theme === 'terra' || theme === 'aurora') ? 0x2f7d3e : 0x3d6d2b);
  const cPeakGrass = new THREE.Color(theme === 'vale' ? 0x8a6a44 : (theme === 'terra' || theme === 'aurora') ? 0x6fbf5a : 0x638a40);
  const cMountainRock = new THREE.Color(theme === 'vale' ? 0x3a3330 : (theme === 'terra' || theme === 'aurora') ? 0x94a3b8 : 0x767066);
  const cDirtTrail = new THREE.Color(theme === 'vale' ? 0x9a7a52 : (theme === 'terra' || theme === 'aurora') ? 0xd6c9a8 : 0xb89668);
  const cAsphaltShoulder = new THREE.Color(0x484d52);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    let y = getTerrainHeight(x, z);
    const n = getTerrainNormal(x, z);
    const road = getRoadInfo(x, z);

    if (road.edgeBlend > 0 && !road.isDirt && y > WATER_LEVEL + 0.8) {
      y -= road.edgeBlend * 0.14;
    }
    posAttr.setY(i, y);

    if (y < WATER_LEVEL - 1.4) {
      const depthT = Math.min(1, Math.abs(y + 1.4) / 6.5);
      tmpColor.copy(cShallowSand).lerp(cDeepSeabed, depthT);
    } else if (y < 0.55) {
      // Darkened damp wet-sand band right where waves wash onto the shore!
      const t = Math.max(0, Math.min(1, (y + 1.4) / 1.95));
      tmpColor.copy(cShallowSand).lerp(cWetSand, t);
    } else if (y < 1.95) {
      const t = Math.max(0, Math.min(1, (y - 0.55) / 1.4));
      tmpColor.copy(cWetSand).lerp(cBeachSand, t);
    } else {
      const elevT = Math.max(0, Math.min(1, (y - 1.95) / 11));
      tmpColor.copy(cLowGrass).lerp(cHighGrass, elevT * 0.58);
      if (y > 9.5) {
        tmpColor.lerp(cPeakGrass, Math.min(1, (y - 9.5) / 5.5));
      }
      const mottle =
        Math.sin(x * 0.055) * Math.cos(z * 0.062) * 0.048 +
        Math.sin((x + z) * 0.13) * 0.025;
      tmpColor.offsetHSL(mottle * 0.35, 0.04, mottle);

      if (n.y < 0.88 || y > 13.8) {
        const slopeT = n.y < 0.88 ? Math.min(1, (0.88 - n.y) / 0.16) : 0;
        const altT = y > 13.8 ? Math.min(1, (y - 13.8) / 3.5) : 0;
        const rockT = Math.max(slopeT * 0.85, altT * 0.45);
        tmpColor.lerp(cMountainRock, rockT);
      }

      if (road.edgeBlend > 0) {
        tmpColor.lerp(road.isDirt ? cDirtTrail : cAsphaltShoulder, road.edgeBlend * 0.88);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.terrainGrassAlbedo,
    bumpMap: textures.terrainDetailBump,
    bumpScale: 0.28,
    roughness: 0.9,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. SEAMLESS 5-VERTEX SKIRTED ASPHALT ROADS + CLEAN CIRCULAR JUNCTION APRONS
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltRoadAlbedo,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.14,
    roughness: 0.78,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const roadPadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltPadAlbedo,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.13,
    roughness: 0.8,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });

  const roadGroup = new THREE.Group();
  roadGroup.name = 'AsphaltRoads';

  const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));
  const nodeDegrees = new Map<string, number>();
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isDirt) continue;
    if (theme !== 'bermuda' && (seg.from?.startsWith('park') || seg.to?.startsWith('park'))) continue;
    if (seg.from) nodeDegrees.set(seg.from, (nodeDegrees.get(seg.from) ?? 0) + 1);
    if (seg.to) nodeDegrees.set(seg.to, (nodeDegrees.get(seg.to) ?? 0) + 1);
  }

  for (const seg of ROAD_SEGMENTS) {
    if (seg.isDirt) continue;
    if (theme !== 'bermuda' && (seg.from?.startsWith('park') || seg.to?.startsWith('park'))) continue;
    const rawDx = seg.x2 - seg.x1;
    const rawDz = seg.z2 - seg.z1;
    const rawLen = Math.hypot(rawDx, rawDz);
    if (rawLen < 2) continue;

    const dirX = rawDx / rawLen;
    const dirZ = rawDz / rawLen;

    const fromNode = seg.from ? nodeMap.get(seg.from) : undefined;
    const toNode = seg.to ? nodeMap.get(seg.to) : undefined;
    const trimStart =
      fromNode && (nodeDegrees.get(fromNode.id) ?? 0) >= 2 ? (fromNode.padRadius ?? 6.2) * 0.56 : 0;
    const trimEnd =
      toNode && (nodeDegrees.get(toNode.id) ?? 0) >= 2 ? (toNode.padRadius ?? 6.2) * 0.56 : 0;

    if (rawLen - trimStart - trimEnd < 2.0) continue;

    const sx1 = seg.x1 + dirX * trimStart;
    const sz1 = seg.z1 + dirZ * trimStart;
    const sx2 = seg.x2 - dirX * trimEnd;
    const sz2 = seg.z2 - dirZ * trimEnd;
    const dx = sx2 - sx1;
    const dz = sz2 - sz1;
    const length = Math.hypot(dx, dz);

    const steps = Math.max(14, Math.ceil(length / 2.6));
    const perpX = -dirZ;
    const perpZ = dirX;
    const hw = seg.halfWidth;
    const skirtW = hw + 0.95;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = sx1 + dx * t;
      const cz = sz1 + dz * t;

      const slx = cx - perpX * skirtW;
      const slz = cz - perpZ * skirtW;
      const lx = cx - perpX * hw;
      const lz = cz - perpZ * hw;
      const rx = cx + perpX * hw;
      const rz = cz + perpZ * hw;
      const srx = cx + perpX * skirtW;
      const srz = cz + perpZ * skirtW;

      const hSL = getTerrainHeight(slx, slz);
      const hL = getTerrainHeight(lx, lz);
      const hC = getTerrainHeight(cx, cz);
      const hR = getTerrainHeight(rx, rz);
      const hSR = getTerrainHeight(srx, srz);

      const roadLevel = Math.max(WATER_LEVEL + 0.6, hC, (hL + hR) * 0.5) + 0.11;
      const ySL = Math.min(hSL - 0.36, roadLevel - 0.38);
      const yL = Math.max(hL + 0.05, roadLevel - 0.03);
      const yC = Math.max(hC + 0.11, roadLevel + 0.03);
      const yR = Math.max(hR + 0.05, roadLevel - 0.03);
      const ySR = Math.min(hSR - 0.36, roadLevel - 0.38);

      positions.push(slx, ySL, slz, lx, yL, lz, cx, yC, cz, rx, yR, rz, srx, ySR, srz);
      const vCoord = (t * length) / 11;
      uvs.push(0.01, vCoord, 0.06, vCoord, 0.5, vCoord, 0.94, vCoord, 0.99, vCoord);

      if (s < steps) {
        const i0 = s * 5;
        for (let k = 0; k < 4; k++) {
          const a = i0 + k;
          const b = i0 + k + 1;
          const c = i0 + k + 5;
          const d = i0 + k + 6;
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeo.setIndex(indices);
    rGeo.computeVertexNormals();

    const rMesh = new THREE.Mesh(rGeo, roadMat);
    rMesh.receiveShadow = true;
    rMesh.renderOrder = 1;
    roadGroup.add(rMesh);
  }

  for (const node of ROAD_NODES) {
    if (theme !== 'bermuda' && node.id.startsWith('park')) continue;
    if ((nodeDegrees.get(node.id) ?? 0) < 2) continue;
    const hCenter = getTerrainHeight(node.x, node.z);
    if (hCenter < WATER_LEVEL + 0.6) continue;
    const radius = node.padRadius ?? 6.2;

    const discGeo = new THREE.CircleGeometry(radius, 22);
    discGeo.rotateX(-Math.PI / 2);
    const pAttr = discGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pAttr.count; k++) {
      const vx = node.x + pAttr.getX(k);
      const vz = node.z + pAttr.getZ(k);
      const hy = Math.max(hCenter, getTerrainHeight(vx, vz));
      pAttr.setY(k, hy + 0.16 - hCenter);
    }
    discGeo.computeVertexNormals();
    const padMesh = new THREE.Mesh(discGeo, roadPadMat);
    padMesh.position.set(node.x, hCenter, node.z);
    padMesh.receiveShadow = true;
    padMesh.renderOrder = 2;
    roadGroup.add(padMesh);
  }

  mergeStaticGroupMeshes(roadGroup, undefined, 160);
  group.add(roadGroup);

  // 3. DUAL-RESOLUTION REALISTIC GERSTNER-WAVE TROPICAL OCEAN!
  // High-density inner ocean sheet (1180m x 1180m, 160x160 / 240x240) with exact baked seabed heights for
  // true 3D rolling waves, beach surf foam, whitecaps, turquoise depth absorption & crisp sky reflections!
  const activeSunDir = (sunDir ?? new THREE.Vector3(0.58, 0.42, -0.695)).clone().normalize();
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: activeSunDir },
    uFogColor: { value: new THREE.Color(0xc4e2f2) },
    uFogDensity: { value: 0.00086 },
    uQuality: { value: 1.0 },
  };

  const innerSize = WORLD_HALF_SIZE * 2 + 60; // 1180m covers entire island, lagoon, Oil Rig & Sentosa!
  const innerSegs = isSoftwareGl ? 156 : 236;
  const innerOceanGeo = new THREE.PlaneGeometry(innerSize, innerSize, innerSegs, innerSegs);
  innerOceanGeo.rotateX(-Math.PI / 2);

  // Bake exact terrain/seabed elevation per ocean vertex for accurate shore foam & depth absorption!
  const innerPos = innerOceanGeo.attributes.position as THREE.BufferAttribute;
  const innerGroundY = new Float32Array(innerPos.count);
  for (let i = 0; i < innerPos.count; i++) {
    innerGroundY[i] = getTerrainHeight(innerPos.getX(i), innerPos.getZ(i));
  }
  innerOceanGeo.setAttribute('aGroundY', new THREE.BufferAttribute(innerGroundY, 1));

  const innerOceanMat = createRealisticOceanMaterial(waterUniforms, false);
  const waterMesh = new THREE.Mesh(innerOceanGeo, innerOceanMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.renderOrder = 3;
  group.add(waterMesh);

  // Seamless outer deep-ocean horizon skirt (extends 3400m x 3400m out to the horizon with zero cutoffs!)
  const outerSize = 3400;
  const outerHalf = outerSize * 0.5;
  const innerHalf = innerSize * 0.5 - 2;
  const skirtShape = new THREE.Shape();
  skirtShape.moveTo(-outerHalf, -outerHalf);
  skirtShape.lineTo(outerHalf, -outerHalf);
  skirtShape.lineTo(outerHalf, outerHalf);
  skirtShape.lineTo(-outerHalf, outerHalf);
  skirtShape.closePath();

  const innerHole = new THREE.Path();
  innerHole.moveTo(-innerHalf, -innerHalf);
  innerHole.lineTo(-innerHalf, innerHalf);
  innerHole.lineTo(innerHalf, innerHalf);
  innerHole.lineTo(innerHalf, -innerHalf);
  innerHole.closePath();
  skirtShape.holes.push(innerHole);

  const outerGeo = new THREE.ShapeGeometry(skirtShape, 12);
  outerGeo.rotateX(-Math.PI / 2);
  const outerGroundY = new Float32Array(outerGeo.attributes.position.count).fill(-9.0);
  outerGeo.setAttribute('aGroundY', new THREE.BufferAttribute(outerGroundY, 1));

  const outerOceanMat = createRealisticOceanMaterial(waterUniforms, true);
  const outerWaterMesh = new THREE.Mesh(outerGeo, outerOceanMat);
  outerWaterMesh.position.y = WATER_LEVEL;
  outerWaterMesh.renderOrder = 3;
  group.add(outerWaterMesh);

  // 4. Sunlit Volumetric-Look 3D Cumulus Cloud Banks (1-draw-call instanced soft billboards)
  const cloudUniforms = {
    uTime: { value: 0 },
    uMap: { value: textures.cloudPuffTexture },
    uSunDir: { value: activeSunDir },
    uFogColor: { value: new THREE.Color(0xc4e2f2) },
    uFogDensity: { value: 0.00086 },
  };

  interface CloudBankSpec {
    x: number;
    y: number;
    z: number;
    scale: number;
    speed: number;
  }
  const cloudBanks: CloudBankSpec[] = [
    { x: -460, y: 112, z: -310, scale: 1.15, speed: 1.45 },
    { x: -180, y: 124, z: -360, scale: 1.35, speed: 1.2 },
    { x: 165, y: 118, z: -335, scale: 1.25, speed: 1.55 },
    { x: 460, y: 126, z: -275, scale: 1.18, speed: 1.3 },
    { x: -520, y: 108, z: -45, scale: 1.22, speed: 1.5 },
    { x: -245, y: 134, z: -85, scale: 1.12, speed: 1.15 },
    { x: 60, y: 138, z: -135, scale: 1.32, speed: 1.25 },
    { x: 350, y: 116, z: -65, scale: 1.28, speed: 1.4 },
    { x: -395, y: 115, z: 165, scale: 1.24, speed: 1.35 },
    { x: -85, y: 128, z: 195, scale: 1.34, speed: 1.22 },
    { x: 245, y: 122, z: 155, scale: 1.18, speed: 1.48 },
    { x: 515, y: 114, z: 210, scale: 1.15, speed: 1.32 },
    { x: -290, y: 132, z: 385, scale: 1.28, speed: 1.18 },
    { x: 115, y: 125, z: 410, scale: 1.36, speed: 1.38 },
    { x: 425, y: 130, z: 365, scale: 1.2, speed: 1.26 },
  ];

  // Sculpt each cloud bank from 7 overlapping soft cumulus lobes (flat base + billowy dome!)
  const lobeLayout: Array<[number, number, number, number, number, number, number]> = [
    // dx, dy, dz, width, height, roll, altShade (0=base, 1=sunlit crown)
    [0, 3.5, 0, 74, 44, 0.04, 0.85],
    [-26, -2.5, 4, 58, 34, -0.14, 0.42],
    [28, -2.0, -3, 56, 33, 0.16, 0.48],
    [-12, 10.5, -5, 50, 34, 0.08, 0.96],
    [15, 8.5, 6, 48, 32, -0.1, 0.92],
    [-46, -5.5, -2, 42, 24, -0.22, 0.25],
    [47, -5.0, 3, 44, 25, 0.2, 0.28],
  ];

  const puffCount = cloudBanks.length * lobeLayout.length;
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseQuad.index;
  instGeo.attributes.position = baseQuad.attributes.position;
  instGeo.attributes.uv = baseQuad.attributes.uv;
  instGeo.instanceCount = puffCount;

  const aCenterArr = new Float32Array(puffCount * 3);
  const aParamsArr = new Float32Array(puffCount * 4);
  const aShadeArr = new Float32Array(puffCount * 2);

  let pIdx = 0;
  for (let bi = 0; bi < cloudBanks.length; bi++) {
    const bank = cloudBanks[bi];
    for (let li = 0; li < lobeLayout.length; li++) {
      const [ox, oy, oz, w, h, roll, alt] = lobeLayout[li];
      const jitter = ((bi * 17 + li * 31) % 11) - 5;
      aCenterArr[pIdx * 3] = bank.x + ox * bank.scale + jitter * 1.1;
      aCenterArr[pIdx * 3 + 1] = bank.y + oy * bank.scale;
      aCenterArr[pIdx * 3 + 2] = bank.z + oz * bank.scale + jitter * 0.7;

      aParamsArr[pIdx * 4] = w * bank.scale;
      aParamsArr[pIdx * 4 + 1] = h * bank.scale;
      aParamsArr[pIdx * 4 + 2] = roll + jitter * 0.03;
      aParamsArr[pIdx * 4 + 3] = bank.speed;

      aShadeArr[pIdx * 2] = alt;
      aShadeArr[pIdx * 2 + 1] = 0.72 + ((li % 3) * 0.08);
      pIdx++;
    }
  }
  baseQuad.dispose();

  instGeo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(aCenterArr, 3));
  instGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(aParamsArr, 4));
  instGeo.setAttribute('aShade', new THREE.InstancedBufferAttribute(aShadeArr, 2));

  const cloudShaderMat = new THREE.ShaderMaterial({
    uniforms: cloudUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec3 aCenter;
      attribute vec4 aParams;
      attribute vec2 aShade;

      varying vec2 vUv;
      varying float vAlt;
      varying float vOpacity;
      varying float vWrapFade;
      varying float vDistCam;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vAlt = aShade.x;
        vOpacity = aShade.y;

        vec3 worldCenter = aCenter;
        worldCenter.x = mod(worldCenter.x + uTime * aParams.w + 760.0, 1520.0) - 760.0;
        vWrapFade = 1.0 - smoothstep(580.0, 740.0, abs(worldCenter.x));
        vWorldPos = worldCenter;

        vec4 mvPos = viewMatrix * vec4(worldCenter, 1.0);
        float c = cos(aParams.z);
        float s = sin(aParams.z);
        vec2 scaled = position.xy * aParams.xy;
        vec2 rotPos = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
        mvPos.xy += rotPos;

        vDistCam = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vUv;
      varying float vAlt;
      varying float vOpacity;
      varying float vWrapFade;
      varying float vDistCam;
      varying vec3 vWorldPos;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vOpacity * vWrapFade;
        if (alpha < 0.015) discard;

        // Sunlit warm cloud crown vs cool atmospheric blue-slate belly
        float heightLit = clamp(vAlt * 0.52 + vUv.y * 0.62, 0.0, 1.0);
        vec3 cloudBottom = vec3(0.57, 0.70, 0.86);
        vec3 cloudTop = vec3(1.0, 0.985, 0.95);
        vec3 cloudCol = mix(cloudBottom, cloudTop, smoothstep(0.18, 0.86, heightLit));

        // Mie forward-scattering silver lining when cloud drifts toward the sun!
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float sunForward = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 6.0);
        float rimGlow = (1.0 - smoothstep(0.25, 0.72, tex.a)) * sunForward;
        cloudCol += vec3(1.0, 0.93, 0.78) * (sunForward * 0.24 + rimGlow * 0.55);

        // Seamless tropical horizon aerial-perspective fog
        float fogFactor = 1.0 - exp(-pow(vDistCam * uFogDensity * 0.52, 2.0));
        cloudCol = mix(cloudCol, uFogColor, clamp(fogFactor, 0.0, 0.82));

        gl_FragColor = vec4(cloudCol, alpha * 0.88);
      }
    `,
  });

  const cloudMesh = new THREE.Mesh(instGeo, cloudShaderMat);
  cloudMesh.name = 'SkyClouds';
  cloudMesh.frustumCulled = false;
  cloudMesh.renderOrder = 2;
  group.add(cloudMesh);

  return {
    group,
    waterMesh,
    updateWater: (elapsed: number, fogColor?: THREE.Color, fogDensity?: number) => {
      waterUniforms.uTime.value = elapsed;
      cloudUniforms.uTime.value = elapsed;
      if (fogColor) {
        waterUniforms.uFogColor.value.copy(fogColor);
        cloudUniforms.uFogColor.value.copy(fogColor);
      }
      if (fogDensity !== undefined) {
        waterUniforms.uFogDensity.value = fogDensity;
        cloudUniforms.uFogDensity.value = fogDensity;
      }
    },
    setQuality: (realistic: boolean) => {
      waterUniforms.uQuality.value = realistic ? 1.0 : 0.0;
    },
  };
}
