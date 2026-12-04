# 来源与许可证

IkunD 基于 [OpenPencil](https://github.com/open-pencil/open-pencil) 进行品牌、登录工作台、团队/画板权限和本地部署改造。

- 上游基线：d37378206f74da190a9dfed370e614a46baba6d8，0.18.0-beta.1。
- IkunD 仓库：https://github.com/NewIkun00/IkunD。
- 初始 main 提交为当前源码快照，没有把本地浅克隆伪装成完整上游 Git 历史；上游历史可在其仓库查阅。
- 原始许可证、NOTICE、第三方归属和 SDK/协议标识保留；具体许可范围以根目录及各子包的 LICENSE / NOTICE 为准。
- README 中保留了上游文档。IkunD 的新增说明见 IKUND_STATUS.md、DEVELOPMENT.md、DEPLOYMENT.md。
- 本次 IkunD 改造与交接有 AI 辅助。

未来同步上游时请单独添加 upstream remote，在分支中审阅和移植；不要用上游文件直接覆盖 IkunD 工作台、权限检查或新增数据库迁移。当前仓库与上游采用独立提交历史，不能假定一次普通 git pull upstream master 能自动合并。
