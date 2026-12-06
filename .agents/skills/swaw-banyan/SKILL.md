---
name: swaw-banyan
description: 协助安装、定制、升级、开发、测试和部署基于 Swaw Banyan Hugo Theme 的站点，并准备所需的本地工具。
license: MIT
metadata:
  version: "0.2.0"
  module: "github.com/SwawHQ/banyan/module"
---

# Swaw Banyan

Windows x64 使用站点根目录中的 `swban.cmd`；Linux x64 和 macOS x64/ARM64 使用 `sh swban`。以下命令简称为 `swban`。Linux 需有 sh、基础系统工具、curl、tar、sha256sum；macOS 使用系统自带工具。Git 等工具按需复用或下载到本地目录，无需 Python、Homebrew 或 Xcode。

项目对话和文档用语见[项目术语表](https://github.com/SwawHQ/banyan/blob/main/content/articles/docs-reference/glossary/index.zh.md)。

```text
swban dev                 #用本地 Module 启动开发服
swban dev/lan             #用本地 Module 供局域网预览
swban dev/build           #用本地 Module 构建站点
swban server              #预览站点并建立搜索索引
swban server/lan          #允许局域网预览
swban build               #构建站点和搜索索引
swban doctor [目录]       #检查工具和站点主题
swban help/zh upgrade              #查看分阶段升级流程（step00 至 step18）
swban upgrade/guide                #一次性通读全部升级步骤说明
swban upgrade/step00_preflight <目录>  #从目标参考包做升级前适用性检查
swban help                #查看常用命令
swban help/zh 1           #查看一级分类
swban help/zh check 2     #查看 check 下两层命令
swban <command>/help      #查看入口说明，包括原生工具入口
```

## 站点与 Module 的边界

- 站点在根目录的 `content/` 维护全部页面，在 `assets/site/` 维护品牌资源，在 `assets/deploy/external-resources.toml` 声明外部资源，在 `i18n/` 维护界面字典。Module 提供布局、脚本、同名页面原型、图标库、三套配色，以及应用清单和 robots.txt 模板。站点可用同路径文件覆盖默认文件。
- Hugo 原生 front matter 字段保留在顶层。自定义字段放在 `params` 中，继承默认值放在 `cascade.params` 中；模板通过 `.Params` 读取自定义字段。
- 公共导航路径的每级栏目都使用 `_index.md`，并输出 HTML。需要内部页时，可建立 `content/_res/_index.md`，用级联配置隐藏其导航和站点发现入口。
- 面包屑列由浏览器加载共享的 `.js` 导航片段；支持原生绘制阻塞的浏览器在正常加载路径中等待填充后首绘。根导航、栏目主列表和正文保留在页面 HTML 中。
- 部署开关在 `assets/deploy/settings.toml`，重定向在 `assets/deploy/redirects.toml`，Module 默认策略在 `module/assets/deploy/policy.toml`；`_headers` 和 `edgeone.json` 是 Hugo 生成的产物。

## 根据任务读取说明

只读取当前任务需要的文档。页面布局和功能参数不在本入口重复列出。

| 任务 | 参考文档 |
| --- | --- |
| 安装站点或接入 Module | [安装说明](references/install.md) |
| 迁移或升级已有站点 | 运行 `swban help/zh upgrade` 或 `swban upgrade/guide`，按 `step00` 至 `step18` 推进 |
| 修改根配置、语言或内部页面 | [站点配置](references/site-configuration.md) |
| 在页面中使用风场或自定义艺术效果 | [页面风场](references/home-art.md) |
| 配置图片墙、封面和滚动方式 | [图片墙](references/content.md#image-walls) |
| 修改站名、描述或爬虫规则 | [站点信息与发现](references/site-configuration.md#site-identity-and-discovery) |
| 配置栏目、汇总列表、汇总时间范围、RSS 或页面区域开关 | [栏目与文章布局](references/content.md#collections-and-article-layouts) |
| 修改语言或外观设置页 | [设置页](references/site-configuration.md#language-and-appearance-pages) |
| 调整环境诊断检查和修复提示 | [诊断配置](../../../.agents/swban/tasks/doctor/settings.toml) |
| 执行浏览器检查，包括 SW 更新 | [浏览器检查](references/browser-site.md) |
| 修改 SW 状态或预取诊断页面 | [状态与诊断页](references/diagnostics.md) |
| 配置交付策略或检查产物与指纹路径 | [交付检查](references/delivery.md) |
| 用 `sync/resources` 下载已声明的外部资源 | [外部资源](references/external-resources.md) |
| 准备 EdgeOne 交付配置 | [EdgeOne](references/edgeone.md) |
| 添加任务或编排站点测试套件 | [任务维护](references/tasks.md) |

## 根据改动选择检查

- 修改交付配置或资源发布路径后，运行 `check/delivery`。
- 在 Banyan 源码仓库修改交付配置或生成 `sw.js` 的逻辑后，运行 [SW 验收夹具](https://github.com/SwawHQ/banyan/blob/main/.agents/swban/tasks/dev/test/README.md#sw-acceptance)。
- 修改脚本或安全响应头后，运行 `check/csp`。
- 浏览器检查从 `check/browser/site <build>` 开始，准备方式和测试页面要求见浏览器检查文档。默认使用 Chromium；涉及内核差异时，选择已有的 `.webkit` 检查。
- 站点特有的文案、账号、路由和业务预期留在站点测试中。

参数见各任务的 `<command>/help`。报告失败项和跳过的检查范围。

## 云端部署

Banyan 负责构建、交付配置和检查；支持 Cloudflare Pages、EdgeOne Makers 的产物上传与 Git 托管构建。用 `swban help/zh deploy` 查看各平台的 `git` 与 `upload` 专项。方式选择及其他静态托管的边界见[首次部署](https://github.com/SwawHQ/banyan/blob/main/content/articles/docs-publish/deploying/index.zh.md)。云平台授权和发布操作由独立的 [Swaw Clouds](https://github.com/SwawHQ/swaw-clouds) 技能指导。
