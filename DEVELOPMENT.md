# 换电脑继续开发

## 1. 获取工程

安装 Git 和 Git LFS，然后：

~~~sh
git lfs install
git clone https://github.com/NewIkun00/IkunD.git
cd IkunD
git lfs pull
~~~

不要只下载 GitHub ZIP：测试素材中有 Git LFS 管理的 .fig 和字体文件。

先阅读 IKUND_STATUS.md 了解已完成的工作，阅读 AGENTS.md、CONTRIBUTING.md 和拟修改目录对应的 AGENTS.md 了解代码边界。上游来源和基线见 UPSTREAM.md。

## 2. 开发环境

- Bun 1.4.4（根 package.json 的 packageManager）。
- Node.js 22+；原本机已验证 24.23.0。Docker 运行时沿用上游固定的 Node 26 镜像。
- Rust 由 rust-toolchain.toml 固定到 1.98.1，包含 wasm32-unknown-unknown。
- Windows 首次编译 Rust 依赖需要 Visual Studio Build Tools 的 C++ 工具链和 Windows SDK；确保 cargo/rustup/bun/node 在当前终端 PATH 内。
- 首次安装会下载上游固定的 CanvasKit、Taffy 等构件，需要访问对应发行下载地址。

完整构建：

~~~sh
node deploy/build.mjs
~~~

它依次执行冻结锁文件安装、HTML 引擎 WASM 编译、工作区包构建、Cloud 前端构建、Cloud Node standalone 构建和 Windows S3 初始化程序打包。大型 Rust 首次编译较慢，失败时查看第一条实际编译/下载错误。

只改前端且依赖/WASM 已就绪：

~~~sh
bun run build:packages
bun run build:cloud
~~~

只改后端且依赖就绪：

~~~sh
bun run --filter @open-pencil/cloud build
bun run --filter @open-pencil/cloud build:standalone
~~~

构建不会自动覆盖原机器 open-pencil-backend/app。仓库内 Windows 部署通过 deploy/windows/build.ps1 复制构建产物，停止旧服务、构建成功后再启动。构建前先备份数据；不要在写入中的线上进程下替换代码。

## 3. 前后端分别在哪

| 工程 | 开发内容 | 生产输出 |
| --- | --- | --- |
| src/、pages/、packages/vue/、packages/theme/ 等 | 门户、画板编辑器、UI 和前端 SDK | dist-cloud/ |
| packages/cloud/src/ | 认证、API、团队、权限、DB、邮件、协作 | packages/cloud/dist-standalone/ |
| packages/core/、scene-graph/、fig/ 等 | 多端共享的编辑/格式/渲染引擎 | 各包 dist/ |
| deploy/ | 构建、配置、启动、容器和代理 | 本机忽略的配置/运行文件 |

同一 monorepo 内的多个包有 workspace 依赖，开发时先保留整个仓库；部署产物可以独立复制。前后端拆分的网络方式见 DEPLOYMENT.md。

## 4. 调试

只调独立画板编辑器：

~~~sh
bun run dev
~~~

默认 1420；此入口不等于登录后的 Cloud 工作台。

调试完整平台，先按 DEPLOYMENT.md 启动 PostgreSQL/S3/Mailpit，并停止已运行的 Cloud Node 进程，保留数据服务。Windows 在同一个 PowerShell 中加载部署环境：

~~~powershell
. .\deploy\windows\common.ps1
bunx vite --mode cloud --host 127.0.0.1 --port 1420
~~~

上面 Vite 保持运行。在另一个 PowerShell 中：

~~~powershell
. .\deploy\windows\common.ps1
$env:OPENPENCIL_CLOUD_DEV_SITE_URL = 'http://127.0.0.1:1420'
bun run --filter @open-pencil/cloud dev
~~~

浏览器访问后端 http://127.0.0.1:18787/files，后端把页面资源交给 Vite，登录、API 与 WebSocket 仍走同源后端。切换开发/生产时不要同时启动两个占用 18787 的 Cloud 进程。common.ps1 只加载环境，不会启动服务。上游也提供 bun run cloud:dev（Docker/Portless 工作流），用法见 tools/dev/cloud/。

## 5. 检查与提交

基础检查：

~~~sh
bunx vue-tsc --noEmit -p tsconfig.json
bunx vue-tsc --noEmit -p packages/cloud/tsconfig.json
bun run check:arch
bun run check:i18n
git diff --check
~~~

相关测试：

~~~sh
bun test --preload @open-pencil/test-support/vue/sfc ./packages/cloud/tests/integration/server/workspaces/workbench.test.ts
bun test --preload @open-pencil/test-support/vue/sfc ./packages/cloud/tests/email
~~~

后端集成测试使用项目测试支持库，不要手动把生产数据库地址填进测试。按改动范围追加自动保存、分享、门户等测试；上游完整贡献检查为 bun run check、bun run test:unit、bun run test，所需环境见 tests/AGENTS.md。

~~~sh
git status
git add <本次源码和文档>
git commit -m "feat: describe the IkunD change"
git push origin main
~~~

不要提交 deploy/windows/secrets、deploy/windows/data、deploy/docker/.env 或运行目录。不要修改已发布旧迁移来适配数据库，新增顺序迁移并在 migrate.ts 注册。
