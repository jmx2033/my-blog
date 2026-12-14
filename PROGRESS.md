# 博客五轮修复进度

## 目标
基于审查基线 `433e34c`，依次完成五轮优化，保留现有文章、封面、音乐播放器和隐藏留白；经本地构建、自动化测试和 Edge 窄/桌面视口检查后分轮保存，不发布、不推送。
整体验收：独立 Hugo 构建和站点/交互测试通过；关键页面、文章阅读、全文搜索、媒体策略、SEO、菜单和生产资源行为可验证；Git 工作区干净。

## 已完成
- 第一轮稳定性：修复存储拒绝时的脚本初始化、留言并发草稿丢失、延迟播放覆盖用户操作、播放失败后的过期监听、悬浮球越界、减少动态效果未阻止视频、搜索面板复开查询不一致；封面窄图匹配和短屏设置面板可滚动。提交 `700e539`。基线 7 项行为测试全部失败，修改后 `node tests/interaction.cjs zz-r1-final` 全部通过；`python -I -B zz-layout-check.py zz-r1-final` 在 320/390/1366 视口覆盖首页、5 篇文章与留言页，共 21 组，无页面横向溢出，窄屏封面选择正确。

- 第二轮阅读：已实现 4 篇长文目录、70 个代码块复制、26 张表格局部滚动、正文优先、原生播放器键盘范围控件和焦点恢复。`node tests/interaction.cjs zz-r2-accept` 9/9；`python -I -B tests/site.py zz-r2-accept` 34 HTML、2695 引用、2 指纹通过；Edge 21 组页面视口无溢出无脚本错误。提交 `bc53b4f`；独立复核只针对该提交，不混用第三轮工作树。

- 第三轮搜索和媒体：完整正文索引为指纹 JSON，打开搜索框才加载，并缓存、处理失败重试；弱网/节省流量不自动加载媒体，后台暂停视频，记住手动暂停偏好。`hugo --noBuildLock --destination zz-r3-files --quiet`、`node tests/interaction.cjs zz-r3-files` 14/14、`python -I -B tests/site.py zz-r3-files` 34 HTML/2723 引用通过。静态回退暂用现有轻量 WebP（可用文章 poster 配置覆盖），ffmpeg 写入被 Windows 拒绝，未修系统权限。原 PNG 留在源码、用 Hugo 挂载 files 规则排除发布。

- 第四轮 SEO 与发布：普通页面输出 canonical，文章和 RSS 自动发现；分享图可用 front matter 的 `cover`/`image` 覆盖；导航区分精确当前页 `page` 与文章栏目 `location`；RSS 描述用 div 容纳摘要段落。共享 `tests/site.py` 检查全站链接、SEO、指纹、RSS、静态入口和 25 MiB 限额，本地批处理与 CI 都在上传前执行。`zz-r4-aria-final` 站点检查通过（34 HTML、2790 本地引用、2 指纹、5 RSS、33 Sitemap、102 文件），交互 14/14，Edge 21 页面/视口无溢出无脚本错误。25 MiB 超限夹具被拒绝。独立复核 2 轮后 APPROVE，未执行部署。

- 第五轮整理与完整回归：提取首页/归档共享文章卡片，34 个生成 HTML 与第四轮字节一致；本地和 CI 共用 Python 站点预检与 14 项 Node 交互测试；分别验证缺 CSS、缺 JS、超 25 MiB 三种失败均被拒绝；技术文档同步更新。最终 `zz-r5-final` 站点 34 HTML/2790 引用/2 指纹/5 RSS/33 Sitemap/102 文件通过，交互 14/14，Edge 21 组无溢出或 JS 错误。独立审查两轮后 APPROVE：修正 CSS/JS 必须分别存在，并更新 CSS 资源图和部署流程图。未部署、未推送。

## 完成状态
五轮本地修复已全部完成；只保存本地提交，未推送或部署。

## 第五轮实施计划

1. 已完成：从首页和归档列表提取共享文章卡片 Partial。`hugo --noBuildLock --destination zz-r5-cards --quiet` 后，对比 `zz-r4-aria-final` 与新目录的 34 个 HTML 字节哈希，`changed_html=0`；站点检查通过，交互 14/14。
2. 已完成：`tests/site.py` 统一核验页面、资源、缓存头与 25 MiB 限额；GitHub Actions 固定 Node.js 22 并在上传前运行 `node tests/interaction.cjs public`，本地发布脚本也运行相同测试且移除了重复文件扫描。`zz-r5-cards` 的 Python 站点检查及 Node 14/14 交互检查通过；26,214,401 字节失败夹具被 size 检查拒绝。
3. 已完成：更新技术文档的项目树、CSS/JS/Partial职责、搜索索引、测试命令、发布链路和过时的资源/拖拽说明。抽查 9 个文档标注的源码路径存在，全文不再引用已删除的 `__POSTS__`。
4. 已完成：最终构建 `zz-r5-final` 与上一轮的 34 个 HTML 字节哈希完全一致；站点检查 34 页/2790 引用通过，交互 14/14，Edge 21 组无溢出/脚本错误；本地上传顺序为 site → interaction → upload。首次审查提出的 2 项 should 和 1 项 nit 已处理；复核 APPROVE，无开放问题。

当前模块边界：全文搜索、文章阅读分别有独立脚本，阅读样式单独维护，并由 Hugo 合成为指纹资源；播放器与显示设置依赖共享状态，保留在原来的 IIFE 中。

## 待确认
无。用户已要求直接依次开始五轮修复。

## 关键事实
- 工作区 `D:\\Hugo-blog`；本地基线 `433e34c`；第一轮提交 `700e539`；分支 `main`。
- Hugo 0.168.0 Extended，Node 24.21.0，Windows 11；本机 Edge 159 可在独立临时配置运行无头布局测试；Chrome headless 因进程管道限制未能工作，勿重复该路径。
- 生成物每轮必须写到全新的 `zz-*` 目录，避免把旧 `public/` 当作新站点。已有站点内容可由解析后的生成页验证，无需联网。
- 自动播放、localStorage、表单异常有可运行回归文件 `tests/interaction.cjs`；当前 14/14 通过；每轮测试必须匹配同一轮生成物。
- 用户已有提交未提交改动时，先检查状态，绝不混入。仅分轮本地提交，绝不推送或发布。
- `zz-*` 工作日志、预览目录和测试辅助脚本按现有 `.gitignore` 忽略，不删除其他会话留在磁盘的检查产物。

- 已排除的错误前提：Hugo ignoreFiles 不过滤 static；excludeFiles 已在 0.168.0 移除；挂载规则用 `files = ['! images/bg6.png']`，取反前必须有空格（官方配置示例及新构建验证）。
