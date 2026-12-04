# IkunD 当前进度

更新：2026-12-04（Asia/Shanghai）。这是换电脑和后续开发的接续记录。

## 项目基础

- 基于 OpenPencil，基线版本 0.18.0-beta.1，上游提交 d37378206f74da190a9dfed370e614a46baba6d8。
- 本仓库是 IkunD 的独立开发仓库；首次提交保存当前完整源码快照，上游历史仍可在原仓库查看。
- 前端是 Vue 3 / Vite / CanvasKit / Taffy；后端在 packages/cloud，使用 Hono、Better Auth、PostgreSQL、S3 兼容对象存储和 WebSocket 协作。
- 软件包名、协议、存储键和许可证中的 OpenPencil 名称保留，避免破坏兼容性；用户界面品牌为 IkunD。

## 已实现

- 登录后进入 /files 工作台，默认个人团队；展示最近文件、团队文件、与我共享。
- 创建团队、切换团队、修改团队名、成员管理和删除空团队。
- 创建设计、白板和幻灯片；点击文件进入原编辑器，修改后自动保存到后端。
- 团队邀请和单独画板邀请；邀请接受时核对登录邮箱，令牌放在 URL fragment，登录跳转不携带令牌。
- 团队角色：admin、editor、developer、viewer；画板权限：edit、develop、view。
- 开发权限可查看代码/检查信息，不可修改画板；只读权限不显示代码检查入口。服务端同时限制编辑、上传、创建和管理行为。
- 单独画板访客无法读取团队成员和其他画板；撤权、降权会更新协作房间 epoch 并断开旧连接。
- 新画板首次修改约 3 秒生成完整 .fig 检查点；已有协作文件保持周期检查点。
- 中文、英文工作台文案完整；其他语言的新增工作台文案目前明确回退英文。
- 已有账号、验证邮件、密码重置、管理后台、修订历史和实时协作能力沿用 Cloud 实现。

## 关键改动位置

| 内容 | 位置 |
| --- | --- |
| 工作台和邀请页面 | src/views/cloud/WorkbenchView.vue、InvitationView.vue |
| 工作台业务状态 | src/app/cloud-portal/workbench/ |
| 团队/画板权限界面 | src/components/cloud-portal/workbench/ |
| 前端路由 | src/cloud/router.ts |
| 权限契约 | packages/cloud/src/contract/ |
| 团队、成员、分享、房间失效 | packages/cloud/src/server/workspaces/、sharing/、collaboration/ |
| 新增数据库迁移 | packages/cloud/src/server/db/migrations/026_developer_roles.ts |
| 自动保存 | src/app/document/autosave/、src/app/document/io/ |
| 中英文工作台翻译 | packages/vue/src/i18n/locales/zh-cn/cloud/portal/workbench.json、en 对应目录 |
| 本地部署 | deploy/windows/ |
| Docker 部署与反向代理示例 | deploy/docker/、deploy/nginx.conf.example |

## 已做验证

工作台功能完成时，已通过前端和 Cloud 的 TypeScript 检查、改动文件 lint、架构检查、i18n 检查、Cloud-off 检查，以及生产前后端构建。相关 Cloud 测试、自动保存/文件 IO 测试、门户路由测试均已通过。

另外做过多账号 API 和浏览器验证：创建团队/画板、邀请接受、单画板隔离、开发/只读权限、成员降权后旧协作连接断开、撤权后读取被拒、最后一个管理员保护、新画板首次保存。临时测试账号和画板已清理，原有数据保留。

这些是针对当前改动的验证记录；没有把完整上游全平台/E2E/桌面发行验证当作已完成。新电脑应按 DEVELOPMENT.md 重新执行相关检查。

本次 GitHub 交接另行通过：Cloud TypeScript 检查、邮件相关 25 项测试、社区页面与工作台相关 21 项测试、Cloud 包及 Node standalone 重新构建、Windows PowerShell 语法和 PrepareOnly 配置初始化、Compose YAML/TOML 解析、S3 初始化程序打包、Git LFS 完整性检查以及暂存文件对真实本机密钥/管理员密码的排除检查。Docker 尚未实际启动，Windows 新电脑完整安装也尚未实测。
## 当前本机状态

原机器使用分开的源码目录 open-pencil/ 和运行目录 open-pencil-backend/；平台地址为 http://127.0.0.1:18787/files，邮件预览 http://127.0.0.1:8025。旧 4173 端口是独立编辑器，不是团队平台。

本次入库增加了仓库内可复用部署目录，原机器正在运行的外部后端目录不自动搬迁。两套服务使用相同端口，运行仓库内脚本前应先停止原有服务。

## 尚未配置或未完成

- 公网域名、HTTPS、真实 SMTP、正式备份和监控需要部署时配置。Mailpit 只用于本地测试。
- 未配置可用的 AI companion/provider；设计、团队和画板功能不依赖它。
- 非中英文工作台翻译、完整 Figma 功能对齐、桌面安装包及跨平台完整回归尚未完成。
- Docker 配置在本次交接中提供；原机器没有 Docker，尚未实际运行 Docker 容器。
- 上游部署/发布工作流归档在 .github/upstream-workflows/，避免新仓库自动运行上游夜间发行。尚未配置 IkunD 自己的自动发行和线上部署流水线。
- 新增部署脚本的网络下载、从零 Rust 编译和在另一台干净机器完整安装，仍需在目标机器实际验证。

## Git 不包含的数据

真实账号密码、认证密钥、数据库、对象存储中的画板及修订、Mailpit 邮件、node_modules、工具二进制、缓存、日志和构建输出均不入库。克隆仓库会得到工程和部署方法，不会得到旧机器的账号或画板；数据迁移见 DEPLOYMENT.md。
