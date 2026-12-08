---
description: 初始化一个新 SDD 需求：建编号目录、全套文档骨架、Git 分支（门控 G0）
---

/sdd.init <需求名>

请按 sdd-orchestrator 技能的「阶段 0」执行：
1. 扫描 `specs/` 取最大编号 +1（三位补零），把「<需求名>」转为 kebab-case 目录名。
2. 创建 `specs/NNN-name/` 及全套文件：spec.md / plan.md / tasks.md / research.md / data-model.md / quickstart.md / checklists/requirements.md / contracts/。
3. 执行 `git checkout -b feature/NNN-name`。
4. 输出目录清单和分支名，**停下等待我确认（G0）**，不要自动进入规格阶段。
