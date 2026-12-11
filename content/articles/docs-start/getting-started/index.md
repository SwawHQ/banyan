---
title: 01 Run the site locally
date: 2026-12-10
lastmod: 2026-12-10
url: p/getting-started/
description: Preview the ShyComet starter locally, then build your site for publication.
---

## Open the site folder

If you have extracted the starter, open a terminal in the folder that contains `hugo.toml`. On Windows, use PowerShell.

Need the starter? Download `shycomet-starter-vX.Y.Z.zip` under **Assets** on the [latest release page](https://github.com/SwawHQ/shycomet/releases/latest). Extract the whole ZIP into a new folder, including the hidden `.agents/` folder.

## Preview the home page

Stay online for the first run. The launcher downloads missing tools as needed, such as Hugo, Node.js, Git, or GitHub CLI.

| System | Command |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd server` |
| macOS / Linux | `sh ./shyc server` |

Open the URL printed in the terminal (default `http://localhost:5678/`) to see the home page. Each language has its own home page file. Try editing the English welcome message in `content/home/index.md`. Save it and open the English home page to see the change.

Visit [Swaw](https://swaw.com/) or [ShyComet](https://shycomet.com/) to see the author’s sites.

Press **Ctrl+C** to stop the preview.

## Build the site

| System | Command |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd build` |
| macOS / Linux | `sh ./shyc build` |

The built site is in the `public/` folder at the project root. See [Publish the site (Chinese)](https://shycomet.com/zh/p/deploying/) for deployment steps.

## Next steps

For a new site, continue with [02 Configure your site (Chinese)](https://shycomet.com/zh/p/site-configuration/), then follow [03 Write your first article (Chinese)](https://shycomet.com/zh/p/first-article/). To upgrade an existing site, follow the [upgrade guide (Chinese)](https://shycomet.com/zh/p/upgrading/).

To edit the theme source, clone the [ShyComet repository](https://github.com/SwawHQ/shycomet) and follow the [local development guide (Chinese)](https://shycomet.com/zh/p/local-development/).

The `shyc` command supports Windows x64, Linux x64, and macOS x64/ARM64. On Linux, you need `sh`, basic system utilities, `curl`, `tar`, and `sha256sum`.
