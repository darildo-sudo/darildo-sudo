# GitHub Profile README Setup

This repository powers the animated cinemagraph-style GitHub profile card for `@darildo-sudo`.

## Included Files

- `assets/profile-card-dark.svg` — Dark-mode animated SVG card (ember glow, rising smoke wisps, window dust motes, and contribution stats).
- `assets/profile-card-light.svg` — Light-mode animated SVG card.
- `assets/portrait-crop.jpg` — Cropped `810x500` portrait embedded directly as base64 so it renders cleanly through GitHub's `camo` image proxy.
- `assets/source-banner.jpg` — Uncropped original `1500x500` source image kept for reference.
- `scripts/generate-card.mjs` — Zero-dependency Node.js generator script.
- `.github/workflows/update-profile.yml` — Scheduled GitHub Action that refreshes both SVGs every 6 hours (optional, requires `workflow` token scope to push).

## Enabling Automatic Refreshes

1. Refresh your GitHub CLI token with the `workflow` scope: `gh auth refresh -s workflow`, then push `.github/workflows/update-profile.yml` (or add the workflow directly in the GitHub web editor).
2. Under **Settings -> Actions -> General -> Workflow permissions**, select **Read and write permissions** and click **Save**.
3. *(Optional, for private repo contributions)* Create a classic Personal Access Token with `read:user` scope and add it as a repository secret named `PROFILE_STATS_TOKEN`.

## Local Regeneration

```bash
node scripts/generate-card.mjs --username darildo-sudo --today 1 --week 1 --streak 1 --year 2
```
