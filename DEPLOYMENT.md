# IkunD 前后端部署与数据迁移

本仓库保存完整源码和可复用部署配置。默认方案是一个 Cloud Node 服务同时提供前端页面、API 和 WebSocket；数据库和对象存储独立。需要分别部署前端静态资源和后端时，使用本文件的拆分方案。

## Windows 本地部署

先安装 Git LFS、Bun 1.4.4、Node 22+、Rust 1.98.1 及 C++ 编译工具；克隆和环境步骤见 DEVELOPMENT.md。请在空闲端口下部署。原机器现有外部后端运行时，不要同时启动这套服务。

仓库根目录 PowerShell：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\deploy\windows\setup.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\deploy\windows\start.ps1
~~~

setup 会创建本机随机服务密钥，下载固定版本 PostgreSQL 17.12、SeaweedFS 4.41、Mailpit 1.31.0 并验证 SHA-256，然后构建工程。秘密仅写入忽略的 secrets/，重复执行不会替换原有服务密钥。

如果只准备配置：setup.ps1 -PrepareOnly。已有构建产物且不想重新编译：setup.ps1 -SkipBuild。需要重新构建：先停止 Cloud，再运行 deploy/windows/build.ps1。

运行地址：

| 内容 | 地址 |
| --- | --- |
| 完整平台 | http://127.0.0.1:18787/files |
| 管理后台 | http://127.0.0.1:18787/admin |
| 存活/就绪 | http://127.0.0.1:18787/health、/ready |
| 本地邮件 | http://127.0.0.1:8025 |
| S3 | http://127.0.0.1:8333 |
| PostgreSQL | 127.0.0.1:54329 |
| SMTP | 127.0.0.1:1025 |

仓库根目录 Start-IkunD.cmd / Stop-IkunD.cmd 可启动/停止；停止保留数据。SeaweedFS 还需要 9333/8888/8088 和对应 gRPC 端口；脚本检查端口占用，不会停止无关进程。

首次没有预置账号。浏览器注册自己的邮箱，在 Mailpit 打开验证邮件完成验证。再在 PowerShell 执行：

~~~powershell
. .\deploy\windows\common.ps1
node .\deploy\windows\app\server\admin.mjs grant your-email@example.com
~~~

替换成已注册邮箱，授予的是部署管理员。团队内的 admin 是团队角色，与整个部署的管理员不同。不要把原机器测试账号密码写进 GitHub。

## Docker 本地部署

此方案构建当前 IkunD 源码，不使用上游现成的 OpenPencil 镜像。需要 Docker Engine / Docker Desktop 和 Compose v2，以及前述构建环境。

~~~sh
node deploy/build.mjs
node deploy/docker/configure.mjs
docker compose -f deploy/docker/compose.yml up -d --build
docker compose -f deploy/docker/compose.yml logs --tail=100 backend bucket
~~~

默认仍为 http://127.0.0.1:18787/files；Mailpit 8025。等待 bucket 服务成功完成（退出码 0）以及 backend ready 后再使用画板上传。不要把 Docker 和 Windows 原生服务同时启动在这些端口。

configure.mjs 生成忽略的 .env、s3.json、openpencil-cloud.toml，不覆盖已有 .env。三个文件必须保持对应。Compose 项目名为 ikund，数据库、对象文件保存在持久卷，不在镜像/Git 中。

注册验证后授予管理员：

~~~sh
docker compose -f deploy/docker/compose.yml exec backend node admin.mjs grant your-email@example.com
~~~

停止但保留数据：

~~~sh
docker compose -f deploy/docker/compose.yml down
~~~

不要加 -v，除非确实要删除数据库和画板存储。当前电脑没有 Docker，因此本方案提供配置和静态检查，尚未完成真实容器启动验证。

## 构建产物与前后端分离

