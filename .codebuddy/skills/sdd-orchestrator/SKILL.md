---
name: sdd-orchestrator
description: 规格驱动开发（SDD）全流程编排技能。当用户说"开始一个 SDD 需求"、输入 /sdd.* 命令、或要求按规格驱动方式开发功能时触发。负责初始化目录、写规格、澄清、计划、拆任务、实现、提交推送。
version: 1.0.0
triggers:
  - SDD
  - 规格驱动
  - /sdd.init
  - /sdd.specify
  - /sdd.plan
  - /sdd.tasks
  - /sdd.implement
  - /sdd.ship
tags: [sdd, spec-driven-development, workflow, engineering]
---

# SDD 编排技能

## 触发条件
用户要求按 SDD 方式开发、输入 `/sdd.*` 命令、或说"开始一个 XX 需求"且工作区存在 `.codebuddy/rules/sdd-rules.md`。

## 铁律（必须先读）
执行任何动作前，先读取并遵守 `.codebuddy/rules/sdd-rules.md` 与 `.specify/memory/constitution.md`。冲突时以铁律为准。

## 工作流程（严格按序，门控点需人工确认）

### 阶段 0：初始化 `/sdd.init <需求名>`
1. 扫描 `specs/` 取最大编号 +1（三位补零），生成 kebab-case 目录名。
2. 创建目录结构：
   ```
   specs/NNN-name/{spec.md,plan.md,tasks.md,research.md,data-model.md,quickstart.md}
   specs/NNN-name/checklists/requirements.md
   specs/NNN-name/contracts/
   ```
3. 建分支：`git checkout -b feature/NNN-name`。
4. 输出目录清单，**等待人工确认（G0）**，不自动进入下一阶段。

### 阶段 1：立宪 `/sdd.constitution`
1. 询问团队规范（技术栈约束、代码规范、测试要求、安全红线）。
2. 写入 `.specify/memory/constitution.md`。
3. **G1 人工确认**。仅规范变更时执行。

### 阶段 2：规格 `/sdd.specify <NNN>`
1. 读取用户提供的 PRD / @引用文档 / 口述需求。
2. 按模板写 `spec.md`：用户故事 + Given/When/Then 验收标准。
3. 不确定的点写入 `checklists/requirements.md` 待澄清区，**不脑补**。
4. **G2 人工确认**（可召唤 sdd-reviewer 对抗式审查）。

### 阶段 3：澄清 `/sdd.clarify <NNN>`
1. 逐条向用户提出待澄清问题，一次不超过 5 个。
2. 用户回答后更新 `spec.md` 和检查清单。
3. 直到待澄清区清零，**G3 人工确认**。

### 阶段 4：计划 `/sdd.plan <NNN>`
1. 基于 spec 产出 `plan.md`（技术方案、选型、架构）、`research.md`、`data-model.md`、`contracts/`（OpenAPI 等）。
2. 标注每个技术选型的理由与备选。
3. **G4 人工确认**（建议召唤 sdd-reviewer）。

### 阶段 5：拆任务 `/sdd.tasks <NNN>`
1. 把 plan 拆成原子任务清单 `tasks.md`。
2. 每个任务：编号、描述、输入、输出、依赖、验证方式。
3. 任务粒度标准：单个任务可独立验证、预估 1 个会话可完成。
4. **G5 人工确认**。

### 阶段 6：实现 `/sdd.implement <NNN>`
1. 严格按 `tasks.md` 顺序逐任务实现。
2. 每完成一个任务：跑本地测试 → 记录结果 → 才进下一个。
3. 代码写进 `src/`，测试写进 `tests/`，启动说明写进 `quickstart.md`。
4. 遇到规格未覆盖的情况：停下来写入待澄清区，不自行补全。
5. **G6：全部本地测试通过后**才算完成。

### 阶段 7：交付 `/sdd.ship <NNN>`
1. 复核 `git status` 变更清单，向用户展示。
2. 按阶段原子提交，信息格式 `sdd(NNN): <阶段> <一句话>`。
3. 推送分支：当前环境 `git push` 被系统 SIGKILL、GitHub 连接器写权限报 403，改用 `scripts/push-via-api.sh`（系统终端 + `GITHUB_TOKEN`）同步；PR 到 GitHub 网页操作，或待连接器写权限恢复后再用连接器。
4. **G7 人工确认合并**。

## 提示词模板

### spec.md 模板
```markdown
# 功能规格：<名称>
编号：NNN | 状态：草稿/评审中/已确认 | 事实源：本文件

## 1. 背景与目标
## 2. 用户故事
作为 <角色>，我希望 <能力>，以便 <价值>。
## 3. 功能需求（每条带验收标准）
### FR-001 <标题>
**用户故事**：...
**验收标准**：
- Given <前置> When <操作> Then <结果>
- 边界：<显式写出反直觉边界>
## 4. 非功能需求
## 5. 范围外（Out of Scope）
## 6. 待澄清
## 7. 变更履历
```

### tasks.md 模板
```markdown
# 任务清单：NNN
## T-001 <任务名>
- 输入：
- 输出：
- 依赖：
- 验证方式：
- 状态：[ ] 待办 / [x] 完成
```

## 输出格式
- 每个阶段结束输出：本阶段产出文件清单 + 门控点编号 + "请确认后继续"。
- 禁止在未获确认时自动推进下一阶段。

## 注意事项
- 一个需求一个会话，规格/实现/评审分开跑。
- 涉密数据不上传云端。
- 本地测试未通过，禁止 ship。
