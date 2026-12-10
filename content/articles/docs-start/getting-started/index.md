---
title: Installation and quick start
date: 2026-12-10
url: p/getting-started/
description: Download the ShyComet starter, preview it on your computer, and build a static site.
---

## Download the starter

1. Open the [latest release](https://github.com/SwawHQ/shycomet/releases/latest). Under **Assets**, download the file named `shycomet-starter-vX.Y.Z.zip`, where X.Y.Z is the release version.
2. Extract the entire ZIP into a new folder, including the hidden `.agents` directory.
3. Open a terminal in the folder that contains `hugo.toml`. On Windows, use PowerShell.

The starter supports Windows x64, Linux x64, and macOS on Intel and Apple silicon. Keep an internet connection for the first run so the launcher can download missing tools and the theme. On Linux, make sure `sh`, `curl`, `tar`, and `sha256sum` are available.

## Preview the site

On Windows, run:

```powershell
.\shyc.cmd server
```

On Linux or macOS, run:

```sh
sh ./shyc server
```

Open the local URL printed in the terminal. The default is `http://localhost:5678/`. Select **Search** on the home page to open the search screen. The starter has no articles to search yet. Keep the terminal open while you browse. Press **Ctrl+C** to stop the preview.

If the port is busy, add `-p 13241` to the preview command and open the new URL printed in the terminal.

## Build the site

From the same folder, run the command for your platform.

**Windows**

```powershell
.\shyc.cmd build
```

**Linux or macOS**

```sh
sh ./shyc build
```

The `public/` folder now contains the static site. Check that `public/index.html` exists before uploading the folder to your host.

[Read this guide in Chinese](/zh/p/getting-started/).