- 前端：bun run build:cloud 生成 dist-cloud/，包含编辑器和门户页面。普通 bun run build 的 dist/ 是独立编辑器，不要拿它替代 Cloud 前端。
- 后端：bun run --filter @open-pencil/cloud build:standalone 生成 packages/cloud/dist-standalone/，用 Node 启动 server.mjs。
- 运行变量：OPENPENCIL_CLOUD_CONFIG 指向 TOML；OPENPENCIL_CLOUD_SITE_DIR 指向 dist-cloud；DATABASE_URL、BETTER_AUTH_SECRET、S3_ACCESS_KEY_ID、S3_SECRET_ACCESS_KEY 由环境注入；HOST/PORT 控制监听。
- 数据库迁移由 Node 启动流程执行；当前最新迁移为 027_workspace_folders（包含项目／文件夹与页面归属；保留 026_developer_roles），先备份再升级，应用回滚不等于数据库回滚。

建议部署结构：

~~~text
浏览器 -> HTTPS 入口/反向代理
            /assets/*、/brand/* -> 前端静态资源
            其他页面、/api/*、WebSocket -> Cloud Node
Cloud Node -> PostgreSQL、S3、SMTP
浏览器 -> S3 的预签名上传/下载地址
~~~

deploy/nginx.conf.example 给出同源反向代理示例。静态文件放在前端服务器，Node 可在另一台内网机器；修改 upstream、root、域名并配置 HTTPS。Node 仍需保留同版本 dist-cloud，负责门户/编辑器 HTML 路由、安全响应头、分享和社区元信息。这样前端资源与 API 进程可独立部署，同时保留现有服务端行为。

当前前端默认相对路径请求 API 和协作服务；不建议直接放在另一个域名然后只修改一个 API 地址。完全独立域名需要额外实现客户端端点、Cookie/CORS/CSRF 和 WebSocket 配置，并做整套登录验证，这部分尚未实现。开发时可用 Vite + OPENPENCIL_CLOUD_DEV_SITE_URL，见 DEVELOPMENT.md。

## 改成局域网或公网

1. 把 TOML 的 deployment.public_url 改为真实浏览器入口，例如 https://design.example.com；保持 local_editor=false，才能打开平台先登录。
2. 反向代理提供 HTTPS，允许 WebSocket Upgrade，适当设置上传大小和超时；HOST/ports 仅对可信网络监听。
3. 只把实际使用的入口加入 trusted_origins。trusted_proxies 仅配置可信反向代理地址/头，不要信任任意客户端转发头。
4. object_storage.endpoint 必须是浏览器和后端都能访问的同一地址，例如 https://objects.example.com。远端用户的 127.0.0.1 指向他们自己的电脑，不能用于公网 S3。
5. 反向代理 S3 时保留 Host、路径和签名查询参数；通过私网 DNS/路由确保后端也能访问该地址。S3 存储桶仍私有，使用预签名 URL。
6. 更新存储桶 CORS 为平台真实 HTTPS origin。Docker 修改 cors.json 后重新运行 bucket；Windows 修改 init-storage.source.mjs 的 AllowedOrigins 并重新构建、初始化。不要用 * 代替实际站点。
7. email.smtp 改为真实 SMTP，设置自己的发件人/域名。Mailpit 只捕获邮件，不给外部用户投递。SMTP 密码按上游 TOML 的 secret/env 引用机制注入，完整设置见 packages/cloud/deploy/openpencil-cloud.example.toml。
8. 检查注册、邮件验证、邀请接受、创建画板、刷新恢复、多人协作和撤权。换域名/端口后重新登录。

单独换部署主机时，邮件图标和页脚链接随邮件 action URL 的 origin 生成，无需编辑源码中的 localhost 常量。

## 旧机器账号、团队和画板迁移

Git 迁移工程，数据迁移必须另外做。请通过可信私密通道传递备份，不要上传公开仓库或公开 Release。

原机器数据在仓库外的 open-pencil-backend/；新部署默认在仓库内 deploy/windows/，不要混淆。需要迁移：

- PostgreSQL 数据库：使用 pg_dump/pg_restore 一致性备份，包含账号、团队、权限、画板元信息、修订和对象引用。
- SeaweedFS 的完整存储数据和对应元数据：原机器为 data/seaweedfs；应停止应用写入后按存储方案一致性备份，不能只拷贝一个 .fig 或只迁移 PostgreSQL。
- 原有 BETTER_AUTH_SECRET、数据库口令、S3 access/secret 和相关配置：以安全方式保存；不要用 setup 新生成的秘密替换旧库所依赖的秘密。
- 其他已有签名/集成密钥、邮件配置和业务所需数据，按实际配置迁移。

推荐先停止 Cloud 写入，数据库逻辑导出，优雅停止存储后完整备份；在新机器先恢复数据/秘密，再启动同版本程序。纯文件级 PostgreSQL 数据目录复制只有兼容系统/架构/数据库版本且服务完全停止时才适用，跨机器优先逻辑导出。

新机器使用空数据库时，原管理员和原画板不会自动出现；重新注册并按上面的 grant 命令创建管理员即可。恢复旧库时无需重新创建原有管理员。

## 常见故障

- 连接拒绝：检查对应服务进程和 logs/，再检查端口占用；不要误停 8787 等其他应用。
- 能登录但画板上传失败：检查 bucket 初始化、S3 endpoint 是否对浏览器可达、凭据与 CORS 是否一致。
- 刷新 /files 变成独立编辑器或 404：使用 dist-cloud 和 Cloud HTML 路由，不能把所有路径直接 fallback 到 index.html。
- 邀请无法接受：登录邮箱必须与邀请邮箱一致，确认链接 fragment 未被代理或复制过程丢弃。
- 403：核对团队角色和画板权限，开发权限按设计不可编辑。
- 更换源码后页面仍旧：确认重建的是 Cloud 前端，并已同步到运行目录；清理浏览器站点缓存后重新登录。

## 保存、离线恢复与历史版本（2026-12-08）

编辑器名称旁的云状态可点击查看详情。上传中、仅保存在此设备、离线、上传失败、冲突、回收站和已上传是不同状态；失败后本地内容和待上传任务会保留。“重试”会重新开始重试计数，临时断网、后端不可达和 5xx 错误会按退避策略继续重试，间隔上限约一分钟。登录失效或权限拒绝需要先恢复登录/权限，不会绕过鉴权覆盖服务端。

- 普通自动保存等待约 3 秒；持续编辑的最长等待为 60 秒。协作服务正在持久化实时编辑时，完整文件检查点约每 60 秒写一次；失去协作连接后会主动保存本地文件。页面切入后台时也会提前触发检查点。
- 已打开并缓存的页面可以通过原来的 /documents/:id 地址在断网时重新打开，优先恢复本机尚未上传的内容；恢复网络后自动补传。使用同一浏览器配置和同一站点地址。首次安装后，离线缓存需完成并在下次导航接管；从未打开的页面、未缓存的字体和历史版本不能凭空离线下载。/files、登录和管理页面仍需网络。
- 本地文件写入和上传任务分属两个 IndexedDB；启动会修复“文件已落盘、任务尚未入队”时中断留下的缺口。冲突和需要人工处理的失败不会被修复逻辑擅自覆盖。
- “已保存在此设备”不等于“已上传”。不要清除浏览器站点数据或使用会在关闭后销毁存储的隐私模式来保管唯一副本。存储不可用/空间不足会报保存失败，不能把内存里的内容当作可恢复副本。
- 浏览器强杀、断电或立即确认离开，可能中断尚未完成的本地写入；beforeunload/pagehide 的异步工作无法保证执行完毕。等待保存状态落定，重要工作可另行导出 .fig。此实现没有承诺零毫秒数据丢失。
- 在编辑器的文件菜单打开“版本历史”；可命名版本、预览、恢复或复制为新页面。恢复前先上传当前内容，上传失败则不执行恢复；恢复创建新的当前修订，原有历史仍保留，协作中的编辑器切换到恢复后的内容。历史保留期受部署策略控制，历史版本不代替独立备份。

## Windows 完整备份与隔离还原

工具：deploy/windows/backup.ps1、restore.ps1 和 backup.source.mjs。构建脚本 deploy/build.mjs 会生成 backup.mjs；单独重建：

~~~powershell
bun build deploy/windows/backup.source.mjs --target=node --outfile=deploy/windows/backup.mjs
~~~

当前电脑的运行数据在仓库外，因此必须指定 RuntimeRoot；新机器使用仓库内 Windows 部署时可省略此参数。

~~~powershell
# 一致性备份：短暂停止 Cloud 写入，数据库和 S3 保持运行；结束或失败后自动重启原 Cloud。
.\deploy\windows\backup.ps1 -RuntimeRoot E:\IkunArt\open-pencil-backend

# 校验指定备份，不停止服务。
.\deploy\windows\backup.ps1 -RuntimeRoot E:\IkunArt\open-pencil-backend -VerifyOnly -Destination 'E:\IkunArt\open-pencil-backend\backups\complete-recovery-20261208'

# 非覆盖还原：创建新数据库和新存储桶，拒绝现有目标及原数据库/桶名。
.\deploy\windows\restore.ps1 -RuntimeRoot E:\IkunArt\open-pencil-backend -Backup 'E:\IkunArt\open-pencil-backend\backups\complete-recovery-20261208' -Database ikund_restore_example -Bucket ikund-restore-example
~~~

备份包含 PostgreSQL 逻辑转储（账号、权限、团队、页面、协作状态、修订和历史）、整个当前 S3 桶的对象（设计、图片、封面等）、config/、secrets/、桶 CORS 和逐文件 SHA-256 清单。成功标志是 manifest.json 完成写入并再次校验通过；没有成功输出的目录属于未完成备份，不应还原。备份不包含程序二进制、Git 工程和邮件测试收件箱；须另行保留对应代码版本和构建。适用于此 Windows 单实例部署；多实例生产环境需先让所有写入节点/清理任务进入维护状态，不能仅停一个节点。

还原会先校验全部备份文件与转储可读性，再创建新目标、上传并逐个读回校验对象，最后以数据库单事务恢复。不会停止现有平台，也不会改写其配置。失败时新目标可能部分建立，应保留排查或仅清理这次新建的目标；不要通过覆盖现有数据库重试。

生产切换需要单独维护窗口：保留原目标，配置新实例的 DATABASE_URL 指向还原数据库、TOML 的 object_storage.bucket 指向还原桶，使用备份所对应的认证密钥和正确 S3 凭据，再启动同版本 Cloud 验证登录、页面、图片、历史和协作。Windows common.ps1 会注入默认数据库名和存储桶环境变量，正式启动入口也必须同步修改，避免重启后又指回旧库；不要直接把完整旧 secrets/ 覆盖正在使用的新环境。验证完成后再切换入口，可通过恢复旧配置回退。

备份包含账号和服务密钥，必须使用受限权限和可信私密通道保存到另一块磁盘或异地存储；不要提交 GitHub。当前工具提供手动备份、校验和非覆盖还原；定时任务、异地自动复制、加密和告警尚未配置。

本机演练结果：备份路径 E:\IkunArt\open-pencil-backend\backups\complete-recovery-20261208，54 个对象、63 个文件校验通过；还原到独立数据库/桶后，51 个数据库对象引用与校验和一致，独立 Cloud 的原账号登录、3 个设计文件、6 张页面图片与 19 条历史版本均已验证。演练没有覆盖现有数据库或存储桶。

## 阿里云 ECS + OSS 部署规划（2026-12-08）

建议初期由一台 ECS 运行 Cloud Node、同版本 dist-cloud、PostgreSQL 和 HTTPS 反向代理；设计归档、图片、缩略图、历史版本文件、协作快照进入独立的私有 OSS Bucket。数据库保存账号、团队、权限、页面与版本索引、对象引用，以及快照之后的协作增量。浏览器中的本地恢复缓存不替代服务器持久数据。恢复平台需要配套数据库、对象文件及必要密钥，Git 仅迁移工程。

当前已验证的对象存储为本机 SeaweedFS；阿里云 OSS 尚未在本项目实测。正式接入需验证 S3 签名、预签名上传/下载、分片上传、元数据校验、复制/删除及协作快照；兼容差异可能需要适配代码，不应仅更换 endpoint 就宣布上线。按阿里云 S3 兼容文档，OSS 使用虚拟主机寻址，应将 object_storage.force_path_style 设为 false；配置真实地域、Bucket 和浏览器可访问的 HTTPS endpoint。官方说明：https://www.alibabacloud.com/help/en/oss/developer-reference/compatibility-with-amazon-s3 。

Bucket 保持私有，以专用 RAM 凭证供后端签发临时上传/下载链接，凭证由运行环境注入。CORS 允许正式网站 HTTPS origin、实际使用的方法/请求头，并暴露分片上传需要的 ETag 等响应头。不要把本机 127.0.0.1、测试邮箱或 SeaweedFS 凭证复制为公网配置。前后端先使用同一网站域名，配置 HTTPS 和 WebSocket；PostgreSQL 仅内部访问。

现有 deploy/docker/compose.yml 包含本地 SeaweedFS、初始化桶和 Mailpit，且尚未完成真实 Docker 启动验证。生产接 OSS 和正式 SMTP 时需要生成对应生产配置，不能原样套用。小规格 ECS 建议接收在开发机或 Linux 构建环境生成的发布产物，避免在线编译 Rust/WASM。服务器容量需结合实际内存、带宽、协作并发和数据库增长压测，尚无生产容量承诺。正式部署前还需确认服务器系统、内存、地域、域名及带宽单位。

升级时替换程序产物/镜像，保留数据库和 OSS，涉及迁移先备份；备份应异地保存并实测还原。公网正式上线前检查登录、真实邮件、邀请权限、普通/分片上传、图片显示、保存重开、历史恢复、多人协作与撤权。Nuxt UI 大文件网页保存等未通过项目见 FIGMA_COMPATIBILITY_TEST_REPORT.md。

## Windows Server 2025 + 北京 OSS 发布包（2026-12-09）

新增 deploy/windows-server/，用于已构建产物的 Windows x64 便携部署，不需要目标服务器安装 Git、Bun、Rust 或 Docker。Configure-Ikundata.ps1 预设 https://ikundata.top:4096、cn-beijing、ikund-data-prod 和 ikund-static-prod；配置时在目标服务器输入 RAM/SMTP 凭证，生成独立数据库和认证密钥。Node、PostgreSQL 与 Caddy 运行环境随发布包提供，模板和工具说明见该目录 README.md。

公共网站入口 4096，80 用于证书验证与跳转；Node 18787 和 PostgreSQL 54329 仅环回监听。OSS 静态包仅上传 upload/ 内的 assets/ 与 brand/；HTML、账号路由、API、WebSocket 留在 Windows。当前静态资源通过同源 Caddy 反代，不绕过 ECS 带宽上限。data 桶私有且无需绑定自定义域名，使用 oss-cn-beijing.aliyuncs.com；static 桶单独公共读。对象存储在目标环境必须先通过 Check-Storage.ps1，再做正式上传、保存和浏览器验收。

本机产物：E:/IkunArt/releases/IkunD-20261209-windows-4096/IkunD-Windows-Server.zip（约 121 MiB）及 IkunD-OSS-Static.zip（约 16 MiB），同目录提供 SHA-256 和中文部署说明。包不包含已有业务数据和访问密钥。详细验证见随包 VALIDATION.md；本地隔离 PostgreSQL、S3 探针、Chromium 注册/保存/刷新、停止重启与转储通过，真实阿里云和目标 ECS 尚未远程部署。源脚本在本轮没有提交／推送。

### 2026-12-09：阿里云 OSS 联调修正

用户首次在真实 OSS 检查中遇到 403 Unknown 和清理 MissingArgument。修正 deploy/windows-server/Configure-Ikundata.ps1 使用官方 AWS SDK 对应的 S3 endpoint https://s3.oss-cn-beijing.aliyuncs.com，公共静态资源域名不变。提供 Repair-Oss.ps1 仅备份并修复已确认北京 data 桶的 endpoint，不重置凭证、邮件、数据库或业务对象。

探针去掉无必要的 HeadBucket 前置权限要求，使用应用实际的 openpencil-sha256 元数据和 Base64 SHA-256；先签名 PUT，失败时输出经脱敏的 OSS XML Code/Message/RequestId/EC。只清理成功创建的随机探针对象，使用 DeleteObject 避免批量删除的 Content-MD5 要求。真实 403 的最终原因仍需新的错误码确认，不能直接归因于用户密钥或权限。

补丁路径 E:/IkunArt/releases/IkunD-OSS-Fix-20261209.zip，附操作说明和 SHA256SUMS.txt。本地完整探针、403 脱敏/不误清理、配置修复备份及幂等测试通过，仍未使用用户真实凭证联调。

## 官网首页更新（2026-12-09）

Cloud 构建新增 pages/landing.html，后端根地址返回官网；/files 仍是平台工作台入口，/admin 仍是管理后台。前端新增的 assets/landing-*.css 需要与同版本前端一同发布到 static 桶；HTML 保留在服务器，不用配置 OSS 静态首页。官网本身不载入编辑器与 WebAssembly。

Windows 既有配置中的 @home path / + redir @home /files 302 会挡住官网，需要移除。新配置生成器已不再生成该跳转；既有部署可用 deploy/windows-server/website-update/Install-Website.ps1 在维护窗口校验文件、暂存、备份旧程序和 Caddyfile、停止并更新，再检查首页。该脚本不会替换 secrets/data 或删除业务对象，无数据库迁移，失败时尝试回退程序与代理配置。执行前仍应保存编辑内容、备份数据库并保留配套对象与密钥。

发布包位于本机 E:/IkunArt/releases/IkunD-Website-20261209/，使用顺序见其中 官网更新说明.md：先上传 OSS ZIP 的 upload/assets、upload/brand 至静态桶根并保留旧哈希资源，再解压 Windows 更新 ZIP 至 C:\IkunD-Website-Update 并运行 Install-Website.ps1 -RuntimeRoot C:\IkunD。旧浏览器在安全保存后接受新版本更新，必要时关闭全部站点标签再打开；不要为更新直接清空 IndexedDB。

本轮只完成构建和隔离浏览器验证，自动审批拒绝直接停服替换本机运行实例，没有实际执行安装器或部署公网。目标 Windows Server 上的安装、证书、OSS 资源与现有业务的验收仍由维护窗口完成。

### 2026-12-09：官网已更新至本机运行服务

- 用户明确授权短暂停服更新后，已将经过 SHA-256 清单验证的官网更新包安装至 E:/IkunArt/open-pencil-backend/app/server 与 app/site。仅重启本机 Cloud 平台进程；数据库和对象存储继续运行，没有执行数据库还原、业务对象删除或重建。
- 更新前创建并通过 pg_restore -l 检查数据库归档，旧 server/site 整体保留在 E:\IkunArt\open-pencil-backend\backups\website-20261209-134450。保留旧哈希静态资源，兼容尚未刷新的浏览器标签。
- 首次站点目录重命名被 Windows 临时拒绝，自动回退并恢复原服务；确认目录可重命名后增加有限重试，再次更新成功。
- 本机 http://127.0.0.1:18787/ 为官网，/files 为平台入口。9 项真实运行实例浏览器检查全部通过，含匿名／已登录入口、移动布局、FAQ／导航、安装 Service Worker 后根页面，未捕获 JS 异常。/health、/ready、/ 均返回 200。验证结果及截图在 scratch/website-local-qa/。
- 此次只更新本机，不涉及 ikundata.top 的云服务器或阿里云 OSS；未提交或推送 Git。
