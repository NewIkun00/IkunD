# 真实 Figma 文件兼容性测试

测试日期：2026-12-08（Asia/Shanghai）。测试对象为本机 IkunD 当前工作区及 4173 浏览器生产构建；本轮没有改动用户设计、线上 Figma 文件或业务数据库，没有提交或推送 Git。

## 结论

Gold、Material 3、Nuxt UI 三个真实 Figma 归档均能被读取，原始数据保存检查通过。Gold 和 Material 3 的网页导入、抽样页面切换、改名、撤销、重做及导出流程通过。Nuxt UI 的网页导入与三个抽样页面显示通过，保存流程结果见下文；它的大体量和字体问题仍需专项验收。

这些结果不能作为“与 Figma 完全一致”或“所有项目都能无感迁移”的结论：两个设计库存在未应用的覆盖记录；尚未取得在线原稿访问权限，未完成全项目原稿像素对照，也没有把本轮输出重新导入 Figma 验证。

## 样本与覆盖

| 原始文件 | 字节数 | 可见页面 | 原始节点记录 | 图片 | 原始记录及图片保存 | 网页首次导入 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| tests/fixtures/gold-preview.fig | 550,091 | 1 | 3,519 | 3 | 通过 | 约 1.9 秒 |
| tests/fixtures/material3.fig | 57,312,586 | 33 | 87,237 | 89 | 通过 | 约 4.8 秒 |
| tests/fixtures/nuxtui.fig | 85,671,218 | 120 | 315,274 | 746 | 通过 | 约 31–33 秒 |

页面数量不包含 Figma 的内部资源 Canvas；其原始记录仍纳入保存检查。一个组件实例可能展开为许多编辑节点，原始记录数、实际加载的节点数和全量视觉摘要节点数是不同指标。

原文件 SHA-256：

- Gold：8E54EFE5F1E11A1BF3CCE669A4DE8E3FA42047F4325472DA2D8CD3B152C2DA33
- Material 3：75C99E40A4A0E62DB6E8F1127EF586369CC6737BD8C9F6369191CE7431F43519
- Nuxt UI：ADD13FD8037EA2D1C3DF1E86A224425B0C11DFA093F102A60B9E122AC8EA4361

## 保存与重开

每个样本均通过 Core 的正式 FIG 读写接口执行以下检查，重进程隔离大型文件：

1. 按编辑器的懒加载路径读取首页，未编辑即导出。
2. 比较归档内全部解码后的原始节点记录，结果完全一致，合计 406,030 条。
3. 比较所有图片内容 SHA-256，合计 838 张，结果完全一致。
4. 改首页一个图层的名称后再次导出：每个文件恰好一条原始记录的 name 字段变化，其他记录、字段和图片保持一致。
5. 用正式读取接口重新打开导出文件，验证图层新名称。

这说明所测改名和未编辑保存没有丢弃未加载页面、图片、变量、组件及未知字段的原始节点记录；不表示所有字段都已被编辑器正确解释，也不代表复杂编辑、结构变更或 Figma 重开已经通过。

独立进程端到端耗时约为 Gold 1.1 秒、Material 3 5.2 秒、Nuxt UI 78.4 秒。峰值 RSS 分别约 525、2,721、16,694 MiB。该测试同时保留原始文件、多个解码对象与导出文件，属于归档校验内存，不能作为日常编辑、后端服务或服务器选型内存要求。

## 网页实际流程

在临时浏览器上下文中测试，不使用用户浏览器登录态或恢复缓存。

- Gold：Page 1 打开、渲染、图层改名、撤销、重做、导出通过。
- Material 3：Getting started、Date & time pickers、Tooltips 三个页面切换、渲染通过；图层改名、撤销、重做、导出通过，未捕获 pageerror。后两个页面切换约 4.2 秒、0.4 秒。
- Nuxt UI：Welcome、FileUpload、Structural Elements 三个抽样页面成功切换并截图；不代表 120 个页面全部逐页完成视觉验收。
- Nuxt UI 的 FileUpload 页面出现 1 个字体不可用或替代提示。文本换行、宽度和字体观感需要在字体可用后单独验收；本轮没有更换原始设计字体来掩盖差异。

Nuxt UI 最初通过 Playwright route.fulfill 传入文件时，Base64 消息超过 Chromium DevTools 的 100 MiB 缓冲，出现 Connection closed, not enough capacity。已改为直接由本地 HTTP 静态服务读取原文件，随后成功导入；这两次传输失败不计为产品导入崩溃。

## 严格解释诊断

全量页面解析的诊断回调次数如下，不能把这些数字理解为丢失图层数、唯一错误数或已经确认的视觉差异：

