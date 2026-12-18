# Seoul Nomads Wrapped 2026

Wrapped is part of the existing app. `/` serves Team Splitter and `/wrapped-2026/` serves Wrapped, linked from the main app header.

## Build and run

Use Node 22 or newer (see `.node-version`):

```sh
npm ci
npm run build
npm run dev
```

The normal Vite build emits both `dist/index.html` and `dist/wrapped-2026/index.html`. Existing Cloudflare Pages deployment uses the same `dist` output and existing API functions. The build verifies both entries and their referenced assets. No separate Wrapped server or project is needed.

## Source

- `wrapped-2026/`: the HTML, styling and browser logic. Black and off-white, with the existing editorial typography, club photographs and attendance dots.
- `public/wrapped-2026/`: the supplied club photos, award posters, generated artwork, player data and YouTube snapshot.
- `scripts/wrapped-2026/`: read-only imports, recap calculations and tests. Raw snapshots stay in the ignored `.private/` directory.

The final sequence is plans for 2027, save summary, then the closing story. Plans cover automatic match highlights, a one-day league among club members, and Ballon d’Or 2027. These are proposed plans, not implemented video-processing features.

## Data

The committed read-only snapshot covers records through 12 December 2026: 64 players, 35 football days, 572 usable match results and 1,084 goals in those matches. Team redraws on the same Seoul calendar date count once for attendance. Sunday entries are assigned to the preceding Saturday, including late saves. Other weekdays remain distinct. Sixty older results have incomplete opposing lineups and are excluded from both the match and goal totals. Attendance and match participation are inferred from saved team sheets; substitutions may be missing. Win rate includes draws.

The YouTube snapshot contains 40 eligible public 2026 uploads totaling 31 hours 29 minutes. Uploaded duration may include overlapping clips.

Refresh data manually using Python 3.11+ and the existing Cloudflare login or `CLOUDFLARE_API_TOKEN`:

```sh
python3 scripts/wrapped-2026/refresh.py
python3 scripts/wrapped-2026/youtube_import.py
npm run check:wrapped
```

Builds use the committed snapshots and do not require Cloudflare credentials. Refresh tools never write to D1.

The name picker only displays matches after typing. Club totals use one balanced grid. Attendance covers the full year with summer as a secondary observation. Best friend is the player with the most completed matches on the same team; lucky mate is the teammate with the most shared wins. The former winning-streak/opponent page has been removed.

Wrapped uses a single mobile story layout, capped at 480 px. Every story shares the same viewport frame with segmented progress in the header and persistent Next/Back controls. Header segments, keyboard arrows and horizontal touch swipes navigate the stories. Longer content scrolls inside its story without changing the outer frame. The full-height cover retains search-only selection. The club summary has a staggered collage of six group photos and the March league photo. Award presentation photos appear only on the awards page. Award posters can be swiped horizontally and all gallery photos open in an enlargement dialog.

## Personal insights

Participation uses competition rank by completed matches: `1 + number of players with more matches`. Equal match totals share a rank. Divide that rank by the number of players with at least one completed match and multiply by 100. The story displays a whole percentage only, rounded to the nearest integer; its visibility uses the unrounded percentage and requires at most 50%. Yerlen and Aidyn share rank 2 of 64, so the displayed value is Top 3%. The rank is not displayed.

Best session is the day with the most wins, breaking ties by win rate and then earliest date. Most active month counts distinct attended football dates and retains all tied months. Its chart shows personal monthly attendance. Teammate variety counts distinct same-team partners in completed matches.

Your Twin compares sessions, matches and win rate using equal-weight squared differences after scaling sessions and matches by their cohort maximum and win rate by 100. It excludes the selected player and players with no matches, retaining equally close candidates. It describes similar season statistics, not inferred playing ability or style.

Recordings retains total uploaded duration and unique football dates recorded; Sunday dates are grouped with Saturday. Upload count and longest-upload statistics are omitted. The recordings page contains no methodology question; upload duration is total published footage, not deduplicated recording time. Plans precede the save-only summary and a separate encouraging finale.

## Saved summary

The save-only page exports a 1080 × 1920 PNG. It includes sessions, matches, win rate, distinct teammates, attendance percentage, best-session wins, W/D/L totals and a proportional result bar, most active month, best-session date and result, top participation percentage when eligible, and the longest run of consecutive club sessions attended. The right-hand calendar shows one column of the 52 Saturdays in 2026, with month labels: filled dots are attended football dates; outlined dots are other recorded club dates. No friend, lucky mate, twin, cutoff note or branding footer appears on the image. The on-page Your Twin section displays the name without a comparison table.

The awards story describes the first club awards, the voting website and eight categories, certificates and announcement graphics, and 20 ranked ballots using 3–2–1 points. This event context comes from the organiser's supplied description; no prose winners list is added.

The Save button uses a muted warm gold accent. The preview and exported PNG use the same woven SVG background as the story pages, with a dark overlay for legibility. The finale uses the supplied sunny winter group photo.

The summary preview has rounded corners, and the PNG export clips its background to rounded corners with transparent outside pixels. Save is a compact rounded button; the closing photo is shifted upward to reveal the front row.

## Background music

The supplied BATIDAO FUNK MP3 is bundled at `/wrapped-2026/assets/batidao-funk.mp3`. It loads on demand and loops across chapters. Playback begins from the View my summary tap; the footer sound button pauses/resumes without resetting the track. Playback pauses while the tab is hidden and resumes only if it was playing before. A user pause is retained during navigation. Direct story links wait for the sound button tap. Playback failure never blocks navigation. No external music service or credentials are required.
