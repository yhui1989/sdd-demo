# SDD 脚手架 · 使用说明

一套把 SDD（规格驱动开发）流程固化进 WorkBuddy 的项目级配置。复制本目录内容到你的项目根目录即可用。

## 目录结构
```
.codebuddy/
  CODEBUDDY.md                 项目记忆（自动加载）
  rules/sdd-rules.md           SDD 铁律（永远生效）
  skills/sdd-orchestrator/     全流程编排技能
  commands/sdd-*.md            8 个斜杠命令
  agents/sdd-reviewer.md       规格审查员
.specify/memory/constitution.md  团队宪法（事实源）
specs/_template/               规格/计划/任务/检查清单 模板
scripts/sdd-init.sh            工作区初始化
scripts/sdd-ship.sh            带护栏的提交推送
docs/ src/ tests/              补充文档 / 代码 / 测试
```

## 3 步开始
1. **一次性手动**：配 Git 身份、生成 PAT（Contents read+write）、连接器授权 GitHub/CNB 并 Trust、建远程仓库。注意：当前连接器只有读权限，`git push` 也被系统层 SIGKILL，首次同步须用下方的 API 脚本。
2. **初始化**：`bash scripts/sdd-init.sh --repo <git地址>`，然后把 `.codebuddy/` `.specify/` 提交进仓库。
3. **开干**：在 WorkBuddy 里（工作目录指向本项目）说 `/sdd.init 用户注册`，之后按门控点逐步走。

## 命令速查
| 命令 | 作用 | 门控 |
|---|---|---|
| `/sdd.init <需求名>` | 建编号目录 + 全套文档 + 分支 | G0 |
| `/sdd.constitution` | 立宪（规范变更时） | G1 |
| `/sdd.specify <NNN>` | 写可验收规格 + 审查 | G2 |
| `/sdd.clarify <NNN>` | 澄清歧义 | G3 |
| `/sdd.plan <NNN>` | 技术方案 + 契约 | G4 |
| `/sdd.tasks <NNN>` | 拆原子任务 | G5 |
| `/sdd.implement <NNN>` | 逐任务实现 + 本地测试 | G6 |
| `/sdd.ship <NNN>` | 原子提交 + 推送 + PR | G7 |

## 脚本用法
```bash
# 初始化（安全：不删文件，remote 已存在不覆盖）
bash scripts/sdd-init.sh --repo git@github.com:org/repo.git

# 提交推送（默认 dry-run，必须显式 --push）
bash scripts/sdd-ship.sh 001 "specify 用户注册规格" --dry-run
bash scripts/sdd-ship.sh 001 "specify 用户注册规格" --push
```
`--push` 前需存在 `tests/.last-passed`（测试通过标记），由 `/sdd.implement` 维护或手动 `touch`。

**首次同步到远端（当前环境唯一已验证路径）**：在系统终端执行，不要把 PAT 发给 AI：
```bash
cd /Users/hui.yh/WorkBuddy/2026-12-08-15-49-00/sdd-demo
GITHUB_TOKEN=github_pat_xxx bash scripts/push-via-api.sh
```
脚本会按文件逐条提交到 `main`。也可只同步指定文件（路径相对仓库根）：
```bash
GITHUB_TOKEN=github_pat_xxx bash scripts/push-via-api.sh README.md docs/.gitkeep
```
发 PR 请到 GitHub 网页操作。

## 关键铁律
1. `spec.md` 是唯一事实源：冲突先改规格，再改代码。
2. 全中文、Given/When/Then、显式边界、不脑补。
3. 每个门控点人工确认，不跳阶段。
4. 本地测试通过才 ship。
5. `.codebuddy/` 必须进 Git，团队共享同一套规则。

详见上一级目录 `../SDD-WorkBuddy-搭建方案.md`（调研与选型全文）。
