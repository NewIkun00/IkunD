# IkunD Windows Server 2025 部署说明

本包适用于 Windows Server 2025 x64，包含已构建的前后端、Node 24.23.0、PostgreSQL 17.12 和 Caddy 2.11.9。目标服务器不用安装 Git、Bun、Rust、Docker。默认是全新空数据库，不包含原电脑的账号、页面或密钥。

官网入口：**https://ikundata.top:4096/**，平台入口：**https://ikundata.top:4096/files**。4096 是公网 HTTPS 入口；Node 默认只监听 127.0.0.1:18787，PostgreSQL 只监听 127.0.0.1:54329。

## 1. 先创建 OSS

建议同一地域、尽量与 ECS 一致：

| Bucket 建议名（被占用可加后缀） | 权限 | 内容 |
| --- | --- | --- |
| ikund-static-prod | 仅公共读，禁止匿名写 | OSS 静态包 upload/ 中的 assets/、brand/ |
| ikund-data-prod | 私有，保持阻止公共访问 | 设计归档、图片、封面、历史版本文件、协作快照 |
| ikund-backup-prod（建议） | 私有，保持阻止公共访问 | 数据库转储、对象存储备份及受保护的恢复资料 |

前两个是当前方案的业务桶，第三个是独立备份用途。使用普通通用 Bucket、标准存储，设计数据不要选归档类型。不要给 data/backup 桶开公共读；不要设置自动删除仍在使用的业务文件。静态桶需要单独允许公共读取，不能因此关闭其他桶的阻止公共访问。公开资源桶不上传本包 secrets/、data/、日志或数据库备份。

私有 Bucket 不需要绑定自定义域名。它也有阿里云外网 Endpoint，外网连接并不等于匿名可读取；浏览器使用后端签发的临时链接访问私有对象。

创建专用 RAM 身份，限制在业务 data 桶内的读写、查询对象、复制、删除和分片上传权限。不要使用主账号 AccessKey。runtime 不需要写 static/backup 桶。凭证只在服务器运行 Configure.ps1 时输入，不在聊天或 GitHub 发送。

data 桶 CORS：

- 来源：https://ikundata.top:4096（必须包含端口）。
- 方法：GET、HEAD、PUT、POST、DELETE。
- 允许请求头：*。
- 暴露响应头：ETag、Content-Length、Content-Range、x-amz-meta-openpencil-sha256、x-oss-meta-openpencil-sha256。
- 缓存时间：300 秒。

## 2. 上传 OSS 静态包

解压 OSS 静态资源 ZIP，将 upload/ **里面**的 assets/ 和 brand/ 上传至 static 桶根目录，最终对象名应为 assets/xxx.js、brand/xxx.svg，不能多一层 upload/。上传时保持子目录，不改文件名。不上传 README、清单或整个 Windows 包。

这是静态资源托管，不是独立整站。不要给 OSS 根目录设置 index.html 来代替应用；登录、HTML 页面、/api/、/documents/ 和 WebSocket 仍由 Windows 后端处理。

确认 JS 的 Content-Type 为 application/javascript 或 text/javascript，CSS 为 text/css，WASM 为 application/wasm，SVG 为 image/svg+xml。首次部署可设置 Cache-Control: public,max-age=3600；带内容哈希的 assets 可以长期缓存，但不要批量清除旧版本文件，仍有旧编辑器标签页会请求它们。

记下 static 桶公网域名，例如 ikund-static-prod.oss-cn-beijing.aliyuncs.com（你的已确认北京 Bucket 域名）。不要填 -internal 内网域名。默认对象域名无需先绑定网站域名。

## 3. Windows 服务器准备

1. 将 Windows ZIP 上传并解压到一个独立目录，例如 C:\IkunD；尽量不要放在桌面、临时目录或带空格的路径。
2. 以管理员身份打开 Windows PowerShell，进入 C:\IkunD。
3. 执行：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Verify-Package.ps1
~~~

4. 域名 ikundata.top 的 A 记录指向 ECS 公网 IPv4。若有 AAAA，必须正确指向此服务器，否则先移除错误记录。
5. ECS 安全组和 Windows 防火墙允许入站 TCP 80、4096。80 用于自动 HTTPS 证书验证和跳转，4096 提供网站 HTTPS。不要公开 18787、54329。出站需可访问 DNS、HTTPS、OSS 和 SMTP。
6. 如果 ECS 位于中国内地，按阿里云要求完成域名备案等接入手续，不能通过改端口绕过。

可执行以下命令新增指定端口的 Windows 防火墙规则（不修改其他规则）：

~~~powershell
New-NetFirewallRule -DisplayName 'IkunD HTTP certificate validation' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 80
New-NetFirewallRule -DisplayName 'IkunD HTTPS 4096' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4096
~~~

## 4. 配置正式 OSS 和邮件

准备正式 SMTP 服务及发件人，验证邮件、密码重置、邀请都依赖邮件；本包不包含本地 Mailpit 测试邮箱。

把下面示例中的地域、桶名、SMTP 和发件人替换成实际值：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure.ps1 `
  -PublicUrl 'https://ikundata.top:4096' `
  -OssEndpoint 'https://s3.oss-cn-beijing.aliyuncs.com' `
  -OssRegion 'cn-beijing' `
  -OssBucket 'ikund-data-prod' `
  -PublicAssetsHost 'ikund-static-prod.oss-cn-beijing.aliyuncs.com' `
  -SmtpHost 'smtp.example.com' `
  -SmtpPort 465 `
  -MailFrom 'IkunD <noreply@example.com>'
~~~

