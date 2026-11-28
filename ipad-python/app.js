/**
 * IPL Player Auction 3D — Standalone Vanilla JS + Native WebGL Broadcast Arena (iPad CodePad Edition)
 * Zero external dependencies. No AI, no teams/franchises, no countdown timer or autosell.
 * Part 1: Full-Viewport Native WebGL 3D IPL Auction Hall, Curved Live LED Jumbotron,
 * Tiered Gold/Navy Stage, Sculpted Podium & Gavel, Overhead Volumetric Spotlights,
 * Dynamic Semicircle of 3D Bidder Desks with Raising Paddles, and Interactive 3D Orbit Camera.
 */

(function () {
  "use strict";

  const SESSION_KEY = "ipl_simple_auction_ipad_v3";
  const THEME_STORAGE_KEY = "ipl_auction_theme_v1";

  function loadSavedTheme() {
    try {
      const t = localStorage.getItem(THEME_STORAGE_KEY);
      if (t === "light" || t === "dark" || t === "amoled") return t;
    } catch (_) {}
    return "dark";
  }

  const SAMPLE_CSV =
    "name,role,country,rating,matches,runs,strike_rate,wickets,economy,is_star,specialty\n" +
    "Virat Kohli,Batsman,India,96,252,8004,132.0,4,8.8,true,Top-Order Chase Master\n" +
    "Jasprit Bumrah,Bowler,India,96,133,69,62.7,165,7.3,true,All-Phase Pace Ace\n" +
    "Ashutosh Sharma,Batsman,India,82,11,189,167.3,0,0,false,Uncapped Death-Overs Finisher\n" +
    "Yash Dayal,Bowler,India,84,28,0,0,28,9.35,false,Left-Arm Swing Bowler\n";

  const SAMPLE_JSON = JSON.stringify(
    [
      { name: "Virat Kohli", role: "Batsman", country: "India", rating: 96, matches: 252, runs: 8004, strike_rate: 132.0, wickets: 4, economy: 8.8, is_star: true, specialty: "Top-Order Chase Master" },
      { name: "Jasprit Bumrah", role: "Bowler", country: "India", rating: 96, matches: 133, runs: 69, strike_rate: 62.7, wickets: 165, economy: 7.3, is_star: true, specialty: "All-Phase Pace Ace" },
      { name: "Ashutosh Sharma", role: "Batsman", country: "India", rating: 82, matches: 11, runs: 189, strike_rate: 167.3, wickets: 0, economy: 0, is_star: false, specialty: "Uncapped Death-Overs Finisher" },
      { name: "Yash Dayal", role: "Bowler", country: "India", rating: 84, matches: 28, runs: 0, strike_rate: 0, wickets: 28, economy: 9.35, is_star: false, specialty: "Left-Arm Swing Bowler" }
    ],
    null,
    2
  );

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && obj.roomCode ? obj : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(sess) {
    try {
      if (!sess) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    } catch (_) {}
  }

  const stored = loadSession();
  const initialTheme = loadSavedTheme();
  document.documentElement.setAttribute("data-theme", initialTheme);

  const appState = {
    session: stored,
    theme: initialTheme,
    overview: null,
    room: null,
    subView: (stored && stored.subView) || "LIVE",
    soundEnabled: true,
    cinemaMode: false,
    cameraPreset: "WIDE",
    sidebarTab: "BIDS",
    showLobbyPoolSettings: false,
    showHostBidPanel: false,
    pasteMode: "csv",
    lobbyNewBidderName: "",
    customBidBidderId: "",
    customBidUnit: "Cr",
    customBidValue: "",
    queueFilter: "ALL",
    queueSearch: "",
    hostRefSearch: "",
    hostRefSelectedId: "",
    showcaseNextId: "",
    hostCustomName: "",
    hostCustomRole: "Batsman",
    listsDrawerOpen: false,
    expandedBidderId: "",
    tradeFromId: "",
    tradeToId: "",
    tradeGiveIds: [],
    tradeWantIds: [],
    tradeCashMode: "NONE",
    tradeCashValue: "",
    tradeCashUnit: "Cr",
    lastEventId: 0,
    lastShowcaseKey: "",
    lastMainSig: "",
    lastShowcaseSig: "",
    lastDrawerSig: "",
    pollInFlight: false,
    autoDirector: true,
    demoMode: false,
    demoAutoPlay: false,
    demoTimer: null,
    hostRefRole: "ALL",
    hostPushBasePrice: "",
    customBasePriceInput: "",
    customBasePriceUnit: "L",
    drawerSearch: "",
    listsSearch: "",
    showControlsDrawer: false,
    showCustomBidBar: false,
    leftPanelTab: "",
    rightToolTab: "",
    demoToolsOpen: false,
  };

  // ==================== HELPERS ====================
  function formatINR(crores) {
    const val = Math.round(Number(crores || 0) * 100) / 100;
    const sign = val < 0 ? "-" : "";
    const abs = Math.abs(val);
    if (abs < 1) return sign + "\u20B9" + Math.round(abs * 100) + " L";
    return sign + "\u20B9" + abs.toFixed(2) + " Cr";
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isStar(p) {
    return Boolean(p.isStar) || Number(p.rating) >= 88;
  }

  function hexToRgb01(hex) {
    const clean = String(hex || "#F5C451").replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    if (!Number.isFinite(n)) return [0.96, 0.77, 0.32];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // ==================== NATIVE WEBGL 3D IPL BROADCAST ARENA ENGINE ====================
  const Arena3D = (function () {
    // Pre-allocated Matrix4 utilities (zero GC inside render loop)
    const M4 = {
      create: () => new Float32Array(16),
      identity(out) {
        out.fill(0);
        out[0] = out[5] = out[10] = out[15] = 1;
        return out;
      },
      perspective(out, fovy, aspect, near, far) {
        const f = 1.0 / Math.tan(fovy / 2);
        out.fill(0);
        out[0] = f / aspect;
        out[5] = f;
        out[10] = (far + near) / (near - far);
        out[11] = -1;
        out[14] = (2 * far * near) / (near - far);
        return out;
      },
      lookAt(out, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
        let zx = ex - cx, zy = ey - cy, zz = ez - cz;
        let len = Math.hypot(zx, zy, zz) || 1;
        zx /= len; zy /= len; zz /= len;
        let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
        len = Math.hypot(xx, xy, xz) || 1;
        xx /= len; xy /= len; xz /= len;
        const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
        out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
        out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
        out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
        out[12] = -(xx * ex + xy * ey + xz * ez);
        out[13] = -(yx * ex + yy * ey + yz * ez);
        out[14] = -(zx * ex + zy * ey + zz * ez);
        out[15] = 1;
        return out;
      },
      multiply(out, a, b) {
        const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
        const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
        const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
        const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
        for (let i = 0; i < 4; i++) {
          const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
          out[i * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
          out[i * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
          out[i * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
          out[i * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
        }
        return out;
      },
      compose(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
        const cx = Math.cos(rx), sxr = Math.sin(rx);
        const cy = Math.cos(ry), syr = Math.sin(ry);
        const cz = Math.cos(rz), szr = Math.sin(rz);
        // R = Ry * Rx * Rz
        const r00 = cy * cz + syr * sxr * szr;
        const r01 = cx * szr;
        const r02 = -syr * cz + cy * sxr * szr;
        const r10 = -cy * szr + syr * sxr * cz;
        const r11 = cx * cz;
        const r12 = syr * szr + cy * sxr * cz;
        const r20 = syr * cx;
        const r21 = -sxr;
        const r22 = cy * cx;
        out[0] = r00 * sx; out[1] = r01 * sx; out[2] = r02 * sx; out[3] = 0;
        out[4] = r10 * sy; out[5] = r11 * sy; out[6] = r12 * sy; out[7] = 0;
        out[8] = r20 * sz; out[9] = r21 * sz; out[10] = r22 * sz; out[11] = 0;
        out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
        return out;
      },
    };

    // Procedural Geometry Builders (indexed triangle meshes with normals + UVs)
    function buildBox() {
      const p = [], n = [], uv = [], idx = [];
      const faces = [
        { n: [0, 0, 1], v: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
        { n: [0, 0, -1], v: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
        { n: [0, 1, 0], v: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
        { n: [0, -1, 0], v: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
        { n: [1, 0, 0], v: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
        { n: [-1, 0, 0], v: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
      ];
      faces.forEach((f, fi) => {
        const base = fi * 4;
        f.v.forEach((v, vi) => {
          p.push(v[0], v[1], v[2]);
          n.push(f.n[0], f.n[1], f.n[2]);
          uv.push(vi === 1 || vi === 2 ? 1 : 0, vi >= 2 ? 1 : 0);
        });
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    }

    function buildCylinder(rTop, rBot, segs, capped) {
      const p = [], n = [], uv = [], idx = [];
      const slope = rBot - rTop;
      const ny = slope / Math.hypot(1, slope);
      const nr = 1 / Math.hypot(1, slope);
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        p.push(ca * rTop, 0.5, sa * rTop);
        n.push(ca * nr, ny, sa * nr);
        uv.push(u, 1);
        p.push(ca * rBot, -0.5, sa * rBot);
        n.push(ca * nr, ny, sa * nr);
        uv.push(u, 0);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      if (capped) {
        const topCenter = p.length / 3;
        p.push(0, 0.5, 0); n.push(0, 1, 0); uv.push(0.5, 0.5);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          p.push(Math.cos(a) * rTop, 0.5, Math.sin(a) * rTop);
          n.push(0, 1, 0);
          uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
        }
        for (let i = 0; i < segs; i++) idx.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);

        const botCenter = p.length / 3;
        p.push(0, -0.5, 0); n.push(0, -1, 0); uv.push(0.5, 0.5);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          p.push(Math.cos(a) * rBot, -0.5, Math.sin(a) * rBot);
          n.push(0, -1, 0);
          uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
        }
        for (let i = 0; i < segs; i++) idx.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);
      }
      return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    }

    function buildCurvedScreen(radius, arcRad, height, segs) {
      const p = [], n = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = -arcRad / 2 + u * arcRad;
        const x = Math.sin(ang) * radius;
        const z = -Math.cos(ang) * radius + radius; // curves forward at edges
        const nx = -Math.sin(ang);
        const nz = Math.cos(ang);
        p.push(x, height / 2, z); n.push(nx, 0, nz); uv.push(u, 0);
        p.push(x, -height / 2, z); n.push(nx, 0, nz); uv.push(u, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    }

    function buildFlatRing(innerR, outerR, segs) {
      const p = [], n = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        p.push(ca * innerR, 0, sa * innerR); n.push(0, 1, 0); uv.push(u, 0);
        p.push(ca * outerR, 0, sa * outerR); n.push(0, 1, 0); uv.push(u, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
      return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    }

    function buildSphere(latSegs, lonSegs) {
      const p = [], n = [], uv = [], idx = [];
      for (let lat = 0; lat <= latSegs; lat++) {
        const theta = (lat * Math.PI) / latSegs;
        const sinT = Math.sin(theta), cosT = Math.cos(theta);
        for (let lon = 0; lon <= lonSegs; lon++) {
          const phi = (lon * 2 * Math.PI) / lonSegs;
          const nx = Math.cos(phi) * sinT;
          const ny = cosT;
          const nz = Math.sin(phi) * sinT;
          p.push(nx * 0.5, ny * 0.5, nz * 0.5);
          n.push(nx, ny, nz);
          uv.push(lon / lonSegs, lat / latSegs);
        }
      }
      for (let lat = 0; lat < latSegs; lat++) {
        for (let lon = 0; lon < lonSegs; lon++) {
          const a = lat * (lonSegs + 1) + lon;
          const b = a + lonSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
    }

    function buildQuad() {
      return {
        p: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
        n: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
        uv: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
        idx: new Uint16Array([0, 1, 2, 0, 2, 3]),
      };
    }

    // GLSL Shaders (WebGL1 & WebGL2 compatible)
    const LIT_VS = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      uniform mat4 uProjView;
      uniform mat4 uModel;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(uModel) * aNorm);
        gl_Position = uProjView * wp;
      }
    `;

    const LIT_FS = `
      precision mediump float;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      uniform vec3 uColor;
      uniform vec3 uEmissive;
      uniform float uRoughness;
      uniform float uMetalness;
      uniform vec3 uCamPos;
      uniform vec3 uSpotPos;
      uniform vec3 uSpotColor;
      uniform float uSpotIntensity;
      uniform vec3 uFogColor;
      uniform vec3 uFloorAccent;
      uniform float uLightMode;
      uniform float uTime;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(uCamPos - vWorldPos);

        // Adaptive Architectural Lighting (Android 16 Light Daylight vs Dark/AMOLED Studio)
        vec3 keyDir = normalize(vec3(0.36, 0.92, 0.44));
        vec3 rimDir = normalize(vec3(-0.56, 0.64, -0.70));
        float keyDiff = max(dot(N, keyDir), 0.0);
        float rimDiff = max(dot(N, rimDir), 0.0);

        float hemi = N.y * 0.5 + 0.5;
        vec3 darkAmb = mix(vec3(0.036, 0.042, 0.062), vec3(0.135, 0.155, 0.215), hemi);
        vec3 lightAmb = mix(vec3(0.56, 0.59, 0.68), vec3(0.84, 0.87, 0.94), hemi);
        vec3 ambient = mix(darkAmb, lightAmb, uLightMode);

        // Dynamic Stage / Highest-Bidder Spotlight
        vec3 toSpot = uSpotPos - vWorldPos;
        float distSpot = length(toSpot);
        vec3 spotDir = toSpot / max(distSpot, 0.001);
        float atten = uSpotIntensity / (1.0 + 0.017 * distSpot * distSpot);
        float spotDiff = max(dot(N, spotDir), 0.0) * atten;

        float shininess = mix(112.0, 14.0, clamp(uRoughness, 0.05, 1.0));
        vec3 H1 = normalize(keyDir + V);
        vec3 H2 = normalize(spotDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0), shininess);
        float spec2 = pow(max(dot(N, H2), 0.0), shininess) * atten;
        vec3 specTint = mix(vec3(0.95, 0.96, 1.0), uColor, uMetalness);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 envRefl = mix(vec3(0.18, 0.22, 0.34), uFloorAccent, fresnel * 0.58);

        float spotScale = mix(1.05, 0.38, uLightMode);
        vec3 diffuse = uColor * (1.0 - uMetalness * 0.58) * (
          ambient +
          vec3(0.98, 0.97, 1.0) * keyDiff * mix(0.84, 0.52, uLightMode) +
          vec3(0.68, 0.78, 0.98) * rimDiff * mix(0.38, 0.24, uLightMode) +
          uSpotColor * spotDiff * spotScale
        );

        vec3 specular = specTint * (
          vec3(0.96, 0.97, 1.0) * spec1 * (0.42 + uMetalness * 0.72) +
          uSpotColor * spec2 * mix(0.82, 0.32, uLightMode)
        ) + envRefl * fresnel * (0.12 + uMetalness * 0.34);

        vec3 col = diffuse + specular + uEmissive;

        // Crisp Rectangular Architectural Floor Inlay & Linear Stone Grid
        if (vWorldPos.y < 0.02 && N.y > 0.95) {
          vec2 p = vWorldPos.xz - vec2(0.0, -4.2);
          float rectBox = max(abs(p.x) / 9.2, abs(p.y) / 5.5);
          float rectHalo = exp(-abs(rectBox - 1.0) * 14.0) * mix(0.22, 0.12, uLightMode);
          float gx = smoothstep(0.032, 0.0, abs(fract(vWorldPos.x * 0.25) - 0.5));
          float gz = smoothstep(0.032, 0.0, abs(fract(vWorldPos.z * 0.25) - 0.5));
          float gridLine = max(gx, gz) * mix(0.055, 0.045, uLightMode);
          float stageGlow = exp(-length(p) * 0.14) * mix(0.10, 0.04, uLightMode);
          col += uFloorAccent * (rectHalo + gridLine + stageGlow) * mix(1.0, -0.35, uLightMode);
        }

        // Theme-Matched Atmospheric Depth Fog
        float camDist = length(uCamPos - vWorldPos);
        float fog = 1.0 - exp(-camDist * camDist * 0.00050);
        col = mix(col, uFogColor, clamp(fog, 0.0, 0.88));

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const SCREEN_VS = `
      attribute vec3 aPos;
      attribute vec2 aUv;
      uniform mat4 uProjView;
      uniform mat4 uModel;
      varying vec2 vUv;
      void main() {
        vUv = aUv;
        gl_Position = uProjView * uModel * vec4(aPos, 1.0);
      }
    `;

    const SCREEN_FS = `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec4 uUvRect;
      uniform float uTime;
      void main() {
        vec2 uv = uUvRect.xy + vUv * uUvRect.zw;
        vec4 tex = texture2D(uTex, uv);
        // Subtle broadcast LED matrix scanline micro-texture
        float scan = 0.96 + 0.04 * sin(vUv.y * 260.0);
        // Soft bezel vignette
        float edgeX = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
        float edgeY = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
        vec3 col = tex.rgb * 1.12 * scan * mix(0.75, 1.0, edgeX * edgeY);
        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const BEAM_VS = `
      attribute vec3 aPos;
      attribute vec2 aUv;
      uniform mat4 uProjView;
      uniform mat4 uModel;
      varying vec2 vUv;
      void main() {
        vUv = aUv;
        gl_Position = uProjView * uModel * vec4(aPos, 1.0);
      }
    `;

    const BEAM_FS = `
      precision mediump float;
      varying vec2 vUv;
      uniform vec3 uBeamColor;
      uniform float uAlpha;
      void main() {
        float fade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        gl_FragColor = vec4(uBeamColor, fade * uAlpha);
      }
    `;

    // Simplified Broadcast Camera Presets (Stage, Highest Bidder, Podium)
    const CAM_PRESETS = {
      WIDE:   { yaw: 0.0,  pitch: 0.24, dist: 18.8, tx: 0.0, ty: 2.25, tz: -2.6 },
      LEADER: { yaw: 0.0,  pitch: 0.24, dist: 14.0, tx: 0.0, ty: 1.40, tz: 1.8  },
      PODIUM: { yaw: 0.30, pitch: 0.19, dist: 8.2,  tx: 0.0, ty: 1.95, tz: -3.6 },
    };

    let canvas = null;
    let gl = null;
    let isWebGL2 = false;
    let isSoftwareGl = false;
    let ctx2dFallback = null;
    let litProg = null, screenProg = null, beamProg = null;
    let meshes = {};
    let screenCanvas = null, screenCtx = null, screenTex = null;
    let deskAtlasCanvas = null, deskAtlasCtx = null, deskAtlasTex = null;
    let lastScreenSig = "";
    let lastDeskAtlasSig = "";
    let frameId = 0;
    let lastTs = 0;
    let elapsed = 0;
    let contextLost = false;
    let hoveredTarget = null;
    let pickHandler = null;
    let pickTargets = [];

    // Camera state with exponential damping
    const cam = {
      yaw: CAM_PRESETS.WIDE.yaw,
      pitch: CAM_PRESETS.WIDE.pitch,
      dist: CAM_PRESETS.WIDE.dist,
      tx: CAM_PRESETS.WIDE.tx,
      ty: CAM_PRESETS.WIDE.ty,
      tz: CAM_PRESETS.WIDE.tz,
      tYaw: CAM_PRESETS.WIDE.yaw,
      tPitch: CAM_PRESETS.WIDE.pitch,
      tDist: CAM_PRESETS.WIDE.dist,
      tTx: CAM_PRESETS.WIDE.tx,
      tTy: CAM_PRESETS.WIDE.ty,
      tTz: CAM_PRESETS.WIDE.tz,
      autoOrbit: false,
      dragging: false,
      lastX: 0,
      lastY: 0,
      downX: 0,
      downY: 0,
      dragDist: 0,
      pinchDist: 0,
      shake: 0,
    };

    // Animated stage state
    const anim = {
      gavelPhase: 0, // 0 = rest, >0 = slam animation progress
      gavelActive: false,
      paddleHeights: {}, // bidderId -> 0..1 smooth raise
      spotX: 0, spotY: 5.5, spotZ: -3.2,
      tSpotX: 0, tSpotY: 5.5, tSpotZ: -3.2,
      spotR: 0.96, spotG: 0.77, spotB: 0.32,
      tSpotR: 0.96, tSpotG: 0.77, tSpotB: 0.32,
      soldFlash: 0,
      tradeFlash: 0,
      tradeFlashFrom: "",
      tradeFlashTo: "",
      bidHeat: 0,
      batFlourish: 0,
      gavelWarnType: 0, // 0 = full SOLD slam, 1 = Going Once tap, 2 = Going Twice double-tap
      roomSnapshot: null,
    };

    // Pre-allocated 3D Stadium Audience Camera Flashes Pool (zero GC)
    const FLASH_COUNT = 28;
    const stadiumFlashes = [];
    for (let i = 0; i < FLASH_COUNT; i++) {
      const ang = -1.32 + (i / (FLASH_COUNT - 1)) * 2.64;
      const tier = i % 3;
      const rad = 16.4 + tier * 2.1;
      stadiumFlashes.push({
        x: Math.sin(ang) * rad,
        y: 3.1 + tier * 1.45 + ((i * 7) % 5) * 0.14,
        z: -3.2 + Math.cos(ang) * rad * 0.85,
        life: 0,
        nextAt: 0.4 + Math.random() * 4.5,
      });
    }

    // Pre-allocated 3D Shockwave & Tumbling Confetti/Pyrotechnics Pools (zero GC)
    const shockwaves = [
      { active: false, t: 0, x: 0, z: -4.2, r: 0.96, g: 0.77, b: 0.31 },
      { active: false, t: 0, x: 0, z: -4.2, r: 0.96, g: 0.77, b: 0.31 },
      { active: false, t: 0, x: 0, z: -4.2, r: 0.22, g: 0.74, b: 0.97 },
    ];
    const CONFETTI_COUNT = 84;
    const confetti3d = [];
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      confetti3d.push({
        active: false, life: 0, maxLife: 1,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        sx: 0.16, sy: 0.08,
        col: new Float32Array([0.96, 0.77, 0.31]),
        em: new Float32Array([0.75, 0.6, 0.24]),
      });
    }

    // Reusable matrices
    const mProj = M4.create();
    const mView = M4.create();
    const mPV = M4.create();
    const mModel = M4.create();
    const mParent = M4.create();
    const mLocal = M4.create();

    function detectSoftwareWebGL(glCtx) {
      try {
        const ext = glCtx.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glCtx.RENDERER;
        const rendererStr = String(glCtx.getParameter(param) || "");
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
      } catch (_) {
        return false;
      }
    }

    function compileShader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    function createProgram(vsSrc, fsSrc) {
      const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
      const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    function uploadMesh(geo) {
      const pBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.p, gl.STATIC_DRAW);

      const nBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.n, gl.STATIC_DRAW);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.uv, gl.STATIC_DRAW);

      const iBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);

      return { pBuf, nBuf, uvBuf, iBuf, count: geo.idx.length };
    }

    function initGLResources() {
      litProg = createProgram(LIT_VS, LIT_FS);
      screenProg = createProgram(SCREEN_VS, SCREEN_FS);
      beamProg = createProgram(BEAM_VS, BEAM_FS);
      if (!litProg || !screenProg || !beamProg) return false;

      litProg.loc = {
        aPos: gl.getAttribLocation(litProg, "aPos"),
        aNorm: gl.getAttribLocation(litProg, "aNorm"),
        uProjView: gl.getUniformLocation(litProg, "uProjView"),
        uModel: gl.getUniformLocation(litProg, "uModel"),
        uColor: gl.getUniformLocation(litProg, "uColor"),
        uEmissive: gl.getUniformLocation(litProg, "uEmissive"),
        uRoughness: gl.getUniformLocation(litProg, "uRoughness"),
        uMetalness: gl.getUniformLocation(litProg, "uMetalness"),
        uCamPos: gl.getUniformLocation(litProg, "uCamPos"),
        uSpotPos: gl.getUniformLocation(litProg, "uSpotPos"),
        uSpotColor: gl.getUniformLocation(litProg, "uSpotColor"),
        uSpotIntensity: gl.getUniformLocation(litProg, "uSpotIntensity"),
        uFogColor: gl.getUniformLocation(litProg, "uFogColor"),
        uFloorAccent: gl.getUniformLocation(litProg, "uFloorAccent"),
        uLightMode: gl.getUniformLocation(litProg, "uLightMode"),
        uTime: gl.getUniformLocation(litProg, "uTime"),
      };
      screenProg.loc = {
        aPos: gl.getAttribLocation(screenProg, "aPos"),
        aUv: gl.getAttribLocation(screenProg, "aUv"),
        uProjView: gl.getUniformLocation(screenProg, "uProjView"),
        uModel: gl.getUniformLocation(screenProg, "uModel"),
        uTex: gl.getUniformLocation(screenProg, "uTex"),
        uUvRect: gl.getUniformLocation(screenProg, "uUvRect"),
        uTime: gl.getUniformLocation(screenProg, "uTime"),
      };
      beamProg.loc = {
        aPos: gl.getAttribLocation(beamProg, "aPos"),
        aUv: gl.getAttribLocation(beamProg, "aUv"),
        uProjView: gl.getUniformLocation(beamProg, "uProjView"),
        uModel: gl.getUniformLocation(beamProg, "uModel"),
        uBeamColor: gl.getUniformLocation(beamProg, "uBeamColor"),
        uAlpha: gl.getUniformLocation(beamProg, "uAlpha"),
      };

      meshes.box = uploadMesh(buildBox());
      meshes.cyl = uploadMesh(buildCylinder(0.5, 0.5, 28, true));
      meshes.cylSmooth = uploadMesh(buildCylinder(0.5, 0.5, 48, true));
      meshes.taper = uploadMesh(buildCylinder(0.42, 0.55, 20, true));
      meshes.beam = uploadMesh(buildCylinder(0.14, 1.35, 20, false));
      meshes.ring = uploadMesh(buildFlatRing(0.95, 1.0, 56));
      meshes.sphere = uploadMesh(buildSphere(14, 18));
      meshes.quad = uploadMesh(buildQuad());
      meshes.screen = uploadMesh(buildCurvedScreen(11.0, 1.38, 4.7, 36));
      meshes.screenFrame = uploadMesh(buildCurvedScreen(11.16, 1.43, 5.15, 36));

      screenCanvas = document.createElement("canvas");
      screenCanvas.width = 1024;
      screenCanvas.height = 512;
      screenCtx = screenCanvas.getContext("2d");

      screenTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, screenTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      // Dynamic 2x6 Live Bidder Desk LED Nameplate Atlas (up to 12 desks)
      deskAtlasCanvas = document.createElement("canvas");
      deskAtlasCanvas.width = 1024;
      deskAtlasCanvas.height = 512;
      deskAtlasCtx = deskAtlasCanvas.getContext("2d");

      deskAtlasTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, deskAtlasTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      lastScreenSig = "";
      lastDeskAtlasSig = "";
      updateJumbotronTexture(anim.roomSnapshot);
      updateDeskAtlasTexture(anim.roomSnapshot);
      return true;
    }

    function getSceneThemeKey() {
      const t = appState.theme;
      return t === "light" || t === "amoled" ? t : "dark";
    }

    function updateDeskAtlasTexture(r) {
      if (!deskAtlasCtx) return;
      const desks = getDeskLayout(r);
      const leadId = r && r.phase === "LIVE_AUCTION" ? r.highestBidderId : "";
      const themeKey = getSceneThemeKey();
      const sig = themeKey + "|" + desks
        .slice(0, 12)
        .map((d) => {
          const b = d.bidder;
          const cnt = b.players ? b.players.length : 0;
          const purse = typeof b.purse === "number" ? b.purse.toFixed(2) : "120.00";
          return `${b.id}:${b.name}:${purse}:${cnt}:${b.color}:${b.id === leadId ? 1 : 0}`;
        })
        .join("|");
      if (sig === lastDeskAtlasSig) return;
      lastDeskAtlasSig = sig;

      const isLight = themeKey === "light";
      const isAmoled = themeKey === "amoled";
      const ctx = deskAtlasCtx;
      ctx.fillStyle = isLight ? "#eef1fb" : isAmoled ? "#000000" : "#11131a";
      ctx.fillRect(0, 0, 1024, 512);

      const cellW = 512;
      const cellH = Math.floor(512 / 6);
      desks.slice(0, 12).forEach((d, idx) => {
        const b = d.bidder;
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = col * cellW;
        const y = row * cellH;
        const isLead = Boolean(leadId && b.id === leadId);
        const accent = b.color || (isLight ? "#3850C2" : "#B6C4FF");

        const g = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
        if (isLight) {
          g.addColorStop(0, isLead ? "#dde2ff" : "#ffffff");
          g.addColorStop(1, isLead ? "#eef1ff" : "#f3f5fc");
        } else if (isAmoled) {
          g.addColorStop(0, isLead ? "#131c3d" : "#08090d");
          g.addColorStop(1, isLead ? "#0a0f22" : "#000000");
        } else {
          g.addColorStop(0, isLead ? "#232e5c" : "#1a1e2a");
          g.addColorStop(1, isLead ? "#181f3d" : "#12151f");
        }
        ctx.fillStyle = g;
        ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

        ctx.fillStyle = accent;
        ctx.fillRect(x + 2, y + 2, isLead ? 14 : 10, cellH - 4);
        ctx.fillStyle = isLead ? (isLight ? "#3850C2" : "#B6C4FF") : isLight ? "rgba(45,62,138,0.16)" : "rgba(182,196,255,0.16)";
        ctx.fillRect(x + 2, y + 2, cellW - 4, isLead ? 4 : 2);
        ctx.fillRect(x + 2, y + cellH - 4, cellW - 4, 2);

        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = isLight ? "#171b26" : "#F4F6FF";
        const label = String(b.name || "Bidder").toUpperCase();
        drawFitText(ctx, label, x + 26, y + cellH * 0.41, cellW - 216, 29, 15, "800", "sans-serif");

        ctx.font = "700 16px sans-serif";
        const squadCnt = b.players ? b.players.length : 0;
        ctx.fillStyle = isLead ? (isLight ? "#3850C2" : "#B6C4FF") : isLight ? "#535c73" : "#9aa3bc";
        ctx.fillText(isLead ? "HIGHEST BIDDER" : `${squadCnt} PLAYER${squadCnt === 1 ? "" : "S"}`, x + 26, y + cellH * 0.77, cellW - 216);

        ctx.textAlign = "right";
        ctx.fillStyle = isLight ? "#3850C2" : isAmoled ? "#9BB8FF" : "#B6C4FF";
        const purseVal = typeof b.purse === "number" ? formatINR(b.purse) : "\u20B9120.00 Cr";
        drawFitText(ctx, purseVal, x + cellW - 18, y + cellH * 0.52, 178, 28, 18, "800", "monospace");
      });

      if (gl && deskAtlasTex) {
        gl.bindTexture(gl.TEXTURE_2D, deskAtlasTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, deskAtlasCanvas);
      }
    }

    // Canvas typography helpers: auto-fit & balanced 2-line wrap so names NEVER get cut off
    function drawFitText(ctx, text, x, y, maxWidth, startSize, minSize, weight, family) {
      const str = String(text || "");
      let size = startSize;
      while (size > minSize) {
        ctx.font = `${weight} ${size}px ${family}`;
        if (ctx.measureText(str).width <= maxWidth) break;
        size -= 2;
      }
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.fillText(str, x, y, maxWidth);
      return size;
    }

    function drawWrappedFitName(ctx, text, x, centerY, maxWidth, startSize, minSize, weight, family) {
      const clean = String(text || "").trim().replace(/\s+/g, " ");
      if (!clean) return;
      const singleMin = Math.max(minSize, Math.round(startSize * 0.68));
      for (let sz = startSize; sz >= singleMin; sz -= 2) {
        ctx.font = `${weight} ${sz}px ${family}`;
        if (ctx.measureText(clean).width <= maxWidth) {
          ctx.fillText(clean, x, centerY, maxWidth);
          return;
        }
      }
      const words = clean.split(" ");
      if (words.length >= 2) {
        let bestSplit = 1;
        let bestDiff = Infinity;
        for (let i = 1; i < words.length; i++) {
          const l1 = words.slice(0, i).join(" ");
          const l2 = words.slice(i).join(" ");
          const diff = Math.abs(l1.length - l2.length);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestSplit = i;
          }
        }
        const line1 = words.slice(0, bestSplit).join(" ");
        const line2 = words.slice(bestSplit).join(" ");
        let sz = Math.round(startSize * 0.84);
        while (sz > minSize) {
          ctx.font = `${weight} ${sz}px ${family}`;
          if (Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) <= maxWidth) break;
          sz -= 2;
        }
        ctx.font = `${weight} ${sz}px ${family}`;
        const gap = Math.round(sz * 1.12);
        ctx.fillText(line1, x, centerY - gap * 0.5, maxWidth);
        ctx.fillText(line2, x, centerY + gap * 0.5, maxWidth);
        return;
      }
      drawFitText(ctx, clean, x, centerY, maxWidth, startSize, minSize, weight, family);
    }

    // ==================== LIVE DYNAMIC 2D -> 3D RECTANGULAR LED WALL TEXTURE ====================
    function updateJumbotronTexture(r) {
      if (!screenCtx) return;
      const sc = r && r.showcase;
      const p = r && (r.activePlayer || (sc && sc.player));
      const themeKey = getSceneThemeKey();
      const sig = themeKey + "|" + (r
        ? [
            r.roomCode, r.phase, p ? p.id : "", r.currentBid, r.highestBidderName || "",
            r.gavelStage || 0, r.rules ? r.rules.basePrice : 0.5,
            r.bidders.length, (r.tradeOffers || []).length, (r.tradeHistory || []).length,
            r.soldHistory.length, r.hostPresent ? 1 : 0, r.hostDisconnectLock ? 1 : 0,
          ].join("|")
        : "HOME_BOARD");
      if (sig === lastScreenSig) return;
      lastScreenSig = sig;

      const isLight = themeKey === "light";
      const isAmoled = themeKey === "amoled";
      const accentHex = isLight ? "#3850C2" : isAmoled ? "#9BB8FF" : "#B6C4FF";
      const mintHex = isLight ? "#006C58" : "#6FDCC3";
      const fgHex = isLight ? "#171B26" : "#F4F6FF";
      const subHex = isLight ? "#535C73" : "#A1A9C0";
      const tileFill = isLight ? "rgba(232, 237, 252, 0.92)" : isAmoled ? "rgba(12, 14, 22, 0.94)" : "rgba(24, 28, 40, 0.90)";
      const tileStroke = isLight ? "rgba(56, 80, 194, 0.24)" : "rgba(182, 196, 255, 0.28)";

      const ctx = screenCtx;
      const W = 1024, H = 512;

      const bg = ctx.createLinearGradient(0, 0, W, H);
      if (isLight) {
        bg.addColorStop(0, "#ffffff");
        bg.addColorStop(0.5, "#f2f5ff");
        bg.addColorStop(1, "#e7ecfc");
      } else if (isAmoled) {
        bg.addColorStop(0, "#000000");
        bg.addColorStop(0.5, "#070910");
        bg.addColorStop(1, "#000000");
      } else {
        bg.addColorStop(0, "#121520");
        bg.addColorStop(0.5, "#1a1f31");
        bg.addColorStop(1, "#10131c");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, W, 6);
      ctx.fillRect(0, H - 6, W, 6);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      if (!r) {
        ctx.fillStyle = accentHex;
        ctx.font = "700 24px sans-serif";
        ctx.fillText("LIVE 3D RECTANGULAR STAGE", W / 2, 120);

        ctx.fillStyle = fgHex;
        ctx.font = "900 84px sans-serif";
        ctx.fillText("IPL MEGA AUCTION", W / 2, 224);

        ctx.strokeStyle = tileStroke;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(240, 294); ctx.lineTo(W - 240, 294); ctx.stroke();

        ctx.fillStyle = fgHex;
        ctx.font = "700 26px monospace";
        ctx.fillText("PURSE \u20B9120 CR   \u00B7   BASE \u20B950 L   \u00B7   LIVE TRADING", W / 2, 356);

        ctx.fillStyle = subHex;
        ctx.font = "600 21px sans-serif";
        ctx.fillText("HOST A ROOM, JOIN WITH A CODE, OR LAUNCH 3D DEMO BELOW", W / 2, 420);
      } else if (r.phase === "LOBBY") {
        ctx.fillStyle = accentHex;
        ctx.font = "700 24px sans-serif";
        ctx.fillText("AUCTION LOBBY  \u00B7  ROOM CODE", W / 2, 92);

        ctx.fillStyle = fgHex;
        ctx.font = "900 132px monospace";
        ctx.fillText(r.roomCode, W / 2, 225);

        ctx.fillStyle = accentHex;
        ctx.font = "700 32px sans-serif";
        ctx.fillText(`${r.bidders.length} BIDDER${r.bidders.length === 1 ? "" : "S"} SEATED`, W / 2, 348);

        ctx.fillStyle = subHex;
        drawFitText(ctx, `${r.customPoolLabel}  \u00B7  WAITING FOR AUCTIONEER TO START`, W / 2, 418, W - 96, 23, 15, "600", "sans-serif");
      } else if (r.phase === "TRADING") {
        ctx.fillStyle = accentHex;
        ctx.font = "700 26px sans-serif";
        ctx.fillText(`ROOM ${r.roomCode}  \u00B7  POST-AUCTION DEALS`, W / 2, 105);

        ctx.fillStyle = fgHex;
        drawFitText(ctx, "TRADING WINDOW OPEN", W / 2, 205, W - 96, 76, 46, "900", "sans-serif");

        ctx.fillStyle = mintHex;
        ctx.font = "800 34px monospace";
        const offersN = (r.tradeOffers || []).length;
        const doneN = (r.tradeHistory || []).length;
        ctx.fillText(`${offersN} PENDING OFFERS   \u00B7   ${doneN} COMPLETED TRADES`, W / 2, 315, W - 96);

        const latest = (r.tradeHistory || [])[0];
        ctx.fillStyle = subHex;
        drawFitText(
          ctx,
          latest
            ? `LATEST DEAL: ${latest.fromBidderName.toUpperCase()} \u2194 ${latest.toBidderName.toUpperCase()}`
            : "SWAP PLAYERS & PURSE CASH IN \u20B925 L STEPS",
          W / 2,
          410,
          W - 96,
          24,
          15,
          "600",
          "sans-serif"
        );
      } else if (r.phase === "SOLD_SHOWCASE" && sc) {
        const winCol = sc.bidderColor || accentHex;
        ctx.fillStyle = isLight ? "rgba(56, 80, 194, 0.08)" : "rgba(182, 196, 255, 0.08)";
        ctx.fillRect(0, 6, W, H - 12);

        ctx.fillStyle = mintHex;
        ctx.font = "900 50px sans-serif";
        ctx.fillText("SOLD", W / 2, 72);

        ctx.fillStyle = fgHex;
        drawWrappedFitName(ctx, String(sc.player.name || "").toUpperCase(), W / 2, 174, W - 110, 72, 34, "900", "sans-serif");

        ctx.fillStyle = accentHex;
        drawFitText(ctx, formatINR(sc.price), W / 2, 288, W - 120, 82, 48, "900", "monospace");

        ctx.fillStyle = winCol;
        ctx.fillRect(150, 358, W - 300, 92);
        ctx.fillStyle = "#08090D";
        drawFitText(ctx, `HIGHEST BIDDER: ${String(sc.bidderName || "").toUpperCase()}`, W / 2, 405, W - 340, 38, 19, "900", "sans-serif");
      } else if (r.phase === "UNSOLD_SHOWCASE" && sc) {
        ctx.fillStyle = isLight ? "#BA1A1A" : "#FFB4AB";
        ctx.font = "900 58px sans-serif";
        ctx.fillText("UNSOLD", W / 2, 108);

        ctx.fillStyle = fgHex;
        drawWrappedFitName(ctx, String(sc.player.name || "").toUpperCase(), W / 2, 232, W - 110, 72, 34, "900", "sans-serif");

        ctx.fillStyle = subHex;
        drawFitText(ctx, `${sc.player.role.toUpperCase()}  \u00B7  ${sc.player.country.toUpperCase()}  \u00B7  RETURNED TO POOL`, W / 2, 362, W - 100, 28, 16, "700", "sans-serif");
      } else if (r.phase === "SUMMARY" || !p) {
        ctx.fillStyle = accentHex;
        ctx.font = "800 28px sans-serif";
        ctx.fillText(`ROOM ${r.roomCode}  \u00B7  FINAL ROSTERS LOCKED`, W / 2, 130);
        ctx.fillStyle = fgHex;
        ctx.font = "900 76px sans-serif";
        ctx.fillText("AUCTION COMPLETE", W / 2, 240);
        ctx.fillStyle = subHex;
        ctx.font = "700 30px monospace";
        ctx.fillText(`${r.soldHistory.length} SOLD  \u00B7  ${(r.tradeHistory || []).length} TRADES  \u00B7  ${r.bidders.length} BIDDERS`, W / 2, 352);
      } else {
        const leftMaxW = 504;
        ctx.textAlign = "left";
        ctx.fillStyle = accentHex;
        drawFitText(
          ctx,
          `ROOM ${r.roomCode}  \u00B7  ${p.role.toUpperCase()}  \u00B7  ${p.country.toUpperCase()}${isStar(p) ? "  \u00B7  MARQUEE" : ""}`,
          56,
          62,
          leftMaxW,
          22,
          14,
          "700",
          "sans-serif"
        );

        ctx.fillStyle = fgHex;
        drawWrappedFitName(ctx, String(p.name || "").toUpperCase(), 56, 152, leftMaxW, 66, 30, "900", "sans-serif");

        ctx.fillStyle = subHex;
        drawFitText(ctx, String(p.specialty || ""), 56, 236, leftMaxW, 22, 14, "600", "sans-serif");

        const stats = [
          ["RTG", String(p.rating)],
          ["MAT", String(p.matches)],
          ["RUNS", String(p.runs)],
          ["SR", Number(p.strikeRate || 0).toFixed(1)],
          ["WKTS", String(p.wickets)],
          ["ECON", p.economy > 0 ? Number(p.economy).toFixed(2) : "-"],
        ];
        stats.forEach((st, idx) => {
          const sx = 56 + idx * 152;
          ctx.fillStyle = tileFill;
          ctx.fillRect(sx, 368, 138, 102);
          ctx.strokeStyle = tileStroke;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx, 368, 138, 102);
          ctx.textAlign = "center";
          ctx.fillStyle = subHex;
          ctx.font = "700 19px sans-serif";
          ctx.fillText(st[0], sx + 69, 398);
          ctx.fillStyle = idx === 0 ? accentHex : fgHex;
          ctx.font = "800 34px monospace";
          ctx.fillText(st[1], sx + 69, 442, 126);
        });

        const gStage = Number(r.gavelStage || 0);
        const isBidWar = Boolean(r.highestBidderId && Number(r.currentBid || 0) >= 10);
        ctx.fillStyle =
          gStage === 2
            ? isLight ? "rgba(255, 218, 214, 0.96)" : "rgba(110, 24, 28, 0.92)"
            : gStage === 1
            ? isLight ? "rgba(255, 223, 173, 0.96)" : "rgba(96, 48, 16, 0.90)"
            : tileFill;
        ctx.fillRect(584, 48, 392, 286);
        ctx.strokeStyle = gStage === 2 ? "#EF4444" : gStage === 1 ? "#F59E0B" : isBidWar ? "#FB923C" : accentHex;
        ctx.lineWidth = gStage > 0 || isBidWar ? 5 : 3;
        ctx.strokeRect(584, 48, 392, 286);

        ctx.textAlign = "center";
        ctx.fillStyle =
          gStage === 2
            ? isLight ? "#BA1A1A" : "#FECACA"
            : gStage === 1
            ? isLight ? "#8C5300" : "#FDE68A"
            : isBidWar
            ? "#F97316"
            : accentHex;
        drawFitText(
          ctx,
          gStage === 2
            ? "GOING TWICE \u2014 FINAL CALL"
            : gStage === 1
            ? "GOING ONCE"
            : isBidWar
            ? "BID WAR \u00B7 HIGHEST BID"
            : r.highestBidderId
            ? "CURRENT HIGHEST BID"
            : "STARTING BID",
          780,
          92,
          360,
          22,
          15,
          "800",
          "sans-serif"
        );

        ctx.fillStyle = fgHex;
        drawFitText(ctx, formatINR(r.currentBid), 780, 178, 360, 72, 40, "900", "monospace");

        if (r.highestBidderName) {
          ctx.fillStyle = r.highestBidderColor || accentHex;
          ctx.fillRect(614, 242, 332, 66);
          ctx.fillStyle = "#08090D";
          drawFitText(ctx, String(r.highestBidderName).toUpperCase(), 780, 276, 308, 29, 16, "900", "sans-serif");
        } else {
          ctx.fillStyle = subHex;
          ctx.font = "700 24px sans-serif";
          ctx.fillText("WAITING FOR OPENING BID", 780, 274, 340);
        }

        if (!r.hostPresent || r.hostDisconnectLock) {
          ctx.fillStyle = "rgba(185, 28, 28, 0.92)";
          ctx.fillRect(56, 266, 504, 68);
          ctx.fillStyle = "#FFFFFF";
          ctx.textAlign = "center";
          drawFitText(ctx, "PAUSED \u2014 WAITING FOR AUCTIONEER", 308, 300, 480, 25, 16, "800", "sans-serif");
        }
      }

      if (gl && screenTex) {
        gl.bindTexture(gl.TEXTURE_2D, screenTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, screenCanvas);
      }
    }

    // ==================== DRAW HELPERS ====================
    function drawLitMatrix(mesh, modelMat, color, emissive, rough, metal) {
      const L = litProg.loc;
      gl.uniformMatrix4fv(L.uModel, false, modelMat);
      gl.uniform3fv(L.uColor, color);
      gl.uniform3fv(L.uEmissive, emissive);
      gl.uniform1f(L.uRoughness, rough);
      gl.uniform1f(L.uMetalness, metal);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pBuf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nBuf);
      gl.enableVertexAttribArray(L.aNorm);
      gl.vertexAttribPointer(L.aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.iBuf);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }

    function drawLit(mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive, rough, metal) {
      M4.compose(mModel, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      drawLitMatrix(mesh, mModel, color, emissive, rough, metal);
    }

    function drawLitChild(mesh, parentMat, lx, ly, lz, rx, ry, rz, sx, sy, sz, color, emissive, rough, metal) {
      M4.compose(mLocal, lx, ly, lz, rx, ry, rz, sx, sy, sz);
      M4.multiply(mModel, parentMat, mLocal);
      drawLitMatrix(mesh, mModel, color, emissive, rough, metal);
    }

    function drawScreen(mesh, tx, ty, tz, ry, sx, sy) {
      const L = screenProg.loc;
      gl.useProgram(screenProg);
      gl.uniformMatrix4fv(L.uProjView, false, mPV);
      M4.compose(mModel, tx, ty, tz, 0, ry, 0, sx || 1, sy || 1, 1);
      gl.uniformMatrix4fv(L.uModel, false, mModel);
      gl.uniform4f(L.uUvRect, 0, 0, 1, 1);
      gl.uniform1f(L.uTime, elapsed);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, screenTex);
      gl.uniform1i(L.uTex, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pBuf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
      gl.enableVertexAttribArray(L.aUv);
      gl.vertexAttribPointer(L.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.iBuf);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }

    function drawAtlasQuad(tx, ty, tz, ry, sx, sy, u0, v0, uW, vH) {
      if (!deskAtlasTex || !meshes.quad) return;
      const L = screenProg.loc;
      gl.useProgram(screenProg);
      gl.uniformMatrix4fv(L.uProjView, false, mPV);
      M4.compose(mModel, tx, ty, tz, 0, ry, 0, sx, sy, 1);
      gl.uniformMatrix4fv(L.uModel, false, mModel);
      gl.uniform4f(L.uUvRect, u0, v0, uW, vH);
      gl.uniform1f(L.uTime, elapsed);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, deskAtlasTex);
      gl.uniform1i(L.uTex, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.quad.pBuf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.quad.uvBuf);
      gl.enableVertexAttribArray(L.aUv);
      gl.vertexAttribPointer(L.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshes.quad.iBuf);
      gl.drawElements(gl.TRIANGLES, meshes.quad.count, gl.UNSIGNED_SHORT, 0);
    }

    function spawnShockwave(x, z, rgb) {
      const slot = shockwaves.find((s) => !s.active) || shockwaves[0];
      slot.active = true;
      slot.t = 0.001;
      slot.x = x;
      slot.z = z;
      slot.r = rgb[0];
      slot.g = rgb[1];
      slot.b = rgb[2];
    }

    function spawnCelebration3D(colorHex, originX, originY, originZ) {
      const winRgb = hexToRgb01(colorHex || "#F5C451");
      const palette = [
        [0.98, 0.78, 0.28],
        [1.0, 0.94, 0.65],
        winRgb,
        [0.32, 0.78, 1.0],
        [0.98, 0.98, 1.0],
      ];
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const c = confetti3d[i];
        const ang = (i / CONFETTI_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const speed = 2.4 + Math.random() * 5.2;
        c.active = true;
        c.life = 0;
        c.maxLife = 2.1 + Math.random() * 1.4;
        c.x = originX + (Math.random() - 0.5) * 2.2;
        c.y = originY + Math.random() * 0.9;
        c.z = originZ + (Math.random() - 0.5) * 1.8;
        c.vx = Math.cos(ang) * speed;
        c.vy = 4.6 + Math.random() * 5.4;
        c.vz = Math.sin(ang) * speed;
        c.rx = Math.random() * 6.28;
        c.ry = Math.random() * 6.28;
        c.rz = Math.random() * 6.28;
        c.vrx = (Math.random() - 0.5) * 12;
        c.vry = (Math.random() - 0.5) * 12;
        c.vrz = (Math.random() - 0.5) * 12;
        c.sx = 0.14 + Math.random() * 0.12;
        c.sy = 0.07 + Math.random() * 0.08;
        const pCol = palette[i % palette.length];
        c.col[0] = pCol[0]; c.col[1] = pCol[1]; c.col[2] = pCol[2];
        c.em[0] = pCol[0] * 0.85; c.em[1] = pCol[1] * 0.85; c.em[2] = pCol[2] * 0.85;
      }
    }

    function projectWorldToScreen(wx, wy, wz, cw, ch) {
      const cx = mPV[0] * wx + mPV[4] * wy + mPV[8] * wz + mPV[12];
      const cy = mPV[1] * wx + mPV[5] * wy + mPV[9] * wz + mPV[13];
      const cwVal = mPV[3] * wx + mPV[7] * wy + mPV[11] * wz + mPV[15];
      if (cwVal <= 0.1) return null;
      return {
        x: ((cx / cwVal) * 0.5 + 0.5) * cw,
        y: (0.5 - (cy / cwVal) * 0.5) * ch,
        depth: cwVal,
      };
    }

    const C_BALL_CRIMSON = new Float32Array([0.74, 0.09, 0.14]);
    const E_BALL_CRIMSON = new Float32Array([0.36, 0.04, 0.08]);
    const C_CYAN = new Float32Array([0.22, 0.78, 0.98]);
    const E_CYAN = new Float32Array([0.22, 0.78, 0.98]);
    const E_CYAN_SOFT = new Float32Array([0.1, 0.42, 0.65]);
    const C_WILLOW = new Float32Array([0.92, 0.8, 0.56]);

    // Rigidly Parented Sculpted 3D Cricket Bat (Blade + V-Ridge Spine + Shoulders + Splice + Grip Handle + Toe Guard)
    function drawCricketBat3D(cx, cy, cz, rx, ry, rz, scale) {
      const t = SCENE_THEMES[getSceneThemeKey()];
      M4.compose(mParent, cx, cy, cz, rx, ry, rz, scale, scale, scale);
      // 1. Main English Willow Blade
      drawLitChild(meshes.box, mParent, 0, -0.22, 0, 0, 0, 0, 0.34, 1.12, 0.082, C_WILLOW, t.emSoft, 0.28, 0.28);
      // 2. Sculpted Rear V-Ridge Spine + Accent Sweet-Spot Crest
      drawLitChild(meshes.box, mParent, 0, -0.24, -0.038, 0, 0, 0, 0.15, 1.04, 0.062, C_WILLOW, t.emSoft, 0.26, 0.32);
      drawLitChild(meshes.box, mParent, 0, -0.26, -0.058, 0, 0, 0, 0.058, 0.94, 0.036, t.accent, t.emAccent, 0.18, 0.92);
      // 3. Front Blade Broadcast Emblem Band
      drawLitChild(meshes.box, mParent, 0, -0.1, 0.043, 0, 0, 0, 0.29, 0.18, 0.008, t.accent, t.emAccent, 0.18, 0.92);
      drawLitChild(meshes.box, mParent, 0, -0.1, 0.047, 0, 0, 0, 0.29, 0.048, 0.006, t.body, t.emMint, 0.28, 0.45);
      // 4. Protective Dark Rubber Toe Guard
      drawLitChild(meshes.box, mParent, 0, -0.795, 0, 0, 0, 0, 0.335, 0.048, 0.092, t.woodDark, E_ZERO, 0.42, 0.22);
      // 5. Tapered Willow Shoulders & Splice Collar (seamless bridge from blade into handle)
      drawLitChild(meshes.box, mParent, 0, 0.395, 0, 0, 0, 0, 0.22, 0.13, 0.072, C_WILLOW, t.emSoft, 0.28, 0.3);
      drawLitChild(meshes.cyl, mParent, 0, 0.485, 0, 0, 0, 0, 0.11, 0.07, 0.09, t.accent, t.emSoft, 0.18, 0.92);
      // 6. Rubber-Gripped Cylindrical Cane Handle (locked cleanly into the splice collar)
      drawLitChild(meshes.cyl, mParent, 0, 0.76, 0, 0, 0, 0, 0.076, 0.54, 0.076, t.steel, t.emSoft, 0.36, 0.35);
      // 7. Twin Accent Grip Bands & Pommel Cap
      drawLitChild(meshes.cyl, mParent, 0, 0.62, 0, 0, 0, 0, 0.084, 0.034, 0.084, t.accent, t.emAccent, 0.18, 0.92);
      drawLitChild(meshes.cyl, mParent, 0, 0.86, 0, 0, 0, 0, 0.084, 0.034, 0.084, t.accent, t.emAccent, 0.18, 0.92);
      drawLitChild(meshes.cyl, mParent, 0, 1.035, 0, 0, 0, 0, 0.084, 0.042, 0.084, t.accent, t.emSoft, 0.18, 0.92);
    }

    // Rigidly Parented 3D Cricket Ball + Raised Equatorial Seam
    function drawCricketBall3D(cx, cy, cz, rx, ry, rz, scale) {
      const t = SCENE_THEMES[getSceneThemeKey()];
      M4.compose(mParent, cx, cy, cz, rx, ry, rz, scale, scale, scale);
      drawLitChild(meshes.sphere, mParent, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 1.0, C_BALL_CRIMSON, E_BALL_CRIMSON, 0.22, 0.32);
      drawLitChild(meshes.ring, mParent, 0, 0, 0, 0, 0, 0, 0.525, 1.0, 0.525, t.accent, t.emAccent, 0.15, 0.92);
    }

    function drawHologramTotem(p, stageZ) {
      const t = SCENE_THEMES[getSceneThemeKey()];
      const bob = Math.sin(elapsed * 2.1) * 0.11;
      const baseY = 2.65 + bob;
      const flourish = anim.batFlourish > 0 ? Math.sin(anim.batFlourish * Math.PI) : 0;
      const spin = elapsed * 1.05 + anim.soldFlash * 2.4 + flourish * 0.95;
      const starBoost = p && isStar(p) ? 1.15 : 1.0;
      const role = p ? String(p.role || "Batsman") : "ALL";
      const ringCol = p && isStar(p) ? t.accent : C_CYAN;
      const ringEm = p && isStar(p) ? t.emAccent : t.emMint;

      // Sleek Rectangular Hologram Emitter Pad on Center Stage
      drawLit(meshes.box, 0, 0.675, stageZ, 0, 0, 0, 2.3, 0.025, 2.3, t.stageTop, t.emSoft, 0.15, 0.8);
      drawRectTrim(0, 0.695, stageZ, 2.34, 2.34, 0.045, 0.03, t.accent, t.emAccent);

      // Twin Counter-Rotating Holographic Orbital Rings
      drawLit(meshes.ring, 0, baseY, stageZ, 0.42, spin, 0.25, 1.38 * starBoost, 1.0, 1.38 * starBoost, ringCol, ringEm, 0.12, 0.95);
      drawLit(meshes.ring, 0, baseY, stageZ, -0.48, -spin * 1.3, -0.35, 1.08 * starBoost, 1.0, 1.08 * starBoost, t.accent, t.emSoft, 0.12, 0.95);

      if (role === "Bowler") {
        // Sculpted 3D Spinning Cricket Ball + Raised Equatorial Seam
        drawCricketBall3D(0, baseY, stageZ, 0.38, spin * 1.65, 0.42, 0.86 * starBoost);
      } else if (role === "All-Rounder") {
        // Rigid 3D Cricket Bat + Orbiting Crimson Cricket Ball
        drawCricketBat3D(
          0,
          baseY + 0.04,
          stageZ,
          Math.sin(elapsed * 1.35) * 0.07 + flourish * 0.14,
          spin,
          -0.28 - flourish * 0.12,
          0.95 * starBoost
        );
        const orbitAng = elapsed * 2.15;
        const bx = Math.cos(orbitAng) * 0.78 * starBoost;
        const bz = stageZ + Math.sin(orbitAng) * 0.78 * starBoost;
        const by = baseY + 0.12 + Math.sin(orbitAng * 1.5) * 0.16;
        drawCricketBall3D(bx, by, bz, 0.35, orbitAng * 2.2, 0.3, 0.38 * starBoost);
      } else {
        // Sculpted Rigid 3D Cricket Bat Showcase
        drawCricketBat3D(
          0,
          baseY + 0.04,
          stageZ,
          Math.sin(elapsed * 1.35) * 0.08 + flourish * 0.16,
          spin,
          0.26 + flourish * 0.14,
          starBoost
        );
      }
    }

    function drawTradeArc(fromDesk, toDesk, isAccentBurst) {
      if (!fromDesk || !toDesk || fromDesk.bidder.id === toDesk.bidder.id) return;
      const th = SCENE_THEMES[getSceneThemeKey()];
      const segs = 14;
      const peakY = 4.6 + (isAccentBurst ? 0.8 : 0);
      const col = isAccentBurst ? th.accent : C_CYAN;
      const em = isAccentBurst ? th.emAccent : E_CYAN;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = fromDesk.x + (toDesk.x - fromDesk.x) * t;
        const z = fromDesk.z + (toDesk.z - fromDesk.z) * t;
        const y = 1.25 + Math.sin(t * Math.PI) * peakY;
        // Animated traveling pulse wave along the parabolic trade arc
        const wave = 0.5 + 0.5 * Math.sin(t * 10.0 - elapsed * 6.5);
        const sz = (isAccentBurst ? 0.24 : 0.15) + wave * 0.12;
        drawLit(meshes.sphere, x, y, z, 0, 0, 0, sz, sz, sz, col, em, 0.12, 0.85);
      }
    }

    function drawBeam(tx, ty, tz, rx, ry, rz, sx, sy, sz, color, alpha) {
      const L = beamProg.loc;
      M4.compose(mModel, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(L.uModel, false, mModel);
      gl.uniform3fv(L.uBeamColor, color);
      gl.uniform1f(L.uAlpha, alpha);

      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.beam.pBuf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.beam.uvBuf);
      gl.enableVertexAttribArray(L.aUv);
      gl.vertexAttribPointer(L.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshes.beam.iBuf);
      gl.drawElements(gl.TRIANGLES, meshes.beam.count, gl.UNSIGNED_SHORT, 0);
    }

    // Dynamic Material 3 Android 16 3D Palettes (Dark, Light, AMOLED)
    const SCENE_THEMES = {
      dark: {
        clear: [0.067, 0.075, 0.102],
        fog: new Float32Array([0.067, 0.075, 0.102]),
        floorAccent: new Float32Array([0.71, 0.77, 1.0]),
        lightMode: 0.0,
        floor: new Float32Array([0.095, 0.106, 0.145]),
        body: new Float32Array([0.125, 0.142, 0.195]),
        stageTop: new Float32Array([0.165, 0.185, 0.252]),
        accent: new Float32Array([0.714, 0.769, 1.0]),
        accentDim: new Float32Array([0.36, 0.43, 0.68]),
        wood: new Float32Array([0.21, 0.16, 0.135]),
        woodDark: new Float32Array([0.13, 0.095, 0.08]),
        steel: new Float32Array([0.22, 0.25, 0.33]),
        wall: new Float32Array([0.085, 0.098, 0.138]),
        emAccent: new Float32Array([0.52, 0.60, 0.94]),
        emSoft: new Float32Array([0.24, 0.30, 0.56]),
        emMint: new Float32Array([0.34, 0.78, 0.68]),
        beamPrimary: new Float32Array([0.71, 0.77, 1.0]),
        beamSecondary: new Float32Array([0.44, 0.86, 0.76]),
        beamAlpha: 1.0,
        fallbackBg: ["#1d2233", "#131621", "#0d0f16"],
        fallbackStroke: "#B6C4FF",
      },
      light: {
        clear: [0.92, 0.94, 0.985],
        fog: new Float32Array([0.92, 0.94, 0.985]),
        floorAccent: new Float32Array([0.22, 0.31, 0.76]),
        lightMode: 1.0,
        floor: new Float32Array([0.89, 0.91, 0.96]),
        body: new Float32Array([0.95, 0.96, 0.99]),
        stageTop: new Float32Array([0.86, 0.89, 0.96]),
        accent: new Float32Array([0.22, 0.314, 0.76]),
        accentDim: new Float32Array([0.42, 0.50, 0.82]),
        wood: new Float32Array([0.64, 0.50, 0.38]),
        woodDark: new Float32Array([0.44, 0.33, 0.24]),
        steel: new Float32Array([0.72, 0.76, 0.85]),
        wall: new Float32Array([0.92, 0.94, 0.98]),
        emAccent: new Float32Array([0.14, 0.22, 0.58]),
        emSoft: new Float32Array([0.08, 0.12, 0.34]),
        emMint: new Float32Array([0.02, 0.42, 0.34]),
        beamPrimary: new Float32Array([0.46, 0.56, 0.95]),
        beamSecondary: new Float32Array([0.32, 0.74, 0.66]),
        beamAlpha: 0.35,
        fallbackBg: ["#ffffff", "#edf1fc", "#e2e8f8"],
        fallbackStroke: "#3850C2",
      },
      amoled: {
        clear: [0.0, 0.0, 0.0],
        fog: new Float32Array([0.0, 0.0, 0.0]),
        floorAccent: new Float32Array([0.608, 0.722, 1.0]),
        lightMode: 0.0,
        floor: new Float32Array([0.018, 0.020, 0.028]),
        body: new Float32Array([0.035, 0.040, 0.056]),
        stageTop: new Float32Array([0.058, 0.066, 0.092]),
        accent: new Float32Array([0.608, 0.722, 1.0]),
        accentDim: new Float32Array([0.26, 0.35, 0.62]),
        wood: new Float32Array([0.13, 0.10, 0.09]),
        woodDark: new Float32Array([0.07, 0.055, 0.05]),
        steel: new Float32Array([0.11, 0.13, 0.18]),
        wall: new Float32Array([0.022, 0.025, 0.036]),
        emAccent: new Float32Array([0.48, 0.60, 0.98]),
        emSoft: new Float32Array([0.20, 0.28, 0.54]),
        emMint: new Float32Array([0.28, 0.84, 0.72]),
        beamPrimary: new Float32Array([0.61, 0.72, 1.0]),
        beamSecondary: new Float32Array([0.36, 0.90, 0.78]),
        beamAlpha: 0.88,
        fallbackBg: ["#0a0c14", "#040508", "#000000"],
        fallbackStroke: "#9BB8FF",
      },
    };

    const E_ZERO = new Float32Array([0, 0, 0]);
    const E_WHITE_LAMP = new Float32Array([0.98, 0.98, 1.0]);
    const C_BEAM_WAR = new Float32Array([0.98, 0.42, 0.24]);
    const tmpCol = new Float32Array(3);
    const tmpEm = new Float32Array(3);

    // Helper: draw crisp 4-sided rectangular architectural perimeter trim bars
    function drawRectTrim(cx, cy, cz, w, d, thick, h, col, em) {
      drawLit(meshes.box, cx, cy, cz + d * 0.5, 0, 0, 0, w + thick, h, thick, col, em, 0.14, 0.92);
      drawLit(meshes.box, cx, cy, cz - d * 0.5, 0, 0, 0, w + thick, h, thick, col, em, 0.14, 0.92);
      drawLit(meshes.box, cx - w * 0.5, cy, cz, 0, 0, 0, thick, h, d, col, em, 0.14, 0.92);
      drawLit(meshes.box, cx + w * 0.5, cy, cz, 0, 0, 0, thick, h, d, col, em, 0.14, 0.92);
    }

    // Modern Rectangular-Aligned Executive Seating Layout facing the Rectangular Stage
    function getDeskLayout(r) {
      const bidders = (r && r.bidders && r.bidders.length)
        ? r.bidders
        : [
            { id: "demo-1", name: "Desk 1", color: "#38BDF8" },
            { id: "demo-2", name: "Desk 2", color: "#818CF8" },
            { id: "demo-3", name: "Desk 3", color: "#A855F7" },
            { id: "demo-4", name: "Desk 4", color: "#F97316" },
            { id: "demo-5", name: "Desk 5", color: "#10B981" },
            { id: "demo-6", name: "Desk 6", color: "#EC4899" },
          ];
      const count = bidders.length;
      const frontCount = count <= 6 ? count : Math.min(6, Math.ceil(count * 0.6));
      const sideTotal = count - frontCount;
      const leftCount = Math.ceil(sideTotal / 2);
      const rightCount = sideTotal - leftCount;
      const layout = [];

      // Crisp straight front executive row parallel to the rectangular stage
      const frontSpan = Math.min(15.2, Math.max(3.2, (frontCount - 1) * 3.05));
      for (let i = 0; i < frontCount; i++) {
        const b = bidders[i];
        const frac = frontCount === 1 ? 0.5 : i / (frontCount - 1);
        const x = -frontSpan * 0.5 + frac * frontSpan;
        const z = 4.95;
        const rotY = Math.atan2(-x * 0.25, -4.2 - z);
        layout.push({ bidder: b, x, z, rotY });
      }

      // Crisp rectangular left & right wing returns for larger rooms (7+ bidders)
      for (let i = 0; i < leftCount; i++) {
        const b = bidders[frontCount + i];
        const x = -9.6;
        const z = 2.6 - i * 3.1;
        const rotY = Math.atan2(-x, -4.2 - z);
        layout.push({ bidder: b, x, z, rotY });
      }
      for (let i = 0; i < rightCount; i++) {
        const b = bidders[frontCount + leftCount + i];
        const x = 9.6;
        const z = 2.6 - i * 3.1;
        const rotY = Math.atan2(-x, -4.2 - z);
        layout.push({ bidder: b, x, z, rotY });
      }

      return layout;
    }

    function frameBidderDesk(d, wideOffset) {
      const ang = Math.atan2(d.x, d.z + 4.2);
      cam.autoOrbit = false;
      cam.tYaw = wideOffset ? ang * 0.68 : ang * 0.90;
      cam.tPitch = wideOffset ? 0.23 : 0.20;
      cam.tDist = wideOffset ? 10.6 : 7.0;
      cam.tTx = d.x * (wideOffset ? 0.58 : 0.82);
      cam.tTy = wideOffset ? 1.66 : 1.46;
      cam.tTz = (wideOffset ? -0.55 : -0.30) + d.z * (wideOffset ? 0.56 : 0.82);
    }

    function renderWebGL(dt) {
      if (!gl || contextLost) return;

      const theme = SCENE_THEMES[getSceneThemeKey()];
      const C_FLOOR = theme.floor;
      const C_BODY = theme.body;
      const C_STAGE_TOP = theme.stageTop;
      const C_ACCENT = theme.accent;
      const C_ACCENT_DIM = theme.accentDim;
      const C_WOOD = theme.wood;
      const C_WOOD_DARK = theme.woodDark;
      const C_STEEL = theme.steel;
      const C_WALL = theme.wall;
      const E_ACCENT = theme.emAccent;
      const E_SOFT = theme.emSoft;
      const E_MINT = theme.emMint;

      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      gl.viewport(0, 0, w, h);
      gl.clearColor(theme.clear[0], theme.clear[1], theme.clear[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      const r = anim.roomSnapshot;
      const desks = getDeskLayout(r);
      const leadingId = r && r.phase === "LIVE_AUCTION" ? r.highestBidderId : null;
      const leadDesk = leadingId ? desks.find((d) => d.bidder.id === leadingId) : null;

      if (appState.cameraPreset === "LEADER" && !cam.dragging) {
        if (leadDesk) {
          frameBidderDesk(leadDesk, false);
        } else {
          const lp = CAM_PRESETS.LEADER;
          cam.tYaw = lp.yaw;
          cam.tPitch = lp.pitch;
          cam.tDist = lp.dist;
          cam.tTx = lp.tx;
          cam.tTy = lp.ty;
          cam.tTz = lp.tz;
        }
      }

      if (cam.autoOrbit && !cam.dragging) {
        cam.tYaw += dt * 0.14;
      }
      const damp = 1 - Math.exp(-6.2 * dt);
      cam.yaw += (cam.tYaw - cam.yaw) * damp;
      cam.pitch += (cam.tPitch - cam.pitch) * damp;
      cam.dist += (cam.tDist - cam.dist) * damp;
      cam.tx += (cam.tTx - cam.tx) * damp;
      cam.ty += (cam.tTy - cam.ty) * damp;
      cam.tz += (cam.tTz - cam.tz) * damp;
      if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.4);

      const shakeAmt = cam.shake * cam.shake * 0.22;
      const shakeX = shakeAmt ? Math.sin(elapsed * 58) * shakeAmt : 0;
      const shakeY = shakeAmt ? Math.cos(elapsed * 49) * shakeAmt * 0.7 : 0;

      const camX = cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist + shakeX;
      const camY = Math.max(0.95, cam.ty + Math.sin(cam.pitch) * cam.dist + shakeY);
      const camZ = cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;

      M4.perspective(mProj, 0.76, w / h, 0.25, 115.0);
      M4.lookAt(mView, camX, camY, camZ, cam.tx, cam.ty, cam.tz, 0, 1, 0);
      M4.multiply(mPV, mProj, mView);

      if (leadDesk) {
        anim.tSpotX = leadDesk.x;
        anim.tSpotY = 2.5;
        anim.tSpotZ = leadDesk.z;
        const rgb = hexToRgb01(leadDesk.bidder.color);
        anim.tSpotR = rgb[0] * 0.85 + 0.15;
        anim.tSpotG = rgb[1] * 0.85 + 0.15;
        anim.tSpotB = rgb[2] * 0.85 + 0.15;
      } else if (r && r.phase === "TRADING") {
        anim.tSpotX = Math.sin(elapsed * 0.65) * 4.2;
        anim.tSpotY = 3.2;
        anim.tSpotZ = -1.6;
        anim.tSpotR = 0.44; anim.tSpotG = 0.86; anim.tSpotB = 0.76;
      } else {
        anim.tSpotX = Math.sin(elapsed * 0.38) * 2.0;
        anim.tSpotY = 3.5;
        anim.tSpotZ = -3.9;
        anim.tSpotR = theme.accent[0]; anim.tSpotG = theme.accent[1]; anim.tSpotB = theme.accent[2];
      }

      const sDamp = 1 - Math.exp(-5.5 * dt);
      anim.spotX += (anim.tSpotX - anim.spotX) * sDamp;
      anim.spotY += (anim.tSpotY - anim.spotY) * sDamp;
      anim.spotZ += (anim.tSpotZ - anim.spotZ) * sDamp;
      anim.spotR += (anim.tSpotR - anim.spotR) * sDamp;
      anim.spotG += (anim.tSpotG - anim.spotG) * sDamp;
      anim.spotB += (anim.tSpotB - anim.spotB) * sDamp;

      if (anim.gavelActive) {
        anim.gavelPhase += dt * (anim.gavelWarnType > 0 ? 3.2 : 2.4);
        if (anim.gavelPhase >= 1.6) {
          anim.gavelPhase = 0;
          anim.gavelActive = false;
          anim.gavelWarnType = 0;
        }
      }
      if (anim.soldFlash > 0) anim.soldFlash = Math.max(0, anim.soldFlash - dt * 1.4);
      if (anim.tradeFlash > 0) anim.tradeFlash = Math.max(0, anim.tradeFlash - dt * 0.55);
      if (anim.batFlourish > 0) anim.batFlourish = Math.max(0, anim.batFlourish - dt * 1.65);

      const gStageLive = r && r.phase === "LIVE_AUCTION" ? Number(r.gavelStage || 0) : 0;
      const curBidNum = r && r.highestBidderId ? Number(r.currentBid || 0) : 0;
      const targetHeat = gStageLive === 2 ? 1.0 : gStageLive === 1 ? 0.72 : Math.min(1.0, Math.max(0, (curBidNum - 3.0) / 13.0));
      anim.bidHeat += (targetHeat - anim.bidHeat) * (1 - Math.exp(-3.5 * dt));

      // Interactive 3D picking targets
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      pickTargets.length = 0;
      const gProj = projectWorldToScreen(0.45, 2.20, -2.2, cw, ch);
      if (gProj) {
        pickTargets.push({
          type: "GAVEL",
          id: "GAVEL",
          x: gProj.x,
          y: gProj.y,
          radius: Math.max(24, Math.min(54, 480 / gProj.depth)),
          depth: gProj.depth,
        });
      }
      desks.forEach((d) => {
        const dp = projectWorldToScreen(d.x, 0.92, d.z, cw, ch);
        if (dp) {
          pickTargets.push({
            type: "DESK",
            id: d.bidder.id,
            bidder: d.bidder,
            x: dp.x,
            y: dp.y,
            radius: Math.max(28, Math.min(72, 680 / dp.depth)),
            depth: dp.depth,
          });
        }
      });

      // ---- 1. MODERN RECTANGULAR ARCHITECTURAL STAGE & PAVILION ----
      gl.useProgram(litProg);
      const L = litProg.loc;
      gl.uniformMatrix4fv(L.uProjView, false, mPV);
      gl.uniform3f(L.uCamPos, camX, camY, camZ);
      gl.uniform3f(L.uSpotPos, anim.spotX, anim.spotY, anim.spotZ);
      gl.uniform3f(L.uSpotColor, anim.spotR, anim.spotG, anim.spotB);
      gl.uniform1f(L.uSpotIntensity, 1.46 + anim.soldFlash * 1.45);
      gl.uniform3fv(L.uFogColor, theme.fog);
      gl.uniform3fv(L.uFloorAccent, theme.floorAccent);
      gl.uniform1f(L.uLightMode, theme.lightMode);
      gl.uniform1f(L.uTime, elapsed);

      const stageZ = -4.2;

      // Seamless Architectural Arena Floor
      drawLit(meshes.box, 0, -0.1, 0, 0, 0, 0, 64, 0.2, 64, C_FLOOR, E_ZERO, 0.16, 0.30);

      // Straight Rectangular Rear Architectural Wall + 19 Linear Vertical Acoustic Fins
      drawLit(meshes.box, 0, 4.9, -11.3, 0, 0, 0, 32, 10.2, 0.45, C_WALL, E_ZERO, 0.56, 0.16);
      const finCount = 19;
      for (let fi = 0; fi < finCount; fi++) {
        const fx = -13.5 + (fi / (finCount - 1)) * 27.0;
        const isAccentFin = fi % 3 === 0;
        drawLit(meshes.box, fx, 4.8, -10.85, 0, 0, 0, 0.30, 9.6, 0.65, C_BODY, E_ZERO, 0.42, 0.24);
        drawLit(meshes.box, fx, 4.8, -10.50, 0, 0, 0, 0.04, 9.1, 0.04, C_ACCENT, isAccentFin ? E_SOFT : E_ZERO, 0.16, 0.90);
      }

      // Crisp Rectangular Flanking Side Wing Galleries (left & right hall walls)
      [-15.2, 15.2].forEach((sx) => {
        const inward = sx < 0 ? 1 : -1;
        drawLit(meshes.box, sx, 2.7, -1.6, 0, 0, 0, 1.1, 0.42, 18.5, C_BODY, E_ZERO, 0.36, 0.28);
        drawLit(meshes.box, sx + inward * 0.56, 2.92, -1.6, 0, 0, 0, 0.045, 0.04, 18.5, C_ACCENT, anim.bidHeat > 0.55 ? E_ACCENT : E_SOFT, 0.14, 0.92);
        drawLit(meshes.box, sx, 4.8, -1.6, 0, 0, 0, 1.1, 0.42, 18.5, C_BODY, E_ZERO, 0.36, 0.28);
        drawLit(meshes.box, sx + inward * 0.56, 5.02, -1.6, 0, 0, 0, 0.045, 0.04, 18.5, C_ACCENT, E_SOFT, 0.14, 0.92);
      });

      // Subtle Architectural Camera Flashes
      const flashRate = 0.8 + anim.bidHeat * 3.4 + anim.soldFlash * 8.5;
      for (let i = 0; i < FLASH_COUNT; i++) {
        const fl = stadiumFlashes[i];
        if (fl.life > 0) {
          fl.life = Math.max(0, fl.life - dt * 5.6);
          const sz = 0.16 + fl.life * 0.30;
          tmpEm[0] = fl.life * 1.5;
          tmpEm[1] = fl.life * 1.6;
          tmpEm[2] = fl.life * 1.8;
          drawLit(meshes.sphere, fl.x, fl.y, fl.z, 0, 0, 0, sz, sz, sz, C_ACCENT, tmpEm, 0.1, 0.1);
        } else {
          fl.nextAt -= dt * flashRate;
          if (fl.nextAt <= 0) {
            fl.life = 1.0;
            fl.nextAt = 1.6 + Math.random() * 5.0;
          }
        }
      }

      // ---- 3-TIER CANTILEVERED RECTANGULAR STAGE PLATFORM ----
      // Tier 1 (Base Rectangular Plinth: 17.2 W x 9.8 D)
      drawLit(meshes.box, 0, 0.11, stageZ, 0, 0, 0, 17.2, 0.22, 9.8, C_BODY, E_ZERO, 0.22, 0.38);
      drawRectTrim(0, 0.23, stageZ, 17.24, 9.84, 0.055, 0.036, C_ACCENT, E_SOFT);
      // Tier 2 (Mid Rectangular Deck: 13.8 W x 7.6 D)
      drawLit(meshes.box, 0, 0.33, stageZ, 0, 0, 0, 13.8, 0.22, 7.6, C_STAGE_TOP, E_ZERO, 0.17, 0.45);
      drawRectTrim(0, 0.45, stageZ, 13.84, 7.64, 0.055, 0.038, C_ACCENT, E_ACCENT);
      // Tier 3 (Top Rectangular Hero Stage: 10.4 W x 5.4 D)
      drawLit(meshes.box, 0, 0.55, stageZ, 0, 0, 0, 10.4, 0.22, 5.4, C_FLOOR, E_ZERO, 0.13, 0.52);
      drawRectTrim(0, 0.67, stageZ, 10.44, 5.44, 0.055, 0.04, C_ACCENT, E_ACCENT);

      // Minimalist Rectangular Front Stage Steps & Floor Runner
      drawLit(meshes.box, 0, 0.10, 1.05, 0, 0, 0, 3.6, 0.20, 0.72, C_STAGE_TOP, E_ZERO, 0.22, 0.32);
      drawLit(meshes.box, 0, 0.012, 3.2, 0, 0, 0, 2.2, 0.02, 4.0, C_STAGE_TOP, E_ZERO, 0.22, 0.24);
      drawLit(meshes.box, -1.12, 0.018, 3.2, 0, 0, 0, 0.04, 0.018, 4.0, C_ACCENT, E_SOFT, 0.16, 0.88);
      drawLit(meshes.box, 1.12, 0.018, 3.2, 0, 0, 0, 0.04, 0.018, 4.0, C_ACCENT, E_SOFT, 0.16, 0.88);

      // Crisp Flat Rectangular LED Cinema Monolith Wall Backing & Architectural Frame
      drawLit(meshes.box, 0, 3.95, -9.72, 0, 0, 0, 11.72, 5.22, 0.22, C_STEEL, E_ZERO, 0.22, 0.84);
      // Thin luminous rectangular accent bezel around the monolith wall
      drawLit(meshes.box, 0, 6.57, -9.58, 0, 0, 0, 11.74, 0.05, 0.05, C_ACCENT, E_ACCENT, 0.14, 0.92);
      drawLit(meshes.box, 0, 1.33, -9.58, 0, 0, 0, 11.74, 0.05, 0.05, C_ACCENT, E_SOFT, 0.14, 0.92);
      drawLit(meshes.box, -5.86, 3.95, -9.58, 0, 0, 0, 0.05, 5.26, 0.05, C_ACCENT, E_SOFT, 0.14, 0.92);
      drawLit(meshes.box, 5.86, 3.95, -9.58, 0, 0, 0, 0.05, 5.26, 0.05, C_ACCENT, E_SOFT, 0.14, 0.92);
      // Twin slender vertical structural pylons supporting the rectangular LED wall
      drawLit(meshes.box, -4.6, 0.96, -9.70, 0, 0, 0, 0.24, 1.65, 0.26, C_STEEL, E_ZERO, 0.25, 0.82);
      drawLit(meshes.box, 4.6, 0.96, -9.70, 0, 0, 0, 0.24, 1.65, 0.26, C_STEEL, E_ZERO, 0.25, 0.82);

      // ---- 2. MINIMALIST RECTANGULAR MONOLITH LECTERN + ARTICULATED 3D GAVEL ----
      const podY = 0.66;
      const podZ = -2.35;
      drawLit(meshes.box, 0, podY + 0.045, podZ, 0, 0, 0, 1.72, 0.09, 0.92, C_ACCENT_DIM, E_ZERO, 0.20, 0.88);
      drawLit(meshes.box, 0, podY + 0.64, podZ, 0, 0, 0, 1.44, 1.10, 0.68, C_BODY, E_ZERO, 0.22, 0.40);
      drawLit(meshes.box, 0, podY + 0.64, podZ + 0.355, 0, 0, 0, 0.048, 0.96, 0.03, C_ACCENT, E_ACCENT, 0.15, 0.92);
      drawLit(meshes.box, 0, podY + 1.15, podZ + 0.355, 0, 0, 0, 1.44, 0.036, 0.036, C_ACCENT, E_SOFT, 0.15, 0.92);
      drawLit(meshes.box, 0, podY + 1.24, podZ + 0.04, 0.06, 0, 0, 1.94, 0.09, 0.98, C_WOOD, E_ZERO, 0.28, 0.16);
      drawLit(meshes.cyl, -0.58, podY + 1.46, podZ + 0.14, 0.16, 0, 0, 0.028, 0.38, 0.028, C_STEEL, E_ZERO, 0.18, 0.90);
      drawLit(meshes.cyl, -0.58, podY + 1.64, podZ + 0.20, 1.1, 0, 0, 0.068, 0.12, 0.068, C_ACCENT, E_SOFT, 0.2, 0.88);

      const blockX = 0.44, blockY = podY + 1.33, blockZ = podZ + 0.14;
      drawLit(meshes.cyl, blockX, blockY, blockZ, 0, 0, 0, 0.42, 0.08, 0.42, C_WOOD_DARK, E_ZERO, 0.30, 0.14);
      drawLit(meshes.cyl, blockX, blockY + 0.04, blockZ, 0, 0, 0, 0.44, 0.015, 0.44, C_ACCENT, E_SOFT, 0.16, 0.92);

      let gavelLift = 0.0;
      let gavelPitch = 0.0;
      if (anim.gavelActive) {
        const gp = anim.gavelPhase;
        if (gp < 0.45) {
          const t = gp / 0.45;
          gavelLift = Math.sin(t * Math.PI * 0.5) * 0.65;
          gavelPitch = -t * 1.15;
        } else if (gp < 0.72) {
          const t = (gp - 0.45) / 0.27;
          gavelLift = (1 - t * t) * 0.65;
          gavelPitch = -1.15 + t * t * 1.28;
        } else {
          const t = (gp - 0.72) / 0.88;
          gavelLift = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 0.12;
          gavelPitch = Math.sin(t * Math.PI * 2) * (1 - t) * 0.14;
        }
      }
      const gPivotX = blockX + 0.08;
      const gPivotY = blockY + 0.15 + gavelLift;
      const gPivotZ = blockZ;
      drawLit(meshes.cyl, gPivotX + 0.24, gPivotY, gPivotZ, 0, 0, Math.PI / 2 + gavelPitch, 0.05, 0.66, 0.05, C_WOOD, E_ZERO, 0.28, 0.16);
      const headX = gPivotX - Math.cos(gavelPitch) * 0.06;
      const headY = gPivotY - Math.sin(gavelPitch) * 0.28;
      drawLit(meshes.cyl, headX, headY, gPivotZ, Math.PI / 2, 0, gavelPitch, 0.155, 0.34, 0.155, C_WOOD_DARK, E_ZERO, 0.26, 0.18);
      drawLit(meshes.cyl, headX, headY, gPivotZ - 0.11, Math.PI / 2, 0, gavelPitch, 0.168, 0.032, 0.168, C_ACCENT, E_SOFT, 0.14, 0.94);
      drawLit(meshes.cyl, headX, headY, gPivotZ + 0.11, Math.PI / 2, 0, gavelPitch, 0.168, 0.032, 0.168, C_ACCENT, E_SOFT, 0.14, 0.94);

      // ---- 3. FLOATING RECTANGULAR ARCHITECTURAL CEILING LIGHT CANOPY ----
      const canopyY = 7.45;
      // Outer architectural rectangular canopy frame (13.8 W x 6.8 D)
      drawRectTrim(0, canopyY, stageZ + 0.4, 13.8, 6.8, 0.16, 0.12, C_STEEL, E_ZERO);
      drawRectTrim(0, canopyY - 0.07, stageZ + 0.4, 13.8, 6.8, 0.05, 0.035, C_ACCENT, E_SOFT);
      // Inner luminous rectangular diffuser frame (9.6 W x 4.4 D)
      drawRectTrim(0, canopyY - 0.12, stageZ + 0.4, 9.6, 4.4, 0.08, 0.06, C_ACCENT, E_WHITE_LAMP);
      // 4 slender architectural corner suspension rods
      [[-6.7, stageZ - 2.9], [6.7, stageZ - 2.9], [-6.7, stageZ + 3.7], [6.7, stageZ + 3.7]].forEach(([sx, sz]) => {
        drawLit(meshes.cyl, sx, canopyY + 2.4, sz, 0, 0, 0, 0.032, 4.8, 0.032, C_STEEL, E_ZERO, 0.22, 0.88);
      });
      // 5 architectural linear downlights along the front canopy edge
      const lampXs = [-6.2, -3.1, 0.0, 3.1, 6.2];
      lampXs.forEach((lx) => {
        drawLit(meshes.box, lx, canopyY - 0.20, stageZ + 0.4, 0, 0, 0, 0.42, 0.20, 0.22, C_STEEL, E_ZERO, 0.26, 0.84);
        drawLit(meshes.box, lx, canopyY - 0.31, stageZ + 0.4, 0, 0, 0, 0.36, 0.035, 0.14, C_ACCENT, E_WHITE_LAMP, 0.1, 0.1);
      });

      // ---- 4. MODERN CANTILEVERED FLOATING BIDDER TABLES & ARTICULATED PADDLES ----
      desks.forEach((d, idx) => {
        const b = d.bidder;
        const isLeading = Boolean(leadingId && b.id === leadingId);
        const isHovered = Boolean(hoveredTarget && hoveredTarget.type === "DESK" && hoveredTarget.id === b.id);
        const rgb = hexToRgb01(b.color);
        tmpCol[0] = rgb[0]; tmpCol[1] = rgb[1]; tmpCol[2] = rgb[2];

        const targetRaise = isLeading ? 1.0 : 0.0;
        const curRaise = anim.paddleHeights[b.id] || 0;
        const nextRaise = curRaise + (targetRaise - curRaise) * (1 - Math.exp(-9.0 * dt));
        anim.paddleHeights[b.id] = nextRaise;

        const emBoost = isLeading ? 1.0 : isHovered ? 0.62 : 0.24;
        tmpEm[0] = rgb[0] * emBoost;
        tmpEm[1] = rgb[1] * emBoost;
        tmpEm[2] = rgb[2] * emBoost;

        const sinR = Math.sin(d.rotY);
        const cosR = Math.cos(d.rotY);

        const legOff = 0.88;
        drawLit(meshes.box, d.x - cosR * legOff, 0.44, d.z + sinR * legOff, 0, d.rotY, 0, 0.14, 0.88, 0.68, C_STEEL, E_ZERO, 0.24, 0.82);
        drawLit(meshes.box, d.x + cosR * legOff, 0.44, d.z - sinR * legOff, 0, d.rotY, 0, 0.14, 0.88, 0.68, C_STEEL, E_ZERO, 0.24, 0.82);
        drawLit(meshes.box, d.x, 0.58, d.z, 0, d.rotY, 0, 2.26, 0.66, 0.82, C_BODY, E_ZERO, 0.24, 0.36);
        drawLit(meshes.box, d.x, 0.96, d.z, 0, d.rotY, 0, 2.48, 0.08, 1.06, C_WOOD, E_ZERO, 0.26, 0.18);

        const fx = d.x + sinR * 0.43;
        const fz = d.z + cosR * 0.43;
        drawLit(meshes.box, fx, 0.90, fz, 0, d.rotY, 0, 2.24, 0.036, 0.036, isLeading || isHovered ? C_ACCENT : tmpCol, isLeading || isHovered ? E_ACCENT : tmpEm, 0.14, 0.92);
        drawLit(meshes.box, fx, 0.27, fz, 0, d.rotY, 0, 2.12, 0.028, 0.036, tmpCol, tmpEm, 0.16, 0.72);
        // Illuminated rectangular floor accent under the Highest Bidder's table
        if (isLeading) {
          drawLit(meshes.box, d.x, 0.02, d.z, 0, d.rotY, 0, 2.75, 0.022, 1.38, tmpCol, tmpEm, 0.14, 0.85);
        }

        const mx = d.x - cosR * 0.56;
        const mz = d.z + sinR * 0.56;
        drawLit(meshes.box, mx, 1.15, mz, -0.34, d.rotY, 0, 0.48, 0.30, 0.03, C_STEEL, isLeading ? E_ACCENT : E_MINT, 0.18, 0.68);

        const wave = isLeading ? Math.sin(elapsed * 6.8 + idx) * 0.12 : 0;
        const padX = d.x + cosR * 0.64;
        const padZ = d.z - sinR * 0.64;
        const padY = 1.10 + nextRaise * 1.24;
        drawLit(meshes.cyl, padX, padY, padZ, 0, d.rotY, wave, 0.038, 0.58, 0.038, C_WOOD, E_ZERO, 0.28, 0.18);
        drawLit(meshes.box, padX - Math.sin(wave) * 0.34, padY + 0.42, padZ, 0, d.rotY, wave, 0.56, 0.44, 0.045, tmpCol, tmpEm, 0.18, 0.35);
        drawLit(meshes.box, padX - Math.sin(wave) * 0.34, padY + 0.65, padZ, 0, d.rotY, wave, 0.58, 0.036, 0.055, C_ACCENT, isLeading ? E_ACCENT : E_SOFT, 0.14, 0.92);
      });

      // ---- 4B. FLOATING 3D HOLOGRAPHIC PLAYER TOTEM ON CENTER STAGE ----
      const activeP = r && (r.activePlayer || (r.showcase && r.showcase.player));
      if (!r || r.phase !== "TRADING") {
        drawHologramTotem(activeP, stageZ);
      }

      // ---- 4C. 3D GLOWING TRADE BEAM ARCS ----
      if (r && r.phase === "TRADING") {
        const drawnPairs = {};
        (r.tradeOffers || []).forEach((o) => {
          const dA = desks.find((d) => d.bidder.id === o.fromBidderId);
          const dB = desks.find((d) => d.bidder.id === o.toBidderId);
          if (dA && dB) {
            drawnPairs[o.fromBidderId + "|" + o.toBidderId] = true;
            drawTradeArc(dA, dB, false);
          }
        });
        if (appState.tradeFromId && appState.tradeToId && !drawnPairs[appState.tradeFromId + "|" + appState.tradeToId]) {
          const dA = desks.find((d) => d.bidder.id === appState.tradeFromId);
          const dB = desks.find((d) => d.bidder.id === appState.tradeToId);
          drawTradeArc(dA, dB, false);
        }
      }
      if (anim.tradeFlash > 0 && anim.tradeFlashFrom && anim.tradeFlashTo) {
        const dA = desks.find((d) => d.bidder.id === anim.tradeFlashFrom);
        const dB = desks.find((d) => d.bidder.id === anim.tradeFlashTo);
        drawTradeArc(dA, dB, true);
      }

      // ---- 4D. EXPANDING 3D STAGE SHOCKWAVES & TUMBLING 3D CONFETTI ----
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (!sw.active) continue;
        sw.t += dt * 1.15;
        if (sw.t >= 1.0) {
          sw.active = false;
          continue;
        }
        const rad = 1.6 + sw.t * 14.5;
        const fade = (1 - sw.t) * (1 - sw.t);
        tmpCol[0] = sw.r; tmpCol[1] = sw.g; tmpCol[2] = sw.b;
        tmpEm[0] = sw.r * fade * 1.4; tmpEm[1] = sw.g * fade * 1.4; tmpEm[2] = sw.b * fade * 1.4;
        drawLit(meshes.ring, sw.x, 0.72 - sw.t * 0.45, sw.z, 0, 0, 0, rad, 0.85, rad, tmpCol, tmpEm, 0.1, 0.9);
      }

      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const c = confetti3d[i];
        if (!c.active) continue;
        c.life += dt;
        if (c.life >= c.maxLife || c.y < 0.04) {
          c.active = false;
          continue;
        }
        c.vy -= 7.8 * dt;
        c.vx *= 1 - dt * 0.45;
        c.vz *= 1 - dt * 0.45;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rx += c.vrx * dt;
        c.ry += c.vry * dt;
        c.rz += c.vrz * dt;
        drawLit(meshes.box, c.x, c.y, c.z, c.rx, c.ry, c.rz, c.sx, c.sy, 0.015, c.col, c.em, 0.2, 0.5);
      }

      // ---- 5. FLAT RECTANGULAR LED WALL + PER-DESK LIVE LED NAMEPLATES ----
      drawScreen(meshes.quad, 0, 3.95, -9.56, 0, 11.4, 4.9);

      desks.slice(0, 12).forEach((d, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const u0 = col * 0.5;
        const v0 = row / 6;
        const uW = 0.5;
        const vH = 1 / 6;
        const sinR = Math.sin(d.rotY);
        const cosR = Math.cos(d.rotY);
        drawAtlasQuad(d.x + sinR * 0.425, 0.58, d.z + cosR * 0.425, d.rotY, 2.12, 0.50, u0, v0, uW, vH);
        drawAtlasQuad(d.x - sinR * 0.425, 0.58, d.z - cosR * 0.425, d.rotY + Math.PI, 2.12, 0.50, u0, v0, uW, vH);
      });

      // ---- 6. ARCHITECTURAL VOLUMETRIC CANOPY BEAMS ----
      gl.useProgram(beamProg);
      gl.uniformMatrix4fv(beamProg.loc.uProjView, false, mPV);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);

      const ba = theme.beamAlpha;
      if (!r || r.phase !== "TRADING") {
        drawBeam(0, 2.40, stageZ, Math.PI, 0, 0, 1.25, 3.3, 1.25, theme.beamPrimary, (0.10 + anim.soldFlash * 0.12) * ba);
      }

      lampXs.forEach((lx, idx) => {
        const isCenterBeam = idx === 1 || idx === 2 || idx === 3;
        const speedMult = 1.0 + anim.bidHeat * 1.15;
        const sway = Math.sin(elapsed * 0.48 * speedMult + idx * 1.35) * (0.10 + anim.bidHeat * 0.10);
        const targetX = leadDesk && isCenterBeam ? leadDesk.x * 0.45 : lx * 0.35;
        const tiltZ = Math.atan2(targetX - lx, 7.2) + sway * 0.25;
        const tiltX = leadDesk && isCenterBeam ? 0.30 : -0.05;
        const beamCol = !isCenterBeam && anim.bidHeat > 0.62 ? C_BEAM_WAR : isCenterBeam ? theme.beamPrimary : theme.beamSecondary;
        drawBeam(
          lx + (targetX - lx) * 0.32,
          3.85,
          stageZ + 0.5 + (leadDesk && isCenterBeam ? 1.9 : 0),
          tiltX,
          0,
          tiltZ,
          1.32,
          7.3,
          1.32,
          beamCol,
          ((isCenterBeam ? 0.08 : 0.05) + anim.bidHeat * 0.045 + anim.soldFlash * 0.08) * ba
        );
      });

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // Graceful 2D Canvas fallback if WebGL is unavailable
    function render2DFallback() {
      if (!ctx2dFallback || !canvas) return;
      const theme = SCENE_THEMES[getSceneThemeKey()];
      const w = (canvas.width = canvas.clientWidth || window.innerWidth);
      const h = (canvas.height = canvas.clientHeight || window.innerHeight);
      const ctx = ctx2dFallback;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.22, 40, w * 0.5, h * 0.45, Math.max(w, h) * 0.8);
      g.addColorStop(0, theme.fallbackBg[0]);
      g.addColorStop(0.55, theme.fallbackBg[1]);
      g.addColorStop(1, theme.fallbackBg[2]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (screenCanvas) {
        const sw = Math.min(w * 0.72, 680);
        const sh = sw * 0.5;
        ctx.drawImage(screenCanvas, (w - sw) / 2, 64, sw, sh);
        ctx.strokeStyle = theme.fallbackStroke;
        ctx.lineWidth = 2;
        ctx.strokeRect((w - sw) / 2, 64, sw, sh);
      }
    }

    function afterDrawSoftware(cb) {
      if (isWebGL2 && gl && gl.fenceSync) {
        try {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 6);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 6);
          return;
        } catch (_) {}
      }
      frameId = window.setTimeout(cb, 85);
    }

    function tick(now) {
      const ts = typeof now === "number" ? now : performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
      lastTs = ts;
      elapsed += dt;

      if (gl) {
        renderWebGL(dt);
        if (isSoftwareGl) afterDrawSoftware(tick);
        else frameId = requestAnimationFrame(tick);
      } else {
        render2DFallback();
        frameId = window.setTimeout(tick, 250);
      }
    }

    function findPickTarget(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < pickTargets.length; i++) {
        const t = pickTargets[i];
        const d = Math.hypot(px - t.x, py - t.y);
        if (d <= t.radius && t.depth < bestScore) {
          bestScore = t.depth;
          best = t;
        }
      }
      return best;
    }

    function updateHoverTooltip(clientX, clientY) {
      const tip = document.getElementById("stage3dTooltip");
      if (!tip || cam.dragging) {
        if (tip) tip.classList.add("hidden");
        return;
      }
      const hit = findPickTarget(clientX, clientY);
      hoveredTarget = hit;
      if (!hit) {
        canvas.style.cursor = "grab";
        tip.classList.add("hidden");
        return;
      }
      canvas.style.cursor = "pointer";
      const r = anim.roomSnapshot;
      if (hit.type === "GAVEL") {
        const canSellNow = r && r.phase === "LIVE_AUCTION" && r.highestBidderName && appState.session && appState.session.isHost;
        tip.innerHTML = canSellNow
          ? `<strong>3D Auctioneer Gavel</strong> &middot; Tap to SELL to ${esc(r.highestBidderName)} (${formatINR(r.currentBid)})`
          : `<strong>3D Auctioneer Gavel</strong> &middot; Tap to test hammer slam`;
      } else if (hit.type === "DESK" && hit.bidder) {
        const b = hit.bidder;
        const purseTxt = typeof b.purse === "number" ? formatINR(b.purse) : "\u20B9120.00 Cr";
        const cnt = b.players ? b.players.length : 0;
        const hint = appState.demoMode
          ? "Tap to Raise Paddle & Bid!"
          : r && r.phase === "TRADING"
          ? "Tap to Target Trade Beam"
          : "Tap to Inspect Roster";
        tip.innerHTML = `<strong>${esc(b.name)}</strong> &middot; ${purseTxt} &middot; ${cnt} Players &middot; <span style="color:var(--accent-primary);">${hint}</span>`;
      }
      tip.style.left = Math.max(80, Math.min(window.innerWidth - 80, clientX)) + "px";
      tip.style.top = Math.max(66, clientY - 14) + "px";
      tip.classList.remove("hidden");
    }

    function bindPointerOrbit() {
      const onDown = (clientX, clientY) => {
        cam.dragging = true;
        cam.autoOrbit = false;
        cam.lastX = clientX;
        cam.lastY = clientY;
        cam.downX = clientX;
        cam.downY = clientY;
        cam.dragDist = 0;
      };
      const onMove = (clientX, clientY) => {
        if (!cam.dragging) {
          updateHoverTooltip(clientX, clientY);
          return;
        }
        const dx = clientX - cam.lastX;
        const dy = clientY - cam.lastY;
        cam.dragDist += Math.hypot(dx, dy);
        cam.lastX = clientX;
        cam.lastY = clientY;
        cam.tYaw -= dx * 0.0065;
        cam.tPitch = Math.max(0.04, Math.min(1.02, cam.tPitch + dy * 0.005));
      };
      const onUp = (clientX, clientY, fromCanvas) => {
        const wasClick = cam.dragging && cam.dragDist < 7 && fromCanvas;
        cam.dragging = false;
        if (wasClick && typeof pickHandler === "function") {
          const hit = findPickTarget(clientX, clientY);
          if (hit) pickHandler(hit);
        }
      };

      canvas.addEventListener("mousedown", (e) => onDown(e.clientX, e.clientY));
      canvas.addEventListener("mousemove", (e) => {
        if (!cam.dragging) updateHoverTooltip(e.clientX, e.clientY);
      });
      canvas.addEventListener("mouseleave", () => {
        hoveredTarget = null;
        const tip = document.getElementById("stage3dTooltip");
        if (tip) tip.classList.add("hidden");
      });
      window.addEventListener("mousemove", (e) => {
        if (cam.dragging) onMove(e.clientX, e.clientY);
      });
      window.addEventListener("mouseup", (e) => onUp(e.clientX, e.clientY, e.target === canvas));

      canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        cam.tDist = Math.max(6.5, Math.min(28.0, cam.tDist + e.deltaY * 0.012));
      }, { passive: false });

      canvas.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1) {
          onDown(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
          cam.dragging = false;
          cam.pinchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      }, { passive: true });

      canvas.addEventListener("touchmove", (e) => {
        if (e.touches.length === 1 && cam.dragging) {
          onMove(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
          const d = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (cam.pinchDist > 0) {
            cam.tDist = Math.max(6.5, Math.min(28.0, cam.tDist - (d - cam.pinchDist) * 0.035));
          }
          cam.pinchDist = d;
        }
      }, { passive: true });

      canvas.addEventListener("touchend", (e) => {
        const touch = e.changedTouches && e.changedTouches[0];
        if (touch) onUp(touch.clientX, touch.clientY, true);
        else cam.dragging = false;
        cam.pinchDist = 0;
      });
    }

    return {
      init() {
        canvas = document.getElementById("arenaCanvas");
        if (!canvas) return;

        // Probe software WebGL once cleanly
        const probe = document.createElement("canvas");
        const pgl = probe.getContext("webgl2") || probe.getContext("webgl");
        if (pgl) {
          isSoftwareGl = detectSoftwareWebGL(pgl);
          const lose = pgl.getExtension("WEBGL_lose_context");
          if (lose) lose.loseContext();
        }

        const opts = { antialias: !isSoftwareGl, alpha: false, powerPreference: "high-performance" };
        gl = canvas.getContext("webgl2", opts);
        isWebGL2 = Boolean(gl);
        if (!gl) gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);

        if (gl && initGLResources()) {
          canvas.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            contextLost = true;
          });
          canvas.addEventListener("webglcontextrestored", () => {
            contextLost = false;
            initGLResources();
          });
          bindPointerOrbit();
        } else {
          gl = null;
          ctx2dFallback = canvas.getContext("2d");
          screenCanvas = document.createElement("canvas");
          screenCanvas.width = 1024;
          screenCanvas.height = 512;
          screenCtx = screenCanvas.getContext("2d");
          updateJumbotronTexture(anim.roomSnapshot);
        }

        tick(performance.now());
      },
      syncRoom(r) {
        anim.roomSnapshot = r;
        updateJumbotronTexture(r);
        updateDeskAtlasTexture(r);
      },
      setTheme() {
        lastScreenSig = "";
        lastDeskAtlasSig = "";
        updateJumbotronTexture(anim.roomSnapshot);
        updateDeskAtlasTexture(anim.roomSnapshot);
      },
      triggerGavelSlam(winnerColorHex) {
        anim.gavelWarnType = 0;
        anim.gavelPhase = 0.01;
        anim.gavelActive = true;
        anim.soldFlash = 1.0;
        cam.shake = 1.0;
        spawnShockwave(0, -4.2, hexToRgb01(winnerColorHex || "#B6C4FF"));
        spawnCelebration3D(winnerColorHex || "#B6C4FF", 0, 2.2, -3.4);
      },
      triggerGavelWarning(stage) {
        anim.gavelWarnType = stage === 2 ? 2 : 1;
        anim.gavelPhase = 0.01;
        anim.gavelActive = true;
        anim.soldFlash = stage === 2 ? 0.85 : 0.5;
        cam.shake = stage === 2 ? 0.7 : 0.4;
        spawnShockwave(0, -4.2, stage === 2 ? [0.96, 0.28, 0.24] : [0.96, 0.65, 0.15]);
      },
      triggerTradeBeam(fromId, toId) {
        anim.tradeFlash = 1.6;
        anim.tradeFlashFrom = fromId || "";
        anim.tradeFlashTo = toId || "";
        cam.shake = 0.55;
        spawnShockwave(0, 0.5, [0.22, 0.78, 0.98]);
        spawnCelebration3D("#38BDF8", 0, 3.1, 0.2);
      },
      swoopToBidder(bidderId) {
        anim.batFlourish = 1.0;
        if ((!appState.autoDirector && appState.cameraPreset !== "LEADER") || cam.dragging || !anim.roomSnapshot) return;
        const desks = getDeskLayout(anim.roomSnapshot);
        const d = desks.find((item) => item.bidder.id === bidderId);
        if (!d) return;
        frameBidderDesk(d, appState.cameraPreset !== "LEADER");
      },
      swoopToPodium() {
        if (!appState.autoDirector || cam.dragging) return;
        const p = CAM_PRESETS.PODIUM;
        cam.autoOrbit = false;
        cam.tYaw = p.yaw;
        cam.tPitch = p.pitch;
        cam.tDist = p.dist;
        cam.tTx = p.tx;
        cam.tTy = p.ty;
        cam.tTz = p.tz;
      },
      swoopToWide() {
        if (!appState.autoDirector || cam.dragging) return;
        const p = CAM_PRESETS.WIDE;
        cam.autoOrbit = false;
        cam.tYaw = p.yaw;
        cam.tPitch = p.pitch;
        cam.tDist = p.dist;
        cam.tTx = p.tx;
        cam.tTy = p.ty;
        cam.tTz = p.tz;
      },
      setPickHandler(fn) {
        pickHandler = fn;
      },
      setCameraPreset(presetName) {
        const key = CAM_PRESETS[presetName] ? presetName : "WIDE";
        appState.cameraPreset = key;
        cam.autoOrbit = false;
        if (key === "LEADER" && anim.roomSnapshot && anim.roomSnapshot.phase === "LIVE_AUCTION" && anim.roomSnapshot.highestBidderId) {
          const desks = getDeskLayout(anim.roomSnapshot);
          const d = desks.find((item) => item.bidder.id === anim.roomSnapshot.highestBidderId);
          if (d) {
            frameBidderDesk(d, false);
          }
        } else {
          const p = CAM_PRESETS[key];
          cam.tYaw = p.yaw;
          cam.tPitch = p.pitch;
          cam.tDist = p.dist;
          cam.tTx = p.tx;
          cam.tTy = p.ty;
          cam.tTz = p.tz;
        }
        document.querySelectorAll(".cam-btn[data-cam]").forEach((b) => {
          b.classList.toggle("active", b.dataset.cam === key);
        });
        const camLbl = document.getElementById("camMenuLabel");
        if (camLbl) {
          camLbl.textContent = key === "LEADER" ? "Leader" : key === "PODIUM" ? "Podium" : "Stage";
        }
      },
    };
  })();

  // ==================== WEB AUDIO BROADCAST & STADIUM CROWD SYNTHESIZER ====================
  let audioCtx = null;
  let crowdNoiseBuf = null;
  function ensureAudio() {
    if (!appState.soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    if (audioCtx && !crowdNoiseBuf) {
      const sr = audioCtx.sampleRate || 44100;
      const len = Math.floor(sr * 1.4);
      crowdNoiseBuf = audioCtx.createBuffer(1, len, sr);
      const data = crowdNoiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.06) * 0.42;
      }
    }
    return audioCtx;
  }

  function playBidChime(bidAmount) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const heatBoost = Math.min(1.38, 1 + Math.max(0, Number(bidAmount || 0) - 2) * 0.022);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(587.33 * heatBoost, now);
    osc.frequency.exponentialRampToValueAtTime(880 * heatBoost, now + 0.09);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  function playGavelWarning(stage) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const knocks = stage === 2 ? [0, 0.16] : [0];
    knocks.forEach((offset) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(stage === 2 ? 235 : 195, now + offset);
      o.frequency.exponentialRampToValueAtTime(62, now + offset + 0.13);
      g.gain.setValueAtTime(0.28, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + offset);
      o.stop(now + offset + 0.16);
    });
    // Tension broadcast sting
    const sting = ctx.createOscillator();
    const sg = ctx.createGain();
    sting.type = "sawtooth";
    sting.frequency.setValueAtTime(stage === 2 ? 440 : 349.23, now + 0.04);
    sg.gain.setValueAtTime(0.06, now + 0.04);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sting.connect(sg);
    sg.connect(ctx.destination);
    sting.start(now + 0.04);
    sting.stop(now + 0.46);
  }

  function playGavelSlam() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.24);
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.29);

    // Triumphant broadcast fanfare triad
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.04);
      gn.gain.setValueAtTime(0.09, now + 0.08 + idx * 0.04);
      gn.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      o.connect(gn);
      gn.connect(ctx.destination);
      o.start(now + 0.08 + idx * 0.04);
      o.stop(now + 0.68);
    });

    // Synthesized Stadium Crowd Roar & Applause Swell
    if (crowdNoiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = crowdNoiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(950, now + 0.05);
      filter.frequency.exponentialRampToValueAtTime(1650, now + 0.45);
      filter.Q.value = 0.9;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now + 0.04);
      cg.gain.linearRampToValueAtTime(0.24, now + 0.25);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      src.connect(filter);
      filter.connect(cg);
      cg.connect(ctx.destination);
      src.start(now + 0.04);
      src.stop(now + 1.38);
    }
  }

  // ==================== APP STATE HELPERS ====================
  function setSession(next) {
    appState.session = next;
    saveSession(next);
  }

  function setSubView(view) {
    appState.subView = view;
    if (appState.session) {
      appState.session.subView = view;
      saveSession(appState.session);
    }
    render(true);
  }

  function toggleCinemaMode() {
    appState.cinemaMode = !appState.cinemaMode;
    document.body.classList.toggle("cinema-mode", appState.cinemaMode);
    const btn = document.getElementById("toggleHudBtn");
    if (btn) {
      btn.classList.toggle("active-gold", appState.cinemaMode);
      btn.title = appState.cinemaMode ? "Show Controls (H)" : "Hide Controls for Full 3D View (H)";
      btn.setAttribute("aria-label", appState.cinemaMode ? "Show Controls" : "Full 3D View");
    }
    if (appState.cinemaMode) {
      const m = document.getElementById("appMenuSheet");
      const c = document.getElementById("cameraBar");
      if (m) m.classList.add("hidden");
      if (c) c.classList.add("hidden");
    }
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function downloadFile(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function playerSilhouetteSvg(role) {
    if (role === "Bowler") {
      return '<svg width="32" height="32" viewBox="0 0 38 38" fill="none"><circle cx="19" cy="19" r="11" stroke="currentColor" stroke-width="2.2" fill="currentColor" fill-opacity="0.14"/><path d="M11 14c4 3 12 3 16 0M11 24c4-3 12-3 16 0" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2 2"/></svg>';
    }
    if (role === "All-Rounder") {
      return '<svg width="32" height="32" viewBox="0 0 38 38" fill="none"><polygon points="19,5 23,14 33,15 25.5,22 27.5,32 19,27 10.5,32 12.5,22 5,15 15,14" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.16"/></svg>';
    }
    return '<svg width="32" height="32" viewBox="0 0 38 38" fill="none"><path d="M25 6l7 7-14 14-5-1-1-5L25 6Z" stroke="currentColor" stroke-width="2.1" fill="currentColor" fill-opacity="0.14"/><path d="M12 26l-5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  }

  function getRemainingCandidates(r) {
    const pmap = new Map(r.allPlayers.map((p) => [p.id, p]));
    const activeId = r.phase === "LIVE_AUCTION" && r.queueIds.length ? r.queueIds[0] : null;
    const seen = new Set();
    const out = [];
    (r.queueIds || []).forEach((id) => {
      if (id === activeId || seen.has(id)) return;
      const p = pmap.get(id);
      if (p) { seen.add(id); out.push({ player: p, tag: "Queue" }); }
    });
    (r.unsoldIds || []).forEach((id) => {
      if (seen.has(id)) return;
      const p = pmap.get(id);
      if (p) { seen.add(id); out.push({ player: p, tag: "Unsold" }); }
    });
    return out;
  }

  function buildCandidateOptions(r, query, selectedId) {
    const q = String(query || "").trim().toLowerCase();
    const candidates = getRemainingCandidates(r).filter((c) => {
      if (!q) return true;
      return (
        c.player.name.toLowerCase().includes(q) ||
        c.player.role.toLowerCase().includes(q) ||
        c.player.country.toLowerCase().includes(q)
      );
    });
    if (!candidates.length) {
      return '<option value="">No remaining players</option>';
    }
    return candidates
      .map((c) => {
        const p = c.player;
        const star = isStar(p) ? " \u2605" : "";
        const tag = c.tag === "Unsold" ? " [Unsold]" : "";
        const sel = selectedId === p.id ? " selected" : "";
        return `<option value="${esc(p.id)}"${sel}>${esc(p.name)} \u00B7 ${esc(p.role)} \u00B7 ${p.rating}${star}${tag}</option>`;
      })
      .join("");
  }

  function resetTradeSelection() {
    appState.tradeGiveIds = [];
    appState.tradeWantIds = [];
    appState.tradeCashMode = "NONE";
    appState.tradeCashValue = "";
  }

  function syncTradeStateWithRoom(r) {
    if (!r || !r.bidders || r.bidders.length < 2) {
      appState.tradeFromId = "";
      appState.tradeToId = "";
      appState.tradeGiveIds = [];
      appState.tradeWantIds = [];
      return;
    }
    const isHost = Boolean(appState.session && appState.session.isHost);
    const myBidderId = (appState.session && appState.session.bidderId) || "";
    const ids = r.bidders.map((b) => b.id);

    if (!isHost && myBidderId && ids.includes(myBidderId)) {
      appState.tradeFromId = myBidderId;
    } else if (!appState.tradeFromId || !ids.includes(appState.tradeFromId)) {
      appState.tradeFromId = ids[0];
    }

    if (!appState.tradeToId || !ids.includes(appState.tradeToId) || appState.tradeToId === appState.tradeFromId) {
      const other = ids.find((id) => id !== appState.tradeFromId) || "";
      appState.tradeToId = other;
      appState.tradeWantIds = [];
    }

    const fromB = r.bidders.find((b) => b.id === appState.tradeFromId);
    const toB = r.bidders.find((b) => b.id === appState.tradeToId);
    const fromOwned = new Set((fromB ? fromB.players : []).map((item) => item.player.id));
    const toOwned = new Set((toB ? toB.players : []).map((item) => item.player.id));
    appState.tradeGiveIds = appState.tradeGiveIds.filter((pid) => fromOwned.has(pid));
    appState.tradeWantIds = appState.tradeWantIds.filter((pid) => toOwned.has(pid));
  }

  function computeTradeCashDelta() {
    if (appState.tradeCashMode === "NONE") return { ok: true, value: 0 };
    const raw = parseFloat(appState.tradeCashValue);
    if (!Number.isFinite(raw) || raw <= 0) {
      return { ok: false, error: "Enter a valid cash transfer amount (in 25L steps)." };
    }
    const cr = Math.round((appState.tradeCashUnit === "L" ? raw / 100 : raw) * 100) / 100;
    const lakhsInt = Math.round(cr * 100);
    if (lakhsInt % 25 !== 0) {
      return { ok: false, error: "Cash amount must be in \u20B925 L (0.25 Cr) increments." };
    }
    return {
      ok: true,
      value: appState.tradeCashMode === "FROM_PAYS" ? cr : -cr,
    };
  }

  // ==================== INTERACTIVE 3D DEMO ENGINE (100% LOCAL, ZERO SERVER POLLUTION) ====================
  const DemoEngine = (function () {
    let demoRoom = null;
    let demoBidsOnCurrent = 0;

    function createInitialDemoRoom() {
      const players = [
        { id: "dp-vk", name: "Virat Kohli", role: "Batsman", country: "India", specialty: "Chase Master & Top-Order Anchor", rating: 96, isStar: true, matches: 252, runs: 8004, strikeRate: 131.9, wickets: 4, economy: 8.8, basePrice: 0.5 },
        { id: "dp-jb", name: "Jasprit Bumrah", role: "Bowler", country: "India", specialty: "Death-Overs Yorker Specialist", rating: 96, isStar: true, matches: 133, runs: 69, strikeRate: 68.3, wickets: 165, economy: 7.3, basePrice: 0.5 },
        { id: "dp-hp", name: "Hardik Pandya", role: "All-Rounder", country: "India", specialty: "Explosive Finisher & Seam Bowler", rating: 93, isStar: true, matches: 137, runs: 2525, strikeRate: 145.6, wickets: 64, economy: 9.1, basePrice: 0.5 },
        { id: "dp-rk", name: "Rashid Khan", role: "Bowler", country: "Afghanistan", specialty: "World-Class Leg-Spin Wizard", rating: 94, isStar: true, matches: 121, runs: 545, strikeRate: 161.2, wickets: 149, economy: 6.82, basePrice: 0.5 },
        { id: "dp-sky", name: "Suryakumar Yadav", role: "Batsman", country: "India", specialty: "360-Degree T20 Stroke Maker", rating: 95, isStar: true, matches: 150, runs: 3594, strikeRate: 145.3, wickets: 0, economy: 0, basePrice: 0.5 },
        { id: "dp-pc", name: "Pat Cummins", role: "Bowler", country: "Australia", specialty: "Championship Captain & Express Pace", rating: 92, isStar: true, matches: 58, runs: 515, strikeRate: 147.1, wickets: 63, economy: 8.75, basePrice: 0.5 },
        { id: "dp-rj", name: "Ravindra Jadeja", role: "All-Rounder", country: "India", specialty: "3D Finisher, Left-Arm Spin & Gun Fielder", rating: 91, isStar: true, matches: 240, runs: 2959, strikeRate: 129.7, wickets: 160, economy: 7.62, basePrice: 0.5 },
        { id: "dp-but", name: "Jos Buttler", role: "Batsman", country: "England", specialty: "Powerplay Destroyer & Keeper", rating: 92, isStar: true, matches: 107, runs: 3582, strikeRate: 147.5, wickets: 0, economy: 0, basePrice: 0.5 },
        { id: "dp-tb", name: "Trent Boult", role: "Bowler", country: "New Zealand", specialty: "First-Over Swing Menace", rating: 91, isStar: true, matches: 104, runs: 83, strikeRate: 109.2, wickets: 121, economy: 8.29, basePrice: 0.5 },
        // Pre-owned players for instant Trading Showcase
        { id: "dp-rs", name: "Rohit Sharma", role: "Batsman", country: "India", specialty: "Hitman Opener", rating: 94, isStar: true, matches: 257, runs: 6628, strikeRate: 131.1, wickets: 15, economy: 8.0, basePrice: 0.5 },
        { id: "dp-msd", name: "MS Dhoni", role: "Batsman", country: "India", specialty: "Legendary Finisher & Keeper", rating: 91, isStar: true, matches: 264, runs: 5243, strikeRate: 137.5, wickets: 0, economy: 0, basePrice: 0.5 },
        { id: "dp-hk", name: "Heinrich Klaasen", role: "Batsman", country: "South Africa", specialty: "Spin-Destroying Power Hitter", rating: 93, isStar: true, matches: 35, runs: 993, strikeRate: 168.3, wickets: 0, economy: 0, basePrice: 0.5 },
        { id: "dp-st", name: "Mitchell Starc", role: "Bowler", country: "Australia", specialty: "Left-Arm Express Thunderbolt", rating: 91, isStar: true, matches: 41, runs: 105, strikeRate: 98.1, wickets: 51, economy: 8.21, basePrice: 0.5 },
        { id: "dp-sg", name: "Shubman Gill", role: "Batsman", country: "India", specialty: "Elegant Top-Order Stylist", rating: 92, isStar: true, matches: 103, runs: 3216, strikeRate: 135.7, wickets: 0, economy: 0, basePrice: 0.5 },
        { id: "dp-ar", name: "Arshdeep Singh", role: "Bowler", country: "India", specialty: "Left-Arm Swing & Death Specialist", rating: 90, isStar: true, matches: 65, runs: 29, strikeRate: 72.5, wickets: 76, economy: 9.03, basePrice: 0.5 },
      ];
      const byId = Object.fromEntries(players.map((p) => [p.id, p]));
      const bidders = [
        { id: "db-1", name: "Aarav", color: "#38BDF8", purse: 104.5, players: [{ player: byId["dp-rs"], price: 15.5 }] },
        { id: "db-2", name: "Meera", color: "#F5C451", purse: 106.0, players: [{ player: byId["dp-msd"], price: 14.0 }] },
        { id: "db-3", name: "Kabir", color: "#A855F7", purse: 107.25, players: [{ player: byId["dp-hk"], price: 12.75 }] },
        { id: "db-4", name: "Rohan", color: "#F97316", purse: 108.5, players: [{ player: byId["dp-st"], price: 11.5 }] },
        { id: "db-5", name: "Ananya", color: "#22C55E", purse: 109.0, players: [{ player: byId["dp-sg"], price: 11.0 }] },
        { id: "db-6", name: "Vikram", color: "#EC4899", purse: 110.25, players: [{ player: byId["dp-ar"], price: 9.75 }] },
      ];
      return {
        roomCode: "DEMO",
        phase: "LIVE_AUCTION",
        rules: { startingPurse: 120.0, basePrice: 0.5, bidIncrement: 0.25 },
        weightedRandomEnabled: true,
        customPoolLabel: "3D Broadcast Demo Pool",
        allPlayers: players,
        bidders,
        queueIds: ["dp-jb", "dp-hp", "dp-rk", "dp-sky", "dp-pc", "dp-rj", "dp-but", "dp-tb"],
        unsoldIds: [],
        activePlayer: byId["dp-vk"],
        currentBid: 12.5,
        highestBidderId: "db-1",
        highestBidderName: "Aarav",
        highestBidderColor: "#38BDF8",
        bidHistory: [
          { id: "dh-2", bidderId: "db-1", bidderName: "Aarav", bidderColor: "#38BDF8", amount: 12.5, ts: Date.now() },
          { id: "dh-1", bidderId: "db-2", bidderName: "Meera", bidderColor: "#F5C451", amount: 11.5, ts: Date.now() - 4000 },
        ],
        soldHistory: [
          { player: byId["dp-rs"], bidderId: "db-1", bidderName: "Aarav", bidderColor: "#38BDF8", price: 15.5, ts: Date.now() - 60000 },
          { player: byId["dp-msd"], bidderId: "db-2", bidderName: "Meera", bidderColor: "#F5C451", price: 14.0, ts: Date.now() - 50000 },
        ],
        showcase: null,
        tradeOffers: [],
        tradeHistory: [],
        hostPresent: true,
        hostDisconnectLock: false,
        lastEventId: 1,
        lastEventType: "INIT",
        updatedAt: Date.now(),
      };
    }

    function bump(type) {
      demoRoom.lastEventId += 1;
      demoRoom.lastEventType = type;
      demoRoom.updatedAt = Date.now();
    }

    function cloneState() {
      return JSON.parse(JSON.stringify(demoRoom));
    }

    function findBidder(id) {
      return demoRoom.bidders.find((b) => b.id === id) || null;
    }

    function executeSwap(fromB, toB, giveIds, wantIds, cashDelta) {
      const giveSet = new Set(giveIds);
      const wantSet = new Set(wantIds);
      const giveItems = fromB.players.filter((x) => giveSet.has(x.player.id));
      const wantItems = toB.players.filter((x) => wantSet.has(x.player.id));
      if (!giveItems.length && !wantItems.length && !cashDelta) return { ok: false, error: "Select players or cash to trade." };
      if (cashDelta > 0 && fromB.purse < cashDelta) return { ok: false, error: `${fromB.name} lacks purse for cash delta.` };
      if (cashDelta < 0 && toB.purse < Math.abs(cashDelta)) return { ok: false, error: `${toB.name} lacks purse for cash delta.` };

      fromB.players = fromB.players.filter((x) => !giveSet.has(x.player.id)).concat(wantItems);
      toB.players = toB.players.filter((x) => !wantSet.has(x.player.id)).concat(giveItems);
      fromB.purse = Math.round((fromB.purse - cashDelta) * 100) / 100;
      toB.purse = Math.round((toB.purse + cashDelta) * 100) / 100;

      const rec = {
        id: "dt-" + Date.now(),
        fromBidderId: fromB.id,
        fromBidderName: fromB.name,
        fromBidderColor: fromB.color,
        toBidderId: toB.id,
        toBidderName: toB.name,
        toBidderColor: toB.color,
        givePlayers: giveItems.map((x) => x.player),
        wantPlayers: wantItems.map((x) => x.player),
        cashDelta,
        ts: Date.now(),
      };
      demoRoom.tradeHistory.unshift(rec);
      demoRoom.tradeOffers = demoRoom.tradeOffers.filter((o) => {
        const used = new Set([...giveIds, ...wantIds]);
        return !(o.giveIds.some((id) => used.has(id)) || o.wantIds.some((id) => used.has(id)));
      });
      bump("TRADE_DONE");
      return { ok: true, trade: rec };
    }

    function bringNextPlayer(explicitId, customBasePrice) {
      let nextId = explicitId || "";
      if (nextId) {
        demoRoom.queueIds = demoRoom.queueIds.filter((id) => id !== nextId);
        demoRoom.unsoldIds = demoRoom.unsoldIds.filter((id) => id !== nextId);
      } else if (demoRoom.queueIds.length) {
        nextId = demoRoom.queueIds.shift();
      }
      const p = demoRoom.allPlayers.find((item) => item.id === nextId) || null;
      if (p && customBasePrice && Number(customBasePrice) >= 0.25) {
        p.customBasePrice = Math.round(Number(customBasePrice) * 100) / 100;
      }
      const activeBp = (p && p.customBasePrice) || demoRoom.rules.basePrice;
      demoRoom.showcase = null;
      demoRoom.activePlayer = p;
      demoRoom.activeBasePrice = activeBp;
      demoRoom.currentBid = activeBp;
      demoRoom.highestBidderId = null;
      demoRoom.highestBidderName = null;
      demoRoom.highestBidderColor = null;
      demoRoom.gavelStage = 0;
      demoRoom.bidHistory = [];
      demoBidsOnCurrent = 0;
      demoRoom.phase = p ? "LIVE_AUCTION" : "SUMMARY";
      bump("NEXT");
    }

    function handleAction(type, payload) {
      if (!demoRoom) demoRoom = createInitialDemoRoom();
      const pl = payload || {};

      if (type === "SET_BASE_PRICE") {
        const val = Math.round(Number(pl.amount || 0) * 100) / 100;
        const lakhsInt = Math.round(val * 100);
        if (!Number.isFinite(val) || val < 0.25 || val > 50 || lakhsInt % 25 !== 0) {
          return { ok: false, error: "Starting bid must be between \u20B925 L and \u20B950 Cr (in \u20B925 L steps)." };
        }
        demoRoom.rules.basePrice = val;
        if (demoRoom.phase === "LIVE_AUCTION" && !demoRoom.highestBidderId) {
          demoRoom.activeBasePrice = val;
          demoRoom.currentBid = val;
        }
        bump("BASE_PRICE");
        return { ok: true, room: cloneState() };
      }

      if (type === "CALL_GAVEL_WARNING") {
        if (demoRoom.phase !== "LIVE_AUCTION" || !demoRoom.highestBidderId) {
          return { ok: false, error: "Wait for an opening bid before calling Going Once or Going Twice." };
        }
        const st = Number(pl.stage) === 2 ? 2 : Number(pl.stage) === 0 ? 0 : 1;
        demoRoom.gavelStage = st;
        bump(st === 2 ? "GAVEL_TWICE" : st === 1 ? "GAVEL_ONCE" : "GAVEL_RESET");
        return { ok: true, room: cloneState() };
      }

      if (type === "PLACE_BID") {
        if (demoRoom.phase !== "LIVE_AUCTION" || !demoRoom.activePlayer) return { ok: false, error: "No active player." };
        const b = findBidder(pl.bidderId);
        if (!b) return { ok: false, error: "Select a bidder." };
        if (demoRoom.highestBidderId === b.id) return { ok: false, error: `${b.name} already holds the highest bid.` };
        const activeBp = demoRoom.activeBasePrice || demoRoom.rules.basePrice;
        const minReq = demoRoom.highestBidderId
          ? Math.round((demoRoom.currentBid + demoRoom.rules.bidIncrement) * 100) / 100
          : activeBp;
        const amt = typeof pl.amount === "number" ? Math.round(pl.amount * 100) / 100 : minReq;
        if (amt < minReq) return { ok: false, error: `Minimum bid is ${formatINR(minReq)}.` };
        if (b.purse < amt) return { ok: false, error: `${b.name} only has ${formatINR(b.purse)} left.` };
        demoRoom.currentBid = amt;
        demoRoom.highestBidderId = b.id;
        demoRoom.highestBidderName = b.name;
        demoRoom.highestBidderColor = b.color;
        demoRoom.gavelStage = 0;
        demoRoom.bidHistory.unshift({
          id: "dbid-" + Date.now() + Math.random(),
          bidderId: b.id,
          bidderName: b.name,
          bidderColor: b.color,
          amount: amt,
          ts: Date.now(),
        });
        demoBidsOnCurrent += 1;
        bump("BID");
        return { ok: true, room: cloneState() };
      }

      if (type === "SELL_PLAYER") {
        if (!demoRoom.activePlayer || !demoRoom.highestBidderId) return { ok: false, error: "No bids placed yet." };
        const win = findBidder(demoRoom.highestBidderId);
        const p = demoRoom.activePlayer;
        const price = demoRoom.currentBid;
        win.purse = Math.round((win.purse - price) * 100) / 100;
        win.players.push({ player: p, price });
        demoRoom.soldHistory.unshift({
          player: p,
          bidderId: win.id,
          bidderName: win.name,
          bidderColor: win.color,
          price,
          ts: Date.now(),
        });
        demoRoom.gavelStage = 0;
        demoRoom.phase = "SHOWCASE";
        demoRoom.showcase = {
          type: "SOLD",
          player: p,
          price,
          bidderId: win.id,
          bidderName: win.name,
          bidderColor: win.color,
          remainingPurse: win.purse,
        };
        bump("SOLD");
        return { ok: true, room: cloneState() };
      }

      if (type === "MARK_UNSOLD") {
        if (!demoRoom.activePlayer) return { ok: false, error: "No active player." };
        const p = demoRoom.activePlayer;
        if (!demoRoom.unsoldIds.includes(p.id)) demoRoom.unsoldIds.push(p.id);
        demoRoom.phase = "SHOWCASE";
        demoRoom.showcase = { type: "UNSOLD", player: p, price: 0 };
        bump("UNSOLD");
        return { ok: true, room: cloneState() };
      }

      if (type === "NEXT_PLAYER" || type === "HOST_PUSH_PLAYER") {
        bringNextPlayer(pl.nextPlayerId || pl.playerId || "", pl.customBasePrice);
        return { ok: true, room: cloneState() };
      }

      if (type === "HOST_ADD_CUSTOM_PLAYER") {
        const name = String(pl.name || "").trim();
        if (!name) return { ok: false, error: "Enter a player name." };
        const cbp = pl.customBasePrice && Number(pl.customBasePrice) >= 0.25 ? Math.round(Number(pl.customBasePrice) * 100) / 100 : null;
        const cp = {
          id: "dp-custom-" + Date.now(),
          name,
          role: pl.role || "Batsman",
          country: "India",
          specialty: "Custom Demo Addition",
          rating: 89,
          isStar: true,
          matches: 45,
          runs: 1120,
          strikeRate: 142.0,
          wickets: 12,
          economy: 8.1,
          basePrice: cbp || demoRoom.rules.basePrice,
          customBasePrice: cbp,
        };
        demoRoom.allPlayers.push(cp);
        bringNextPlayer(cp.id, cbp);
        return { ok: true, room: cloneState() };
      }

      if (type === "STOP_AUCTION") {
        demoRoom.showcase = null;
        demoRoom.phase = "TRADING";
        // Seed one glowing sample trade offer if none exist so the 3D Trade Arc lights up immediately!
        if (!demoRoom.tradeOffers.length && demoRoom.bidders[0].players.length && demoRoom.bidders[1].players.length) {
          const bA = demoRoom.bidders[0];
          const bB = demoRoom.bidders[1];
          const pA = bA.players[0].player;
          const pB = bB.players[0].player;
          demoRoom.tradeOffers.push({
            id: "dto-sample",
            fromBidderId: bA.id,
            fromBidderName: bA.name,
            fromBidderColor: bA.color,
            toBidderId: bB.id,
            toBidderName: bB.name,
            toBidderColor: bB.color,
            giveIds: [pA.id],
            wantIds: [pB.id],
            givePlayers: [pA],
            wantPlayers: [pB],
            cashDelta: 1.5,
          });
        }
        bump("TRADING_OPEN");
        return { ok: true, room: cloneState() };
      }

      if (type === "PROPOSE_TRADE") {
        const fromB = findBidder(pl.fromBidderId);
        const toB = findBidder(pl.toBidderId);
        if (!fromB || !toB || fromB.id === toB.id) return { ok: false, error: "Choose two different bidders." };
        const giveIds = pl.giveIds || [];
        const wantIds = pl.wantIds || [];
        const givePlayers = fromB.players.filter((x) => giveIds.includes(x.player.id)).map((x) => x.player);
        const wantPlayers = toB.players.filter((x) => wantIds.includes(x.player.id)).map((x) => x.player);
        demoRoom.tradeOffers.unshift({
          id: "dto-" + Date.now(),
          fromBidderId: fromB.id,
          fromBidderName: fromB.name,
          fromBidderColor: fromB.color,
          toBidderId: toB.id,
          toBidderName: toB.name,
          toBidderColor: toB.color,
          giveIds,
          wantIds,
          givePlayers,
          wantPlayers,
          cashDelta: Number(pl.cashDelta || 0),
        });
        bump("TRADE_OFFER");
        return { ok: true, room: cloneState() };
      }

      if (type === "ACCEPT_TRADE") {
        const idx = demoRoom.tradeOffers.findIndex((o) => o.id === pl.offerId);
        if (idx === -1) return { ok: false, error: "Offer not found." };
        const o = demoRoom.tradeOffers[idx];
        demoRoom.tradeOffers.splice(idx, 1);
        const res = executeSwap(findBidder(o.fromBidderId), findBidder(o.toBidderId), o.giveIds, o.wantIds, o.cashDelta);
        return res.ok ? { ok: true, room: cloneState() } : res;
      }

      if (type === "DECLINE_TRADE" || type === "CANCEL_TRADE") {
        demoRoom.tradeOffers = demoRoom.tradeOffers.filter((o) => o.id !== pl.offerId);
        bump("TRADE_UPDATE");
        return { ok: true, room: cloneState() };
      }

      if (type === "EXECUTE_DIRECT_TRADE") {
        const res = executeSwap(
          findBidder(pl.fromBidderId),
          findBidder(pl.toBidderId),
          pl.giveIds || [],
          pl.wantIds || [],
          Number(pl.cashDelta || 0)
        );
        return res.ok ? { ok: true, room: cloneState() } : res;
      }

      if (type === "RESUME_AUCTION_PHASE") {
        if (!demoRoom.activePlayer && demoRoom.queueIds.length) bringNextPlayer("");
        else {
          demoRoom.phase = demoRoom.activePlayer ? "LIVE_AUCTION" : "SUMMARY";
          bump("RESUME");
        }
        return { ok: true, room: cloneState() };
      }

      if (type === "FINISH_AUCTION") {
        demoRoom.phase = "SUMMARY";
        demoRoom.showcase = null;
        bump("FINISH");
        return { ok: true, room: cloneState() };
      }

      return { ok: true, room: cloneState() };
    }

    function clearAutoTimer() {
      if (appState.demoTimer) {
        clearTimeout(appState.demoTimer);
        appState.demoTimer = null;
      }
    }

    function scheduleAutoStep() {
      clearAutoTimer();
      if (!appState.demoMode || !appState.demoAutoPlay || !demoRoom) return;
      const delay = demoRoom.phase === "SHOWCASE" ? 2400 : 1550;
      appState.demoTimer = setTimeout(() => {
        if (!appState.demoMode || !appState.demoAutoPlay) return;
        if (demoRoom.phase === "SHOWCASE") {
          if (demoRoom.queueIds.length) {
            sendAction("NEXT_PLAYER", {});
          } else {
            appState.demoAutoPlay = false;
            showToast("Demo pool complete! Try the 3D Trading Beam.");
            render(true);
            return;
          }
        } else if (demoRoom.phase === "LIVE_AUCTION") {
          if (demoBidsOnCurrent >= 4 && demoRoom.highestBidderId) {
            const gs = Number(demoRoom.gavelStage || 0);
            if (gs === 0) sendAction("CALL_GAVEL_WARNING", { stage: 1 });
            else if (gs === 1) sendAction("CALL_GAVEL_WARNING", { stage: 2 });
            else sendAction("SELL_PLAYER", {});
          } else {
            simulateRandomBid();
          }
        } else {
          appState.demoAutoPlay = false;
          render(true);
          return;
        }
        scheduleAutoStep();
      }, delay);
    }

    function simulateRandomBid(explicitBidderId) {
      if (!demoRoom || demoRoom.phase !== "LIVE_AUCTION") return;
      const minReq = demoRoom.highestBidderId
        ? Math.round((demoRoom.currentBid + demoRoom.rules.bidIncrement) * 100) / 100
        : demoRoom.rules.basePrice;
      const eligible = demoRoom.bidders.filter((b) => b.id !== demoRoom.highestBidderId && b.purse >= minReq);
      if (!eligible.length) {
        showToast("No other bidder can top that bid!");
        return;
      }
      const chosen = explicitBidderId
        ? eligible.find((b) => b.id === explicitBidderId) || eligible[0]
        : eligible[Math.floor(Math.random() * eligible.length)];
      const bigJump = !explicitBidderId && Math.random() < 0.32 && chosen.purse >= minReq + 0.75;
      const amt = bigJump ? Math.round((minReq + 0.75) * 100) / 100 : minReq;
      sendAction("PLACE_BID", { bidderId: chosen.id, amount: amt });
    }

    return {
      start() {
        ensureAudio();
        clearAutoTimer();
        demoRoom = createInitialDemoRoom();
        demoBidsOnCurrent = 1;
        appState.demoMode = true;
        appState.demoAutoPlay = false;
        appState.session = { roomCode: "DEMO", bidderId: "", bidderName: "Demo Director", isHost: true, subView: "LIVE" };
        appState.subView = "LIVE";
        resetTradeSelection();
        applyRoomState(cloneState(), true);
        Arena3D.swoopToBidder("db-1");
        showToast("3D Interactive Demo Active! Tap any 3D desk to bid or tap the 3D gavel to sell.");
      },
      stop() {
        clearAutoTimer();
        appState.demoMode = false;
        appState.demoAutoPlay = false;
        appState.room = null;
        appState.session = null;
        appState.listsDrawerOpen = false;
        resetTradeSelection();
        Arena3D.syncRoom(null);
        Arena3D.swoopToWide();
        render(true);
      },
      toggleAutoPlay() {
        appState.demoAutoPlay = !appState.demoAutoPlay;
        render(true);
        if (appState.demoAutoPlay) {
          showToast("Demo Auto-Play ON — Watch the 3D camera, paddles & gavel!");
          scheduleAutoStep();
        } else {
          clearAutoTimer();
          showToast("Demo Auto-Play paused.");
        }
      },
      simulateRandomBid,
      handleAction,
    };
  })();

  function renderDemoDirectorBar(r) {
    if (!appState.demoMode || !r) return "";
    const inTrading = r.phase === "TRADING";
    const canSell = r.phase === "LIVE_AUCTION" && Boolean(r.highestBidderId);
    return `
      <div class="demo-director-bar">
        <div>
          <div style="font-weight:800;font-size:0.9rem;color:var(--accent-primary);letter-spacing:0.04em;">INTERACTIVE 3D DEMO MODE</div>
          <div class="muted-text" style="font-size:0.78rem;">Tap any 3D desk to raise its paddle &amp; bid, tap the 3D gavel to slam SOLD, or test the 3D Trading Beam!</div>
        </div>
        <div class="inline-row">
          ${
            !inTrading
              ? `<button class="btn-primary" id="btnDemoBid" style="min-height:36px;padding:6px 14px;font-size:0.82rem;">Raise Random Paddle</button>
                 <button class="btn-sell" id="btnDemoGavel" ${canSell ? "" : "disabled"} style="min-height:36px;padding:6px 14px;font-size:0.82rem;">Slam 3D Gavel</button>
                 <button class="btn-secondary" id="btnDemoAuto" style="min-height:36px;padding:6px 14px;font-size:0.82rem;">Auto-Play: ${appState.demoAutoPlay ? "On" : "Off"}</button>
                 <button class="btn-trade" id="btnDemoTrade" style="min-height:36px;padding:6px 14px;font-size:0.82rem;">3D Trading Beam</button>`
              : `<button class="btn-secondary" id="btnDemoBackLive" style="min-height:36px;padding:6px 14px;font-size:0.82rem;">Back to 3D Auction</button>`
          }
          <button class="btn-ghost" id="btnExitDemo" style="min-height:36px;padding:6px 12px;font-size:0.82rem;">Exit Demo</button>
        </div>
      </div>
    `;
  }

  async function sendAction(type, payload, explicitRoom, options) {
    ensureAudio();
    const opts = options || {};
    if (appState.demoMode && !explicitRoom) {
      const data = DemoEngine.handleAction(type, payload);
      if (!data.ok) {
        if (data.error && !opts.silentError) showToast(data.error);
        return data;
      }
      if (data.room && !opts.skipApply) applyRoomState(data.room);
      return data;
    }
    try {
      const res = await fetch("./api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          roomCode: explicitRoom || (appState.session && appState.session.roomCode) || "",
          payload: payload || {},
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        if (data.error && !opts.silentError) showToast(data.error);
        return data;
      }
      if (data.overview) appState.overview = data.overview;
      if (data.room && !opts.skipApply) applyRoomState(data.room);
      return data;
    } catch (_) {
      if (!opts.silentError) showToast("Connection error. Check Wi-Fi / server.py.");
      return null;
    }
  }

  // ==================== SIGNATURES FOR DIFF RENDERING ====================
  function computeMainSig(r) {
    if (!r) {
      const ov = appState.overview;
      const roomsStr = ov && ov.savedRooms
        ? ov.savedRooms
            .map((sr) => `${sr.roomCode}:${sr.phase}:${sr.bidderCount}:${sr.soldCount}:${sr.remainingCount}:${sr.tradeCount || 0}`)
            .join(",")
        : "";
      return `HOME|${ov ? ov.lanUrl : ""}|${roomsStr}`;
    }
    const sess = appState.session || {};
    return [
      r.roomCode,
      r.phase,
      r.updatedAt,
      r.lastEventId,
      r.gavelStage || 0,
      r.rules ? r.rules.basePrice : 0.5,
      r.activeBasePrice || 0.5,
      r.hostPresent ? 1 : 0,
      r.hostDisconnectLock ? 1 : 0,
      sess.isHost ? "H" : "B",
      sess.bidderId || "",
      appState.demoMode ? "D" : "R",
      appState.demoAutoPlay ? 1 : 0,
      appState.subView,
      appState.sidebarTab,
      appState.showLobbyPoolSettings ? 1 : 0,
      appState.showHostBidPanel ? 1 : 0,
      appState.showControlsDrawer ? 1 : 0,
      appState.showCustomBidBar ? 1 : 0,
      appState.leftPanelTab,
      appState.rightToolTab,
      appState.demoToolsOpen ? 1 : 0,
      appState.pasteMode,
      appState.queueFilter,
      appState.queueSearch,
      appState.hostRefRole,
      appState.customBasePriceUnit,
      appState.listsSearch,
      appState.expandedBidderId,
      appState.customBidUnit,
      appState.customBidBidderId,
      appState.tradeFromId,
      appState.tradeToId,
      appState.tradeGiveIds.join(","),
      appState.tradeWantIds.join(","),
      appState.tradeCashMode,
      appState.tradeCashUnit,
    ].join("|");
  }

  function computeShowcaseSig(r) {
    if (!r || (r.phase !== "SOLD_SHOWCASE" && r.phase !== "UNSOLD_SHOWCASE") || !r.showcase) {
      return "HIDDEN";
    }
    const sc = r.showcase;
    const isHost = Boolean(appState.session && appState.session.isHost);
    return [
      r.roomCode,
      r.phase,
      sc.type,
      sc.player ? sc.player.id : "",
      sc.price,
      r.hostPresent ? 1 : 0,
      r.hostDisconnectLock ? 1 : 0,
      isHost ? "H" : "B",
      (r.queueIds || []).length,
      (r.unsoldIds || []).length,
      r.weightedRandomEnabled ? 1 : 0,
    ].join("|");
  }

  function computeDrawerSig(r) {
    if (!r || !appState.listsDrawerOpen) return "CLOSED";
    return `OPEN|${r.roomCode}|${r.updatedAt}|${r.lastEventId}|${appState.drawerSearch}`;
  }

  // ==================== CONFETTI & SHOWCASE ====================
  function triggerConfetti() {
    const layer = document.getElementById("confettiLayer");
    if (!layer) return;
    layer.innerHTML = "";
    const colors = ["#B6C4FF", "#3850C2", "#6FDCC3", "#38BDF8", "#F472B6"];
    for (let i = 0; i < 48; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "%";
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.45).toFixed(2) + "s";
      piece.style.animationDuration = (2.0 + Math.random() * 1.1).toFixed(2) + "s";
      layer.appendChild(piece);
    }
  }

  function renderShowcase(r, force) {
    const overlay = document.getElementById("showcaseOverlay");
    const card = document.getElementById("showcaseCard");
    if (!overlay || !card) return;

    const sig = computeShowcaseSig(r);
    if (!force && sig === appState.lastShowcaseSig) return;
    appState.lastShowcaseSig = sig;

    if (sig === "HIDDEN") {
      overlay.classList.add("hidden");
      appState.lastShowcaseKey = "";
      return;
    }

    const sc = r.showcase;
    const key = sc.type + "-" + sc.player.id + "-" + sc.price;
    if (key !== appState.lastShowcaseKey) {
      appState.lastShowcaseKey = key;
      appState.showcaseNextId = "";
      if (sc.type === "SOLD") {
        triggerConfetti();
      }
    }

    overlay.classList.remove("hidden");
    const isSold = sc.type === "SOLD";
    const isHost = Boolean(appState.session && appState.session.isHost);
    const isHostLocked = !r.hostPresent || Boolean(r.hostDisconnectLock);
    const candidates = getRemainingCandidates(r);

    card.style.borderColor = isSold && sc.bidderColor ? sc.bidderColor : "";
    card.innerHTML = `
      <div class="sold-stamp ${isSold ? "" : "unsold"}">${isSold ? "SOLD!" : "UNSOLD"}</div>
      <div style="font-family:var(--font-display);font-size:2.3rem;font-weight:800;line-height:1.05;">${esc(sc.player.name)}</div>
      <div class="muted-text" style="margin-top:4px;">${esc(sc.player.role)} &middot; ${esc(sc.player.country)} &middot; Rating ${sc.player.rating}</div>
      ${
        isSold
          ? `<div class="mono" style="font-size:2.6rem;font-weight:800;color:var(--accent-primary);margin-top:14px;">${formatINR(sc.price)}</div>
             <div class="winner-banner" style="border-color:${esc(sc.bidderColor || "#6366F1")};">
               <div class="muted-text" style="font-size:0.75rem;font-weight:700;letter-spacing:0.1em;color:var(--accent-primary);">BOUGHT BY</div>
               <div style="font-family:var(--font-display);font-size:2rem;font-weight:800;color:var(--text-primary);margin-top:2px;">${esc(sc.bidderName)}</div>
               ${
                 typeof sc.remainingPurse === "number"
                   ? `<div class="muted-text" style="margin-top:4px;">Remaining Purse: <strong class="mono" style="color:var(--accent-primary);">${formatINR(sc.remainingPurse)}</strong></div>`
                   : ""
               }
             </div>`
          : `<div class="muted-text" style="margin:18px 0;">No bids placed. Moved to the Unsold list.</div>`
      }
      ${
        isHostLocked
          ? `<div class="host-lock-banner ${isHost && r.hostPresent ? "host-returned" : ""}" style="text-align:left;">
               <div>
                 <div style="font-weight:800;">${isHost && r.hostPresent ? "Auctioneer Reconnected" : "Paused \u2014 Waiting for Auctioneer"}</div>
                 <div class="muted-text" style="color:inherit;opacity:0.88;">${isHost && r.hostPresent ? "Click below to resume." : "Waiting for the Auctioneer to return."}</div>
               </div>
               ${isHost && r.hostPresent ? `<button class="btn-primary" id="resumeOverlayBtn">Resume</button>` : ""}
             </div>`
          : ""
      }
      ${
        isHost
          ? `<div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;">
               ${
                 candidates.length
                   ? `<div style="text-align:left;">
                        <div class="muted-text" style="margin-bottom:4px;font-size:0.78rem;">Choose who comes next (optional):</div>
                        <select id="showcaseNextSelect" class="select-input">
                          <option value="">Auto Next (${r.weightedRandomEnabled ? "Stars Later Random" : "Queue Order"})</option>
                          ${buildCandidateOptions(r, "", appState.showcaseNextId)}
                        </select>
                      </div>`
                   : ""
               }
               <button class="btn-primary full-width" id="nextPlayerOverlayBtn">${candidates.length ? "Bring Next Player" : "Open Trading / Finish"}</button>
               <button class="btn-trade full-width" id="stopAuctionOverlayBtn">Stop Auction &amp; Open Trading</button>
             </div>`
          : `<div class="muted-text" style="margin-top:14px;">Waiting for the Auctioneer to bring the next player...</div>`
      }
    `;

    const sel = document.getElementById("showcaseNextSelect");
    if (sel) sel.onchange = () => { appState.showcaseNextId = sel.value; };
    const nextBtn = document.getElementById("nextPlayerOverlayBtn");
    if (nextBtn) {
      nextBtn.onclick = () => {
        const chosen = appState.showcaseNextId || "";
        appState.showcaseNextId = "";
        sendAction("NEXT_PLAYER", chosen ? { playerId: chosen } : {});
      };
    }
    const stopBtn = document.getElementById("stopAuctionOverlayBtn");
    if (stopBtn) {
      stopBtn.onclick = async () => {
        const res = await sendAction("STOP_AUCTION", {});
        if (res && res.message) showToast(res.message);
      };
    }
    const resumeBtn = document.getElementById("resumeOverlayBtn");
    if (resumeBtn) resumeBtn.onclick = () => sendAction("RESUME_AUCTION");
  }

  // ==================== ALL BIDDERS & PLAYER LISTS DRAWER ====================
  function renderListsDrawer(r, force) {
    const backdrop = document.getElementById("listsDrawerBackdrop");
    const body = document.getElementById("listsDrawerBody");
    const sub = document.getElementById("listsDrawerSub");
    if (!backdrop || !body) return;

    const sig = computeDrawerSig(r);
    if (!force && sig === appState.lastDrawerSig) return;
    appState.lastDrawerSig = sig;

    if (sig === "CLOSED") {
      backdrop.classList.add("hidden");
      return;
    }

    backdrop.classList.remove("hidden");
    const totalSpent = r.soldHistory.reduce((acc, s) => acc + Number(s.price || 0), 0);
    const tradesCount = (r.tradeHistory || []).length;
    if (sub) {
      sub.textContent = `Room ${r.roomCode} \u00B7 ${r.bidders.length} Bidders \u00B7 ${r.soldHistory.length} Sold${tradesCount ? ` \u00B7 ${tradesCount} Trades` : ""} \u00B7 Spent ${formatINR(totalSpent)}`;
    }
    const q = (appState.drawerSearch || "").trim().toLowerCase();
    const sorted = [...r.bidders]
      .sort((a, b) => b.purse - a.purse)
      .filter((b) => {
        if (!q) return true;
        if (b.name.toLowerCase().includes(q)) return true;
        return (b.players || []).some((item) => item.player.name.toLowerCase().includes(q) || item.player.role.toLowerCase().includes(q));
      });
    body.innerHTML = sorted.length
      ? sorted
          .map((b) => {
            const spent = Math.max(0, Math.round((r.rules.startingPurse - b.purse) * 100) / 100);
            const pct = Math.max(0, Math.min(100, (b.purse / r.rules.startingPurse) * 100));
            const matchingPlayers = q && !b.name.toLowerCase().includes(q)
              ? b.players.filter((item) => item.player.name.toLowerCase().includes(q) || item.player.role.toLowerCase().includes(q))
              : b.players;
            return `
              <div class="list-card" style="border-top:3px solid ${esc(b.color)};">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="bidder-dot" style="background:${esc(b.color)};"></span>
                    <div>
                      <div style="font-weight:800;font-size:1rem;">${esc(b.name)}</div>
                      <div class="muted-text">${b.players.length} Player${b.players.length === 1 ? "" : "s"} &middot; Net Spent ${formatINR(spent)}</div>
                    </div>
                  </div>
                  <div class="mono" style="font-size:1.05rem;font-weight:800;color:var(--accent-primary);">${formatINR(b.purse)}</div>
                </div>
                <div class="purse-bar-track">
                  <div class="purse-bar-fill" style="width:${pct.toFixed(1)}%;background:${esc(b.color)};"></div>
                </div>
                ${
                  matchingPlayers.length
                    ? matchingPlayers
                        .map(
                          (item) => `
                          <div class="bought-item">
                            <span><strong>${esc(item.player.name)}</strong> <span class="muted-text">&middot; ${esc(item.player.role)}</span></span>
                            <span class="mono" style="font-weight:700;color:var(--accent-primary);">${formatINR(item.price)}</span>
                          </div>
                        `
                        )
                        .join("")
                    : `<div class="muted-text">No players bought yet.</div>`
                }
              </div>
            `;
          })
          .join("")
      : `<div class="muted-text">${q ? "No bidder or bought player matches your search." : "No bidders in this room yet."}</div>`;
  }

  function renderBidderPurseRows(r) {
    return [...r.bidders]
      .sort((a, b) => b.purse - a.purse)
      .map((b) => {
        const isExpanded = appState.expandedBidderId === b.id;
        return `
          <button type="button" class="purse-row-btn" data-expand-bidder="${esc(b.id)}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                <span class="bidder-dot" style="background:${esc(b.color)};"></span>
                <div style="min-width:0;">
                  <div style="font-weight:700;font-size:0.9rem;line-height:1.2;overflow-wrap:break-word;">${esc(b.name)}</div>
                  <div class="muted-text" style="font-size:0.75rem;">${b.players.length} Player${b.players.length === 1 ? "" : "s"} &middot; ${isExpanded ? "Hide list" : "Tap to see list"}</div>
                </div>
              </div>
              <div class="mono" style="font-weight:800;font-size:0.94rem;color:var(--accent-primary);flex-shrink:0;">${formatINR(b.purse)}</div>
            </div>
            ${
              isExpanded
                ? `<div class="purse-inline-roster">
                     ${
                       b.players.length
                         ? b.players
                             .map(
                               (item) => `
                               <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.8rem;">
                                 <span>${esc(item.player.name)} <span class="muted-text">(${esc(item.player.role)})</span></span>
                                 <span class="mono" style="font-weight:700;color:var(--accent-primary);">${formatINR(item.price)}</span>
                               </div>
                             `
                             )
                             .join("")
                         : `<div class="muted-text" style="font-size:0.78rem;">No players bought yet.</div>`
                     }
                   </div>`
                : ""
            }
          </button>
        `;
      })
      .join("");
  }

  // ==================== VIEWS ====================
  function renderHome(ov) {
    const saved = (ov && ov.savedRooms) || [];
    const savedHtml = saved.length
      ? `
        <div class="saved-rooms-box">
          <div style="font-weight:800;font-size:1.05rem;">Saved Rooms</div>
          <div class="muted-text">Jump back in as the Auctioneer at any time.</div>
          <div class="saved-rooms-list">
            ${saved
              .map(
                (r) => `
              <div class="saved-room-row">
                <div>
                  <div class="mono" style="font-weight:800;font-size:1.1rem;color:var(--accent-primary);letter-spacing:0.16em;">
                    ${esc(r.roomCode)}
                    <span class="muted-text" style="letter-spacing:0;font-family:var(--font-sans);font-weight:500;">
                      &middot; ${r.phase === "TRADING" ? "Trading Open" : r.phase === "SUMMARY" ? "Finished" : r.phase === "LOBBY" ? "Lobby" : "Live"}
                      &middot; ${r.bidderCount} Bidders &middot; ${r.soldCount} Sold
                    </span>
                  </div>
                </div>
                <button class="btn-secondary" data-resume-room="${esc(r.roomCode)}" style="min-height:36px;padding:6px 14px;font-size:0.84rem;">Resume</button>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    return `
      <div class="stage-spacer"></div>
      <section class="hero-card">
        <h1 class="hero-title">IPL Player Auction 3D</h1>
        <p class="hero-sub">
          Host a real-time 3D cricket player auction with friends on Wi-Fi. No bots, no complicated team setup &mdash; just your names, custom starting bids, live paddles, and post-auction trading.
        </p>
        <div class="hero-cta-row">
          <button class="btn-primary" id="btnCreateRoom">Create Room (Auctioneer)</button>
          <button class="btn-secondary" id="btnOpenJoin">Join Room (Bidder)</button>
          <button class="btn-trade" id="btnStartDemo">Try 3D Demo</button>
        </div>
        <div class="quick-steps-row">
          <div class="quick-step">
            <div class="quick-step-num">STEP 1</div>
            <div class="quick-step-text">Host creates a room &amp; shares the 4-letter Room Code on Wi-Fi.</div>
          </div>
          <div class="quick-step">
            <div class="quick-step-num">STEP 2</div>
            <div class="quick-step-text">Friends join with their name, raise 3D paddles &amp; bid live.</div>
          </div>
          <div class="quick-step">
            <div class="quick-step-num">STEP 3</div>
            <div class="quick-step-text">Call Going Once, Going Twice, slam the 3D gavel &amp; trade players!</div>
          </div>
        </div>
        <div class="rules-line">
          <span><strong>\u20B9120 Cr</strong> Purse</span>
          <span>&middot;</span>
          <span><strong>Custom</strong> Starting Bid</span>
          <span>&middot;</span>
          <span><strong>Manual Hammer</strong></span>
          <span>&middot;</span>
          <span><strong>Post-Auction Trading</strong></span>
        </div>
        <div class="lan-line">
          Friends on the same Wi-Fi open <code>${esc((ov && ov.lanUrl) || location.origin)}</code>
        </div>
      </section>
      ${savedHtml}
    `;
  }

  function renderBasePriceControl(r, compact) {
    const bp = Number((r.rules && r.rules.basePrice) || 0.5);
    const presets = [0.25, 0.5, 1.0, 2.0, 5.0];
    return `
      <div class="base-price-bar">
        <div style="min-width:140px;flex:1;">
          <div style="font-weight:700;font-size:${compact ? "0.86rem" : "0.94rem"};">Default Starting Bid: <span class="mono" style="color:var(--accent-primary);">${formatINR(bp)}</span></div>
          <div class="muted-text" style="font-size:0.76rem;">Tap a preset or type any custom starting bid (in \u20B925 L steps).</div>
        </div>
        <div class="inline-row">
          ${presets
            .map(
              (val) =>
                `<button type="button" class="preset-chip ${Math.abs(bp - val) < 0.01 ? "active" : ""}" data-base-preset="${val}">${formatINR(val)}</button>`
            )
            .join("")}
          <div class="custom-input-group" style="min-width:145px;max-width:185px;min-height:36px;">
            <input id="customBasePriceInput" type="number" step="${appState.customBasePriceUnit === "Cr" ? "0.25" : "25"}" min="${appState.customBasePriceUnit === "Cr" ? "0.25" : "25"}" placeholder="${appState.customBasePriceUnit === "Cr" ? "e.g. 1.50" : "e.g. 75"}" value="${esc(appState.customBasePriceInput)}" />
            <button type="button" class="unit-btn ${appState.customBasePriceUnit === "Cr" ? "active" : ""}" data-bp-unit="Cr">Cr</button>
            <button type="button" class="unit-btn ${appState.customBasePriceUnit === "L" ? "active" : ""}" data-bp-unit="L">L</button>
          </div>
          <button type="button" class="btn-secondary" id="btnApplyBasePrice" style="min-height:36px;padding:6px 12px;font-size:0.82rem;">Set</button>
        </div>
      </div>
    `;
  }

  function renderLobby(r) {
    const isHost = Boolean(appState.session && appState.session.isHost);
    const myName = (appState.session && appState.session.bidderName) || "";
    const starCount = r.allPlayers.filter(isStar).length;
    const bidderRows = r.bidders.length
      ? r.bidders
          .map(
            (b) => `
          <div class="bidder-row">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="bidder-dot" style="background:${esc(b.color)};"></span>
              <span style="font-weight:700;font-size:1rem;">${esc(b.name)}</span>
              ${b.name === myName ? `<span class="muted-text">(You)</span>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="mono" style="font-size:0.86rem;color:var(--accent-primary);">${formatINR(b.purse)}</span>
              ${
                isHost
                  ? `<button class="btn-ghost" data-remove-bidder="${esc(b.id)}" style="min-height:32px;padding:4px 10px;">Remove</button>`
                  : ""
              }
            </div>
          </div>
        `
          )
          .join("")
      : `<div class="muted-text" style="padding:12px 0;">No bidders yet. Share Room Code <strong>${esc(r.roomCode)}</strong> with friends or add names below.</div>`;

    return `
      <div class="stage-spacer compact"></div>
      <div class="lobby-wrap">
        <div class="lobby-header">
          <div>
            <div class="muted-text">Share this Room Code on Wi-Fi (${esc(r.lanUrl)})</div>
            <div style="display:flex;align-items:center;gap:12px;margin-top:6px;">
              <span class="room-code-big">${esc(r.roomCode)}</span>
              <button class="btn-ghost" id="btnCopyRoomCode">Copy Code</button>
            </div>
          </div>
          <div>
            ${
              isHost
                ? `<button class="btn-primary" id="btnStartLive" ${r.bidders.length < 1 ? "disabled" : ""}>Start Auction (${r.bidders.length} Bidder${r.bidders.length === 1 ? "" : "s"})</button>`
                : `<div class="muted-text" style="font-weight:600;color:var(--accent-primary);">Joined as ${esc(myName)} &middot; Waiting for Auctioneer...</div>`
            }
          </div>
        </div>

        <div class="panel">
          <div class="panel-heading" style="margin-bottom:4px;">
            <span>Bidders Seated on 3D Floor (${r.bidders.length})</span>
            <span class="muted-text">Real players only &mdash; no AI bots</span>
          </div>
          <div class="bidder-row-list">${bidderRows}</div>
          ${
            isHost
              ? `<div class="add-row">
                   <input id="lobbyAddBidderInput" class="text-input" type="text" maxlength="32" placeholder="Add a bidder's name (optional)..." value="${esc(appState.lobbyNewBidderName)}" />
                   <button class="btn-secondary" id="btnAddLobbyBidder">Add Bidder</button>
                 </div>`
              : ""
          }
        </div>

        ${
          isHost
            ? `<div class="panel" style="display:flex;flex-direction:column;gap:12px;">
                 <div class="panel-heading" style="margin-bottom:0;">
                   <span>Auction Rules &amp; Starting Bid</span>
                   <span class="muted-text">Purse ${formatINR(r.rules.startingPurse)} &middot; Increment +${formatINR(r.rules.bidIncrement)}</span>
                 </div>
                 ${renderBasePriceControl(r, false)}
               </div>`
            : `<div class="human-status-bar">
                 <span>Starting Bid: <strong class="mono" style="color:var(--accent-primary);">${formatINR(r.rules.basePrice)}</strong> &middot; Purse: <strong class="mono">${formatINR(r.rules.startingPurse)}</strong></span>
                 <span class="muted-text">Auctioneer controls when the auction starts.</span>
               </div>`
        }

        <div class="panel">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div style="font-weight:700;">Player List: ${esc(r.customPoolLabel)}</div>
              <div class="muted-text">${r.allPlayers.length} Players (${starCount} Stars) &middot; Stars Later: ${r.weightedRandomEnabled ? "On" : "Off"}</div>
            </div>
            ${
              isHost
                ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
                     <button class="btn-ghost ${r.weightedRandomEnabled ? "active-gold" : ""}" id="btnToggleWeighted">Stars Later: ${r.weightedRandomEnabled ? "ON" : "OFF"}</button>
                     <button class="btn-secondary" id="btnTogglePoolSettings" style="min-height:36px;padding:6px 12px;font-size:0.84rem;">${appState.showLobbyPoolSettings ? "Hide Upload" : "Upload Custom List"}</button>
                   </div>`
                : ""
            }
          </div>
          ${
            isHost && appState.showLobbyPoolSettings
              ? `<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-subtle);">
                   <div class="inline-row">
                     <input type="file" id="poolFileInput" accept=".json,.csv,text/csv,application/json" style="display:none;" />
                     <button class="btn-primary" id="btnChoosePoolFile" style="min-height:38px;padding:6px 14px;font-size:0.84rem;">Choose .CSV or .JSON File</button>
                     <button class="btn-ghost" id="btnSampleCsv">Sample CSV</button>
                     <button class="btn-ghost" id="btnSampleJson">Sample JSON</button>
                     <button class="btn-ghost" id="btnResetPool">Reset 97-Player Pool</button>
                   </div>
                   <div class="segmented" style="margin-top:12px;">
                     <button class="seg-btn ${appState.pasteMode === "csv" ? "active" : ""}" data-paste-mode="csv">Paste CSV</button>
                     <button class="seg-btn ${appState.pasteMode === "json" ? "active" : ""}" data-paste-mode="json">Paste JSON</button>
                   </div>
                   <textarea id="poolPasteBox" class="paste-textarea" placeholder="${appState.pasteMode === "csv" ? "name,role,country,rating,matches,runs,strike_rate,wickets,economy,is_star,specialty" : '[{"name":"Virat Kohli","role":"Batsman","rating":96}]'}"></textarea>
                   <div style="margin-top:10px;"><button class="btn-secondary" id="btnLoadPastedPool" style="min-height:38px;padding:6px 14px;font-size:0.84rem;">Load Pasted List</button></div>
                 </div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function renderHostPickerResultsHtml(r) {
    const candidates = getRemainingCandidates(r);
    const hasBid = r.phase === "LIVE_AUCTION" && Boolean(r.highestBidderId);
    const q = (appState.hostRefSearch || "").trim().toLowerCase();
    const roleFilter = appState.hostRefRole || "ALL";
    const filtered = candidates.filter((c) => {
      const p = c.player;
      if (roleFilter !== "ALL" && p.role !== roleFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        (p.country && p.country.toLowerCase().includes(q)) ||
        (p.specialty && p.specialty.toLowerCase().includes(q))
      );
    });
    if (!filtered.length) {
      return `<div class="muted-text" style="padding:10px 4px;">No remaining players match "${esc(appState.hostRefSearch)}".</div>`;
    }
    return filtered
      .slice(0, 18)
      .map((c) => {
        const p = c.player;
        const tag = c.source === "UNSOLD" ? "Unsold" : isStar(p) ? "Star" : "Pool";
        return `
          <div class="picker-row">
            <div class="picker-row-info">
              <div class="picker-row-name">${esc(p.name)} ${isStar(p) ? '<span style="color:var(--accent-primary);font-size:0.75rem;">\u2605</span>' : ""}</div>
              <div class="picker-row-meta">${esc(p.role)} &middot; ${esc(p.country)} &middot; Rating ${p.rating} &middot; ${tag}</div>
            </div>
            <div class="inline-row" style="flex-shrink:0;">
              <button type="button" class="btn-secondary" data-pick-next="${esc(p.id)}" style="min-height:34px;padding:4px 10px;font-size:0.78rem;">Next</button>
              <button type="button" class="btn-primary" data-pick-live="${esc(p.id)}" ${hasBid ? "disabled" : ""} style="min-height:34px;padding:4px 10px;font-size:0.78rem;">Bring Now</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderHostPicker(r) {
    const candidates = getRemainingCandidates(r);
    const hasBid = r.phase === "LIVE_AUCTION" && Boolean(r.highestBidderId);
    const nextUpPlayer = r.queueIds.length > 1 ? r.allPlayers.find((p) => p.id === r.queueIds[1]) : null;
    const overridePlayer = r.manualOverrideNextId ? r.allPlayers.find((p) => p.id === r.manualOverrideNextId) : null;
    const defaultBp = (r.rules && r.rules.basePrice) || 0.5;

    return `
      <div class="host-picker">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-weight:800;font-size:0.95rem;">Auctioneer: Search &amp; Choose Next Player</div>
          <div class="muted-text">
            ${overridePlayer ? `Locked Next: <strong style="color:var(--accent-primary);">${esc(overridePlayer.name)}</strong>` : nextUpPlayer && !r.weightedRandomEnabled ? `Up Next: <strong>${esc(nextUpPlayer.name)}</strong>` : `${candidates.length} players left`}
          </div>
        </div>

        ${renderBasePriceControl(r, true)}

        <div class="host-picker-grid">
          <div class="sub-box">
            <div class="sub-box-title">Quick Player Search (${candidates.length} Available)</div>
            <input id="hostRefSearch" class="text-input" type="search" placeholder="Type name, role, or country (e.g. Bumrah)..." value="${esc(appState.hostRefSearch)}" autocomplete="off" />
            <div class="inline-row" style="justify-content:space-between;">
              <div class="segmented">
                ${["ALL", "Batsman", "Bowler", "All-Rounder"]
                  .map(
                    (role) =>
                      `<button type="button" class="seg-btn ${appState.hostRefRole === role ? "active" : ""}" data-host-role="${role}" style="padding:4px 9px;font-size:0.76rem;">${role === "ALL" ? "All" : role === "All-Rounder" ? "AR" : role.slice(0, 4)}</button>`
                  )
                  .join("")}
              </div>
              <input id="hostPushBasePrice" class="text-input mono" type="number" step="0.25" min="0.25" style="width:128px;min-height:34px;padding:4px 9px;font-size:0.8rem;" placeholder="Start Cr (${defaultBp.toFixed(2)})" value="${esc(appState.hostPushBasePrice)}" title="Optional custom starting bid in Crores for the player you send" />
            </div>
            <div class="picker-results" id="hostPickerResults">
              ${renderHostPickerResultsHtml(r)}
            </div>
          </div>

          <div class="sub-box">
            <div class="sub-box-title">Add Any Custom Player On-the-Spot</div>
            <input id="hostCustomName" class="text-input" type="text" placeholder="Type custom player name..." value="${esc(appState.hostCustomName)}" />
            <div class="inline-row">
              <select id="hostCustomRole" class="select-input" style="flex:1;">
                <option value="Batsman" ${appState.hostCustomRole === "Batsman" ? "selected" : ""}>Batsman</option>
                <option value="Bowler" ${appState.hostCustomRole === "Bowler" ? "selected" : ""}>Bowler</option>
                <option value="All-Rounder" ${appState.hostCustomRole === "All-Rounder" ? "selected" : ""}>All-Rounder</option>
              </select>
            </div>
            <div class="muted-text" style="font-size:0.78rem;">Uses the custom Starting Bid (Cr) field if filled, or room default (${formatINR(defaultBp)}).</div>
            <div class="inline-row">
              <button class="btn-primary" id="btnHostAddCustomLive" style="min-height:38px;padding:6px 14px;font-size:0.84rem;">${hasBid ? "Add as Next" : "Send to Stage"}</button>
              <button class="btn-secondary" id="btnHostAddCustomNext" style="min-height:38px;padding:6px 14px;font-size:0.84rem;">Set as Next</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== TRADING VIEW ====================
  function renderTrading(r) {
    syncTradeStateWithRoom(r);
    const isHost = Boolean(appState.session && appState.session.isHost);
    const myBidderId = (appState.session && appState.session.bidderId) || "";
    const offers = r.tradeOffers || [];
    const history = r.tradeHistory || [];

    const fromB = r.bidders.find((b) => b.id === appState.tradeFromId) || null;
    const toB = r.bidders.find((b) => b.id === appState.tradeToId) || null;

    const offersHtml = offers.length
      ? offers
          .map((o) => {
            const canAccept = isHost || myBidderId === o.toBidderId;
            const canCancel = !isHost && myBidderId === o.fromBidderId;
            const giveNames = (o.givePlayers || []).length
              ? o.givePlayers.map((p) => `<div><strong>${esc(p.name)}</strong> <span class="muted-text">(${esc(p.role)})</span></div>`).join("")
              : `<div class="muted-text">No players</div>`;
            const wantNames = (o.wantPlayers || []).length
              ? o.wantPlayers.map((p) => `<div><strong>${esc(p.name)}</strong> <span class="muted-text">(${esc(p.role)})</span></div>`).join("")
              : `<div class="muted-text">No players</div>`;
            const cashLine =
              o.cashDelta > 0
                ? `<div class="mono" style="color:var(--accent-primary);font-weight:700;font-size:0.84rem;">+ ${esc(o.fromBidderName)} pays ${formatINR(o.cashDelta)} to ${esc(o.toBidderName)}</div>`
                : o.cashDelta < 0
                ? `<div class="mono" style="color:var(--accent-primary);font-weight:700;font-size:0.84rem;">+ ${esc(o.toBidderName)} pays ${formatINR(Math.abs(o.cashDelta))} to ${esc(o.fromBidderName)}</div>`
                : "";
            return `
              <div class="trade-offer-card">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;font-weight:800;">
                    <span class="bidder-dot" style="background:${esc(o.fromBidderColor)};"></span>
                    <span>${esc(o.fromBidderName)}</span>
                    <span class="muted-text">&harr;</span>
                    <span class="bidder-dot" style="background:${esc(o.toBidderColor)};"></span>
                    <span>${esc(o.toBidderName)}</span>
                  </div>
                  <div class="muted-text" style="font-size:0.78rem;">Pending Offer</div>
                </div>
                <div class="trade-offer-cols">
                  <div class="trade-mini-col">
                    <div class="muted-text" style="font-size:0.74rem;margin-bottom:4px;">${esc(o.fromBidderName)} sends:</div>
                    ${giveNames}
                  </div>
                  <div class="trade-mini-col">
                    <div class="muted-text" style="font-size:0.74rem;margin-bottom:4px;">${esc(o.toBidderName)} sends:</div>
                    ${wantNames}
                  </div>
                </div>
                ${cashLine}
                <div class="inline-row">
                  ${
                    canAccept
                      ? `<button class="btn-sell" data-accept-trade="${esc(o.id)}" style="min-height:40px;padding:6px 16px;font-size:0.86rem;">Accept Trade</button>
                         <button class="btn-danger" data-decline-trade="${esc(o.id)}" style="min-height:40px;padding:6px 14px;font-size:0.86rem;">Decline</button>`
                      : canCancel
                      ? `<button class="btn-danger" data-cancel-trade="${esc(o.id)}" style="min-height:40px;padding:6px 14px;font-size:0.86rem;">Cancel Offer</button>
                         <span class="muted-text">Waiting for ${esc(o.toBidderName)} to respond...</span>`
                      : `<span class="muted-text">Waiting for ${esc(o.toBidderName)} (or Auctioneer) to decide...</span>`
                  }
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="muted-text">No pending trade offers right now. Build a trade below!</div>`;

    let builderHtml = "";
    if (r.bidders.length < 2) {
      builderHtml = `<div class="muted-text">At least 2 bidders are needed to make trades.</div>`;
    } else if (fromB && toB) {
      const fromListHtml = fromB.players.length
        ? fromB.players
            .map((item) => {
              const sel = appState.tradeGiveIds.includes(item.player.id);
              return `
                <button type="button" class="trade-check-item ${sel ? "selected" : ""}" data-trade-give="${esc(item.player.id)}">
                  <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                    <span class="trade-checkbox-mark">${sel ? "\u2713" : ""}</span>
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.88rem;line-height:1.2;overflow-wrap:break-word;">${esc(item.player.name)}</div>
                      <div class="muted-text" style="font-size:0.74rem;">${esc(item.player.role)}</div>
                    </div>
                  </div>
                  <span class="mono" style="font-weight:700;color:var(--accent-primary);font-size:0.82rem;flex-shrink:0;">${formatINR(item.price)}</span>
                </button>
              `;
            })
            .join("")
        : `<div class="muted-text" style="padding:8px 0;">${esc(fromB.name)} has no players yet.</div>`;

      const toListHtml = toB.players.length
        ? toB.players
            .map((item) => {
              const sel = appState.tradeWantIds.includes(item.player.id);
              return `
                <button type="button" class="trade-check-item ${sel ? "selected" : ""}" data-trade-want="${esc(item.player.id)}">
                  <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                    <span class="trade-checkbox-mark">${sel ? "\u2713" : ""}</span>
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.88rem;line-height:1.2;overflow-wrap:break-word;">${esc(item.player.name)}</div>
                      <div class="muted-text" style="font-size:0.74rem;">${esc(item.player.role)}</div>
                    </div>
                  </div>
                  <span class="mono" style="font-weight:700;color:var(--accent-primary);font-size:0.82rem;flex-shrink:0;">${formatINR(item.price)}</span>
                </button>
              `;
            })
            .join("")
        : `<div class="muted-text" style="padding:8px 0;">${esc(toB.name)} has no players yet.</div>`;

      const cashRes = computeTradeCashDelta();
      const giveLabel = appState.tradeGiveIds.length
        ? `${appState.tradeGiveIds.length} player${appState.tradeGiveIds.length === 1 ? "" : "s"}`
        : "0 players";
      const wantLabel = appState.tradeWantIds.length
        ? `${appState.tradeWantIds.length} player${appState.tradeWantIds.length === 1 ? "" : "s"}`
        : "0 players";
      let cashSummary = "";
      if (appState.tradeCashMode !== "NONE" && cashRes.ok && cashRes.value !== 0) {
        cashSummary =
          cashRes.value > 0
            ? ` + ${esc(fromB.name)} pays ${formatINR(cashRes.value)}`
            : ` + ${esc(toB.name)} pays ${formatINR(Math.abs(cashRes.value))}`;
      }

      builderHtml = `
        <div class="trade-sides-grid">
          <div class="trade-side-box">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="sub-box-title">${isHost ? "Bidder A Sends" : "You Send"}</span>
              <span class="mono muted-text" style="font-size:0.8rem;">Purse: <strong style="color:var(--accent-primary);">${formatINR(fromB.purse)}</strong></span>
            </div>
            ${
              isHost
                ? `<select id="tradeFromSelect" class="select-input">
                     ${r.bidders.map((b) => `<option value="${esc(b.id)}" ${b.id === fromB.id ? "selected" : ""}>${esc(b.name)} (${b.players.length} Players &middot; ${formatINR(b.purse)})</option>`).join("")}
                   </select>`
                : `<div style="font-weight:800;font-size:1rem;display:flex;align-items:center;gap:8px;">
                     <span class="bidder-dot" style="background:${esc(fromB.color)};"></span>
                     <span>${esc(fromB.name)}</span>
                   </div>`
            }
            <div class="trade-check-list">${fromListHtml}</div>
          </div>

          <div class="trade-side-box">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="sub-box-title">${isHost ? "Bidder B Sends" : "Trade With"}</span>
              <span class="mono muted-text" style="font-size:0.8rem;">Purse: <strong style="color:var(--accent-primary);">${formatINR(toB.purse)}</strong></span>
            </div>
            <select id="tradeToSelect" class="select-input">
              ${r.bidders
                .filter((b) => b.id !== fromB.id)
                .map((b) => `<option value="${esc(b.id)}" ${b.id === toB.id ? "selected" : ""}>${esc(b.name)} (${b.players.length} Players &middot; ${formatINR(b.purse)})</option>`)
                .join("")}
            </select>
            <div class="trade-check-list">${toListHtml}</div>
          </div>
        </div>

        <div class="trade-cash-box">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <span style="font-weight:700;font-size:0.88rem;">Optional Cash Transfer (25L steps)</span>
            <div class="segmented">
              <button type="button" class="seg-btn ${appState.tradeCashMode === "NONE" ? "active" : ""}" data-trade-cash-mode="NONE">No Cash</button>
              <button type="button" class="seg-btn ${appState.tradeCashMode === "FROM_PAYS" ? "active" : ""}" data-trade-cash-mode="FROM_PAYS">${isHost ? esc(fromB.name) : "You"} Pay</button>
              <button type="button" class="seg-btn ${appState.tradeCashMode === "TO_PAYS" ? "active" : ""}" data-trade-cash-mode="TO_PAYS">${esc(toB.name)} Pays</button>
            </div>
          </div>
          ${
            appState.tradeCashMode !== "NONE"
              ? `<div class="inline-row">
                   <div class="custom-input-group" style="max-width:260px;">
                     <input id="tradeCashValInput" type="number" step="${appState.tradeCashUnit === "Cr" ? "0.25" : "25"}" min="${appState.tradeCashUnit === "Cr" ? "0.25" : "25"}" placeholder="${appState.tradeCashUnit === "Cr" ? "Amount in Cr (e.g. 2.00)" : "Amount in L (e.g. 50)"}" value="${esc(appState.tradeCashValue)}" />
                     <button type="button" class="unit-btn ${appState.tradeCashUnit === "Cr" ? "active" : ""}" data-trade-unit="Cr">Cr</button>
                     <button type="button" class="unit-btn ${appState.tradeCashUnit === "L" ? "active" : ""}" data-trade-unit="L">L</button>
                   </div>
                   <span class="muted-text">${appState.tradeCashMode === "FROM_PAYS" ? `${esc(fromB.name)} has ${formatINR(fromB.purse)} available` : `${esc(toB.name)} has ${formatINR(toB.purse)} available`}</span>
                 </div>`
              : ""
          }
        </div>

        <div class="trade-preview-bar">
          <strong>Deal Summary:</strong> ${esc(fromB.name)} sends <strong>${giveLabel}</strong> &harr; ${esc(toB.name)} sends <strong>${wantLabel}</strong>${cashSummary}
        </div>

        <div class="inline-row" style="margin-top:14px;">
          ${
            isHost
              ? `<button class="btn-sell" id="btnExecuteDirectTrade">Execute Trade Now</button>
                 <button class="btn-primary" id="btnProposeTrade">Send as Offer</button>`
              : `<button class="btn-primary" id="btnProposeTrade">Send Trade Offer to ${esc(toB.name)}</button>`
          }
          <button class="btn-ghost" id="btnClearTrade">Clear</button>
        </div>
      `;
    }

    const historyHtml = history.length
      ? history
          .slice(0, 15)
          .map((t) => {
            const gNames = (t.givePlayers || []).map((p) => p.name).join(", ") || "No players";
            const wNames = (t.wantPlayers || []).map((p) => p.name).join(", ") || "No players";
            const cashBadge =
              t.cashDelta > 0
                ? `<div class="mono" style="color:var(--accent-primary);font-size:0.78rem;">${esc(t.fromBidderName)} paid ${formatINR(t.cashDelta)} to ${esc(t.toBidderName)}</div>`
                : t.cashDelta < 0
                ? `<div class="mono" style="color:var(--accent-primary);font-size:0.78rem;">${esc(t.toBidderName)} paid ${formatINR(Math.abs(t.cashDelta))} to ${esc(t.fromBidderName)}</div>`
                : "";
            return `
              <div class="trade-history-item">
                <div style="font-weight:700;">${esc(t.fromBidderName)} &harr; ${esc(t.toBidderName)}</div>
                <div class="muted-text" style="font-size:0.78rem;">${esc(t.fromBidderName)} sent: <strong style="color:#e2e8f0;">${esc(gNames)}</strong></div>
                <div class="muted-text" style="font-size:0.78rem;">${esc(t.toBidderName)} sent: <strong style="color:#e2e8f0;">${esc(wNames)}</strong></div>
                ${cashBadge}
              </div>
            `;
          })
          .join("")
      : `<div class="muted-text">No trades completed yet.</div>`;

    return `
      <div class="stage-spacer compact"></div>
      ${renderDemoDirectorBar(r)}
      <div class="trade-banner">
        <div>
          <div class="muted-text" style="font-weight:700;color:#7dd3fc;letter-spacing:0.06em;">POST-AUCTION TRADING WINDOW &middot; ROOM ${esc(r.roomCode)}</div>
          <h1 style="font-family:var(--font-display);font-size:2.1rem;font-weight:800;line-height:1.05;margin-top:2px;">Trade Players &amp; Purse</h1>
          <div class="muted-text" style="margin-top:4px;">${offers.length} Pending Offer${offers.length === 1 ? "" : "s"} &middot; ${history.length} Completed Trade${history.length === 1 ? "" : "s"} &middot; ${r.queueIds.length} Players Remaining in Pool</div>
        </div>
        ${
          isHost
            ? `<div class="inline-row">
                 ${r.queueIds.length ? `<button class="btn-secondary" id="btnResumeFromTrading">Resume Auction</button>` : ""}
                 <button class="btn-primary" id="btnFinishAuction">Finish &amp; Lock Lists</button>
               </div>`
            : `<div class="muted-text" style="font-weight:600;color:#7dd3fc;">Trading is open until the Auctioneer finishes</div>`
        }
      </div>

      <div class="auction-grid">
        <div style="display:flex;flex-direction:column;gap:18px;">
          <div class="panel">
            <div class="panel-heading">
              <span>Pending Trade Offers (${offers.length})</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${offersHtml}
            </div>
          </div>

          <div class="panel">
            <div class="panel-heading" style="margin-bottom:4px;">
              <span>${isHost ? "Auctioneer Trade Desk" : "Propose a Trade"}</span>
              <span class="muted-text">Tap players on either side to include</span>
            </div>
            ${builderHtml}
          </div>
        </div>

        <div class="sidebar-stack">
          <div class="panel">
            <div class="panel-heading">
              <span>Live Bidders &amp; Purses (${r.bidders.length})</span>
              <button class="btn-ghost" id="btnOpenDrawerSidebar" style="min-height:30px;padding:4px 10px;">View All</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${renderBidderPurseRows(r) || '<div class="muted-text">No bidders yet.</div>'}
            </div>
          </div>

          <div class="panel">
            <div class="panel-heading">
              <span>Completed Trades (${history.length})</span>
            </div>
            <div class="feed-list">${historyHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderLiveRoom(r) {
    const isHost = Boolean(appState.session && appState.session.isHost);

    if (r.phase === "TRADING") {
      return renderTrading(r);
    }

    if (r.phase === "SUMMARY" || (!r.activePlayer && r.phase === "LIVE_AUCTION")) {
      return `
        <div class="stage-spacer compact"></div>
        <div class="panel" style="max-width:820px;width:100%;margin:0 auto;">
          <div style="text-align:center;padding:12px 0 20px;">
            <h2 style="font-family:var(--font-display);font-size:2.2rem;font-weight:800;">Auction Finished</h2>
            <p class="muted-text" style="margin:6px 0 18px;">Final player lists are locked. View all rosters, reopen trading, or bring back any remaining player.</p>
            <div class="inline-row" style="justify-content:center;">
              <button class="btn-primary" id="goListsDoneBtn">View Player Lists</button>
              ${isHost ? `<button class="btn-trade" id="btnReopenTrading">Open Trading Window</button>` : ""}
              ${isHost && r.queueIds.length ? `<button class="btn-secondary" id="btnResumeFromSummary">Resume Auction (${r.queueIds.length} Left)</button>` : ""}
              <button class="btn-secondary" id="goQueueDoneBtn">Unsold Players (${r.unsoldIds.length})</button>
            </div>
          </div>
          ${isHost ? renderHostPicker(r) : ""}
        </div>
      `;
    }

    const p = r.activePlayer || (r.showcase && r.showcase.player);
    if (!p) return "";

    const defaultBp = Number((r.rules && r.rules.basePrice) || 0.5);
    const activeBp = Number(r.activeBasePrice || defaultBp);
    const isCustomStart = Math.abs(activeBp - defaultBp) >= 0.01;
    const minNext = r.highestBidderId
      ? Math.round((r.currentBid + r.rules.bidIncrement) * 100) / 100
      : activeBp;
    const isHostLocked = !r.hostPresent || Boolean(r.hostDisconnectLock);
    const bidBlocked = r.phase !== "LIVE_AUCTION" || isHostLocked;

    const myBidderId = (appState.session && appState.session.bidderId) || "";
    const myBidder = r.bidders.find((b) => b.id === myBidderId) || null;
    const leadBidderObj = r.highestBidderId ? r.bidders.find((b) => b.id === r.highestBidderId) || null : null;

    if (r.bidders.length && (!appState.customBidBidderId || !r.bidders.some((b) => b.id === appState.customBidBidderId))) {
      appState.customBidBidderId = myBidder ? myBidder.id : r.bidders[0].id;
    }

    const activeBidderForJump = isHost
      ? r.bidders.find((b) => b.id === appState.customBidBidderId) || null
      : myBidder;

    const baseJump = r.highestBidderId ? r.currentBid : activeBp;
    const jump1 = Math.round((baseJump + 1.0) * 100) / 100;
    const jump2 = Math.round((baseJump + 2.0) * 100) / 100;

    const gStage = Number(r.gavelStage || 0);
    const isBidWar = Boolean(r.highestBidderId) && Number(r.currentBid) >= 10;

    const hostLockBanner = isHostLocked
      ? isHost && r.hostPresent
        ? `<div class="host-lock-banner host-returned" style="margin-bottom:0;padding:9px 11px;font-size:0.78rem;">
             <div style="font-weight:800;">Auctioneer Reconnected</div>
             <button class="btn-primary" id="btnHostResumeLock" style="min-height:34px;padding:4px 12px;font-size:0.76rem;width:100%;">Resume Auction</button>
           </div>`
        : `<div class="host-lock-banner" style="margin-bottom:0;padding:9px 11px;font-size:0.78rem;">
             <div style="font-weight:800;">Paused &mdash; Waiting for Auctioneer</div>
           </div>`
      : "";

    const gavelBannerHtml =
      gStage === 1 && r.highestBidderName
        ? `<div class="m3-gavel-mini once">GOING ONCE &middot; ${formatINR(r.currentBid)}</div>`
        : gStage === 2 && r.highestBidderName
        ? `<div class="m3-gavel-mini twice">GOING TWICE &middot; FINAL CALL</div>`
        : "";

    const feedContent =
      appState.sidebarTab === "BIDS"
        ? r.bidHistory.length
          ? r.bidHistory
              .slice(0, 12)
              .map(
                (entry) => `
              <div class="feed-row" style="padding:7px 9px;font-size:0.78rem;">
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span class="bidder-dot" style="background:${esc(entry.bidderColor || "#B6C4FF")};"></span>
                  <span style="font-weight:700;line-height:1.2;overflow-wrap:break-word;">${esc(entry.bidderName)}${entry.isCustomJump ? " \u00B7 Jump" : ""}</span>
                </div>
                <span class="mono" style="font-weight:700;color:var(--accent-primary);flex-shrink:0;">${formatINR(entry.amount)}</span>
              </div>
            `
              )
              .join("")
          : `<div class="muted-text" style="font-size:0.78rem;">No bids on ${esc(p.name)} yet.</div>`
        : r.soldHistory.length
        ? r.soldHistory
            .slice(0, 12)
            .map(
              (s) => `
            <div class="feed-row" style="padding:7px 9px;font-size:0.78rem;">
              <div style="min-width:0;">
                <div style="font-weight:700;line-height:1.2;overflow-wrap:break-word;">${esc(s.player.name)}</div>
                <div class="muted-text" style="font-size:0.7rem;">Bought by <strong style="color:var(--text-primary);">${esc(s.bidderName)}</strong></div>
              </div>
              <span class="mono" style="font-weight:700;color:var(--accent-primary);flex-shrink:0;">${formatINR(s.price)}</span>
            </div>
          `
            )
            .join("")
        : `<div class="muted-text" style="font-size:0.78rem;">No players sold yet.</div>`;

    // ---- LEFT RAIL: Expandable Secondary Sheet (Hidden behind 3 M3 buttons) ----
    let leftSheetHtml = "";
    if (appState.leftPanelTab === "STATS") {
      leftSheetHtml = `
        <div class="m3-expand-sheet">
          <div class="m3-expand-head">
            <span>Player Stats</span>
            <button class="m3-close-icon" id="btnCloseLeftSheet" type="button" aria-label="Close">&times;</button>
          </div>
          <div class="m3-compact-stats">
            <div class="stat-cell"><div class="stat-label">Rating</div><div class="stat-num" style="color:var(--accent-primary);">${p.rating}</div></div>
            <div class="stat-cell"><div class="stat-label">Matches</div><div class="stat-num">${p.matches}</div></div>
            <div class="stat-cell"><div class="stat-label">Runs</div><div class="stat-num">${p.runs}</div></div>
            <div class="stat-cell"><div class="stat-label">SR</div><div class="stat-num">${Number(p.strikeRate || 0).toFixed(1)}</div></div>
            <div class="stat-cell"><div class="stat-label">Wkts</div><div class="stat-num">${p.wickets}</div></div>
            <div class="stat-cell"><div class="stat-label">Econ</div><div class="stat-num">${p.economy > 0 ? Number(p.economy).toFixed(2) : "-"}</div></div>
          </div>
          ${p.specialty ? `<div class="muted-text" style="font-size:0.74rem;">${esc(p.specialty)}</div>` : ""}
        </div>
      `;
    } else if (appState.leftPanelTab === "BIDDERS") {
      leftSheetHtml = `
        <div class="m3-expand-sheet">
          <div class="m3-expand-head">
            <span>Bidders (${r.bidders.length})</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <button class="btn-ghost" id="btnOpenDrawerSidebar" type="button" style="min-height:28px;padding:3px 9px;font-size:0.72rem;">All</button>
              <button class="m3-close-icon" id="btnCloseLeftSheet" type="button" aria-label="Close">&times;</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${renderBidderPurseRows(r) || '<div class="muted-text" style="font-size:0.78rem;">No bidders yet.</div>'}
          </div>
        </div>
      `;
    } else if (appState.leftPanelTab === "FEED") {
      leftSheetHtml = `
        <div class="m3-expand-sheet">
          <div class="m3-expand-head">
            <div class="segmented" style="padding:3px;">
              <button class="seg-btn ${appState.sidebarTab === "BIDS" ? "active" : ""}" data-side-tab="BIDS" type="button" style="padding:4px 10px;font-size:0.72rem;">Bids (${r.bidHistory.length})</button>
              <button class="seg-btn ${appState.sidebarTab === "SOLD" ? "active" : ""}" data-side-tab="SOLD" type="button" style="padding:4px 10px;font-size:0.72rem;">Sold (${r.soldHistory.length})</button>
            </div>
            <button class="m3-close-icon" id="btnCloseLeftSheet" type="button" aria-label="Close">&times;</button>
          </div>
          <div class="feed-list" style="max-height:200px;">${feedContent}</div>
        </div>
      `;
    }

    // ---- RIGHT RAIL: Compact Demo Mode Chip Bar (only when Demo Mode is active) ----
    const canSellDemo = r.phase === "LIVE_AUCTION" && Boolean(r.highestBidderId);
    const demoRightHtml = appState.demoMode
      ? `
        <div class="m3-demo-chip-bar">
          <div class="m3-demo-head">
            <span class="m3-demo-tag">3D Demo</span>
            <button class="btn-ghost ${appState.demoToolsOpen ? "active-gold" : ""}" id="btnToggleDemoTools" type="button" style="min-height:28px;padding:3px 10px;font-size:0.72rem;">
              ${appState.demoToolsOpen ? "Hide" : "Tools"}
            </button>
          </div>
          <div class="m3-right-row-2">
            <button class="btn-primary" id="btnDemoBid" type="button" style="min-height:36px;font-size:0.76rem;padding:6px 8px;">Raise Paddle</button>
            <button class="btn-sell" id="btnDemoGavel" type="button" ${canSellDemo ? "" : "disabled"} style="min-height:36px;font-size:0.76rem;padding:6px 8px;">Slam Gavel</button>
          </div>
          ${
            appState.demoToolsOpen
              ? `<div style="display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid var(--border-subtle);">
                   <button class="btn-secondary" id="btnDemoAuto" type="button" style="min-height:34px;font-size:0.76rem;padding:5px 10px;width:100%;">Auto-Play: ${appState.demoAutoPlay ? "On" : "Off"}</button>
                   <button class="btn-trade" id="btnDemoTrade" type="button" style="min-height:34px;font-size:0.76rem;padding:5px 10px;width:100%;">3D Trading Beam</button>
                   <button class="btn-ghost" id="btnExitDemo" type="button" style="min-height:34px;font-size:0.76rem;padding:5px 10px;width:100%;">Exit Demo</button>
                 </div>`
              : ""
          }
        </div>
      `
      : "";

    // ---- RIGHT RAIL: Role-Specific Action Deck + Collapsible M3 Tool Sheets ----
    let rightSheetHtml = "";
    let rightPrimaryCardHtml = "";

    if (!isHost && myBidder) {
      const isLeading = r.highestBidderId === myBidder.id;
      const canAfford = myBidder.purse >= minNext;
      const disabled = bidBlocked || isLeading || !canAfford;

      if (appState.showCustomBidBar) {
        rightSheetHtml = `
          <div class="m3-expand-sheet">
            <div class="m3-expand-head">
              <span>Custom Bid</span>
              <button class="m3-close-icon" id="btnCloseCustomBidBar" type="button" aria-label="Close">&times;</button>
            </div>
            <div class="custom-input-group" style="min-width:0;width:100%;">
              <input id="customBidValInput" type="number" step="${appState.customBidUnit === "Cr" ? "0.25" : "25"}" min="${appState.customBidUnit === "Cr" ? activeBp.toFixed(2) : Math.round(activeBp * 100)}" placeholder="${appState.customBidUnit === "Cr" ? `Min ${minNext.toFixed(2)}` : `Min ${Math.round(minNext * 100)}`}" value="${esc(appState.customBidValue)}" ${disabled ? "disabled" : ""} />
              <button class="unit-btn ${appState.customBidUnit === "Cr" ? "active" : ""}" data-unit="Cr" type="button">Cr</button>
              <button class="unit-btn ${appState.customBidUnit === "L" ? "active" : ""}" data-unit="L" type="button">L</button>
            </div>
            <button class="btn-primary full-width" id="btnPlaceCustomBid" type="button" style="min-height:40px;font-size:0.84rem;" ${disabled ? "disabled" : ""}>Place Custom Bid</button>
          </div>
        `;
      }

      rightPrimaryCardHtml = `
        <div class="m3-side-card accent-outline">
          <div class="m3-purse-pill">
            <span class="muted-text" style="font-size:0.72rem;">Your Purse</span>
            <strong class="mono" style="color:var(--accent-primary);font-size:0.86rem;">${formatINR(myBidder.purse)}</strong>
          </div>

          <button class="btn-primary m3-right-cta" id="btnMyStandardBid" type="button" ${disabled ? "disabled" : ""}>
            ${
              isLeading
                ? "You Lead"
                : !canAfford
                ? "Low Purse"
                : isHostLocked
                ? "Paused..."
                : `Bid ${formatINR(minNext)}`
            }
          </button>

          <div class="m3-right-row-2">
            <button class="btn-secondary mono" id="btnJump1Cr" type="button" ${disabled || myBidder.purse < jump1 ? "disabled" : ""}>+1 Cr</button>
            <button class="btn-secondary mono" id="btnJump2Cr" type="button" ${disabled || myBidder.purse < jump2 ? "disabled" : ""}>+2 Cr</button>
          </div>

          <button class="m3-rail-chip ${appState.showCustomBidBar ? "active" : ""}" id="btnToggleCustomBidBar" type="button" style="width:100%;">
            ${appState.showCustomBidBar ? "Hide Custom Bid" : "Custom Bid"}
          </button>
        </div>
      `;
    } else if (isHost) {
      const canSell = r.phase === "LIVE_AUCTION" && Boolean(r.highestBidderId) && !isHostLocked;

      if (appState.rightToolTab === "PICKER") {
        rightSheetHtml = `
          <div class="m3-expand-sheet m3-picker-compact">
            <div class="m3-expand-head">
              <span>Next Player &amp; Pool</span>
              <button class="m3-close-icon" id="btnCloseRightSheet" type="button" aria-label="Close">&times;</button>
            </div>
            ${renderHostPicker(r)}
          </div>
        `;
      } else if (appState.rightToolTab === "MANUAL") {
        rightSheetHtml = `
          <div class="m3-expand-sheet">
            <div class="m3-expand-head">
              <span>Bid for Bidder</span>
              <button class="m3-close-icon" id="btnCloseRightSheet" type="button" aria-label="Close">&times;</button>
            </div>
            ${
              r.bidders.length
                ? `<select id="hostBidSelect" class="select-input" style="min-height:38px;padding:7px 10px;font-size:0.82rem;">
                     ${r.bidders
                       .map(
                         (b) => `<option value="${esc(b.id)}" ${appState.customBidBidderId === b.id ? "selected" : ""}>${esc(b.name)} (${formatINR(b.purse)})</option>`
                       )
                       .join("")}
                   </select>
                   <button class="btn-primary mono full-width" id="btnHostStandardBid" type="button" style="min-height:40px;font-size:0.84rem;" ${bidBlocked || !activeBidderForJump || r.highestBidderId === activeBidderForJump.id || activeBidderForJump.purse < minNext ? "disabled" : ""}>+25L (${formatINR(minNext)})</button>
                   <div class="m3-right-row-2">
                     <button class="btn-secondary mono" id="btnJump1Cr" type="button" ${bidBlocked || !activeBidderForJump || r.highestBidderId === activeBidderForJump.id || activeBidderForJump.purse < jump1 ? "disabled" : ""}>+1 Cr</button>
                     <button class="btn-secondary mono" id="btnJump2Cr" type="button" ${bidBlocked || !activeBidderForJump || r.highestBidderId === activeBidderForJump.id || activeBidderForJump.purse < jump2 ? "disabled" : ""}>+2 Cr</button>
                   </div>
                   <div class="custom-input-group" style="min-width:0;width:100%;min-height:38px;">
                     <input id="customBidValInput" type="number" step="${appState.customBidUnit === "Cr" ? "0.25" : "25"}" min="${appState.customBidUnit === "Cr" ? activeBp.toFixed(2) : Math.round(activeBp * 100)}" placeholder="${appState.customBidUnit === "Cr" ? "6.00" : "150"}" value="${esc(appState.customBidValue)}" ${bidBlocked ? "disabled" : ""} />
                     <button class="unit-btn ${appState.customBidUnit === "Cr" ? "active" : ""}" data-unit="Cr" type="button">Cr</button>
                     <button class="unit-btn ${appState.customBidUnit === "L" ? "active" : ""}" data-unit="L" type="button">L</button>
                   </div>
                   <button class="btn-primary full-width" id="btnPlaceCustomBid" type="button" style="min-height:38px;font-size:0.82rem;" ${bidBlocked || !activeBidderForJump || r.highestBidderId === activeBidderForJump.id ? "disabled" : ""}>Place Custom Bid</button>`
                : `<div class="muted-text" style="font-size:0.78rem;">No bidders in room yet.</div>`
            }
          </div>
        `;
      } else if (appState.rightToolTab === "MORE") {
        rightSheetHtml = `
          <div class="m3-expand-sheet">
            <div class="m3-expand-head">
              <span>Auctioneer Options</span>
              <button class="m3-close-icon" id="btnCloseRightSheet" type="button" aria-label="Close">&times;</button>
            </div>
            ${renderBasePriceControl(r, true)}
            <button class="btn-trade full-width" id="btnStopAuction" type="button" style="min-height:42px;font-size:0.84rem;">Stop Auction &amp; Open Trading</button>
          </div>
        `;
      }

      rightPrimaryCardHtml = `
        <div class="m3-rail-chips">
          <button class="m3-rail-chip ${appState.rightToolTab === "PICKER" ? "active" : ""}" data-right-tab="PICKER" type="button">Next</button>
          <button class="m3-rail-chip ${appState.rightToolTab === "MANUAL" ? "active" : ""}" data-right-tab="MANUAL" type="button">Bid For</button>
          <button class="m3-rail-chip ${appState.rightToolTab === "MORE" ? "active" : ""}" data-right-tab="MORE" type="button">More</button>
        </div>

        <div class="m3-side-card accent-outline">
          <button class="btn-sell m3-right-cta" id="btnSellPlayer" type="button" ${!canSell ? "disabled" : ""}>
            ${r.highestBidderName ? `Sell to ${esc(r.highestBidderName)}` : "Sell Player"}
          </button>

          <div class="m3-right-row-2">
            <button class="btn-warn-once ${gStage === 1 ? "active" : ""}" id="btnGavelOnce" type="button" ${!canSell ? "disabled" : ""}>Once</button>
            <button class="btn-warn-twice ${gStage === 2 ? "active" : ""}" id="btnGavelTwice" type="button" ${!canSell ? "disabled" : ""}>Twice</button>
          </div>

          <button class="btn-danger full-width" id="btnMarkUnsold" type="button" style="min-height:40px;font-size:0.82rem;" ${bidBlocked ? "disabled" : ""}>Mark Unsold</button>
        </div>
      `;
    } else {
      rightPrimaryCardHtml = `
        <div class="m3-side-card">
          <div class="m3-purse-pill">
            <span class="muted-text" style="font-size:0.72rem;">Room</span>
            <strong class="mono" style="color:var(--accent-primary);">${esc(r.roomCode)}</strong>
          </div>
          <div class="muted-text" style="font-size:0.76rem;text-align:center;">
            ${r.queueIds.length} Left &middot; Start ${formatINR(activeBp)}
          </div>
          <button class="btn-secondary full-width" id="btnOpenDrawerSidebar" type="button" style="min-height:40px;font-size:0.82rem;">View Rosters</button>
        </div>
      `;
    }

    const leaderColor = (leadBidderObj && leadBidderObj.color) || r.highestBidderColor || "#B6C4FF";

    return `
      <div class="live-sides-shell">
        <aside class="side-rail-left" aria-label="Player and Current Bid">
          ${leftSheetHtml}

          <div class="m3-rail-chips">
            <button class="m3-rail-chip ${appState.leftPanelTab === "STATS" ? "active" : ""}" data-left-tab="STATS" type="button">Stats</button>
            <button class="m3-rail-chip ${appState.leftPanelTab === "BIDDERS" ? "active" : ""}" data-left-tab="BIDDERS" type="button">Bidders</button>
            <button class="m3-rail-chip ${appState.leftPanelTab === "FEED" ? "active" : ""}" data-left-tab="FEED" type="button">Feed</button>
          </div>

          <div class="m3-side-card accent-outline ${isBidWar ? "bid-war" : ""}">
            ${hostLockBanner}
            ${gavelBannerHtml}

            <div class="m3-player-head">
              <div class="m3-player-avatar">${playerSilhouetteSvg(p.role)}</div>
              <div style="min-width:0;flex:1;">
                <h1 class="m3-player-title" title="${esc(p.name)}">${esc(p.name)}</h1>
                <div class="m3-player-meta">
                  ${esc(p.role)} &middot; ${esc(p.country)} &middot; Rtg <strong style="color:var(--accent-primary);">${p.rating}</strong>
                </div>
              </div>
            </div>

            <div class="m3-price-strip">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span class="m3-price-kicker" id="livePriceLabel">${
                  r.highestBidderId
                    ? isBidWar
                      ? "BID WAR \u00B7 HIGHEST"
                      : "HIGHEST BID"
                    : "STARTING BID"
                }</span>
                <span class="muted-text" style="font-size:0.68rem;">Start ${formatINR(activeBp)}${isCustomStart ? "*" : ""}</span>
              </div>
              <div class="m3-price-val" id="livePriceAmount">${formatINR(r.currentBid)}</div>
            </div>

            <button type="button" class="live-leader-badge ${r.highestBidderName ? "active-lead" : ""}" id="btnFocusLeaderBadge" title="Focus 3D camera on Highest Bidder">
              <span class="live-leader-swatch" id="liveLeaderSwatch" style="background:${r.highestBidderName ? esc(leaderColor) : "var(--border-strong)"};"></span>
              <div style="min-width:0;flex:1;">
                <div class="muted-text" id="liveLeaderLabel" style="font-size:0.64rem;letter-spacing:0.06em;text-transform:uppercase;">${
                  r.highestBidderName ? "Highest Bidder" : "Awaiting Bid"
                }</div>
                <div style="font-weight:800;font-size:0.94rem;color:inherit;line-height:1.18;overflow-wrap:break-word;" id="liveLeaderName">${
                  r.highestBidderName ? esc(r.highestBidderName) : "No Bids Yet"
                }</div>
                ${
                  leadBidderObj
                    ? `<div class="mono muted-text" style="font-size:0.68rem;margin-top:1px;">Purse ${formatINR(leadBidderObj.purse)}</div>`
                    : ""
                }
              </div>
            </button>
          </div>
        </aside>

        <aside class="side-rail-right" aria-label="Auction Controls">
          ${demoRightHtml}
          ${rightSheetHtml}
          ${rightPrimaryCardHtml}
        </aside>
      </div>
    `;
  }

  function renderQueue(r) {
    const isHost = Boolean(appState.session && appState.session.isHost);
    const pmap = new Map(r.allPlayers.map((p) => [p.id, p]));
    const activeId = r.phase === "LIVE_AUCTION" && r.queueIds.length ? r.queueIds[0] : null;
    const q = appState.queueSearch.trim().toLowerCase();

    const filteredQueue = r.queueIds
      .map((id, idx) => ({ p: pmap.get(id), idx }))
      .filter(({ p }) => {
        if (!p) return false;
        if (appState.queueFilter !== "ALL" && p.role !== appState.queueFilter) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !(p.country && p.country.toLowerCase().includes(q)) &&
          !(p.role && p.role.toLowerCase().includes(q)) &&
          !(p.specialty && p.specialty.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      });

    const rows = filteredQueue
      .map(({ p, idx }) => {
        const onBlock = p.id === activeId;
        const isLockedNext = r.manualOverrideNextId === p.id;
        return `
          <div class="queue-row ${onBlock ? "on-block" : ""}">
            <div>
              <div style="font-weight:700;font-size:0.96rem;">
                <span class="mono muted-text" style="margin-right:8px;">#${idx + 1}</span>
                ${esc(p.name)}
                ${isStar(p) ? '<span style="color:var(--accent-primary);margin-left:6px;font-size:0.78rem;">Star</span>' : ""}
                ${onBlock ? '<span style="color:#4ade80;margin-left:8px;font-size:0.78rem;">ON BLOCK</span>' : ""}
                ${isLockedNext ? '<span style="color:var(--accent-primary);margin-left:8px;font-size:0.78rem;">NEXT UP</span>' : ""}
              </div>
              <div class="muted-text">${esc(p.role)} &middot; ${esc(p.country)} &middot; Rating ${p.rating} &middot; ${esc(p.specialty || "")}</div>
            </div>
            ${
              isHost && !onBlock
                ? `<div class="inline-row">
                     <button class="btn-ghost" data-q-move="${esc(p.id)}" data-dir="UP" ${idx <= (activeId ? 1 : 0) ? "disabled" : ""}>Up</button>
                     <button class="btn-ghost" data-q-move="${esc(p.id)}" data-dir="DOWN" ${idx >= r.queueIds.length - 1 ? "disabled" : ""}>Down</button>
                     <button class="btn-secondary" data-q-next="${esc(p.id)}" style="min-height:36px;padding:6px 12px;font-size:0.82rem;">Make Next</button>
                     <button class="btn-primary" data-q-now="${esc(p.id)}" style="min-height:36px;padding:6px 12px;font-size:0.82rem;">Bring Now</button>
                   </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    const filteredUnsold = r.unsoldIds
      .map((id) => pmap.get(id))
      .filter((p) => {
        if (!p) return false;
        if (appState.queueFilter !== "ALL" && p.role !== appState.queueFilter) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !(p.country && p.country.toLowerCase().includes(q)) &&
          !(p.role && p.role.toLowerCase().includes(q)) &&
          !(p.specialty && p.specialty.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      });

    const unsoldRows = filteredUnsold
      .map(
        (p) => `
        <div class="queue-row">
          <div>
            <div style="font-weight:700;">${esc(p.name)}</div>
            <div class="muted-text">${esc(p.role)} &middot; ${esc(p.country)} &middot; Rating ${p.rating}</div>
          </div>
          ${isHost ? `<button class="btn-secondary" data-requeue="${esc(p.id)}" style="min-height:36px;padding:6px 12px;font-size:0.82rem;">Bring Back Next</button>` : ""}
        </div>
      `
      )
      .join("");

    return `
      <div class="section-header-bar">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
          <div>
            <h2 style="font-family:var(--font-display);font-size:1.95rem;font-weight:800;">Player Pool (${filteredQueue.length}${q || appState.queueFilter !== "ALL" ? ` of ${r.queueIds.length}` : ""} Left)</h2>
            <p class="muted-text">${isHost ? "Search by name, role, country, or specialty. Tap Bring Now to put anyone on the 3D stage immediately." : "Search and browse all remaining players in this auction."}</p>
          </div>
          ${
            isHost
              ? `<button class="btn-ghost ${r.weightedRandomEnabled ? "active-gold" : ""}" id="btnToggleWeightedQueue">Stars Later: ${r.weightedRandomEnabled ? "ON" : "OFF"}</button>`
              : ""
          }
        </div>

        <div class="inline-row">
          <div class="segmented">
            ${["ALL", "Batsman", "Bowler", "All-Rounder"]
              .map((role) => `<button class="seg-btn ${appState.queueFilter === role ? "active" : ""}" data-q-filter="${role}">${role === "ALL" ? "All" : role}</button>`)
              .join("")}
          </div>
          <input id="queueSearchInput" class="text-input" style="max-width:320px;" type="search" placeholder="Search name, role, country, specialty..." value="${esc(appState.queueSearch)}" autocomplete="off" />
        </div>
      </div>

      <div class="queue-list">${rows || '<div class="muted-text">No players match your search.</div>'}</div>

      ${
        r.unsoldIds.length
          ? `<div class="section-header-bar" style="margin-top:20px;">
               <h3 style="font-family:var(--font-display);font-size:1.45rem;font-weight:800;margin-bottom:10px;">Unsold Players (${filteredUnsold.length}${q || appState.queueFilter !== "ALL" ? ` of ${r.unsoldIds.length}` : ""})</h3>
               <div class="queue-list">${unsoldRows || '<div class="muted-text">No unsold players match your search.</div>'}</div>
             </div>`
          : ""
      }
    `;
  }

  function renderListsPage(r) {
    const q = (appState.listsSearch || "").trim().toLowerCase();
    const sorted = [...r.bidders]
      .sort((a, b) => b.purse - a.purse)
      .filter((b) => {
        if (!q) return true;
        if (b.name.toLowerCase().includes(q)) return true;
        return (b.players || []).some(
          (item) =>
            item.player.name.toLowerCase().includes(q) ||
            (item.player.role && item.player.role.toLowerCase().includes(q))
        );
      });

    return `
      <div class="section-header-bar">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <h2 style="font-family:var(--font-display);font-size:1.95rem;font-weight:800;">All Bidders &amp; Player Lists</h2>
            <p class="muted-text">Every bidder's live purse (from ${formatINR(r.rules.startingPurse)}) and current players (updated with trades).</p>
          </div>
          <input id="listsSearchInput" class="text-input" style="max-width:300px;" type="search" placeholder="Search bidder or bought player..." value="${esc(appState.listsSearch)}" autocomplete="off" />
        </div>
      </div>
      <div class="lists-grid">
        ${
          sorted.length
            ? sorted
                .map((b) => {
                  const spent = Math.max(0, Math.round((r.rules.startingPurse - b.purse) * 100) / 100);
                  const pct = Math.max(0, Math.min(100, (b.purse / r.rules.startingPurse) * 100));
                  const bidderMatched = !q || b.name.toLowerCase().includes(q);
                  const shownPlayers = bidderMatched
                    ? b.players
                    : b.players.filter(
                        (item) =>
                          item.player.name.toLowerCase().includes(q) ||
                          (item.player.role && item.player.role.toLowerCase().includes(q))
                      );
                  return `
                    <div class="list-card" style="border-top:3px solid ${esc(b.color)};">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                          <span class="bidder-dot" style="background:${esc(b.color)};"></span>
                          <div>
                            <div style="font-weight:800;font-size:1.05rem;">${esc(b.name)}</div>
                            <div class="muted-text">${b.players.length} Player${b.players.length === 1 ? "" : "s"} &middot; Net Spent ${formatINR(spent)}</div>
                          </div>
                        </div>
                        <div class="mono" style="font-size:1.1rem;font-weight:800;color:var(--accent-primary);">${formatINR(b.purse)}</div>
                      </div>
                      <div class="purse-bar-track">
                        <div class="purse-bar-fill" style="width:${pct.toFixed(1)}%;background:${esc(b.color)};"></div>
                      </div>
                      ${
                        shownPlayers.length
                          ? shownPlayers
                              .map(
                                (item) => `
                                <div class="bought-item">
                                  <span><strong>${esc(item.player.name)}</strong> <span class="muted-text">&middot; ${esc(item.player.role)}</span></span>
                                  <span class="mono" style="font-weight:700;color:var(--accent-primary);">${formatINR(item.price)}</span>
                                </div>
                              `
                              )
                              .join("")
                          : `<div class="muted-text">No players bought yet.</div>`
                      }
                    </div>
                  `;
                })
                .join("")
            : `<div class="muted-text" style="padding:14px;">No bidders or players match "${esc(appState.listsSearch)}".</div>`
        }
      </div>
    `;
  }

  // ==================== IN-PLACE PATCH WHILE TYPING ====================
  function patchLivePriceInPlace(r) {
    if (!r || r.phase !== "LIVE_AUCTION") return;
    const lbl = document.getElementById("livePriceLabel");
    const amt = document.getElementById("livePriceAmount");
    const lLbl = document.getElementById("liveLeaderLabel");
    const lName = document.getElementById("liveLeaderName");
    if (lbl) lbl.textContent = r.highestBidderId ? (Number(r.currentBid) >= 10 ? "BID WAR \u00B7 HIGHEST" : "HIGHEST BID") : "STARTING BID";
    if (amt) amt.textContent = formatINR(r.currentBid);
    if (lLbl) lLbl.textContent = r.highestBidderName ? "Highest Bidder" : "Awaiting Bid";
    if (lName) lName.textContent = r.highestBidderName || "No Bids Yet";
    const lSwatch = document.getElementById("liveLeaderSwatch");
    if (lSwatch) lSwatch.style.background = r.highestBidderName ? (r.highestBidderColor || "#B6C4FF") : "var(--border-strong)";
    const lBadge = document.getElementById("btnFocusLeaderBadge");
    if (lBadge) lBadge.classList.toggle("active-lead", Boolean(r.highestBidderName));
    const hSub = document.getElementById("hammerSubText");
    if (hSub) {
      hSub.textContent = r.highestBidderName
        ? `Ready to sell to ${r.highestBidderName} for ${formatINR(r.currentBid)}`
        : "Wait for an opening bid, call Mark Unsold, or stop for trading";
    }
    const canSell = Boolean(r.highestBidderId) && Boolean(r.hostPresent) && !r.hostDisconnectLock;
    const sellBtn = document.getElementById("btnSellPlayer");
    if (sellBtn) {
      sellBtn.disabled = !canSell;
      sellBtn.textContent = r.highestBidderName ? `Sell to ${r.highestBidderName}` : "Sell Player";
    }
    const onceBtn = document.getElementById("btnGavelOnce");
    if (onceBtn) onceBtn.disabled = !canSell;
    const twiceBtn = document.getElementById("btnGavelTwice");
    if (twiceBtn) twiceBtn.disabled = !canSell;
  }

  // ==================== RENDER & BINDINGS ====================
  function render(force) {
    const main = document.getElementById("mainContent");
    const r = appState.room;
    const inLive = Boolean(r && r.phase !== "LOBBY");
    const isLiveSideLayout = Boolean(
      r &&
        appState.subView === "LIVE" &&
        (r.phase === "LIVE_AUCTION" || r.phase === "SOLD_SHOWCASE" || r.phase === "UNSOLD_SHOWCASE") &&
        (r.activePlayer || (r.showcase && r.showcase.player))
    );

    document.body.classList.toggle("live-landscape-mode", isLiveSideLayout);
    document.getElementById("topbarNav").classList.toggle("hidden", !inLive);
    document.getElementById("openListsDrawerBtn").classList.toggle("hidden", !inLive);
    document.getElementById("leaveRoomBtn").classList.toggle("hidden", !r);

    const brandMenuLbl = document.getElementById("brandMenuLabel");
    if (brandMenuLbl) {
      brandMenuLbl.textContent = r ? (appState.demoMode ? "Demo" : r.roomCode) : "Menu";
    }

    const navLive = document.getElementById("navLiveBtn");
    if (navLive) {
      navLive.textContent = r && r.phase === "TRADING" ? "Trading" : r && r.phase === "SUMMARY" ? "Summary" : "Auction";
    }

    document.querySelectorAll(".nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === appState.subView);
    });

    Arena3D.syncRoom(r);

    const sig = computeMainSig(r);
    if (force || sig !== appState.lastMainSig) {
      appState.lastMainSig = sig;
      if (!r) {
        main.innerHTML = renderHome(appState.overview);
      } else if (r.phase === "LOBBY") {
        main.innerHTML = renderLobby(r);
      } else if (appState.subView === "QUEUE") {
        main.innerHTML = renderQueue(r);
      } else if (appState.subView === "LISTS") {
        main.innerHTML = renderListsPage(r);
      } else {
        main.innerHTML = renderLiveRoom(r);
      }
      bindViewEvents();
    }

    renderShowcase(r, force);
    renderListsDrawer(r, force);
  }

  function bindViewEvents() {
    const r = appState.room;

    const btnCreate = document.getElementById("btnCreateRoom");
    if (btnCreate) {
      btnCreate.onclick = async () => {
        const res = await sendAction("CREATE_ROOM", {}, "", { skipApply: true });
        if (res && res.ok && res.roomCode) {
          setSession({ roomCode: res.roomCode, bidderId: "", bidderName: "", isHost: true, subView: "LIVE" });
          appState.subView = "LIVE";
          resetTradeSelection();
          if (res.room) applyRoomState(res.room, true);
          else render(true);
        }
      };
    }
    const btnOpenJoin = document.getElementById("btnOpenJoin");
    if (btnOpenJoin) btnOpenJoin.onclick = openJoinModal;

    const btnStartDemo = document.getElementById("btnStartDemo");
    if (btnStartDemo) btnStartDemo.onclick = () => DemoEngine.start();

    const btnDemoBid = document.getElementById("btnDemoBid");
    if (btnDemoBid) btnDemoBid.onclick = () => DemoEngine.simulateRandomBid();
    const btnDemoGavel = document.getElementById("btnDemoGavel");
    if (btnDemoGavel) btnDemoGavel.onclick = () => sendAction("SELL_PLAYER");
    const btnDemoAuto = document.getElementById("btnDemoAuto");
    if (btnDemoAuto) btnDemoAuto.onclick = () => DemoEngine.toggleAutoPlay();
    const btnDemoTrade = document.getElementById("btnDemoTrade");
    if (btnDemoTrade) btnDemoTrade.onclick = () => sendAction("STOP_AUCTION");
    const btnDemoBackLive = document.getElementById("btnDemoBackLive");
    if (btnDemoBackLive) btnDemoBackLive.onclick = () => sendAction("RESUME_AUCTION_PHASE");
    const btnExitDemo = document.getElementById("btnExitDemo");
    if (btnExitDemo) btnExitDemo.onclick = () => DemoEngine.stop();

    document.querySelectorAll("[data-resume-room]").forEach((btn) => {
      btn.onclick = async () => {
        const code = btn.dataset.resumeRoom;
        setSession({ roomCode: code, bidderId: "", bidderName: "", isHost: true, subView: "LIVE" });
        appState.subView = "LIVE";
        resetTradeSelection();
        await sendAction("HOST_REJOIN", {}, code);
        pollState();
      };
    });

    if (!r) return;

    // Lobby
    const btnCopy = document.getElementById("btnCopyRoomCode");
    if (btnCopy) {
      btnCopy.onclick = () => {
        if (navigator.clipboard) navigator.clipboard.writeText(r.roomCode).catch(() => {});
        showToast("Room Code copied: " + r.roomCode);
      };
    }

    const addInput = document.getElementById("lobbyAddBidderInput");
    if (addInput) {
      addInput.oninput = () => { appState.lobbyNewBidderName = addInput.value; };
      addInput.onkeydown = (e) => {
        if (e.key === "Enter") {
          const btn = document.getElementById("btnAddLobbyBidder");
          if (btn) btn.click();
        }
      };
    }

    const btnAddBidder = document.getElementById("btnAddLobbyBidder");
    if (btnAddBidder) {
      btnAddBidder.onclick = async () => {
        const name = (appState.lobbyNewBidderName || "").trim();
        if (!name) { showToast("Enter a bidder's name first."); return; }
        const res = await sendAction("ADD_BIDDER", { name });
        if (res && res.ok) {
          appState.lobbyNewBidderName = "";
          render(true);
        }
      };
    }

    document.querySelectorAll("[data-remove-bidder]").forEach((btn) => {
      btn.onclick = () => sendAction("REMOVE_BIDDER", { bidderId: btn.dataset.removeBidder });
    });

    const btnStart = document.getElementById("btnStartLive");
    if (btnStart) btnStart.onclick = () => sendAction("START_AUCTION");

    const btnWeighted = document.getElementById("btnToggleWeighted") || document.getElementById("btnToggleWeightedQueue");
    if (btnWeighted) btnWeighted.onclick = () => sendAction("SET_WEIGHTED_RANDOM", { enabled: !r.weightedRandomEnabled });

    const btnTogglePool = document.getElementById("btnTogglePoolSettings");
    if (btnTogglePool) {
      btnTogglePool.onclick = () => {
        appState.showLobbyPoolSettings = !appState.showLobbyPoolSettings;
        render(true);
      };
    }

    const btnChooseFile = document.getElementById("btnChoosePoolFile");
    const fileInput = document.getElementById("poolFileInput");
    if (btnChooseFile && fileInput) {
      btnChooseFile.onclick = () => fileInput.click();
      fileInput.onchange = () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        const fmt = f.name.toLowerCase().endsWith(".json") ? "json" : "csv";
        const reader = new FileReader();
        reader.onload = async () => {
          const res = await sendAction("UPLOAD_PLAYER_POOL", { content: String(reader.result || ""), format: fmt, filename: f.name });
          if (res && res.ok) showToast(`Loaded ${res.room.totalPoolCount} players!`);
        };
        reader.readAsText(f);
      };
    }

    const btnCsv = document.getElementById("btnSampleCsv");
    if (btnCsv) btnCsv.onclick = () => downloadFile("sample_players.csv", SAMPLE_CSV);
    const btnJson = document.getElementById("btnSampleJson");
    if (btnJson) btnJson.onclick = () => downloadFile("sample_players.json", SAMPLE_JSON);
    const btnResetPool = document.getElementById("btnResetPool");
    if (btnResetPool) btnResetPool.onclick = () => sendAction("RESET_DEFAULT_POOL");

    document.querySelectorAll("[data-paste-mode]").forEach((btn) => {
      btn.onclick = () => { appState.pasteMode = btn.dataset.pasteMode; render(true); };
    });

    const btnLoadPaste = document.getElementById("btnLoadPastedPool");
    if (btnLoadPaste) {
      btnLoadPaste.onclick = async () => {
        const box = document.getElementById("poolPasteBox");
        const content = box ? box.value : "";
        const res = await sendAction("UPLOAD_PLAYER_POOL", { content, format: appState.pasteMode, filename: "Pasted List" });
        if (res && res.ok) showToast(`Loaded ${res.room.totalPoolCount} players!`);
      };
    }

    // Live Auction Controls
    const btnResumeLock = document.getElementById("btnHostResumeLock");
    if (btnResumeLock) btnResumeLock.onclick = () => sendAction("RESUME_AUCTION");

    const btnGavelOnce = document.getElementById("btnGavelOnce");
    if (btnGavelOnce) btnGavelOnce.onclick = () => sendAction("CALL_GAVEL_WARNING", { stage: 1 });

    const btnGavelTwice = document.getElementById("btnGavelTwice");
    if (btnGavelTwice) btnGavelTwice.onclick = () => sendAction("CALL_GAVEL_WARNING", { stage: 2 });

    const btnSell = document.getElementById("btnSellPlayer");
    if (btnSell) btnSell.onclick = () => sendAction("SELL_PLAYER");

    const btnUnsold = document.getElementById("btnMarkUnsold");
    if (btnUnsold) btnUnsold.onclick = () => sendAction("MARK_UNSOLD");

    const btnStopAuction = document.getElementById("btnStopAuction");
    if (btnStopAuction) {
      btnStopAuction.onclick = async () => {
        const res = await sendAction("STOP_AUCTION", {});
        if (res && res.message) showToast(res.message);
      };
    }

    const btnToggleHostBid = document.getElementById("btnToggleHostBidPanel");
    if (btnToggleHostBid) {
      btnToggleHostBid.onclick = () => {
        appState.showHostBidPanel = !appState.showHostBidPanel;
        render(true);
      };
    }

    const btnToggleControls = document.getElementById("btnToggleControlsDrawer");
    if (btnToggleControls) {
      btnToggleControls.onclick = () => {
        appState.showControlsDrawer = !appState.showControlsDrawer;
        render(true);
      };
    }

    const btnToggleCustomBid = document.getElementById("btnToggleCustomBidBar");
    if (btnToggleCustomBid) {
      btnToggleCustomBid.onclick = () => {
        appState.showCustomBidBar = !appState.showCustomBidBar;
        render(true);
      };
    }

    const btnCloseCustomBid = document.getElementById("btnCloseCustomBidBar");
    if (btnCloseCustomBid) {
      btnCloseCustomBid.onclick = () => {
        appState.showCustomBidBar = false;
        render(true);
      };
    }

    document.querySelectorAll("[data-left-tab]").forEach((btn) => {
      btn.onclick = () => {
        const nextTab = btn.dataset.leftTab;
        appState.leftPanelTab = appState.leftPanelTab === nextTab ? "" : nextTab;
        render(true);
      };
    });

    const btnCloseLeft = document.getElementById("btnCloseLeftSheet");
    if (btnCloseLeft) {
      btnCloseLeft.onclick = () => {
        appState.leftPanelTab = "";
        render(true);
      };
    }

    document.querySelectorAll("[data-right-tab]").forEach((btn) => {
      btn.onclick = () => {
        const nextTab = btn.dataset.rightTab;
        appState.rightToolTab = appState.rightToolTab === nextTab ? "" : nextTab;
        render(true);
      };
    });

    const btnCloseRight = document.getElementById("btnCloseRightSheet");
    if (btnCloseRight) {
      btnCloseRight.onclick = () => {
        appState.rightToolTab = "";
        render(true);
      };
    }

    const btnToggleDemoTools = document.getElementById("btnToggleDemoTools");
    if (btnToggleDemoTools) {
      btnToggleDemoTools.onclick = () => {
        appState.demoToolsOpen = !appState.demoToolsOpen;
        render(true);
      };
    }

    const btnFocusLeader = document.getElementById("btnFocusLeaderBadge");
    if (btnFocusLeader) {
      btnFocusLeader.onclick = () => {
        Arena3D.setCameraPreset("LEADER");
        if (r.highestBidderName) showToast(`Camera focused on ${r.highestBidderName}`);
      };
    }

    const hostBidSel = document.getElementById("hostBidSelect");
    if (hostBidSel) {
      hostBidSel.onchange = () => {
        appState.customBidBidderId = hostBidSel.value;
        render(true);
      };
    }

    const activeBidderId =
      appState.session && appState.session.isHost
        ? appState.customBidBidderId
        : (appState.session && appState.session.bidderId) || "";

    const btnMyBid = document.getElementById("btnMyStandardBid") || document.getElementById("btnHostStandardBid");
    if (btnMyBid) btnMyBid.onclick = () => sendAction("PLACE_BID", { bidderId: activeBidderId });

    const activeBp = Number(r.activeBasePrice || (r.rules && r.rules.basePrice) || 0.5);
    const baseJump = r.highestBidderId ? r.currentBid : activeBp;
    const btnJ1 = document.getElementById("btnJump1Cr");
    if (btnJ1) {
      btnJ1.onclick = () => sendAction("PLACE_BID", { bidderId: activeBidderId, amount: Math.round((baseJump + 1.0) * 100) / 100 });
    }
    const btnJ2 = document.getElementById("btnJump2Cr");
    if (btnJ2) {
      btnJ2.onclick = () => sendAction("PLACE_BID", { bidderId: activeBidderId, amount: Math.round((baseJump + 2.0) * 100) / 100 });
    }

    const customInput = document.getElementById("customBidValInput");
    if (customInput) customInput.oninput = () => { appState.customBidValue = customInput.value; };
    document.querySelectorAll("[data-unit]").forEach((btn) => {
      btn.onclick = () => { appState.customBidUnit = btn.dataset.unit; render(true); };
    });

    const btnCustom = document.getElementById("btnPlaceCustomBid");
    if (btnCustom) {
      btnCustom.onclick = async () => {
        const val = parseFloat(appState.customBidValue);
        if (!Number.isFinite(val) || val <= 0) {
          showToast("Enter a valid number (in 25L steps).");
          return;
        }
        const cr = appState.customBidUnit === "L" ? val / 100 : val;
        const res = await sendAction("PLACE_BID", { bidderId: activeBidderId, amount: Math.round(cr * 100) / 100 });
        if (res && res.ok) {
          appState.customBidValue = "";
          render(true);
        }
      };
    }

    // Custom Starting Bid (Base Price) Controls
    document.querySelectorAll("[data-base-preset]").forEach((btn) => {
      btn.onclick = async () => {
        const amt = parseFloat(btn.dataset.basePreset);
        if (!Number.isFinite(amt)) return;
        const res = await sendAction("SET_BASE_PRICE", { amount: amt });
        if (res && res.ok) {
          appState.customBasePriceInput = "";
          if (res.message) showToast(res.message);
        }
      };
    });

    const bpInput = document.getElementById("customBasePriceInput");
    if (bpInput) bpInput.oninput = () => { appState.customBasePriceInput = bpInput.value; };
    document.querySelectorAll("[data-bp-unit]").forEach((btn) => {
      btn.onclick = () => { appState.customBasePriceUnit = btn.dataset.bpUnit; render(true); };
    });

    const btnApplyBp = document.getElementById("btnApplyBasePrice");
    if (btnApplyBp) {
      const applyCustomBp = async () => {
        const raw = parseFloat(appState.customBasePriceInput);
        if (!Number.isFinite(raw) || raw <= 0) {
          showToast("Enter a starting bid (in ₹25 L steps, e.g. 1.50 Cr or 75 L).");
          return;
        }
        const cr = appState.customBasePriceUnit === "L" ? raw / 100 : raw;
        const res = await sendAction("SET_BASE_PRICE", { amount: Math.round(cr * 100) / 100 });
        if (res && res.ok) {
          appState.customBasePriceInput = "";
          if (res.message) showToast(res.message);
          render(true);
        }
      };
      btnApplyBp.onclick = applyCustomBp;
      if (bpInput) {
        bpInput.onkeydown = (e) => { if (e.key === "Enter") applyCustomBp(); };
      }
    }

    // Host Live Player Search Picker + Optional Per-Player Starting Bid
    const pushBpInput = document.getElementById("hostPushBasePrice");
    if (pushBpInput) pushBpInput.oninput = () => { appState.hostPushBasePrice = pushBpInput.value; };

    const parseOptionalPushBasePrice = () => {
      const rawStr = (appState.hostPushBasePrice || "").trim();
      if (!rawStr) return { ok: true, value: null };
      const val = parseFloat(rawStr);
      if (!Number.isFinite(val) || val < 0.25 || val > 50 || Math.abs(Math.round(val * 4) - val * 4) > 0.01) {
        showToast("Custom starting bid must be 0.25 Cr to 50 Cr in 0.25 Cr (₹25 L) steps.");
        return { ok: false, value: null };
      }
      return { ok: true, value: Math.round(val * 100) / 100 };
    };

    const bindHostPickerRowButtons = () => {
      document.querySelectorAll("[data-pick-next]").forEach((btn) => {
        btn.onclick = async () => {
          const parsed = parseOptionalPushBasePrice();
          if (!parsed.ok) return;
          const payload = { playerId: btn.dataset.pickNext, mode: "NEXT" };
          if (parsed.value !== null) payload.customBasePrice = parsed.value;
          const res = await sendAction("HOST_PUSH_PLAYER", payload);
          if (res && res.ok) {
            appState.hostPushBasePrice = "";
            if (res.message) showToast(res.message);
          }
        };
      });
      document.querySelectorAll("[data-pick-live]").forEach((btn) => {
        btn.onclick = async () => {
          const parsed = parseOptionalPushBasePrice();
          if (!parsed.ok) return;
          const payload = { playerId: btn.dataset.pickLive, mode: "LIVE" };
          if (parsed.value !== null) payload.customBasePrice = parsed.value;
          const res = await sendAction("HOST_PUSH_PLAYER", payload);
          if (res && res.ok) {
            appState.hostRefSearch = "";
            appState.hostPushBasePrice = "";
            if (res.message) showToast(res.message);
          }
        };
      });
    };
    bindHostPickerRowButtons();

    const refSearch = document.getElementById("hostRefSearch");
    const pickerResultsEl = document.getElementById("hostPickerResults");
    if (refSearch && pickerResultsEl) {
      refSearch.oninput = () => {
        appState.hostRefSearch = refSearch.value;
        pickerResultsEl.innerHTML = renderHostPickerResultsHtml(appState.room || r);
        bindHostPickerRowButtons();
      };
    }

    document.querySelectorAll("[data-host-role]").forEach((btn) => {
      btn.onclick = () => {
        appState.hostRefRole = btn.dataset.hostRole;
        render(true);
      };
    });

    const customNameInput = document.getElementById("hostCustomName");
    const customRoleSel = document.getElementById("hostCustomRole");
    if (customNameInput) customNameInput.oninput = () => { appState.hostCustomName = customNameInput.value; };
    if (customRoleSel) customRoleSel.onchange = () => { appState.hostCustomRole = customRoleSel.value; };

    const submitCustomPlayer = async (mode) => {
      const name = (appState.hostCustomName || "").trim();
      if (!name) { showToast("Type a custom player name first."); return; }
      const parsed = parseOptionalPushBasePrice();
      if (!parsed.ok) return;
      const payload = { name, role: appState.hostCustomRole, mode };
      if (parsed.value !== null) payload.customBasePrice = parsed.value;
      const res = await sendAction("HOST_ADD_CUSTOM_PLAYER", payload);
      if (res && res.ok) {
        appState.hostCustomName = "";
        appState.hostPushBasePrice = "";
        if (res.message) showToast(res.message);
        render(true);
      }
    };
    const btnCustomLive = document.getElementById("btnHostAddCustomLive");
    if (btnCustomLive) btnCustomLive.onclick = () => submitCustomPlayer("LIVE");
    const btnCustomNext = document.getElementById("btnHostAddCustomNext");
    if (btnCustomNext) btnCustomNext.onclick = () => submitCustomPlayer("NEXT");

    // Trading Controls
    const btnResumeTrading = document.getElementById("btnResumeFromTrading") || document.getElementById("btnResumeFromSummary");
    if (btnResumeTrading) {
      btnResumeTrading.onclick = async () => {
        const res = await sendAction("RESUME_AUCTION_PHASE", {});
        if (res && res.message) showToast(res.message);
      };
    }

    const btnFinishAuction = document.getElementById("btnFinishAuction");
    if (btnFinishAuction) {
      btnFinishAuction.onclick = async () => {
        const res = await sendAction("FINISH_AUCTION", {});
        if (res && res.message) showToast(res.message);
      };
    }

    const btnReopenTrading = document.getElementById("btnReopenTrading");
    if (btnReopenTrading) {
      btnReopenTrading.onclick = async () => {
        const res = await sendAction("STOP_AUCTION", {});
        if (res && res.message) showToast(res.message);
      };
    }

    const tradeFromSel = document.getElementById("tradeFromSelect");
    if (tradeFromSel) {
      tradeFromSel.onchange = () => {
        appState.tradeFromId = tradeFromSel.value;
        appState.tradeGiveIds = [];
        if (appState.tradeToId === appState.tradeFromId) {
          const other = r.bidders.find((b) => b.id !== appState.tradeFromId);
          appState.tradeToId = other ? other.id : "";
          appState.tradeWantIds = [];
        }
        render(true);
      };
    }

    const tradeToSel = document.getElementById("tradeToSelect");
    if (tradeToSel) {
      tradeToSel.onchange = () => {
        appState.tradeToId = tradeToSel.value;
        appState.tradeWantIds = [];
        render(true);
      };
    }

    document.querySelectorAll("[data-trade-give]").forEach((btn) => {
      btn.onclick = () => {
        const pid = btn.dataset.tradeGive;
        if (appState.tradeGiveIds.includes(pid)) {
          appState.tradeGiveIds = appState.tradeGiveIds.filter((id) => id !== pid);
        } else {
          appState.tradeGiveIds = [...appState.tradeGiveIds, pid];
        }
        render(true);
      };
    });

    document.querySelectorAll("[data-trade-want]").forEach((btn) => {
      btn.onclick = () => {
        const pid = btn.dataset.tradeWant;
        if (appState.tradeWantIds.includes(pid)) {
          appState.tradeWantIds = appState.tradeWantIds.filter((id) => id !== pid);
        } else {
          appState.tradeWantIds = [...appState.tradeWantIds, pid];
        }
        render(true);
      };
    });

    document.querySelectorAll("[data-trade-cash-mode]").forEach((btn) => {
      btn.onclick = () => {
        appState.tradeCashMode = btn.dataset.tradeCashMode;
        if (appState.tradeCashMode === "NONE") appState.tradeCashValue = "";
        render(true);
      };
    });

    document.querySelectorAll("[data-trade-unit]").forEach((btn) => {
      btn.onclick = () => {
        appState.tradeCashUnit = btn.dataset.tradeUnit;
        render(true);
      };
    });

    const tradeCashInput = document.getElementById("tradeCashValInput");
    if (tradeCashInput) tradeCashInput.oninput = () => { appState.tradeCashValue = tradeCashInput.value; };

    const submitTradeAction = async (actionName) => {
      const cashRes = computeTradeCashDelta();
      if (!cashRes.ok) { showToast(cashRes.error); return; }
      if (!appState.tradeGiveIds.length && !appState.tradeWantIds.length && cashRes.value === 0) {
        showToast("Select at least one player or a cash amount to trade.");
        return;
      }
      const res = await sendAction(actionName, {
        fromBidderId: appState.tradeFromId,
        toBidderId: appState.tradeToId,
        givePlayerIds: appState.tradeGiveIds,
        wantPlayerIds: appState.tradeWantIds,
        cashDelta: cashRes.value,
      });
      if (res && res.ok) {
        resetTradeSelection();
        if (res.message) showToast(res.message);
        render(true);
      }
    };

    const btnPropose = document.getElementById("btnProposeTrade");
    if (btnPropose) btnPropose.onclick = () => submitTradeAction("PROPOSE_TRADE");
    const btnExecTrade = document.getElementById("btnExecuteDirectTrade");
    if (btnExecTrade) btnExecTrade.onclick = () => submitTradeAction("EXECUTE_DIRECT_TRADE");
    const btnClearTrade = document.getElementById("btnClearTrade");
    if (btnClearTrade) btnClearTrade.onclick = () => { resetTradeSelection(); render(true); };

    document.querySelectorAll("[data-accept-trade]").forEach((btn) => {
      btn.onclick = async () => {
        const res = await sendAction("ACCEPT_TRADE", {
          tradeId: btn.dataset.acceptTrade,
          actorBidderId: (appState.session && appState.session.bidderId) || "",
          isHost: Boolean(appState.session && appState.session.isHost),
        });
        if (res && res.message) showToast(res.message);
      };
    });

    document.querySelectorAll("[data-decline-trade]").forEach((btn) => {
      btn.onclick = async () => {
        const res = await sendAction("DECLINE_TRADE", { tradeId: btn.dataset.declineTrade });
        if (res && res.message) showToast(res.message);
      };
    });

    document.querySelectorAll("[data-cancel-trade]").forEach((btn) => {
      btn.onclick = async () => {
        const res = await sendAction("CANCEL_TRADE", { tradeId: btn.dataset.cancelTrade });
        if (res && res.message) showToast(res.message);
      };
    });

    // Sidebar
    document.querySelectorAll("[data-expand-bidder]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.expandBidder;
        appState.expandedBidderId = appState.expandedBidderId === id ? "" : id;
        render(true);
      };
    });

    const btnDrawerSide = document.getElementById("btnOpenDrawerSidebar");
    if (btnDrawerSide) btnDrawerSide.onclick = () => { appState.listsDrawerOpen = true; renderListsDrawer(r, true); };

    document.querySelectorAll("[data-side-tab]").forEach((btn) => {
      btn.onclick = () => { appState.sidebarTab = btn.dataset.sideTab; render(true); };
    });

    const goListsDone = document.getElementById("goListsDoneBtn");
    if (goListsDone) goListsDone.onclick = () => setSubView("LISTS");
    const goQueueDone = document.getElementById("goQueueDoneBtn");
    if (goQueueDone) goQueueDone.onclick = () => setSubView("QUEUE");

    // Queue Page
    document.querySelectorAll("[data-q-filter]").forEach((btn) => {
      btn.onclick = () => { appState.queueFilter = btn.dataset.qFilter; render(true); };
    });
    const qSearch = document.getElementById("queueSearchInput");
    if (qSearch) {
      qSearch.oninput = () => {
        const pos = qSearch.selectionStart;
        appState.queueSearch = qSearch.value;
        render(true);
        const fresh = document.getElementById("queueSearchInput");
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      };
    }
    const lSearch = document.getElementById("listsSearchInput");
    if (lSearch) {
      lSearch.oninput = () => {
        const pos = lSearch.selectionStart;
        appState.listsSearch = lSearch.value;
        render(true);
        const fresh = document.getElementById("listsSearchInput");
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      };
    }
    document.querySelectorAll("[data-q-move]").forEach((btn) => {
      btn.onclick = () => sendAction("QUEUE_MOVE", { playerId: btn.dataset.qMove, direction: btn.dataset.dir });
    });
    document.querySelectorAll("[data-q-next]").forEach((btn) => {
      btn.onclick = async () => {
        await sendAction("QUEUE_MAKE_NEXT", { playerId: btn.dataset.qNext });
        showToast("Set as Next Up!");
      };
    });
    document.querySelectorAll("[data-q-now]").forEach((btn) => {
      btn.onclick = async () => {
        const res = await sendAction("HOST_PUSH_PLAYER", { playerId: btn.dataset.qNow, mode: "LIVE" });
        if (res && res.message) showToast(res.message);
        setSubView("LIVE");
      };
    });
    document.querySelectorAll("[data-requeue]").forEach((btn) => {
      btn.onclick = () => sendAction("REQUEUE_UNSOLD", { playerId: btn.dataset.requeue });
    });
  }

  // ==================== JOIN ROOM MODAL ====================
  function openJoinModal() {
    document.getElementById("joinModal").classList.remove("hidden");
    document.getElementById("joinCodeInput").value = "";
    document.getElementById("joinNameInput").value = "";
    document.getElementById("joinErrorBox").classList.add("hidden");
    document.getElementById("joinCodeInput").focus();
  }

  function closeJoinModal() {
    document.getElementById("joinModal").classList.add("hidden");
  }

  async function submitJoinRoom() {
    const code = document.getElementById("joinCodeInput").value.trim().toUpperCase();
    const name = document.getElementById("joinNameInput").value.trim();
    const errBox = document.getElementById("joinErrorBox");
    errBox.classList.add("hidden");

    if (code.length !== 4) {
      errBox.textContent = "Enter the 4-character Room Code.";
      errBox.classList.remove("hidden");
      return;
    }
    if (!name) {
      errBox.textContent = "Enter your name to join.";
      errBox.classList.remove("hidden");
      return;
    }

    const res = await sendAction("JOIN_ROOM", { name }, code, { skipApply: true, silentError: true });
    if (!res || !res.ok) {
      errBox.textContent = (res && res.error) || "Could not join room. Check the Room Code.";
      errBox.classList.remove("hidden");
      return;
    }

    setSession({
      roomCode: res.roomCode,
      bidderId: res.bidderId,
      bidderName: res.bidderName,
      isHost: false,
      subView: "LIVE",
    });
    appState.subView = "LIVE";
    resetTradeSelection();
    closeJoinModal();
    showToast(`Joined Room ${res.roomCode} as ${res.bidderName}!`);
    if (res.room) applyRoomState(res.room, true);
    else render(true);
  }

  // ==================== POLLING & HOST PRESENCE ====================
  function applyRoomState(next, forceRender) {
    const prev = appState.room;
    const prevPlayerId = prev && prev.activePlayer ? prev.activePlayer.id : "";
    const nextPlayerId = next && next.activePlayer ? next.activePlayer.id : "";
    const majorChange = !prev || prev.roomCode !== next.roomCode || prev.phase !== next.phase || prevPlayerId !== nextPlayerId;

    if (prev && prev.roomCode === next.roomCode && next.lastEventId !== appState.lastEventId) {
      appState.lastEventId = next.lastEventId;
      if (next.lastEventType === "BID") {
        playBidChime(next.currentBid);
        if (next.highestBidderId) Arena3D.swoopToBidder(next.highestBidderId);
      } else if (next.lastEventType === "GAVEL_ONCE") {
        playGavelWarning(1);
        Arena3D.swoopToPodium();
        Arena3D.triggerGavelWarning(1);
      } else if (next.lastEventType === "GAVEL_TWICE") {
        playGavelWarning(2);
        Arena3D.swoopToPodium();
        Arena3D.triggerGavelWarning(2);
      } else if (next.lastEventType === "TRADE_OFFER") {
        playBidChime(2);
      } else if (next.lastEventType === "SOLD") {
        playGavelSlam();
        Arena3D.swoopToPodium();
        Arena3D.triggerGavelSlam(next.showcase && next.showcase.bidderColor);
      } else if (next.lastEventType === "TRADE_DONE") {
        playGavelSlam();
        const latestTrade = next.tradeHistory && next.tradeHistory[0];
        Arena3D.triggerTradeBeam(latestTrade && latestTrade.fromBidderId, latestTrade && latestTrade.toBidderId);
      } else if (next.lastEventType === "TRADING_OPEN") {
        playGavelSlam();
        Arena3D.swoopToWide();
      } else if (next.lastEventType === "NEXT" || prevPlayerId !== nextPlayerId) {
        Arena3D.swoopToWide();
      }
    } else if (!prev || prev.roomCode !== next.roomCode) {
      appState.lastEventId = next.lastEventId;
    }

    appState.room = next;
    Arena3D.syncRoom(next);

    const active = document.activeElement;
    const isTyping =
      !forceRender &&
      !majorChange &&
      active &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT") &&
      document.getElementById("mainContent").contains(active);

    if (!isTyping) {
      render(Boolean(forceRender));
    } else {
      patchLivePriceInPlace(next);
      renderShowcase(next, false);
      renderListsDrawer(next, false);
    }
  }

  async function pollState() {
    if (appState.demoMode) return;
    if (appState.pollInFlight) return;
    appState.pollInFlight = true;
    try {
      const code = appState.session && appState.session.roomCode;
      const isHost = Boolean(appState.session && appState.session.isHost);
      const url = code
        ? `./api/state?room=${encodeURIComponent(code)}${isHost ? "&role=host" : ""}`
        : "./api/state";
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      if (data.overview) appState.overview = data.overview;

      if (code) {
        if (data.ok && data.room) {
          applyRoomState(data.room, false);
        } else if (res.status === 404) {
          appState.room = null;
          setSession(null);
          render(true);
          showToast(`Room ${code} was closed on the server.`);
        }
      } else {
        appState.room = null;
        render(false);
      }
    } catch (_) {
    } finally {
      appState.pollInFlight = false;
    }
  }

  function leaveRoom() {
    if (appState.demoMode) {
      DemoEngine.stop();
      return;
    }
    if (appState.session && appState.session.roomCode && appState.session.isHost) {
      fetch("./api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "HOST_LEAVE", roomCode: appState.session.roomCode, payload: {} }),
        keepalive: true,
      }).catch(() => {});
    }
    appState.listsDrawerOpen = false;
    appState.room = null;
    resetTradeSelection();
    setSession(null);
    appState.subView = "LIVE";
    Arena3D.syncRoom(null);
    Arena3D.swoopToWide();
    render(true);
    pollState();
  }

  // ==================== MATERIAL 3 FLOATING EDGE MENUS & MODAL WIRING ====================
  const appMenuSheet = document.getElementById("appMenuSheet");
  const cameraBarSheet = document.getElementById("cameraBar");
  const btnAppMenu = document.getElementById("btnAppMenu");
  const btnCamMenu = document.getElementById("btnCamMenu");

  function closeEdgePopovers() {
    if (appMenuSheet) appMenuSheet.classList.add("hidden");
    if (cameraBarSheet) cameraBarSheet.classList.add("hidden");
    if (btnAppMenu) {
      btnAppMenu.classList.remove("active");
      btnAppMenu.setAttribute("aria-expanded", "false");
    }
    if (btnCamMenu) {
      btnCamMenu.classList.remove("active");
      btnCamMenu.setAttribute("aria-expanded", "false");
    }
  }

  if (btnAppMenu && appMenuSheet) {
    btnAppMenu.onclick = (e) => {
      e.stopPropagation();
      const willOpen = appMenuSheet.classList.contains("hidden");
      closeEdgePopovers();
      if (willOpen) {
        appMenuSheet.classList.remove("hidden");
        btnAppMenu.classList.add("active");
        btnAppMenu.setAttribute("aria-expanded", "true");
      }
    };
  }

  const closeAppMenuBtn = document.getElementById("closeAppMenuBtn");
  if (closeAppMenuBtn) closeAppMenuBtn.onclick = closeEdgePopovers;

  if (btnCamMenu && cameraBarSheet) {
    btnCamMenu.onclick = (e) => {
      e.stopPropagation();
      const willOpen = cameraBarSheet.classList.contains("hidden");
      closeEdgePopovers();
      if (willOpen) {
        cameraBarSheet.classList.remove("hidden");
        btnCamMenu.classList.add("active");
        btnCamMenu.setAttribute("aria-expanded", "true");
      }
    };
  }

  document.addEventListener("pointerdown", (e) => {
    const cluster = document.getElementById("edgeClusterLeft");
    if (cluster && !cluster.contains(e.target)) {
      closeEdgePopovers();
    }
  });

  document.getElementById("brandHomeBtn").onclick = () => {
    if (appState.room) setSubView("LIVE");
    closeEdgePopovers();
  };
  document.getElementById("leaveRoomBtn").onclick = () => {
    closeEdgePopovers();
    leaveRoom();
  };
  document.getElementById("toggleHudBtn").onclick = toggleCinemaMode;
  document.getElementById("navLiveBtn").onclick = () => { setSubView("LIVE"); closeEdgePopovers(); };
  document.getElementById("navQueueBtn").onclick = () => { setSubView("QUEUE"); closeEdgePopovers(); };
  document.getElementById("navListsBtn").onclick = () => { setSubView("LISTS"); closeEdgePopovers(); };

  function applyTheme(themeName, silent) {
    const key = themeName === "light" || themeName === "amoled" ? themeName : "dark";
    appState.theme = key;
    document.documentElement.setAttribute("data-theme", key);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, key);
    } catch (_) {}
    document.querySelectorAll(".theme-chip[data-theme-pick]").forEach((btn) => {
      const isMatch = btn.dataset.themePick === key;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
    });
    Arena3D.setTheme();
    if (!silent) {
      const label = key === "amoled" ? "AMOLED Black" : key === "light" ? "Material Light" : "Material Dark";
      showToast(`Theme: ${label}`);
    }
  }

  document.querySelectorAll(".theme-chip[data-theme-pick]").forEach((btn) => {
    btn.onclick = () => applyTheme(btn.dataset.themePick, false);
  });

  document.querySelectorAll(".cam-btn[data-cam]").forEach((btn) => {
    btn.onclick = () => {
      Arena3D.setCameraPreset(btn.dataset.cam);
      closeEdgePopovers();
    };
  });

  const btnAutoDir = document.getElementById("btnAutoDirector");
  if (btnAutoDir) {
    btnAutoDir.onclick = () => {
      appState.autoDirector = !appState.autoDirector;
      btnAutoDir.textContent = appState.autoDirector ? "Auto" : "Auto: Off";
      btnAutoDir.classList.toggle("active", appState.autoDirector);
      showToast(appState.autoDirector ? "Auto Camera ON" : "Auto Camera OFF");
    };
  }

  // Interactive 3D Desk & 3D Gavel Click/Tap Handler
  Arena3D.setPickHandler((hit) => {
    const r = appState.room;
    if (hit.type === "GAVEL") {
      if (r && r.phase === "LIVE_AUCTION" && r.highestBidderId && appState.session && appState.session.isHost) {
        sendAction("SELL_PLAYER");
      } else {
        playGavelSlam();
        Arena3D.triggerGavelSlam("#B6C4FF");
        showToast(r && r.phase === "LIVE_AUCTION" ? "Waiting for opening bid before selling!" : "3D Auctioneer Gavel Slammed!");
      }
      return;
    }
    if (hit.type === "DESK" && hit.bidder) {
      const b = hit.bidder;
      if (!r) {
        Arena3D.triggerGavelSlam(b.color);
        showToast("Tap 'Try 3D Demo' below to bid live with 3D paddles!");
        return;
      }
      if (r.phase === "TRADING") {
        if (b.id !== appState.tradeFromId) {
          appState.tradeToId = b.id;
          appState.tradeWantIds = [];
          showToast(`3D Trade Beam locked onto ${b.name}!`);
          render(true);
        }
        return;
      }
      if (appState.demoMode && r.phase === "LIVE_AUCTION") {
        DemoEngine.simulateRandomBid(b.id);
        return;
      }
      // Real room: inspect bidder squad & pre-select in host manual pad
      appState.expandedBidderId = appState.expandedBidderId === b.id ? "" : b.id;
      appState.customBidBidderId = b.id;
      Arena3D.swoopToBidder(b.id);
      const cnt = b.players ? b.players.length : 0;
      showToast(`${b.name} \u00B7 ${formatINR(b.purse)} left \u00B7 ${cnt} Player${cnt === 1 ? "" : "s"}`);
      render(true);
    }
  });

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "h" || e.key === "H") toggleCinemaMode();
  });

  document.getElementById("openListsDrawerBtn").onclick = () => {
    closeEdgePopovers();
    appState.listsDrawerOpen = true;
    renderListsDrawer(appState.room, true);
  };
  document.getElementById("closeListsDrawerBtn").onclick = () => {
    appState.listsDrawerOpen = false;
    renderListsDrawer(appState.room, true);
  };
  document.getElementById("listsDrawerBackdrop").onclick = (e) => {
    if (e.target.id === "listsDrawerBackdrop") {
      appState.listsDrawerOpen = false;
      renderListsDrawer(appState.room, true);
    }
  };
  const drawerSearchInput = document.getElementById("drawerSearchInput");
  if (drawerSearchInput) {
    drawerSearchInput.oninput = () => {
      appState.drawerSearch = drawerSearchInput.value;
      renderListsDrawer(appState.room, true);
    };
  }

  document.getElementById("soundToggleBtn").onclick = () => {
    appState.soundEnabled = !appState.soundEnabled;
    document.getElementById("soundToggleBtn").textContent = "Sound: " + (appState.soundEnabled ? "On" : "Off");
    if (appState.soundEnabled) playBidChime();
  };

  document.getElementById("closeJoinModalBtn").onclick = closeJoinModal;
  document.getElementById("confirmJoinBtn").onclick = submitJoinRoom;
  document.getElementById("joinNameInput").onkeydown = (e) => {
    if (e.key === "Enter") submitJoinRoom();
  };
  document.getElementById("joinCodeInput").oninput = (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  };

  // Boot 3D WebGL Arena + sync saved theme + immediate UI render + polling
  Arena3D.init();
  applyTheme(appState.theme, true);
  render(true);
  pollState();
  setInterval(pollState, 500);
})();
