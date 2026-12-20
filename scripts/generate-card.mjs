import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORTRAIT_PATH = path.join(ROOT, 'assets', 'portrait-crop.jpg');
const WORDART_PATHS_FILE = path.join(__dirname, 'wordart-paths.json');
const OUT_DARK = path.join(ROOT, 'assets', 'profile-card-dark.svg');
const OUT_LIGHT = path.join(ROOT, 'assets', 'profile-card-light.svg');

const THEMES = {
  dark: {
    cardBg: '#0f1318',
    cardBorder: '#262d36',
    photoBorder: 'rgba(255, 255, 255, 0.08)',
    inkLabel: '#7d8590',
    inkMuted: '#5d6673',
    smokeStroke: '#d8dee6',
    vignetteEdge: '#080b0f',
    vignetteOpacity: '0.42',
    floorShadow: '#000000',
    floorShadowOpacity: '0.62',
    wordStroke: '#1e0500',
    extrudeStops: ['#1c0400', '#330a00', '#541300', '#7c2000', '#a83400', '#d15008', '#f07c18'],
  },
  light: {
    cardBg: '#f8f9fb',
    cardBorder: '#d1d9e0',
    photoBorder: 'rgba(15, 23, 32, 0.12)',
    inkLabel: '#656d76',
    inkMuted: '#818b98',
    smokeStroke: '#dfe5ed',
    vignetteEdge: '#101419',
    vignetteOpacity: '0.26',
    floorShadow: '#2b1205',
    floorShadowOpacity: '0.24',
    wordStroke: '#2a0900',
    extrudeStops: ['#2b0800', '#4a1200', '#6d1d00', '#922a00', '#b83f05', '#d95c0c', '#f0821c'],
  },
};

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = 'true';
    }
  }
  return args;
}

