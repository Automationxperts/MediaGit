# Mediagit

A browser extension that opens repository media in a dedicated gallery tab. It uses unauthenticated public read APIs to recursively list GitHub.com and GitLab.com repository media; Bitbucket.org and Gitea.com continue to use links rendered on the open page. It does not use tokens, OAuth, a server, analytics, or telemetry.

The interface and browser action use Mediagit branding, with links to the [Mediagit repository](https://github.com/Automationxperts/MediaGit), [AutomationXpert on GitHub](https://github.com/automationxpert), [AutomationXpert on GitLab](https://gitlab.com/automationxpert), and [aswinmahesh.is-a.dev](https://aswinmahesh.is-a.dev).

## Requirements and browser targets

- Node.js 20+ and npm 10+
- Chrome 116+, Microsoft Edge 116+, or Brave based on Chromium 116+: use `npm run build:chrome`.
- Firefox 140+ (desktop) / 142+ (Android): use `npm run build:firefox`.

Both Chromium-family browsers share the Chrome Manifest V3 package. Firefox uses the same UI and parser bundle with a Gecko extension ID and minimum version in its manifest. The extension uses the `chrome.*` WebExtensions namespace, supported by current Firefox, and avoids background-worker and toolbar API differences. Firefox and Chromium have distinct extension CSP/host policy behavior; each build is emitted separately and should be loaded and checked in its target browser.

These are build targets, not runtime-certified browser claims: this workspace has no installed browser for extension smoke testing. Use the manual checklist below in each browser before relying on page/session behavior.

## Build, test, and install

```sh
npm install
npm test
npm run typecheck
npm run build
```

Build outputs are `chrome-extension/` and `firefox-extension/`.

- **Chrome / Edge / Brave:** open the browser's extensions page, enable developer mode, choose **Load unpacked**, and select `chrome-extension`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `firefox-extension/manifest.json`. For permanent distribution, sign/package the Firefox build through the appropriate Firefox add-on process.

Open a supported repository page, then use the extension toolbar icon and choose **Open gallery**. GitHub/GitLab public repositories are listed through their APIs; the other supported providers and API fallbacks use links rendered in the current folder. Use the settings link in the toolbar popup or gallery to customize appearance.

### Packaged builds and GitHub releases

To build distributable archives locally:

```sh
npm run package
```

This rebuilds both extensions and writes `release/mediagit-chrome-v<version>.zip` and `release/mediagit-firefox-v<version>.zip`, with `manifest.json` at each archive's root (no wrapping folder). The same archives can be unzipped and loaded unpacked, or uploaded directly to the Chrome Web Store.

Releases are automated by [`.github/workflows/release.yml`](.github/workflows/release.yml). Every push to `main` runs the tests and type check, stamps a release version into `package.json` and both manifests, builds both extensions, verifies the archives, and publishes a GitHub Release containing the two zips and `SHA256SUMS.txt`.

Versioning:

- Format is `YY.M.D` in Asia/Kolkata, for example `26.11.28` for a push on 28 November 2026.
- The first release is seeded from the `package.json` version, so the series starts at `v26.11.11`.
- A second release on the same day becomes `26.11.28.2`, then `.3`, and so on. Chrome and Firefox accept up to four numeric components, so this stays valid.
- The workflow refuses to publish when the computed version is not newer than the latest `v*` tag.

To force a version or test without publishing, run **Actions → Release → Run workflow**: set `version` to an explicit value such as `26.11.11`, or enable `dry_run` to build and upload workflow artifacts only.

The `release/`, `chrome-extension/`, and `firefox-extension/` folders are ignored by Git. Committing built archives would bloat the repository and duplicate generated files; release assets keep downloads versioned without adding them to history.

Firefox note: a zip alone is not installable permanently in release Firefox. Submit the Firefox build to [addons.mozilla.org](https://addons.mozilla.org/developers/) for signing, then distribute the signed `.xpi`. The zip is still useful for temporary loading through `about:debugging`.

## Project website (GitHub Pages)

The static project site is in `docs/`. It uses local assets and CSS, needs no site generator or remote scripts, defaults to the system color theme, and supports a saved Light/Dark/System choice. It is designed to work from a GitHub Pages project subpath.

To publish it, push the repository to GitHub, then open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select the branch containing `docs/`, choose the `/docs` folder, and save. GitHub will show the published URL in the Pages settings when deployment is ready.

## Permissions

- `activeTab`: temporarily access the active tab only after the user opens the extension popup.
- `scripting`: inject the bundled, local scanner into that tab for a one-time DOM read.
- `storage`: keep gallery snapshots in browser-session extension storage and optional preferences in local extension storage so the dedicated tab can render them.
- `host_permissions`: `api.github.com` and `gitlab.com` are used for unauthenticated public repository listings. API requests omit browser credentials; private repository access is not attempted. The manifest CSP also allows media only from `github.com`, `raw.githubusercontent.com`, `gitlab.com`, `bitbucket.org`, and `gitea.com` as appropriate.

The page scanner reads rendered link text and URLs only. Public repository listings are fetched from GitHub/GitLab read APIs without cookies or credentials; media file contents are not downloaded by the scanner. Query strings and fragments are stripped before repository URLs are stored. No remote scripts or code are loaded. Gallery snapshots are held in browser-session extension storage and are cleared when the browser session ends; saved preferences use extension-local storage and can be disabled in settings.

## Supported pages and behavior

- **GitHub.com:** recursively lists media in public repositories through the GitHub read API. If the API is unavailable, the gallery falls back to media links rendered in the current folder. Very large or truncated API trees are labeled as partial.
- **GitLab.com:** recursively lists media in public projects through the GitLab read API, including paginated results. If the API is unavailable, the gallery falls back to media links rendered in the current folder.
- **Bitbucket.org:** repository routes containing Bitbucket's `/src/<ref>/` paths and corresponding rendered file links, converted to `/raw/` media URLs.
- **Gitea.com:** repository routes containing Gitea's `/src/branch/<ref>/`, `/src/tag/<ref>/`, `/src/commit/<ref>/`, or legacy `/src/<ref>/` paths, converted to `/raw/` media URLs.
- **Self-hosted GitLab and Gitea:** not enabled in this build. The provider parsers are isolated so host configuration, CSP, and validation can be added later.
- Images: PNG, JPEG, GIF, WebP, SVG, and AVIF. Video: MP4 and WebM, using native browser playback where the browser supports the codec and provider response. A repository link remains available to open or download a video when inline playback fails. Recognized but unsupported preview formats are listed with a link to the repository file.
- Filtering, filename search, lazy image thumbnails, adjustable density, light/dark/system themes, and keyboard-operated lightbox navigation are available. More than 30 matching files enables 30/50/100/150/200/500/All pagination. Choosing All for more than 1,000 matching files asks for confirmation because rendering a very large grid may slow the browser. Slideshow navigation spans all filtered matches across pages.
- The lightbox supports timed slideshows with 3/5/8/10-second intervals, optional looping, keyboard controls, and fullscreen mode. The settings page restores the current gallery/theme when returning.
- Project branding links to [aswinmahesh.is-a.dev](https://aswinmahesh.is-a.dev), the [AutomationXpert GitHub profile](https://github.com/automationxpert), and the [AutomationXpert GitLab profile](https://gitlab.com/automationxpert).
- GitHub/GitLab repository-wide results are limited by public API availability and rate limits. The gallery labels partial or fallback results rather than implying it found every file. Bitbucket/Gitea continue to show links rendered in the currently open folder and do not recursively traverse repositories.

### Limitations and private repositories

GitHub and GitLab API listings are unauthenticated and public-only. If those APIs are unavailable, the extension can display only files whose links are present in the current page DOM; pagination, virtualized listings, collapsed content, unusual markup, and site redesigns can limit fallback discovery. Bitbucket and Gitea use this DOM-only behavior by design.

The extension does not obtain credentials or bypass access controls. Public API requests explicitly omit credentials, so private GitHub/GitLab repositories fall back to media links visible in the current page. A media preview request may not be authorized in an extension tab even if the repository page is signed in, depending on browser cookie policies and provider behavior. Repository links open in the user's existing browser session.

## Troubleshooting

- **Unsupported page:** navigate to a GitHub.com, GitLab.com, Bitbucket.org, or Gitea.com project/file-list page and open the toolbar popup again.
- **No media found:** on GitHub/GitLab, check the scan notice for API/rate-limit or private-project fallback details. On Bitbucket/Gitea, ensure media files are visible in the current folder and that the file list has finished rendering.
- **A thumbnail or video fails:** use its repository link. The provider may require a page navigation/session check or the browser may not support that codec.
- **Blank/expired gallery:** return to the repository and reopen the gallery. Extension storage may have been cleared or restricted.
- **Build/test issue:** use Node.js 20+ and reinstall dependencies with `npm install`.

## Manual test checklist

Run on each listed browser family after installing the corresponding build:

- [ ] GitHub public repository root and nested folder with images and videos: correct repository/ref/folder, search, type filter, density, lightbox, return link.
- [ ] GitHub empty folder, non-repository page, unsupported media and broken media URL: helpful state, no crash, file/repository link available.
- [ ] GitLab public project root and nested `/-/tree/<ref>/<folder>` page with images and videos: correct metadata and previews.
- [ ] GitLab empty folder, non-project page, unsupported media and broken media URL: helpful state and working repository link.
- [ ] Bitbucket public repository root and nested `/src/<ref>/<folder>` page with images and videos: correct metadata, raw previews, and return link.
- [ ] Gitea public repository root and nested `/src/branch/<ref>/<folder>` page with images and videos: correct metadata, raw previews, and return link.
- [ ] GitHub and GitLab public repositories with nested folders and more than 100 media files: verify recursive discovery, GitLab API pagination, search, and repository-wide scope indicator.
- [ ] GitHub/GitLab private repositories, API errors, rate limits, and truncated trees: verify explicit notice and current-folder fallback or partial-results messaging without a false complete indicator.
- [ ] More than 30 files: page-size choices, previous/next, final partial page, All, and search/filter reset to page one; confirm the warning before rendering more than 1,000 files.
- [ ] GitHub private repository in a signed-in session: scan and follow media links; record whether inline media loads in the target browser. Do not treat an untested result as support.
- [ ] GitLab private project in a signed-in session: scan and follow media links; record whether inline media loads in the target browser. Do not treat an untested result as support.
- [ ] Bitbucket and Gitea private repositories in a signed-in session: scan and follow media links; record whether raw media loads in the target browser. Do not treat an untested result as support.
- [ ] Theme selection and return-to-gallery behavior, including the remember-off session setting.
- [ ] Slideshow play/pause, 3/5/8/10-second interval, loop/non-loop end behavior, previous/next, Space, and fullscreen/exit; arrow keys navigate images but seek when video controls are focused.
- [ ] GIF/video inclusion toggles, keyboard focus, Escape/arrow lightbox controls, and narrow window layout.

## Development

- Provider-specific extraction lives in `src/providers/github.ts`, `src/providers/gitlab.ts`, `src/providers/bitbucket.ts`, and `src/providers/gitea.ts`.
- URL/extension validation, settings normalization, and shared types live under `src/shared/`.
- The one-time injected scanner is bundled to `scan.js`; the popup invokes it with `activeTab` and `scripting` rather than installing a continuously running content script.
- `scripts/package.mjs` zips the built extension folders into versioned archives under `release/` for GitHub release assets.
- `scripts/stamp-version.mjs` writes and verifies the release version across `package.json` and both manifests; the release workflow uses it before building.
- Automated tests cover provider detection and DOM extraction, public API pagination/recursive result mapping and fallback states, URL and media validation, settings persistence/normalization, and gallery keyboard/video/large-grid interactions. These tests do not replace manual browser testing in the checklist above.
