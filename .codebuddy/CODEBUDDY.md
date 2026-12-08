# 项目记忆（CodeBuddy）

本文件随项目自动加载，是 AI 在本项目里干活的"总入口"。

## 项目标识
- 类型：SDD（规格驱动开发）工作区
- 产出区：`specs/`（规格）、`docs/`（补充文档）、`src/`（代码）、`tests/`（测试）

## 唯一事实源
`specs/NNN-*/spec.md` 是需求事实源；`.specify/memory/constitution.md` 是团队规范事实源。
**冲突时：先改规格，再改代码。绝不允许代码偷偷偏离规格。**

## SDD 流程入口
按顺序执行，不得跳阶段（复杂度分级见 sdd-rules）：
1. `/sdd.init <需求名>` — 初始化目录与分支
2. `/sdd.constitution` — 立宪（仅在规范变更时）
3. `/sdd.specify <NNN>` — 写规格
4. `/sdd.clarify <NNN>` — 澄清歧义
5. `/sdd.plan <NNN>` — 技术方案
6. `/sdd.tasks <NNN>` — 拆原子任务
7. `/sdd.implement <NNN>` — 逐任务实现 + 本地测试
8. `/sdd.ship <NNN>` — 原子提交 + 推送 + PR

## 常用约定
- 规格全中文；编号三位递增（001、002…）；分支 `feature/NNN-需求名`
- 提交信息：`sdd(NNN): <阶段> <一句话>`
- 每个门控点（G0-G7）必须人工确认后才能进入下一阶段
- 本地测试通过才允许 `/sdd.ship`

## 工具使用
- Git 提交推送：先 `scripts/sdd-ship.sh` 本地原子提交；同步远端用 `scripts/push-via-api.sh`（系统终端 + `GITHUB_TOKEN`），因本机 `git push` 被 SIGKILL 且 GitHub 连接器当前只有读权限（写 403）；发 PR 走 GitHub 网页
- 规格审查：召唤 `sdd-reviewer` Agent 在 G2/G4 做对抗式审查

## 禁止事项
- 不脑补需求中没写的边界条件，写入"待澄清"清单
- 不在未经确认时修改 `spec.md` 的范围
- 不把未通过本地测试的代码推送到远端
