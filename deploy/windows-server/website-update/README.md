# IkunD 官网首页更新

本次增加独立官网首页：根地址 / 展示产品介绍，点击“进入编辑器”进入 /files；未登录进入原登录流程，已登录进入原工作台。/admin 和已有设计链接保留。首页不加载编辑器或 WASM。Figma 兼容性、收费和自部署说明按当前真实能力措辞。

## 更新顺序

1. 先解压配套 IkunD-Website-OSS.zip，把 upload/ 内的 assets/、brand/ 上传至 ikund-static-prod 桶根目录，保留子目录、文件名和旧哈希文件。该桶保持公共读，禁止公共写；不改 ikund-data-prod 的私有权限。部署前可从网站域名下抽查新 CSS 文件是否返回 200。
2. 服务器更新 ZIP 解压到独立目录，如 C:\IkunD-Website-Update。不要直接覆盖进 C:\IkunD，也不要解压到其 data/、app/ 或 backups/ 内。
3. 先保存编辑内容并安排短暂维护窗口。建议运行现有 Backup-Database.ps1，并保留配套 OSS/配置备份。此更新没有数据库迁移，不会迁移账号或删除数据。
4. 管理员 PowerShell 执行：

~~~powershell
cd C:\IkunD-Website-Update
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-Website.ps1 -RuntimeRoot C:\IkunD
~~~

脚本会校验更新文件、暂存新产物、保留旧哈希资源、停止本目录的服务，将旧 app/server、app/site 和 Caddyfile 保存到 backups/website-时间，再更新并重启。只删除本部署包生成的根地址 / -> /files 跳转规则，让 / 请求交给新后端。启动失败时尝试回退旧程序和代理配置。不会修改 secrets/、业务数据库内容或 OSS 对象。

5. 打开 https://ikundata.top:4096/，应看到官网；点击“进入编辑器”后进入平台。/files、/admin 继续使用。更换程序不会重置已有账号。
6. 老浏览器如果仍显示原入口，请先保存编辑中的内容，接受平台的新版本重新加载提示，再关闭该网站全部标签页并重新打开官网；可先用无痕窗口验证。不要直接清空站点数据，避免丢弃未同步本地草稿。新 Service Worker 已将官网根地址排除出离线编辑器回退，独立编辑器的离线行为保留。

## 验证范围

20 项路由与缓存规则测试通过；Cloud 类型、Service Worker 类型、测试类型、相关 lint 通过；生产前后端构建通过。隔离只读预览验证桌面和手机、锚点和 FAQ、匿名入口到登录、登录状态进入工作台、Service Worker 安装后根页面，以及浏览器无 JS 异常。静态资源和页面在本地验收，未连接远程 ECS 执行本更新。

安装脚本进行了 PowerShell 语法和清单检查，尚未在你的 Windows Server 2025 上实机执行。自动审批拒绝直接停止和替换本机运行实例，本轮没有实际应用安装脚本或更新公网服务。请在维护窗口按上面步骤手动安装；保留回退备份。ZIP 不包含密钥、数据库、运行日志或已有设计数据。
