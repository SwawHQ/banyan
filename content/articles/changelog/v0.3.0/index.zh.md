---
title: v0.3.0
url: p/v0.3.0/
description: 项目更名为 ShyComet，更新命令、Hugo Module 和站点维护 Skill。
date: 2026-12-08
lastmod: 2026-12-08
---

- Banyan 更名为 ShyComet。命令改为 `shyc`，站点维护 Skill 改为 `shycomet-helper`，Hugo Module 路径改为 `github.com/SwawHQ/shycomet/module`。
- 将目标参考包放在旧站目录外，再运行 `shyc help/zh upgrade` 或 `shyc upgrade/guide`，按 `step00` 至 `step18` 分阶段升级站点。预检和工具检查支持用 `--baseline` 与旧版官方源码比对任务。预检会识别预发布版本降级。配置步骤会取得参考包固定版本的 Module，并与旧站 go.mod 中的声明比对。升级检查遵循停用语言配置，并标出需由 Hugo 核对的 ignoreFiles 正则；交付验收会提示比对本站的 policy.toml。布局检查支持 YAML、TOML 和 JSON 页面元数据。清单外定制检查列出 `.agents/` 下的独立工具。预检区分本地目录替换与带版本的 Module 替换。正文和字典检查跳过停用语言，正文扫描按启用语言选择目录；页面和模板挂载到同一目标路径时，各自按挂载顺序确定来源，短代码扫描中断时报告原稿行号。正文挂载可设置 `disableWatch`；带文件筛选规则的挂载单列核对。升级检查识别 `.md`、`.mdown` 和 `.markdown` 页面、单文件内容挂载和自定义模板挂载。短代码的语言及输出格式变体会列出实际模板路径。页内短代码（`.inline`）列为待核对项。短代码检查仅扫描正文，优先识别站点覆盖，并区分 Hugo 内置短代码，支持带百分号和大于号的参数，也会识别 Markdown 代码块和行内代码中未转义的调用。预检、布局和短代码检查支持重复使用 `--content` 指定原稿目录。
- 升级时，从同一项目标签复制根目录启动文件、`.agents/shyc/` 和 ShyComet Skill。
- 运行 `shyc deploy/release` 在发布项目标签前生成参考站 ZIP。发布和补包使用目标 Git 工作区自带的 shyc。
- 参考站使用 UTC 解释未标时区的日期和归档边界。
- Module 提供布局同名的页面原型、SVG 图标库、三套配色、应用清单和 robots.txt 模板。站点可用同路径文件覆盖。
- 创建文章时使用 `--kind page-article-rss`。Powered by 各译文改用 `page-powered-by` 布局，诊断区由布局渲染。升级时删除正文中的 `site-status`、`prefetch-debug-controls`、`prefetch-debug-links` 和 `prefetch-debug-state`，从整页原型补入各语言的 `params.diagnostics`。
- Powered by 页面使用独立的 ShyComet 标志，更换站点 favicon 后仍显示主题标志。
- 可在 `hugo.toml` 设置 `params.manifest.enabled = false` 关闭应用清单。Apple touch 图标改名为 `apple-touch-icon.png`，默认清单使用 `pwa-192.png`、`pwa-256.png` 和 `pwa-512.png`。
- GitHub 页面头像改名为 `assets/site/avatar.github.svg`，替换此图即可更新各语言页面的头像。
- 界面字典移至站点根目录 `i18n/`，每条译文使用一行 `键 = "译文"`。
- 部署开关和 SW 内容检查间隔移至 `assets/deploy/settings.toml`，站点跳转规则移至 `assets/deploy/redirects.toml`。Module 提供默认缓存与预取策略。
- 外部资源清单改用 `assets/deploy/external-resources.toml`。运行 `shyc sync/resources` 下载资源，加 `--force` 可替换已有文件。
- 已移除 `centered-image`。文章内图片可写作 `![说明](photo.jpg)`，按正文默认方式对齐和缩放。
- 将引用风场艺术包的 `home-art` 改为 `art-wind`，把各语言的风场参数写入短代码正文的 JSON。文字首页直接使用 Markdown。
- 原用 `page-home` 的各语言根页改用 `page-root-navigation`，只显示根导航列。「首页」入口改用 `page-content-only`。在 `content/home/index*.md` 中给承担页面一级标题的风场设置 `page_heading: true`。
- 再次点击导航列中已选中的条目可收起右侧栏目，返回该列表并保留排序。若画幅缩短后触及末端，原本只露出一部分的列会平滑移至对齐位置。
