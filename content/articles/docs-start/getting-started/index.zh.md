---
title: 01 在本地运行站点
date: 2026-11-06
lastmod: 2026-12-10
url: p/getting-started/
description: 解压 ShyComet 参考包，在本机预览首页，再构建可发布的站点。
---

## 打开站点目录

如果你已经解压了参考包，直接在含有 `hugo.toml` 的目录打开终端。Windows 使用 PowerShell。

还没有参考包？从[最新发布页](https://github.com/SwawHQ/shycomet/releases/latest)的 **Assets** 下载 `shycomet-starter-vX.Y.Z.zip`，完整解压到新目录，保留隐藏目录 `.agents/`。

## 预览首页

首次运行请保持联网，启动程序会按需下载系统缺少的工具，如 Hugo、Node.js、Git 或 GitHub CLI。

| 系统 | 命令 |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd server` |
| macOS / Linux | `sh ./shyc server` |

在浏览器中打开终端显示的网址（默认 `http://localhost:5678/`），即可看到首页。每种语言都有自己的首页文件。试着修改中文首页 `content/home/index.zh.md` 中的欢迎语，保存后打开中文首页查看效果。

要预览作者的站点：[Swaw](https://swaw.com/) 或 [ShyComet](https://shycomet.com/)

按 **Ctrl+C** 停止预览。

## 构建站点

| 系统 | 命令 |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd build` |
| macOS / Linux | `sh ./shyc build` |

构建后的站点位于项目根目录下的 `public/`。上线步骤见[发布站点](https://shycomet.com/zh/p/deploying/)。

## 下一步

新站点可继续阅读[02 设置自己的站点](https://shycomet.com/zh/p/site-configuration/)，再按[03 写第一篇文章](https://shycomet.com/zh/p/first-article/)添加内容。升级已有站点时，按[升级指南](https://shycomet.com/zh/p/upgrading/)操作。

要修改主题源码，请克隆 [ShyComet 仓库](https://github.com/SwawHQ/shycomet)，按[本地开发指南](https://shycomet.com/zh/p/local-development/)预览和构建。

`shyc` 命令支持 Windows x64、Linux x64 和 macOS x64/ARM64。Linux 需有 `sh`、基础系统工具、`curl`、`tar` 和 `sha256sum`。
