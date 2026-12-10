---
title: 01 在本地运行站点
date: 2026-11-06
lastmod: 2026-12-10
url: p/getting-started/
description: 下载 ShyComet 参考包，准备工具，在本机预览并构建站点。
---

本篇从一个新站点开始。你维护站点内容和配置，ShyComet 主题提供布局，配套 Skill 提供工具和检查命令。

## 安装前

支持 Windows x64、Linux x64 和 macOS x64/ARM64。首次运行请保持联网。启动程序会复用兼容的工具，下载缺少的工具，并准备主题所需的 Hugo 版本（最低 0.168.0）。Linux 需有 `sh`、基础系统工具、`curl`、`tar` 和 `sha256sum`。macOS 可直接使用系统自带工具。

## 取得站点

1. 打开[最新发布页](https://github.com/SwawHQ/shycomet/releases/latest)，在 **Assets** 中下载 `shycomet-starter-vX.Y.Z.zip`。文件名中的 X.Y.Z 是版本号。
2. 将整个参考包解压到新目录，保留隐藏目录 `.agents/`。在不同操作系统上使用时，请分别解压，各用自己的工具目录。
3. 在含有 `hugo.toml` 的目录打开终端。Windows 使用 PowerShell。后续命令都在这个目录运行。

如果要升级已有站点，请把参考包解压到旧仓库之外。从参考包目录运行 `.\shyc.cmd help/zh upgrade`（Windows）或 `sh ./shyc help/zh upgrade`（Linux、macOS），再按[升级指南](/zh/p/upgrading/)在旧站的升级分支上操作。

## 准备工具

在当前终端定义 `shyc` 简称。Windows PowerShell 使用：

```powershell
function shyc { & .\shyc.cmd @args }
```

Linux 和 macOS 使用：

```sh
shyc() { sh ./shyc "$@"; }
```

新开终端时，再定义一次简称。依次运行以下命令，确认 Hugo 版本、准备 Skill 依赖并检查站点：

```text
shyc base/hugo version
shyc base/packages/ensure
shyc doctor
```

## 本地预览

运行 `shyc server`，打开终端显示的网址（默认 `http://localhost:5678/`）。检查首页和导航，再打开搜索页。新参考包里还没有可供搜索的文章。

预览包含草稿。保存内容后，Hugo 会重新构建页面。搜索索引在启动时生成，修改文章后请重启预览以更新搜索结果。按 **Ctrl+C** 停止预览。

默认端口已被占用时，运行 `shyc server -p 13241`。如需用同一局域网内的手机预览，运行 `shyc server/lan`。

## 构建站点

运行 `shyc build` 生成正式站点和搜索索引。正式构建跳过草稿。打开输出目录 `public/`，确认其中有 `index.html`。上线步骤见[发布站点](/zh/p/deploying/)。

`shyc server` 和 `shyc build` 使用 `go.mod` 固定的主题版本。如需修改主题源码，使用完整仓库并参阅[本地开发](/zh/p/local-development/)。

## 下一步

继续阅读[02 设置自己的站点](/zh/p/site-configuration/)，再按[03 写第一篇文章](/zh/p/first-article/)添加内容。
