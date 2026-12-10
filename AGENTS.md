1. 文档和对话回复，请尽量使用 ASD-STE100 风格，行文简洁顺畅，不要过于防御（不是……不能……不代表……不一定……这类词不要无脑使用）

2. 面向用户的文档（包括 help 打印）的简洁流畅是重要的产品体验，能用代码（例如 xxx 命令参数不能为空，必须满足...之类）检查或是属于代码层面逻辑机制（应该在代码中注释）的，就没必要追加文档来说

3. help 文档，考虑用户打印时能每条命令 + 说明只占据一行、且排版对齐、美观：
   ```text
   <command> <arguments>  #<description>
   <command> <arguments>  #<description>
   ```

4. 使用 PATH 命令 gitbw.cmd .help、  ghbw.cmd .help 替代 git、gh（GitHub CLI）命令操作当前仓库

5. 开发和测试优先将临时过程文件放在系统临时目录下的 `swaw/shycomet/<task>/`，完成后只清理本任务的过程文件；不要写仓库的 `.git`，CLI 之类工具自身固定使用的目录和缓存可以视情况保留或清理。
6. 项目尚未发布，不要保留旧命令、配置或数据格式的兼容及自动迁移等逻辑；必要时一次性手动整理本机数据。
7. 发布时，检查自上一版正式 tag 以来的所有 commit message，并核对仓库实际变动（注意可能撤销的修订）形成新版`content/articles/changelog/vX.Y.Z/`，只记录用户可见的变化、配置要求和实际修复，合并同类条目，略过测试细节、测试夹具、纯内部重构、文件整理和开发过程。
8. 检查和测试优先复用已有方法。新增时，先考虑是否可以通用化，放入 .agents/shyc/（并就近放在相关模块目录的 _tests/），然后再考虑放站点 .agents/shyc/tasks/dev/test/
9. 项目对话和文档优先使用[项目术语表](content/articles/docs-reference/glossary/index.zh.md)中的名称；功能改变术语含义时，同步更新定义。
10. 新增、改名或移除页面布局、公共短代码，或改变站长编写页面和 `_map.toml` 的方式时，在同一次修订中更新 `module/archetypes/` 下的对应原型。
11. 开发和审查未发布的 Module 时，用 `shyc dev` 预览，用 `shyc dev/build` 构建验收。根目录 `go.mod` 固定已发布版本，由发布流程更新。
12. 验收修订时，检查 pack.toml 和 .agents\shyc\tasks\deploy\release 对应逻辑以及 .agents\shyc\tasks\upgrade 中对应步骤是否需要调整
13. 维护 content/articles/docs-** 文档，注意符合现有的排序和序号