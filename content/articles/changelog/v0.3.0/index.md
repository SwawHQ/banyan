---
title: v0.3.0
url: p/v0.3.0/
description: The ShyComet rename, starter packages and site upgrade tools.
date: 2026-12-08
lastmod: 2026-12-08
---

- The project is now ShyComet. Use the `shyc` command and the `shycomet-helper` site maintenance Skill.
- Run `shyc help upgrade` or `shyc upgrade/guide` from a target starter outside the old site to follow `step00` through `step18`. Preflight and tool checks accept `--baseline` to compare tasks with the old official source. Preflight detects prerelease downgrades. The configuration step resolves the starter Module pin and compares it with the site’s go.mod requirement. Upgrade checks honor disabled language settings and flag ignoreFiles expressions that require Hugo evaluation. The delivery guide covers site policy.toml overrides. Layout checks read YAML, TOML and JSON front matter. The custom inventory lists independent tools under `.agents/`. Preflight distinguishes local directory replacements from versioned Module replacements. Content and dictionary checks skip disabled languages. Content scans use the directories of enabled languages for page discovery. Page and template checks follow mount order when files share a target path. Interrupted shortcode scans report the source line. Content scans accept `disableWatch` and flag filtered mounts for separate review. Upgrade checks include `.md`, `.mdown` and `.markdown` pages, single-file content mounts and custom template mounts. Shortcode reports list the template paths for language and output format variants. Inline shortcodes (`.inline`) are flagged for review. Shortcode checks scan the page body, recognize site overrides and Hugo built-ins, accept percent and greater-than signs in arguments, and detect unescaped calls in Markdown code blocks and inline code. Repeat `--content` during preflight, layout and shortcode checks to select the original Markdown directories.
- When upgrading, copy the root launchers, `.agents/shyc/` and the ShyComet Skill from the same project tag.
- Run `shyc deploy/release` to generate the starter ZIP before publishing the project tag. Use shyc from the target Git worktree for releases and tagged ZIPs.
- The reference site uses UTC for dates and archive boundaries without an explicit time zone.
- The Module supplies an archetype for each page layout, SVG icon library, three palettes, web app manifest template and robots.txt template. Sites can override each file at the same path.
- Create articles with `--kind page-article-rss`. Set each Powered by translation to `page-powered-by`. Remove calls to `site-status`, `prefetch-debug-controls`, `prefetch-debug-links` and `prefetch-debug-state`, and translate `params.diagnostics` from the page archetype.
- The Powered by page keeps the ShyComet logo when the site changes its favicon.
- Sites can disable the web app manifest with `params.manifest.enabled = false` in `hugo.toml`. Use `apple-touch-icon.png` for the Apple touch icon and `pwa-192.png`, `pwa-256.png`, and `pwa-512.png` for the default manifest.
- Replace `assets/site/avatar.github.svg` to update the GitHub avatar in all languages.
- Interface dictionaries now use the site-root `i18n/` directory and one `key = "text"` entry per line.
- Deployment switches and the SW content check interval now use `assets/deploy/settings.toml`. Site redirects use `assets/deploy/redirects.toml`. The Module supplies the default cache and prefetch policy.
- Declare downloads in `assets/deploy/external-resources.toml`. Run `shyc sync/resources` to download them. Add `--force` to replace existing files.
- Replace `centered-image` with Markdown such as `![View](photo.jpg)`. The image follows the article’s standard alignment and sizing.
- Replace each `home-art` bundle call with `art-wind` and move the translated wind settings into its JSON body. Use ordinary Markdown for a text-only home.
- Replace `page-home` with `page-root-navigation` at each language root and `page-content-only` for the Home entry. The root opens with only navigation. In `content/home/index*.md`, set `page_heading: true` on the wind scene that supplies the page heading.
- Activate a selected navigation entry to return to its list. A partially visible column slides into alignment when the shorter canvas reaches its end. Opening the link in a new tab still opens the entry.
- Starter packaging prepares its tools on first use. Windows tool installation can extract files under long paths.
