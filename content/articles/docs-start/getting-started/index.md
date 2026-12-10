---
title: 01 Run the site locally
date: 2026-12-10
lastmod: 2026-12-10
url: p/getting-started/
description: Download the ShyComet starter, prepare the tools, and preview and build your site locally.
---

Start here to set up a new site. You maintain its content and configuration. The ShyComet theme supplies the layouts, and the companion Skill provides the tools and checks.

## Before installation

ShyComet supports Windows x64, Linux x64, and macOS on Intel and Apple silicon. Keep an internet connection for the first run. The launcher reuses compatible tools, downloads missing ones, and prepares a supported version of Hugo (minimum 0.168.0). On Linux, you need `sh`, basic system utilities, `curl`, `tar`, and `sha256sum`. On macOS, the built-in tools are sufficient to get started.

## Download the starter

1. Open the [latest release](https://github.com/SwawHQ/shycomet/releases/latest). Under **Assets**, download `shycomet-starter-vX.Y.Z.zip`. X.Y.Z is the release version.
2. Extract the entire ZIP into a new folder, including the hidden `.agents/` directory. If you use more than one operating system, extract a separate copy on each so it has its own tools directory.
3. Open a terminal in the folder that contains `hugo.toml`. On Windows, use PowerShell. Run the remaining commands from this folder.

To upgrade an existing site, extract the starter outside the existing repository. From the starter folder, run `.\shyc.cmd help/en upgrade` on Windows or `sh ./shyc help/en upgrade` on Linux and macOS. Follow the [upgrade guide (Chinese)](/zh/p/upgrading/) on an upgrade branch in the existing repository.

## Prepare the tools

Define the `shyc` shortcut in your current terminal. In Windows PowerShell, use:

```powershell
function shyc { & .\shyc.cmd @args }
```

On Linux and macOS, use:

```sh
shyc() { sh ./shyc "$@"; }
```

Define the shortcut again when you open a new terminal. Run these commands in order to check the Hugo version, prepare the Skill dependencies, and check the site:

```text
shyc base/hugo version
shyc base/packages/ensure
shyc doctor
```

## Preview the site

Run `shyc server` and open the URL printed in the terminal (default `http://localhost:5678/`). Check the home page and navigation, then open the search page. A fresh starter has no articles to search yet.

The preview includes drafts. Hugo rebuilds the pages when you save content. The search index is generated at startup, so restart the preview after editing articles to update the results. Press **Ctrl+C** to stop the preview.

If the default port is busy, run `shyc server -p 13241`. To preview the site on a phone on the same network, run `shyc server/lan`.

## Build the site

Run `shyc build` to generate the production site and search index. The production build skips drafts. Open the output folder, `public/`, and check that it contains `index.html`. For deployment steps, see [Publish the site (Chinese)](/zh/p/deploying/).

Both `shyc server` and `shyc build` use the theme version pinned in `go.mod`. To edit the theme source, use the full repository and follow [Local development (Chinese)](/zh/p/local-development/).

## Next steps

Continue with [02 Configure your site (Chinese)](/zh/p/site-configuration/), then add content with [03 Write your first article (Chinese)](/zh/p/first-article/).
