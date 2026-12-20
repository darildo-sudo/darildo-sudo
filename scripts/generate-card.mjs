import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORTRAIT_PATH = path.join(ROOT, 'assets', 'portrait-crop.jpg');
const OUT_DARK = path.join(ROOT, 'assets', 'profile-card-dark.svg');
const OUT_LIGHT = path.join(ROOT, 'assets', 'profile-card-light.svg');

const THEMES = {
  dark: {
    cardBg: '#0f1318',
    cardBorder: '#262d36',
    panelRule: '#20262e',
    photoBorder: 'rgba(255, 255, 255, 0.08)',
    inkPrimary: '#e6edf3',
    inkLabel: '#7d8590',
    inkMuted: '#5d6673',
    inkQuote: '#a5b0bd',
    accent: '#d98a4e',
    accentMid: '#b56c35',
    accentDim: '#7a4a27',
    blockEmpty: '#1c222b',
    blockBorder: 'rgba(255, 255, 255, 0.04)',
    smokeStroke: '#d8dee6',
    vignetteEdge: '#080b0f',
    vignetteOpacity: '0.42',
  },
  light: {
    cardBg: '#f8f9fb',
    cardBorder: '#d1d9e0',
    panelRule: '#dfe5ec',
    photoBorder: 'rgba(15, 23, 32, 0.12)',
    inkPrimary: '#1f2328',
    inkLabel: '#656d76',
    inkMuted: '#818b98',
    inkQuote: '#4b5563',
    accent: '#b45f26',
    accentMid: '#c9783f',
    accentDim: '#d89b6e',
    blockEmpty: '#e3e8ee',
    blockBorder: 'rgba(15, 23, 32, 0.05)',
    smokeStroke: '#dfe5ed',
    vignetteEdge: '#101419',
    vignetteOpacity: '0.26',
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

function formatNumber(n) {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Math.round(n)));
}

function computeStreak(days) {
  if (!days.length) return 0;
  let idx = days.length - 1;
  // Allow an active streak to continue if today has zero commits yet.
  if (days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
    idx -= 1;
  }
  let streak = 0;
  while (idx >= 0 && days[idx].contributionCount > 0) {
    streak += 1;
    idx -= 1;
  }
  return streak;
}

function deriveMoodAndCaption({ todayCommits, weekCommits }) {
  if (todayCommits >= 10) {
    return {
      mood: 'locked in',
      line1: 'shipping on a special occasion.',
      line2: 'do not disturb the pitch.',
    };
  }
  if (todayCommits > 0) {
    return {
      mood: 'special occasion',
      line1: 'commits only on special occasions.',
      line2: 'today is a special occasion.',
    };
  }
  if (weekCommits > 0) {
    return {
      mood: 'unbothered',
      line1: 'no commits today.',
      line2: 'still thinking about the pitch.',
    };
  }
  return {
    mood: 'on hiatus',
    line1: 'no commits this week.',
    line2: 'just staring at the backlog.',
  };
}

