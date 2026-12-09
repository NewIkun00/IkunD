# IkunD OSS 静态资源包

仅将 upload/ 内的 assets/ 和 brand/ 上传至公共静态资源 Bucket 根目录；不能上传外层 upload/ 目录，不能把 Windows 服务端 ZIP 上传至此桶。

建议桶名：ikund-static-prod。公共读、禁止公共写。用户设计与图片用另一个私有桶 ikund-data-prod；建议备份使用 ikund-backup-prod 私有桶。名称被占用时加后缀，地域尽量与 ECS 一致，普通通用 Bucket、标准存储。

本包不是独立登录网站，不包含可以替代后端的 index.html 或接口。用户入口仍为 https://ikundata.top:4096，Windows 包配置 -PublicAssetsHost 为 static 桶的公网域名后，/assets/、/brand/ 经同源入口读取 OSS。

OSS 控制台：Bucket -> 文件列表 -> 上传文件，保持目录。完成后核对 assets/ 与 brand/ 位于桶根，并抽查清单中的对象。JS: application/javascript，CSS: text/css，WASM: application/wasm，SVG: image/svg+xml。可先设 Cache-Control: public,max-age=3600；更新只追加/覆盖当前资源，不删旧哈希资源，防止旧编辑器断开。

manifest.json、README.md 仅用于本地校验，不上传。禁止上传密钥、数据库、日志、备份或业务设计文件。static 桶需要仅对公开资源单独允许公共读，data/backup 桶保持私有与阻止公共访问。

此模式仍由 ECS 反代资源，不能节省 ECS 出网带宽；后续若需要浏览器直连 CDN，需要另行调整资源域名/CSP/Worker 并验收。
