---
description: 写规格：把 PRD/口述需求转成可验收的 spec.md（门控 G2）
---

/sdd.specify <NNN>

请按 sdd-orchestrator 技能的「阶段 2」执行：
1. 读取 `specs/NNN-*/` 目录，结合我提供的 PRD / @引用文档 / 口述需求。
2. 按模板写 `spec.md`：每条需求 = 用户故事 + Given/When/Then 验收标准，显式写出边界。
3. 不确定的点写入 `checklists/requirements.md` 待澄清区，**不要脑补**。
4. 召唤 `sdd-reviewer` Agent 做对抗式审查（G2）。
5. 输出审查结果，**停下等待我确认（G2）**。
