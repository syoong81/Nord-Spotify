# Porting notes: Nord on Spotify 1.3.x

State as of 2026-12-15, tested on Spotify 1.3.13.2972 (and 1.3.12.2781 and 1.3.9.2055 before it) with Spicetify 2.46.7
(Windows, free account).

## Working (verified in the live client)

- Startup, cold start, all main pages (home, Liked Songs, playlist, album, artist, search, lyrics, podcast, preferences).
- Window controls cover, colours, full-page banner, lyrics page, cards, track lists (incl. selected and playing row), player bar.
- Settings menu: cog, Immersive View button and close button with real mouse clicks.
- Colour schemes: select, create, edit with live preview, save, delete; all four dynamic colour modes.
- Custom font and font size, window-controls editor, every banner option, banner repositioning by scroll wheel.
- Snippets: Minimalistic Library X, hover timestamp, hide home recommendations, hide similar songs,
  hide page details, hide Liked Songs, centred lyrics.
- Shortcuts: Quick Search (Ctrl+Space) and Search (Ctrl+/), on and off. Right-click cog to reload.
- Backup to clipboard or file, restore from clipboard or file, Reset Settings.
- What's New page, `Change Page's Banner On Song Change` (real playback).
- Add-ons: Lyrics Plus, New Releases, Marketplace, and the Marketplace installs Adblock, Shuffle+ and Beautiful
  Lyrics. Rechecked 2026-12-04 on 1.3.12 after removing the hand-installed add-ons (see below): only these load,
  with no add-on errors at startup.

## Removed because Spotify no longer supports them

- "Stock UI" mode and the Library X / Stock switch.
- Auto Expand Library X (the Home/Search box it hid moved to the top bar).
- Redo shortcut (sp://desktop/v1/redo is gone).

## Hand-installed add-ons removed (2026-12-04)

The three add-ons installed by hand rather than through Marketplace were taken out of Spicetify's `extensions` list
(`spicetify config extensions <file>-`, then `spicetify apply`). Their files are still in
`%APPDATA%/spicetify/Extensions`, so any of them can be switched back on with `spicetify config extensions <file>`.

- Sort By Play Count (Tetrax-10, archived): two problems on Spotify 1.3.12.
  - Any right-click crashed the main view ("Something went wrong" until a reload), and its own "Sort by" menu entries
    never appeared. It copies `Spicetify.URI.Type` as soon as `Platform` and `React` exist (about 250 ms in), but
    1.3.12 only sets `URI.Type` at about 790 ms, so its context-menu check threw inside Spicetify's menu code. A local
    patch (wait for `Spicetify.URI?.Type` in the startup loop, line 11) fixed this; the unpatched file is kept as
    `sortByPlayCount.js.orig`.
  - Sorting itself still fails with "resolver not found". It fetches play counts through internal endpoints Spotify
    no longer serves (`sp://core-playlist/v1/...`, `wg://album/v1/album-app/...`, `wg://artist/v1/...`), so it would
    need rewriting against current APIs.
- Spotify Genres (Tetrax-10, archived): reads `Player.data.track` (now `data.item`), so it threw at startup and on
  every song change and never showed genres. Nord's styles for it were already removed.
- SleepTimer (p0rtL): no known problem; it loaded and worked. Removed with the others.

## Still to do