async function fetchGitHubStats(username, token) {
  const query = `
    query ($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-readme-card-generator',
    },
    body: JSON.stringify({ query, variables: { login: username } }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed with status ${response.status}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors.map((e) => e.message).join('; ')}`);
  }

  const calendar = payload?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar) {
    throw new Error(`Could not load contribution calendar for user "${username}"`);
  }

  const allDays = calendar.weeks.flatMap((week) => week.contributionDays);
  const lastSeven = allDays.slice(-7);
  const todayCommits = allDays.at(-1)?.contributionCount ?? 0;
  const weekCommits = lastSeven.reduce((sum, day) => sum + day.contributionCount, 0);
  const streakDays = computeStreak(allDays);
  const yearCommits = calendar.totalContributions ?? 0;

  return {
    username,
    todayCommits,
    weekCommits,
    streakDays,
    yearCommits,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

function resolveActivityBlocks(weekCommits) {
  if (weekCommits <= 0) return 0;
  if (weekCommits >= 50) return 10;
  return Math.max(1, Math.min(10, Math.round((weekCommits / 50) * 10)));
}

function buildActivitySquares(blocks, theme) {
  const startX = 676;
  const y = 186;
  const size = 12;
  const gap = 4.9;
  const items = [];

  for (let i = 0; i < 10; i += 1) {
    const x = (startX + i * (size + gap)).toFixed(1);
    let fill = theme.blockEmpty;
    if (i < blocks) {
      if (i < 3) fill = theme.accentDim;
      else if (i < 7) fill = theme.accentMid;
      else fill = theme.accent;
    }
    items.push(
      `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2" fill="${fill}" stroke="${theme.blockBorder}" stroke-width="0.75"/>`
    );
  }
  return items.join('\n      ');
}

function renderSvg({ stats, base64Image, themeName }) {
  const t = THEMES[themeName];
  const { mood, line1, line2 } = deriveMoodAndCaption(stats);
  const blocks = resolveActivityBlocks(stats.weekCommits);
  const squares = buildActivitySquares(blocks, t);
  const safeUser = escapeXml(stats.username);
  const weekLabel = `${formatNumber(stats.weekCommits)} ${stats.weekCommits === 1 ? 'contribution' : 'contributions'}`;
  const streakLabel = `${formatNumber(stats.streakDays)} ${stats.streakDays === 1 ? 'day' : 'days'}`;
  const yearLabel = `${formatNumber(stats.yearCommits)} ${stats.yearCommits === 1 ? 'contribution' : 'contributions'}`;
  const updatedLabel = `updated ${escapeXml(stats.updatedAt)} utc`;

  // Exact cigarette tip coordinates mapped from the 1500x500 source image
  // cropped at (x=345, y=0, w=810, h=500) and fitted into frame (x=20, y=44, w=528, h=326).
  const tipX = 258.8;
  const tipY = 328.4;
  const smokeOriginX = 260.4;
  const smokeOriginY = 325.6;

  const fontStack = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="860" height="390" viewBox="0 0 860 390" role="img" aria-label="GitHub profile status card for @${safeUser}">
  <title>Special Occasion — @${safeUser}</title>
  <defs>
    <clipPath id="photo-clip-${themeName}">
      <rect x="20" y="44" width="528" height="326" rx="8"/>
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

    <filter id="smoke-soft-${themeName}" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="2.6"/>
    </filter>

    <filter id="smoke-wide-${themeName}" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="6.0"/>
    </filter>

    <filter id="ember-blur-${themeName}" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="2.6"/>
    </filter>

    <style>
      .mono {
        font-family: ${fontStack};
      }
      .num {
        font-variant-numeric: tabular-nums;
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

      @media (prefers-reduced-motion: reduce) {
        .ember-halo, .ember-core, .smoke-a, .smoke-b, .smoke-c, .smoke-d, .smoke-e,
        .dust-a, .dust-b, .dust-c {
          animation: none;
        }
        .smoke-a { opacity: 0.28; }
        .smoke-b { opacity: 0.16; }
        .ember-halo { opacity: 0.45; }
        .ember-core { opacity: 0.72; }
      }
    </style>
  </defs>

  <!-- Outer Card Surface -->
  <rect x="0.5" y="0.5" width="859" height="389" rx="14" fill="${t.cardBg}" stroke="${t.cardBorder}" stroke-width="1"/>

  <!-- Header Row (bare typography, zero pill chrome) -->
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

  <!-- Right Stats Panel -->
  <line x1="576" y1="44.5" x2="840" y2="44.5" stroke="${t.panelRule}" stroke-width="1"/>

  <g class="mono">
    <text x="576" y="78" font-size="10.5" letter-spacing="1.2" fill="${t.inkLabel}">MOOD</text>
    <text x="676" y="78" font-size="12.5" fill="${t.accent}">${escapeXml(mood)}</text>

    <text x="576" y="108" font-size="10.5" letter-spacing="1.2" fill="${t.inkLabel}">THIS WEEK</text>
    <text x="676" y="108" class="num" font-size="12.5" fill="${t.inkPrimary}">${escapeXml(weekLabel)}</text>

    <text x="576" y="138" font-size="10.5" letter-spacing="1.2" fill="${t.inkLabel}">STREAK</text>
    <text x="676" y="138" class="num" font-size="12.5" fill="${t.inkPrimary}">${escapeXml(streakLabel)}</text>

    <text x="576" y="168" font-size="10.5" letter-spacing="1.2" fill="${t.inkLabel}">THIS YEAR</text>
    <text x="676" y="168" class="num" font-size="12.5" fill="${t.inkPrimary}">${escapeXml(yearLabel)}</text>

    <text x="576" y="198" font-size="10.5" letter-spacing="1.2" fill="${t.inkLabel}">ACTIVITY</text>
    <g>
      ${squares}
    </g>
  </g>

  <line x1="576" y1="242.5" x2="840" y2="242.5" stroke="${t.panelRule}" stroke-width="1"/>

  <!-- Deadpan Status Note -->
  <g class="mono" font-size="12" fill="${t.inkQuote}">
    <text x="576" y="282">${escapeXml(line1)}</text>
    <text x="576" y="304">${escapeXml(line2)}</text>
  </g>

  <!-- Quiet Bottom Metadata -->
  <text x="576" y="366" class="mono num" font-size="10" letter-spacing="0.3" fill="${t.inkMuted}">${updatedLabel}</text>
  <text x="840" y="366" text-anchor="end" class="mono num" font-size="10" letter-spacing="0.3" fill="${t.inkMuted}">${blocks}/10</text>
</svg>
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const username = process.env.GITHUB_USERNAME || args.username || 'your-username';
  const token = process.env.GITHUB_TOKEN || '';

  if (!fs.existsSync(PORTRAIT_PATH)) {
    throw new Error(`Missing portrait image at ${PORTRAIT_PATH}`);
  }

  const base64Image = fs.readFileSync(PORTRAIT_PATH).toString('base64');

  let stats;
  if (token && username !== 'your-username') {
    console.log(`Fetching live GitHub contribution stats for @${username}...`);
    stats = await fetchGitHubStats(username, token);
  } else {
    stats = {
      username,
      todayCommits: Number(args.today ?? 4),
      weekCommits: Number(args.week ?? 38),
      streakDays: Number(args.streak ?? 14),
      yearCommits: Number(args.year ?? 1284),
      updatedAt: args.date || new Date().toISOString().slice(0, 10),
    };
    console.log(`Generating preview cards using local sample stats for @${username}.`);
  }

  fs.writeFileSync(OUT_DARK, renderSvg({ stats, base64Image, themeName: 'dark' }), 'utf8');
  fs.writeFileSync(OUT_LIGHT, renderSvg({ stats, base64Image, themeName: 'light' }), 'utf8');

  console.log(`Wrote ${path.relative(ROOT, OUT_DARK)} and ${path.relative(ROOT, OUT_LIGHT)}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