也可以使用已预设域名、4096 端口和两个桶名的 Configure-Ikundata.ps1，只填写实际地域和邮件参数，例如：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure-Ikundata.ps1 -OssRegion cn-beijing -SmtpHost smtp.example.com -MailFrom "IkunD <noreply@example.com>"`。北京地域已确认，邮件地址仍是示例，请替换。`-UseLocalAssets` 可先从 Windows 直接提供完整前端，之后再接静态桶。

按提示输入 OSS AccessKey ID、Secret、SMTP 用户和密码/授权码。秘密写在 secrets/ 中，不会打进前端。465 使用隐式 TLS；如果服务商要求 587，按实际参数填写并确保 STARTTLS 可用。

如果暂不使用 OSS 静态托管，省略 -PublicAssetsHost，完整前端会从 Windows 包内提供，账号及业务数据仍接私有 OSS。不要用 -Preview 或 -PathStyle 配置正式阿里云；这两个开关用于隔离本地验收。

初始化会保留已生成的数据库密码和认证签名密钥；不要删除 secrets/ 后重新配置已有数据库。再次配置会复用 secrets/credentials.json，换 OSS/SMTP 凭证请先安全编辑该文件，再运行相同配置命令；不要将它发送给他人。

## 5. 检查对象存储，再启动

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Check-Storage.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start.ps1
~~~

对象检查会在 data 桶的 deployment-check/<随机 ID> 下写少量临时文件，检查签名上传/下载、SHA-256 元数据、分片、复制与清理；不会操作已有业务对象。请让所有检查通过，再正式开放用户使用。阿里云 OSS 与当前 S3 SDK 仍须用你的真实 Bucket 联调；本地通过不代表阿里云一定兼容。失败时保留错误排查，不要改成公共读绕过设计文件权限。

首次启动自动初始化独立数据库并执行应用迁移。启动脚本只检查本目录记录的进程，端口被其他程序占用会报错，不会强行杀进程。若域名或证书失败，检查 logs/caddy.stderr.log，先修复 DNS 和 80 入站。

访问 https://ikundata.top:4096/files 注册并验证自己的账号，随后授予平台管理员：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Grant-Admin.ps1 -Email '你的已验证邮箱'
~~~

没有预置测试账号。不要沿用开发电脑的管理员密码。

## 6. 重启、开机启动和备份

停止并保留数据：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Stop.ps1
~~~

为避免远程桌面注销影响手工启动的进程，正式运行建议管理员执行以下命令，改由 SYSTEM 开机任务启动：

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Stop.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-Autostart.ps1
Start-ScheduledTask -TaskName 'IkunD-Server'
~~~

任务在开机时执行一次，不是崩溃自动拉起的 Windows Service，也不代表已有运行监控。停止产品时使用 Stop.ps1；取消开机启动使用 Remove-Autostart.ps1。首次即按 SYSTEM 运行可避免账号切换带来的目录权限和证书存放差异。

Backup-Database.ps1 只生成并检查 PostgreSQL 转储，不是完整平台备份。还必须配套备份 OSS、config/、secrets/，保留对应发布版本，异地保存并测试还原。不要将本地备份目录放入公共 static 桶。

## 7. 更新与已知限制

更新前备份，Stop.ps1 停止，替换 app/server、app/site 为同一版本，OSS 上传同版资源且保留旧哈希文件，再启动。保留 secrets/、data/、config/；不要把新 ZIP 整体覆盖成一个空数据实例。数据库迁移回滚需独立恢复方案。

当前经由 Caddy 的同源 /assets/、/brand/ 反代读取 OSS，保持现有 Cookie、CSP、Worker、Service Worker 和 WebSocket 行为。资源仍经过 ECS，因此这不会绕过 ECS 带宽上限；直连 CDN/OSS 跨域前端需后续单独适配和验收。

新服务器不会自动带上本机设计；需要旧数据时先做数据库+对象存储一致性迁移。大 Nuxt UI 文件网页保存、复杂 Figma 覆盖及原稿重开验收限制仍保留，详见随包测试报告。没有做过服务器正式公网、多用户压力和你实际阿里云凭证的远程验收。

## 官方说明

- Caddy 反向代理及 HTTPS：https://caddyserver.com/docs/quick-starts/reverse-proxy 、https://caddyserver.com/docs/automatic-https
- OSS 创建 Bucket：https://help.aliyun.com/zh/oss/user-guide/create-a-bucket-4/
- OSS S3 兼容差异：https://www.alibabacloud.com/help/en/oss/developer-reference/compatibility-with-amazon-s3


实例规格备注：阿里云官方规格表中 ecs.e-c1m1.large 为 2 vCPU / 2 GiB。Windows Server 2025 与数据库、Node 同机时内存余量有限；可先单人验收并观察任务管理器，不作生产容量承诺。根据实际占用再决定升级到 4–8 GiB。官方规格：https://help.aliyun.com/en/ecs/user-guide/overview-of-instance-families


## 从源码重新生成 Windows 发布包

先按仓库 DEPLOYMENT.md 构建 dist-cloud 和 packages/cloud/dist-standalone，再在仓库根目录生成诊断工具：

```powershell
bun build deploy/windows-server/storage-check.source.mjs --target=node --outfile=deploy/windows-server/storage-check.mjs
bun build deploy/windows-server/mail-check.source.mjs --target=node --outfile=deploy/windows-server/mail-check.mjs
node deploy/windows-server/package.mjs --out E:/IkunD-Releases/new-release --node E:/tools/node --postgres E:/tools/postgres/pgsql --caddy E:/tools/caddy
```

替换工具目录为已下载的对应 Windows x64 工具目录，输出目录必须尚不存在。诊断工具生成文件、程序二进制、数据库、配置与密钥均不入 Git。打包脚本生成 Windows 与 OSS 两个目录和 SHA-256 清单；按需压缩后分发。网站小版本升级另见 website-update/README.md。
