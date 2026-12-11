# ShyComet

[English](README.md) · 简体中文

**Finder 风格的 Hugo 建站模板，用米勒列与多维分类组织知识库、文档与目录。**

一篇文章可以归入多个栏目。零前端框架，纯静态输出，并随包提供 AI Agent 运维工具链。

[参考站点与文档（shycomet.com）](https://shycomet.com/) ·
[应用展示（swaw.com）](https://swaw.com/)

## 核心特性

### 1. 多维结构与多视图浏览
- **多维分类**：用栏目层级与 `_map.toml` 栏目文章引用将同一篇正文收录到多个分类，保持唯一规范网址，并在浏览时保留文章浏览来源与导航排序状态。
- **多种视图**：提供 Finder 风格的米勒列导航、文章列表、产品列表、按时间范围汇总的列表，以及支持网格、瀑布流和等高排列的图片墙。
- **多语言与外观定制**：内置多语言与 RTL 排版、浅色/深色模式、配色方案切换与可在页面正文使用的风场短代码。

### 2. 交付级静态工程
- **轻量快速**：Hugo 预生成静态页面，零前端框架、零外部字体，内置 Pagefind 全文搜索。
- **缓存、离线与预取**：在 `assets/deploy/settings.toml` 选择部署平台、SW 模式和预取开关。Module 提供缓存路由和预取规则。
- **安全与双平台交付**：构建期自动生成内联脚本 SHA-256 CSP 与 SRI，同时输出 Cloudflare Pages（`_headers`、`_redirects`）与腾讯云 EdgeOne Makers（`edgeone.json`）配置。
- **内容发现与 AI 友好**：内置 RSS、JSON-LD 结构化数据、社交分享图、sitemap、`robots.txt` 与 `llms.txt`。

### 3. AI Agent 协同运维
- **零环境折腾**：根目录 `shyc` / `shyc.cmd` 按需校验并准备跨平台本地工具（Windows x64、Linux x64、macOS x64/ARM64），无需手动安装 Hugo、Go、Node 或 Pagefind。
- **随包 Skill**：内置 `shycomet-helper` Skill，覆盖预览、构建、CSP/交付检查、浏览器回归测试与版本升级；可另行配合 [Swaw Clouds](https://github.com/SwawHQ/swaw-clouds) 完成云端部署。

ShyComet 专注静态内容发布与边缘交付；账号、支付、评论等后端能力需另行接入。

## 快速开始（可交由 AI Agent 协助）

1. 从[最新正式版本](https://github.com/SwawHQ/shycomet/releases/latest)下载参考站 `shycomet-starter-vX.Y.Z.zip`，解压作为站点目录。

2. 在站点根目录启动本地预览（支持 Windows x64、Linux x64、macOS x64/ARM64）：

   Windows（PowerShell）：
   ```powershell
   .\shyc.cmd server      #预览草稿并建立搜索索引
   .\shyc.cmd server/lan  #局域网设备预览
   .\shyc.cmd build       #构建正式站点与搜索索引
   ```

   Linux 与 macOS：
   ```sh
   sh ./shyc server      #预览草稿并建立搜索索引
   sh ./shyc server/lan  #局域网设备预览
   sh ./shyc build       #构建正式站点与搜索索引
   ```

   命令入口会按需准备本地工具。打开终端显示的网址即可预览；修改内容后重启 `server` 更新搜索索引。Linux 需具备 `sh`、基础系统工具、`curl`、`tar` 和 `sha256sum`，macOS 直接使用系统自带工具。详情见[开始使用](content/articles/docs-start/getting-started/index.zh.md)。

3. 定制为自己的站点：

   保留以下核心文件与目录：
   ```text
   hugo.toml                    #站点配置
   go.mod、go.sum               #固定的 ShyComet 主题版本与校验和
   shyc、shyc.cmd             #站点命令入口
   .agents/shyc/                    #ShyComet 命令工具
   .agents/skills/shycomet-helper/  #随包提供的 ShyComet Skill
   assets/deploy/               #部署开关、网址重定向与外部资源清单
   assets/site/                 #品牌资源
   i18n/                        #界面字典
   content/                     #站点页面内容
   ```

   在 `hugo.toml` 设置本站域名，在 `go.mod` 设置本站的模块名，再修改站名、图标和欢迎页。

4. 部署上线：

   - **Linux / macOS 或手动部署**：参考[首次部署](content/articles/docs-publish/deploying/index.zh.md)，使用 Git 托管构建或上传构建产物。
   - **Windows x64（AI Agent 协同部署）**：在站点根目录安装 [Swaw Clouds](https://github.com/SwawHQ/swaw-clouds) Skill：

     ```powershell
     .\shyc.cmd base/node/npx --yes skills add SwawHQ/swaw-clouds --skill swaw-clouds -y  #安装云部署 Skill
     ```

     用 AI Agent 打开站点根目录，按目标平台发出指令：

     Cloudflare Pages：
     ```text
     使用 .agents/skills/shycomet-helper 在本地构建并检查站点，再使用 .agents/skills/swaw-clouds 部署到 Cloudflare Pages。
     需要授权时，运行 .\.agents\skills\swaw-clouds\swcl.cmd auth/setup，提示我在授权管理界面录入凭据。
     ```

     腾讯云 EdgeOne Makers：
     ```text
     使用 .agents/skills/shycomet-helper 在本地构建并检查站点，再使用 .agents/skills/swaw-clouds 的 edgeone/cli 部署到 EdgeOne Makers。
     需要授权时，运行 .\.agents\skills\swaw-clouds\swcl.cmd edgeone/cli login，引导我完成官方登录。
     ```

     域名购买、DNS 解析，以及 Cloudflare 与 EdgeOne Makers 混合部署（通过 DNS-ECS 将中国大陆流量路由至 EdgeOne Makers），同样可交给 Agent 完成。手动打开授权界面可运行：

     ```powershell
     .\.agents\skills\swaw-clouds\swcl.cmd auth/setup  #打开云平台授权管理界面
     ```

## 升级已有站点

1. 将目标版本的 `shycomet-starter-vX.Y.Z.zip` 解压到旧站仓库以外的目录（推荐放在 `<系统临时目录>/swaw/shycomet/upgrade/starter-vX.Y.Z/`）。
2. 在参考包根目录运行 `shyc help/zh upgrade` 或 `shyc upgrade/guide`，向用户报告参考包和拉取的 `module/` 目录位置，再从 `shyc upgrade/step00_preflight "<旧站目录>"` 开始。使用包内的 ShyComet Skill，在旧站的升级分支上按 `step00` 至 `step18` 逐阶段核对并提交改动。

## 开发 ShyComet 主题

在仓库中保留 `module/` 与 `hugo.work`。下文的 `shyc` 在 Windows PowerShell 中写作 `.\shyc.cmd`，在 Linux 和 macOS 中写作 `sh ./shyc`。更多示例见[本地开发指南](content/articles/docs-dev/local-development/index.zh.md)。

```text
shyc dev        #用本地主题源码预览改动
shyc dev/build  #用本地主题源码构建站点
shyc server     #用 go.mod 固定版本预览
shyc build      #用 go.mod 固定版本构建
```

发布前用 `shyc dev/build` 验证改动。发布流程会更新 `go.mod` 中的主题版本。

## 文档索引

- [项目术语表](content/articles/docs-reference/glossary/index.zh.md)
- [开始使用](content/articles/docs-start/getting-started/index.zh.md)
- [站点配置](https://shycomet.com/zh/p/site-configuration/)
- [列表与产品](https://shycomet.com/zh/p/collection-lists/)
- [页面区域](https://shycomet.com/zh/p/layout-slots/)
- [交付与缓存](https://shycomet.com/zh/p/delivery/)
- [安全策略与 CSP](https://shycomet.com/zh/p/security-csp/)
- [站点发现与来源链接](https://shycomet.com/zh/p/discovery/)
- [Web App Manifest 与图标](https://shycomet.com/zh/p/web-app/)
- [开发与发布指南](https://shycomet.com/zh/articles/docs-dev/)

## 许可证

[MIT 许可证](LICENSE)  
Copyright (c) 2026 WY Swaw LLC (https://swaw.com)
