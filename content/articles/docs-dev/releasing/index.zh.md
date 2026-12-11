---
title: 发布：主题版本
date: 2026-11-06
lastmod: 2026-12-10
url: p/releasing/
description: 整理版本说明，依次发布 Go Module 和项目标签，并发布 GitHub Release。
---

## 变更记录

从上一正式项目标签到待发布提交的提交说明中提取条目，再用两端的差异核对实际变化。合并同类条目，只记录用户可见的变化、配置要求和实际修复。需要站长操作时，说明受影响的配置和操作步骤。首次发布概述主要能力、使用要求和已知限制。

在 `content/articles/changelog/vX.Y.Z/` 创建 `index.md` 和 `index.zh.md`。将 `title` 设为 `vX.Y.Z`，将 `url` 设为 `p/vX.Y.Z/`，将 `date` 和 `lastmod` 设为发布日期。在运行发布命令前提交这两页。变更记录栏目会自动列出版本页面。
版本说明发布在 `https://shycomet.com/p/vX.Y.Z/`，中文在
`https://shycomet.com/zh/p/vX.Y.Z/`；内容目录移动不改变这些正文网址。

## 发布主题版本

在待发布工作区运行 `shyc deploy/release/pack/dev`，将生成的开发包解压到参考站仓库之外的独立目录。从解压目录运行升级步骤，以参考站为旧站，按[更新步骤](/zh/p/upgrading/)核对上一发布版到待发布提交的差异，补齐站点配置、内容和本地覆盖。回到待发布工作区，用 `shyc dev/build` 验证本地主题，完成版本说明和功能检查，将待发布改动提交到 ShyComet 发布分支。在发布仓库的根目录或子目录调用该工作区自带的 shyc，使用不带前缀 v 的版本号。

```text
shyc deploy/release 0.1.0 --check  #查看分支、待更新文件和标签计划
shyc deploy/release 0.1.0          #发布或继续该版本
```

1. 命令更新 Skill 和 Theme 版本，用本地 Module 构建参考站，再一起推送发布分支和 `module/v0.1.0`。
2. 命令在临时工作目录关闭 workspace，固定根站点的 Module 版本，下载正式依赖，核对源码提交、下载校验和及 Hugo 的依赖图，再构建站点和搜索索引。
3. 构建通过后，命令提交依赖文件，从待发布提交生成参考站 ZIP，再推送发布分支和项目标签。统一发布命令将该 ZIP 写入 `temp_workspace/`。

Module 已发布时，重跑同一命令会核对主题源码并继续验证站点。站点问题修复后提交即可续发；已发布主题的修复使用新版本号。

也可以分开运行两个阶段。先运行 Module 命令，确认正式版本可用后再运行整仓命令。两个命令都接受 `--check`。

```text
shyc deploy/release/tag/module 0.1.0   #发布 Module 标签
shyc deploy/release/tag/project 0.1.0  #固定正式 Module、验证构建并发布整仓标签
```

用项目标签的提交部署参考站并核对版本页面。

## 生成参考站包

根目录的 `pack.toml` 列出收录路径、README 的文章来源、配置改写项和各语言欢迎语。参考包的 `sw.mode` 设为 `"off"`，其余部署设置沿用站点配置。

单独补包时，切换到项目标签对应的提交，保持 shyc 工具目录和入口脚本干净。默认输出到 `temp_workspace/`，可用 `--output <文件.zip>` 指定位置。

```text
shyc deploy/release/pack/dev            #打包当前工作区，含本地 Module
shyc deploy/release/pack vX.Y.Z         #使用该项目标签中的文件和 pack.toml
```

开发包主要用于内部测试打包流程，与正式包共用 README；GitHub Release 只上传按项目标签生成的正式包。

解压后运行 `shyc base/packages/ensure`。开发包用 `shyc dev/build` 构建，正式包用 `shyc build` 构建。

## GitHub Release

需要 GitHub CLI 时再准备和登录：

```text
ghbw.cmd .setup                #准备 GitHub CLI
ghbw.cmd auth login --web      #登录 GitHub
```

使用已发布的项目标签创建 Release：

```text
ghbw.cmd release create v0.1.0 temp_workspace/shycomet-starter-v0.1.0.zip --verify-tag --notes https://shycomet.com/p/v0.1.0/  #发布参考包及说明
```

## 版本显示

Powered by 使用 Hugo 的 `hugo.Deps` 读取实际主题 Module 版本。
本地替换显示“Local development”；Module 的提交和未提交状态用于诊断。
站点基于时间戳的构建／PWA 版本与主题发布版本独立。
