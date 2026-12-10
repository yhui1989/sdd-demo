# 快速上手：002 用户注册登录与管理员审核

编号：002 ｜ 对应规格：spec.md v1.1 ｜ 方案：plan.md v1.3 ｜ 宪法：v2.0（云服务路线）

> G6 实现说明。前身为 G0 骨架占位，本次随实现填写。

## 1. 环境依赖

- Node.js ≥ 18（Vite 5 / Vitest 2 要求）
- npm ≥ 9
- 云服务已开通：应用"用户中心"，`applicationId` = `wbapp_DDGdEIlZy2Z6LGDEcMxlZN`
- 数据库 schema（4 表 + RLS + 14 函数）已通过云服务 MCP 工具部署

## 2. 本地启动

```bash
cd <工程根目录>
npm install          # 安装依赖；@tencent-ai/workbuddy-cloud-sdk 走 dev 渠道
npm run dev          # Vite 开发服务器，默认 http://localhost:5173
```

说明：
- 云服务配置在 `src/config/publicConfig.ts`，当前指向 `https://user-auth-center-31487.app.workbuddy.host`。
- **微信授权无法在 localhost 验证**：OAuth 回调必须是已发布 HTTPS 域名的站点根路径，本地/预览地址会被 Relay 拒绝（平台边界，非缺陷）。微信登录需发布后验收。
- 手机号验证码、邮箱验证码为真实云服务能力，本地会真实发送；测试请用可控号码。

## 3. 开发态模拟

自动化测试不依赖真实消息：
- 单元测试 / 集成测试：注入 mock client（`setClientForTest`），只验证调用序列与规则，不发真实短信/邮件。
- E2E（Playwright）：本地校验、导航、守卫可直接跑；涉及真实 OTP 的路径列入上线真实验收。

## 4. 测试命令

```bash
npm run test:unit         # 纯逻辑 + 错误映射（tests/unit）
npm run test:integration  # OTP 序列 / 黑名单拦截 mock（tests/integration）
npm run test:e2e          # 双视口关键路径（tests/e2e）
npm run build             # 类型检查 + 构建
npm run lint              # 代码规范
```

宪法 §5.2【不可协商】：本地测试全部通过才允许 ship。测试失败不得提交。

## 5. 已知边界（诚实记录）

- 本环境（AI 侧）无命令执行能力，未实际运行上述测试；代码与测试文件的真实通过情况需用户在本地终端确认。
- 数据库管理员态功能（reveal_phone、set_admin 等）依赖登录身份 `auth.uid()`；exec_sql 工具角色无登录身份，仅验证了"无权限拒绝"与脱敏表达式，完整链路列入上线真实验收。
- 微信快捷授权/扫码、短信/邮箱真实送达、邮箱找回全链路：均为平台能力，需发布到 HTTPS 域名后真实验收（见 research.md §4 / T-031）。