function interpolateHex(c1, c2, t) {
  const a = parseInt(c1.slice(1), 16);
  const b = parseInt(c2.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function samplePalette(stops, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  return interpolateHex(stops[idx], stops[idx + 1], scaled - idx);
}

function buildExtrusionLayers(itsPath, overPath, theme) {
  const depth = 16;
  const dx = 0.92;
  const dy = 0.88;
  const layers = [];

  for (let i = depth; i >= 1; i -= 1) {
    const ox = (i * dx).toFixed(2);
    const oy = (i * dy).toFixed(2);
    const t = 1 - (i - 1) / (depth - 1); // 0 at furthest back, 1 closest to face
    const fill = samplePalette(theme.extrudeStops, t);
    const strokeAttr =
      i === depth
        ? ` stroke="${theme.wordStroke}" stroke-width="4.4" stroke-linejoin="round"`
        : i % 4 === 0
          ? ` stroke="#1c0400" stroke-width="0.9" stroke-linejoin="round" stroke-opacity="0.28"`
          : '';
    layers.push(
      `<g transform="translate(${ox}, ${oy})">` +
        `<g transform="translate(-2, -16)"><path d="${itsPath}" fill="${fill}"${strokeAttr}/></g>` +
        `<g transform="translate(-6, 12)"><path d="${overPath}" fill="${fill}"${strokeAttr}/></g>` +
      `</g>`
    );
  }

  return layers.join('\n        ');
}

function renderSvg({ username, base64Image, wordArt, themeName }) {
  const t = THEMES[themeName];
  const safeUser = escapeXml(username);
  const extrusionLayers = buildExtrusionLayers(wordArt.its, wordArt.over, t);

  // Exact cigarette tip coordinates mapped from the 1500x500 source image
  // cropped at (x=345, y=0, w=810, h=500) and fitted into frame (x=20, y=44, w=528, h=326).
  const tipX = 258.8;
  const tipY = 328.4;
  const smokeOriginX = 260.4;
  const smokeOriginY = 325.6;

  const fontStack = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="860" height="390" viewBox="0 0 860 390" role="img" aria-label="GitHub profile card for @${safeUser} — ITS OVER!">
  <title>Special Occasion — @${safeUser}</title>
  <defs>
    <clipPath id="photo-clip-${themeName}">
      <rect x="20" y="44" width="528" height="326" rx="8"/>
    </clipPath>

    <clipPath id="wordart-clip-${themeName}">
      <g transform="translate(-2, -16)"><path d="${wordArt.its}"/></g>
      <g transform="translate(-6, 12)"><path d="${wordArt.over}"/></g>
    </clipPath>

    <radialGradient id="vignette-${themeName}" cx="50%" cy="46%" r="64%">
      <stop offset="56%" stop-color="${t.vignetteEdge}" stop-opacity="0"/>
      <stop offset="100%" stop-color="${t.vignetteEdge}" stop-opacity="${t.vignetteOpacity}"/>
    </radialGradient>

    <radialGradient id="ember-halo-${themeName}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffad5e" stop-opacity="0.9"/>
      <stop offset="32%" stop-color="#e06b26" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#e06b26" stop-opacity="0"/>
    </radialGradient>

    <radialGradient id="ember-core-${themeName}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffe2b3" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#ff8630" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#b83f11" stop-opacity="0"/>
    </radialGradient>

    <linearGradient id="smoke-grad-${themeName}" x1="0%" y1="100%" x2="20%" y2="0%">
      <stop offset="0%" stop-color="${t.smokeStroke}" stop-opacity="0.88"/>
      <stop offset="48%" stop-color="${t.smokeStroke}" stop-opacity="0.54"/>
      <stop offset="100%" stop-color="${t.smokeStroke}" stop-opacity="0"/>
    </linearGradient>

    <!-- Classic 2003 Microsoft Word sunset-chrome WordArt gradient -->
    <linearGradient id="wordart-face-its-${themeName}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fffbd1"/>
      <stop offset="22%" stop-color="#ffd429"/>
      <stop offset="48%" stop-color="#ff7700"/>
      <stop offset="62%" stop-color="#e01e00"/>
      <stop offset="82%" stop-color="#ffb11c"/>
      <stop offset="100%" stop-color="#871400"/>
    </linearGradient>

    <linearGradient id="wordart-face-over-${themeName}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fffbd1"/>
      <stop offset="20%" stop-color="#ffda33"/>
      <stop offset="46%" stop-color="#ff6e00"/>
      <stop offset="60%" stop-color="#d41900"/>
      <stop offset="80%" stop-color="#ffa919"/>
      <stop offset="100%" stop-color="#781000"/>
    </linearGradient>

    <linearGradient id="wordart-bevel-${themeName}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/>
      <stop offset="30%" stop-color="#fff2b0" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>

    <linearGradient id="wordart-shine-${themeName}" x1="0%" y1="0%" x2="100%" y2="25%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="38%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#fffbe0" stop-opacity="0.68"/>
      <stop offset="62%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>

    <filter id="smoke-soft-${themeName}" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="2.6"/>
    </filter>

    <filter id="smoke-wide-${themeName}" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="6.0"/>
    </filter>

    <filter id="ember-blur-${themeName}" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="2.6"/>
    </filter>

    <filter id="floor-blur-${themeName}" x="-40%" y="-80%" width="180%" height="260%">
      <feGaussianBlur stdDeviation="7.5"/>
    </filter>

    <filter id="glint-blur-${themeName}" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="1.4"/>
    </filter>

    <style>
      .mono {
        font-family: ${fontStack};
      }

      /* Cigarette ember subtle inhale/rest pulse */
      @keyframes emberPulse {
        0%, 100% { opacity: 0.34; transform: scale(0.9); }
        22%      { opacity: 0.92; transform: scale(1.18); }
        38%      { opacity: 0.62; transform: scale(1.04); }
        65%      { opacity: 0.38; transform: scale(0.92); }
        82%      { opacity: 0.74; transform: scale(1.1); }
      }

      @keyframes emberCore {
        0%, 100% { opacity: 0.42; }
        22%      { opacity: 0.98; }
        38%      { opacity: 0.72; }
        65%      { opacity: 0.46; }
        82%      { opacity: 0.86; }
      }

      /* Layered organic smoke wisps drifting upward from the tip */
      @keyframes smokeRiseA {
        0%   { opacity: 0;    transform: translate(0px, 6px)    scale(0.86, 0.82); }
        16%  { opacity: 0.62; }
        58%  { opacity: 0.38; transform: translate(18px, -62px) scale(1.16, 1.12); }
        100% { opacity: 0;    transform: translate(38px, -148px) scale(1.48, 1.28); }
      }

      @keyframes smokeRiseB {
        0%   { opacity: 0;    transform: translate(-2px, 4px)   scale(0.84, 0.82); }
        18%  { opacity: 0.52; }
        56%  { opacity: 0.34; transform: translate(-8px, -68px) scale(1.22, 1.12); }
        100% { opacity: 0;    transform: translate(16px, -162px) scale(1.56, 1.32); }
      }

      @keyframes smokeRiseC {
        0%   { opacity: 0;    transform: translate(3px, 8px)    scale(0.9, 0.86); }
        22%  { opacity: 0.44; }
        64%  { opacity: 0.24; transform: translate(28px, -84px) scale(1.36, 1.2); }
        100% { opacity: 0;    transform: translate(54px, -182px) scale(1.75, 1.38); }
      }

      @keyframes smokeRiseD {
        0%   { opacity: 0;    transform: translate(0px, 3px)    scale(0.8, 0.82); }
        14%  { opacity: 0.56; }
        52%  { opacity: 0.30; transform: translate(8px, -50px)  scale(1.12, 1.08); }
        100% { opacity: 0;    transform: translate(-6px, -124px) scale(1.42, 1.24); }
      }

      /* Subtle sunlight dust motes floating near the left window */
      @keyframes dustFloatA {
        0%, 100% { opacity: 0.08; transform: translate(0px, 0px); }
        50%      { opacity: 0.28; transform: translate(8px, -16px); }
      }
      @keyframes dustFloatB {
        0%, 100% { opacity: 0.06; transform: translate(0px, 0px); }
        50%      { opacity: 0.22; transform: translate(-6px, -12px); }
      }

      /* Retro Microsoft Word 3D WordArt hover float + chrome gleam sweep */
      @keyframes wordFloat {
        0%, 100% { transform: translate(0px, 0px) rotate(-0.5deg); }
        50%      { transform: translate(0px, -4px) rotate(0.7deg); }
      }

      @keyframes shadowPulse {
        0%, 100% { opacity: 1; transform: scaleX(1); }
        50%      { opacity: 0.72; transform: scaleX(0.92); }
      }

      @keyframes shineSweep {
        0%   { transform: translateX(-260px) skewX(-22deg); }
        42%  { transform: translateX(320px) skewX(-22deg); }
        100% { transform: translateX(320px) skewX(-22deg); }
      }

      @keyframes glintTwinkleA {
        0%, 18%, 40%, 100% { opacity: 0; transform: scale(0.4) rotate(0deg); }
        26%                { opacity: 0.98; transform: scale(1.12) rotate(12deg); }
      }

      @keyframes glintTwinkleB {
        0%, 62%, 86%, 100% { opacity: 0; transform: scale(0.35) rotate(0deg); }
        72%                { opacity: 0.95; transform: scale(1.05) rotate(-10deg); }
      }

      .ember-halo {
        transform-box: fill-box;
        transform-origin: center;
        animation: emberPulse 5.6s ease-in-out -1.1s infinite;
      }
      .ember-core {
        animation: emberCore 5.6s ease-in-out -1.1s infinite;
      }
      .smoke-a { animation: smokeRiseA 7.4s linear -1.5s infinite; }
      .smoke-b { animation: smokeRiseB 9.2s linear -3.8s infinite; }
      .smoke-c { animation: smokeRiseC 11.4s linear -5.4s infinite; }
      .smoke-d { animation: smokeRiseD 8.2s linear -0.9s infinite; }
      .smoke-e { animation: smokeRiseB 12.8s linear -7.6s infinite; }

      .dust-a { animation: dustFloatA 12s ease-in-out infinite; }
      .dust-b { animation: dustFloatB 15s ease-in-out -4s infinite; }
      .dust-c { animation: dustFloatA 17s ease-in-out -9s infinite; }

      .wordart-float {
        transform-box: fill-box;
        transform-origin: center;
        animation: wordFloat 4.8s ease-in-out infinite;
      }
      .wordart-shadow {
        transform-box: fill-box;
        transform-origin: center;
        animation: shadowPulse 4.8s ease-in-out infinite;
      }
      .wordart-shine {
        animation: shineSweep 4.6s ease-in-out -0.8s infinite;
      }
      .glint-a {
        transform-box: fill-box;
        transform-origin: center;
        animation: glintTwinkleA 4.6s ease-in-out infinite;
      }
      .glint-b {
        transform-box: fill-box;
        transform-origin: center;
        animation: glintTwinkleB 4.6s ease-in-out infinite;
      }

      @media (prefers-reduced-motion: reduce) {
        .ember-halo, .ember-core, .smoke-a, .smoke-b, .smoke-c, .smoke-d, .smoke-e,
        .dust-a, .dust-b, .dust-c, .wordart-float, .wordart-shadow, .wordart-shine,
        .glint-a, .glint-b {
          animation: none;
        }
        .smoke-a { opacity: 0.28; }
        .smoke-b { opacity: 0.16; }
        .ember-halo { opacity: 0.45; }
        .ember-core { opacity: 0.72; }
        .wordart-shine { opacity: 0; }
      }
    </style>
  </defs>

  <!-- Outer Card Surface -->
  <rect x="0.5" y="0.5" width="859" height="389" rx="14" fill="${t.cardBg}" stroke="${t.cardBorder}" stroke-width="1"/>

  <!-- Header Row -->
  <text x="20" y="29" class="mono" font-size="10.5" font-weight="600" letter-spacing="1.8" fill="${t.inkLabel}">SPECIAL OCCASION</text>
  <text x="840" y="29" text-anchor="end" class="mono" font-size="10.5" letter-spacing="0.4" fill="${t.inkMuted}">@${safeUser}</text>

  <!-- Left Cinemagraph Frame -->
  <g clip-path="url(#photo-clip-${themeName})">
    <image
      x="20"
      y="44"
      width="528"
      height="326"
      preserveAspectRatio="xMidYMid slice"
      href="data:image/jpeg;base64,${base64Image}"
    />

    <!-- Subtle Ambient Dust Motes in Window Light -->
    <circle class="dust-a" cx="98" cy="142" r="1.4" fill="#fff7e2"/>
    <circle class="dust-b" cx="136" cy="196" r="1.1" fill="#fff2cf"/>
    <circle class="dust-c" cx="448" cy="128" r="1.2" fill="#fff7e2"/>

    <!-- Rising Cigarette Smoke Plumes Anchored at Tip -->
    <g transform="translate(${smokeOriginX}, ${smokeOriginY})">
      <path
        class="smoke-c"
        d="M 2,0 C 12,-24 -8,-50 10,-78 C 24,-100 4,-128 18,-154"
        fill="none"
        stroke="url(#smoke-grad-${themeName})"
        stroke-width="13"
        stroke-linecap="round"
        filter="url(#smoke-wide-${themeName})"
      />
      <path
        class="smoke-b"
        d="M 0,0 C -8,-20 14,-44 2,-70 C -10,-94 12,-120 4,-146"
        fill="none"
        stroke="url(#smoke-grad-${themeName})"
        stroke-width="7"
        stroke-linecap="round"
        filter="url(#smoke-soft-${themeName})"
      />
      <path
        class="smoke-a"
        d="M 0,0 C 8,-18 -6,-36 8,-58 C 18,-76 6,-102 18,-126"
        fill="none"
        stroke="url(#smoke-grad-${themeName})"
        stroke-width="4.2"
        stroke-linecap="round"
        filter="url(#smoke-soft-${themeName})"
      />
      <path
        class="smoke-d"
        d="M -1,0 C 4,-14 14,-28 2,-48 C -6,-62 8,-80 -2,-102"
        fill="none"
        stroke="url(#smoke-grad-${themeName})"
        stroke-width="3.6"
        stroke-linecap="round"
        filter="url(#smoke-soft-${themeName})"
      />
      <path
        class="smoke-e"
        d="M 3,2 C 18,-22 -4,-54 20,-84 C 36,-106 16,-132 34,-158"
        fill="none"
        stroke="url(#smoke-grad-${themeName})"
        stroke-width="16"
        stroke-linecap="round"
        filter="url(#smoke-wide-${themeName})"
      />
    </g>

    <!-- Cigarette Ember Breathing Glow -->
    <g transform="translate(${tipX}, ${tipY})">
      <circle class="ember-halo" cx="0" cy="0" r="14" fill="url(#ember-halo-${themeName})" filter="url(#ember-blur-${themeName})"/>
      <ellipse class="ember-core" cx="-0.4" cy="-0.4" rx="3.4" ry="2.2" transform="rotate(-34)" fill="url(#ember-core-${themeName})"/>
      <circle class="ember-core" cx="-0.2" cy="-0.8" r="1.2" fill="#ffd9a0" opacity="0.8"/>
    </g>

    <!-- Restrained Cinematic Edge Vignette -->
    <rect x="20" y="44" width="528" height="326" fill="url(#vignette-${themeName})"/>
  </g>

  <!-- Crisp Hairline Photo Frame Border -->
  <rect x="20.5" y="44.5" width="527" height="325" rx="8" fill="none" stroke="${t.photoBorder}" stroke-width="1"/>

  <!-- Right Panel: Classic 2003 Microsoft Word 3D WordArt -->
  <g transform="translate(2, 4)">
    <!-- Soft Ground Perspective Shadow -->
    <ellipse
      class="wordart-shadow"
      cx="704"
      cy="342"
      rx="116"
      ry="11"
      fill="${t.floorShadow}"
      opacity="${t.floorShadowOpacity}"
      filter="url(#floor-blur-${themeName})"
    />

    <g class="wordart-float">
      <!-- 16-layer sculpted 3D block extrusion -->
      <g>
        ${extrusionLayers}
      </g>

      <!-- Front Face: Thick dark outline + classic sunset-chrome gradient -->
      <g transform="translate(-2, -16)">
        <path
          d="${wordArt.its}"
          fill="url(#wordart-face-its-${themeName})"
          stroke="${t.wordStroke}"
          stroke-width="4.2"
          stroke-linejoin="round"
        />
        <path
          d="${wordArt.its}"
          fill="url(#wordart-bevel-${themeName})"
          transform="translate(0, -1.2)"
          opacity="0.72"
        />
      </g>

      <g transform="translate(-6, 12)">
        <path
          d="${wordArt.over}"
          fill="url(#wordart-face-over-${themeName})"
          stroke="${t.wordStroke}"
          stroke-width="4.2"
          stroke-linejoin="round"
        />
        <path
          d="${wordArt.over}"
          fill="url(#wordart-bevel-${themeName})"
          transform="translate(0, -1.2)"
          opacity="0.72"
        />
      </g>

      <!-- Animated diagonal chrome gloss sweep clipped strictly to glyphs -->
      <g clip-path="url(#wordart-clip-${themeName})">
        <rect
          class="wordart-shine"
          x="640"
          y="40"
          width="110"
          height="320"
          fill="url(#wordart-shine-${themeName})"
        />
      </g>

      <!-- Nostalgic WordArt corner glints -->
      <g class="glint-a" transform="translate(626, 98)">
        <path d="M0,-14 L2.6,-2.6 L14,0 L2.6,2.6 L0,14 L-2.6,2.6 L-14,0 L-2.6,-2.6 Z" fill="#fffbe6" filter="url(#glint-blur-${themeName})" opacity="0.65"/>
        <path d="M0,-11 L1.8,-1.8 L11,0 L1.8,1.8 L0,11 L-1.8,1.8 L-11,0 L-1.8,-1.8 Z" fill="#ffffff"/>
      </g>
      <g class="glint-b" transform="translate(808, 224)">
        <path d="M0,-13 L2.4,-2.4 L13,0 L2.4,2.4 L0,13 L-2.4,2.4 L-13,0 L-2.4,-2.4 Z" fill="#fffbe6" filter="url(#glint-blur-${themeName})" opacity="0.65"/>
        <path d="M0,-10 L1.6,-1.6 L10,0 L1.6,1.6 L0,10 L-1.6,1.6 L-10,0 L-1.6,-1.6 Z" fill="#ffffff"/>
      </g>
    </g>
  </g>
</svg>
`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const username = process.env.GITHUB_USERNAME || args.username || 'darildo-sudo';

  if (!fs.existsSync(PORTRAIT_PATH)) {
    throw new Error(`Missing portrait image at ${PORTRAIT_PATH}`);
  }
  if (!fs.existsSync(WORDART_PATHS_FILE)) {
    throw new Error(`Missing WordArt vector paths at ${WORDART_PATHS_FILE}`);
  }

  const base64Image = fs.readFileSync(PORTRAIT_PATH).toString('base64');
  const wordArt = JSON.parse(fs.readFileSync(WORDART_PATHS_FILE, 'utf8').replace(/^\uFEFF/, ''));

  fs.writeFileSync(OUT_DARK, renderSvg({ username, base64Image, wordArt, themeName: 'dark' }), 'utf8');
  fs.writeFileSync(OUT_LIGHT, renderSvg({ username, base64Image, wordArt, themeName: 'light' }), 'utf8');

  console.log(`Wrote ${path.relative(ROOT, OUT_DARK)} and ${path.relative(ROOT, OUT_LIGHT)} for @${username}.`);
}

main();