| 文件 | 未解析赋值 | 未解析属性覆盖 | 未解析绑定 | 缺失组件 |
| --- | ---: | ---: | ---: | ---: |
| Gold | 0 | 0 | 0 | 0 |
| Material 3 | 411 | 834 | 0 | 0 |
| Nuxt UI | 42 | 4,160 | 0 | 0 |

正式读取器支持保留文件中无法应用的旧覆盖记录并继续打开。Material 3 已收集的样本诊断原因为 missing-target；需要到 Figma 原稿确认是遗留无效引用还是解释缺陷。文件能打开、保存原记录不丢，与这些覆盖在画布上正确生效是不同的验收项目。本轮没有凭猜测修改组件覆盖规则。

## 独立 Figma 图像基准

已执行 packages/core/tests/canvas/instance-scale.test.ts：8 项通过，0 失败，33 次断言。它把实际渲染的尺寸及 RGBA 像素与仓库内既有 Figma 导出基准比较，覆盖嵌套组件的直接编辑、变量、声明绑定、组件编辑、表达式、实例缩放和定义缩放。

这些是既有局部用例，不能冒充本轮 Gold / Material 3 / Nuxt UI 的整项目截图对照。在线 Gold 原稿 create_session 返回无编辑访问权限，因此没有在线修改或截图；用户已选择先测试现有本地真实文件。

## 证据与复现

本机私有运行证据位于 scratch/figma-compat（Git 忽略）：roundtrip.ts、diagnostics.ts、浏览器脚本、三个 *-before.json 全量摘要、*-result.json、截图及导出副本。原始 fixtures 未修改。

日志位于外部运行目录 E:/IkunArt/open-pencil-backend/logs，文件名前缀 figma-。浏览器最终 Gold / Material 3 日志为 figma-browser-small-final.log；独立像素基准日志为 figma-independent-raster.log。全量摘要通过现有 tools/generate/visual-oracles/src/operations/compare/digest.ts 生成。

PowerShell 先加载 E:/IkunArt/open-pencil-local/env.ps1，再运行：

~~~powershell
bun scratch/figma-compat/roundtrip.ts gold-preview
bun scratch/figma-compat/roundtrip.ts material3
bun scratch/figma-compat/roundtrip.ts nuxtui
bun test packages/core/tests/canvas/instance-scale.test.ts
~~~

大型文件应顺序运行，避免同时保留多份大图或干扰正在使用的编辑器。浏览器样本为 1440×960、Headless Chromium、SwiftShader；上述速度不是生产性能承诺。

## 尚未验收

- 在线 Figma 对应原稿的等尺寸、等字体、等色彩空间整页像素对照。
- 输出 .fig 在 Figma 中重新导入后的视觉、编辑和组件／变量行为。
- 复杂实例交换、覆盖、变量模式切换、自动布局、蒙版、特殊字体、原型、动画、插件数据等逐项迁移矩阵。
- 本轮真实文件在 Cloud 平台的上传、历史版本、多人协作往返；前次通用协作／保存测试不替代这些真实文件的专门验收。
- 全浏览器、低内存设备和大规模复杂项目的稳定性。

## Nuxt UI 浏览器保存结果与优先级

通过直接 HTTP 读取原文件，Nuxt UI 在两轮中均成功导入并切换至 Welcome、FileUpload、Structural Elements。随后对 Structural Elements 中的图层改名并调用产品正式 saveFigFileCopy；最后一次运行在包含导入及切页的 180 秒总时限到达时仍未返回，由测试 watchdog 主动关闭临时浏览器，退出码 0。不能把主动关闭后的 Target page/context/browser closed 当作产品自行崩溃；也不能把这次保存记为成功。

该轮曾与补充的 Nuxt UI 全量诊断进程重叠，机器可用物理内存一度约 1.5 GiB；已终止补充诊断并释放内存。浏览器测试渲染进程期间观察到约 6.7 GiB 工作集。这属于受内存压力影响的失败验收，不是干净环境性能基准，也没有证据足以断言 OOM。此前独立 Bun 归档保存已通过，但不能替代这个网页保存流程。

优先跟进：

1. P1：在没有其他大型解析任务的环境，隔离复现 Nuxt UI 网页保存，分别记录导出文件字节生成、恢复缓存、缩略图写入阶段，找出卡住位置；优化后重跑导出和重开。当前大体量设计库的网页保存不作稳定性承诺。
2. P1：补齐原稿访问与 Figma 重开验证，确认覆盖诊断是否影响实际画面；没有独立依据前，不猜测修改实例覆盖语义。
3. P2：核对 Nuxt UI 字体缺失的具体 face、字体来源和替代行为，完成同字体文本排版对照。

本轮没有改变导入／导出语义或部署产品修复；提交物为测试结论及进度记录。测试临时静态文件已从 dist/__qa 清理，私有证据仍保留在 scratch/figma-compat 和外部 logs。
