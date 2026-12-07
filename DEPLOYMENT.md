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
