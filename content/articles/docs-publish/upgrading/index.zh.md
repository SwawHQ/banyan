---
title: 07 怎么更新 ShyComet？
date: 2026-11-17
lastmod: 2026-12-05
url: p/upgrading/
description: 选择目标版本，保留站点定制并更新主题和 Skill。
---

## 更新步骤

在[项目 Releases](https://github.com/SwawHQ/shycomet/releases)选择目标版本，将 `shycomet-starter-vX.Y.Z.zip` 解压到旧站仓库之外的目录（推荐系统临时目录下的 `swaw/shycomet/upgrade/starter-vX.Y.Z/`；按需克隆的官方仓库和预览输出分别推荐放在同目录的 `official/` 与 `preview/`）。升级前先确认并记录实际使用的参考包目录及拉取的 `module/` 位置。在参考包根目录运行：

```text
shyc help/zh upgrade                    #查看分阶段升级原则与步骤列表
shyc upgrade/guide                      #一次性通读全部升级步骤说明
shyc upgrade/step00_preflight "<旧站目录>"  #升级前适用性检查
```

按 `step00` 至 `step18` 依次推进：先做风险评估、确认 Git 基线和升级分支，再分别对齐配套工具与 Skill、`go.mod` 与 `hugo.toml`、以及 `i18n/` 界面字典，然后核对站点根页、栏目、文章、多维分类、首页入口、其余默认入口、页面布局与短代码，最后对齐品牌资源、交付开关、重定向、外部资源声明与清单外定制项。保留旧发布网址、语言与有效定制，每阶段核对差异后提交。

## 检查结果

在升级分支运行 `shyc doctor`、`shyc build` 和 `shyc server`。在本地预览中抽查各语言的旧链接、图片、根入口、搜索和使用短代码的页面，按[发布站点](/zh/p/deploying/)验证交付结果。