1. **Add-on bugs (not Nord's):**
   - Beautiful Lyrics: currently does nothing. Its Marketplace script is only a loader that fetches the extension
     from `extensions.socalifornian.live`, and that domain no longer exists (NXDOMAIN on public DNS, 2026-11-22). The
     repo's last commit was 2025-11-05. Nord now switches its Beautiful Lyrics mode on only when the extension really
     loads, so nothing changes until it comes back.
2. **Untested:** macOS and Linux, Premium accounts, Beautiful Lyrics actually running.

## Done since the first pass

- Spotify 1.3.13.2972 (2026-12-15): Spicetify was already re-applied after the update. No Nord changes needed: the
  selector audit lost nothing against 1.3.12 (169 live rules, up from 165); all 19 settings toggles, the snippets,
  Immersive View, track right-click, the three custom app pages and the Marketplace add-ons work; all four Dynamic
  modes give the same colours as on 1.3.12.
- Spotify 1.3.12.2781 (2026-12-03): Spotify's update removed Spicetify; `spicetify backup apply` put it back. Nord,
  all add-ons and the three custom apps load; settings toggles, snippets, Dynamic colours and page styling check out.
  A selector audit found no rule lost to the update (the misses were state-dependent: shuffle/repeat off, no friend
  activity rows).
- Startup and song-change robustness (2026-12-03), each reproduced first in the live client:
  - With no track loaded (fresh install, cleared player) Nord never started: no Settings button, no banner. It now
    waits up to 3 s for Spotify to restore a track, then carries on and picks the track up on the first song change.
  - An ad (no album) on song change threw in `uriToUID`, skipping the banner and Dynamic colours for that item. The
    banner now keeps its current image. Podcast episodes were fine (their `album_uri` is the show).
  - In Nord Dynamic, a failed colour lookup reset the whole scheme to Spotify's black (`#121212`) and threw. The
    current colours are now kept until the next successful lookup.
- Beautiful Lyrics detection (2026-11-22): Nord looked for `beautiful-lyrics.js` within about a second of startup,
  but the script is now `beautiful-lyrics.mjs`, Marketplace injects it about 1.2 s in, and it is only a loader. Nord
  now waits up to five minutes for the stylesheet the loader adds once the real extension loads
  (`link[href*="beautiful-lyrics"]`), then turns on `nord-beautifulLyrics` and rechecks the banner straight away.
  Tested in the live client: with Beautiful Lyrics' server gone, the mode stays off and `/lyrics` keeps its banner;
  with the stylesheet simulated, the mode turns on, the banner hides on `/lyrics` at once and comes back elsewhere.
- Cleanup (2026-11-22): removed every selector whose class or id appears nowhere in Spotify 1.3.9, the installed
  add-ons or Nord's code (`node dev/tools/deadtokens.cjs`), after a live audit confirmed none of them matched anything
  (`audit.mjs` with the old build installed, then `removedlive.mjs`). user.css went from 62.6 KB to 37 KB. Also gone:
  the styles for Spotify Genres, Sleep Timer, Playlist Filter and Queue Time, the settings menu's Discord link, an
  unused CheckBox component and popup handler, and unused images. The six dead selectors left are Marketplace and
  Sort by Play Count rules that may still match versions of those add-ons. ESLint's quotes rule now allows single
  quotes that avoid escapes, so it agrees with Prettier.
- Add-ons (2026-11-18): Lyrics Plus, New Releases (both bundled with Spicetify) and Marketplace tested in the live
  client; all pick up Nord's styling with nothing broken. Settings menu font tutorial link points at the README's
  Custom Fonts section. Beautiful Lyrics (installed from Marketplace) draws its own lyrics page over Nord
  without clashing; only checked on a song with no lyrics.
- `Change Page's Banner On Song Change` tested with real track skips (volume at 0): on, a playlist page's banner
  switches to the new song's album art; off, it stays. Home shows the song art, and returning to the playlist
  restores its own image.
- What's New (`/content-feed`) checked with a populated feed: chips, release rows, buttons and text follow the
  scheme. The grey gradient behind each cover is Spotify's own (`--spice-button-disabled` to `--spice-main`),
  so it follows the scheme too; left as is.
- CI: one `Build` workflow on `main` (Node 26 LTS) lints, runs `npm run build-repo` and fails if the committed `Nord/`
  differs from the build. The old `dist` deploy and auto-format commits are gone. Still run `npm run build-repo`
  before committing.
- Fork links: manifest, install scripts, README, issue template and the settings menu links (Like on GitHub,
  How to Reposition Banners, custom font tutorial) point at syoong81/Nord-Spotify `main`. Discord and Stock UI
  sections removed from the README. Verified in the live client.
- Progress bar sized and coloured through Spotify's own variables (`--progress-bar-height` etc.).
- Player bar: bare play button, no dots under active buttons, shuffle coloured when on. The like button keeps
  the scheme accent colour.
- Lyrics: non-active lines are blurred again. `src/features/lyricsBlur` learns the active line's generated
  class at runtime (the only opaque line) and injects the rule; unsynced lyrics are left sharp.
- Hide Windows Controls on/off, colour scheme export/import via clipboard: tested, working.
- Nord Dynamic: all four modes tested. "Dark Vibrant" and "Light Vibrant" used to give the same colour as
  "Atmosphere" (fixed 2026-12-04, see below).
- Dynamic Dark/Light Vibrant (2026-12-04): `Spicetify.colorExtractor` returns null for everything. Spotify blocked the
  `spclient.wg.spotify.com/colorextractor/v1/extract-presets` endpoint it calls (requests fail with "Failed to fetch";
  spicetify/cli#3573, closed as not planned). Its replacement, `Spicetify.extractColorPreset`, wraps the same
  `fetchExtractedColors` query Atmosphere uses, which has only raw, dark and light colours and no vibrant presets. So
  both vibrant modes fell back to Atmosphere's colour. Nord now picks the vibrant colours from the cover itself
  (64×64 sample, the usual Palette/node-vibrant scoring: saturation ≥ 0.35, target lightness 0.26 dark / 0.74 light,
  weighted by how much of the cover the colour covers), falling back to Spotify's colours if the cover can't be read.
  Retested on 1.3.12 with four covers: all four modes now give different colours, with no errors.
- Search category chips (also on What's New), context menu, playlist filter box, playlist header creator link,
  Quick Search box, confirm dialogs: selectors repointed to current hooks.
- Full-banner headers: short titles no longer wrap mid-word; Spotify's doubled "•" separator is hidden.

## Things learned

- Spotify's top bar and some page elements are window drag regions. Anything clickable placed over them
  needs `-webkit-app-region: no-drag`, and scripted `.click()` calls do not reveal the problem; test with
  real mouse clicks.
- `Spicetify.React` / `ReactDOM` are undefined when the bundle is first evaluated; look them up lazily
  (`src/shims/react.js`).
- Stable hooks that worked: `data-encore-id`, `data-testid`, `aria-selected`, and
  `[style*="--lyrics-color-active"]` for the lyrics page. Spicetify's `css-map.json` is out of date for 1.3.9.
- Mousetrap only replaces a binding when the combo text matches exactly (`mod+/`, not `ctrl+/`).
- Chromium freezes CSS transitions and throttles timers while the Spotify window is hidden or covered
  (`document.visibilityState === "hidden"`). Computed colours then read as their pre-transition value, and
  scripted tests with waits can stall. Keep the window visible, or set `transition: none` before measuring.
- Git Bash rewrites arguments that start with "/" into Windows paths, so `node goto.mjs /genre/...` navigates to
  `/C:/Program Files/Git/genre/...`. Export `MSYS_NO_PATHCONV=1` before passing routes.
- An occasional "Something went wrong" right after a reload comes from Spotify's home-chips module racing
  Spicetify's wrapper (`Cannot read properties of undefined (reading 'call')`); a second reload clears it.
- `spicetify apply` restarts Spotify without the debug port. Restart it with `sh dev/tools/coldstart.sh` afterwards.
- Spotify 1.3.9 removed `Spicetify.Player.data.track`; the current track is `Player.data.item`. Extensions that
  still read `.track` (e.g. Spotify Genres) break.
- Spicetify profile-menu submenus open on hover, not click. Scripted tests need pointer events, and a menu left open
  is closed by a real click elsewhere (`dev/tools/realclick.ps1`), not a synthetic Escape.
- `spicetify config <key>` with more than one key treats them as key/value pairs and changes the config
  (`spicetify config extensions custom_apps` added `custom_apps` as an extension). Read `config-xpui.ini` instead.
- The first button on the right of the player bar is Shuffle+ (when installed); clicking it shuffles the context and
  starts playback, so test scripts must not click player-bar buttons by position.
- A substring check on a class name can miss classes built at runtime (react-dropdown's `Dropdown-placeholder` is
  `baseClassName + "-placeholder"`), so pair the token check with a live audit before deleting.
- Spotify updates replace `xpui.spa` and remove Spicetify. Run `spicetify backup apply` afterwards.
- `Spicetify.GraphQL.Request` is a getter; to stub it in a test, use `Object.defineProperty`, not assignment.
- To simulate an empty player, `Page.addScriptToEvaluateOnNewDocument` a hook that keeps redefining
  `Spicetify.Player.data` with a getter (Spicetify reassigns the property during startup).
- Spotify 1.3.12 dropped `data-testid="tracklist-row"`; track rows are `[role=grid] [role=row]`.
- Marketplace keeps its installed list in `Spicetify.LocalStorage`, not `localStorage`; to see what's loaded, check
  `document.scripts`.
