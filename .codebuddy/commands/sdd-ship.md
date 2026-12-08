---
description: 交付：复核变更、按阶段原子提交、推送分支、按需发 PR（门控 G7）
---

/sdd.ship <NNN>

请按 sdd-orchestrator 技能的「阶段 7」执行：
1. 先确认 `tests/` 全部通过；未通过直接停止并报告。
2. 执行 `git status`，把变更清单展示给我复核。
3. 按阶段原子提交，信息格式 `sdd(NNN): <阶段> <一句话>`。
4. `git push -u origin feature/NNN-name`。
5. 推送规则（当前环境已实测）：GitHub 连接器**只有读权限**，`create_branch`/`push_files`/`create_pull_request` 均报 403；本机 `git push` 被系统层 SIGKILL。因此：
   - 常规同步：走 `scripts/push-via-api.sh`（系统终端 + `GITHUB_TOKEN`，Contents read+write）；
   - 发 PR：到 GitHub 网页手动操作，或等连接器写权限恢复后再用连接器。
   - 执行前先向用户复核变更清单，不要静默推送。
6. **停下等待我确认合并（G7）**。
