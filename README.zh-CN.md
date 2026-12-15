# Agora 银行卡支持助手

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

基于 Agora、Next.js 和服务端工具的虚构银行语音演示。界面随任务变化，显示身份验证、交易详情、操作确认和卡片状态或案件回执。工具结果返回模型，RTM 将服务端状态推送到浏览器。

## 功能

- 客服场景：验证虚构资料、查询交易、锁定遗失卡片、保存旅行通知、记录模拟人工转交。
- 欺诈提醒场景：由助手在浏览器内发起对话，核实标记的交易。不会拨打真实电话。
- 支持语音和点击操作，以及分角色字幕、语音可视化、操作确认和失败状态。

数据和操作均为模拟，不会更改真实银行卡、提交真实争议或联系工作人员。验证使用公开测试资料，不是生产身份认证。

## 本地运行

使用 Node.js 24 和 pnpm 9.15.9。

```bash
cp env.local.example .env.local
pnpm install --frozen-lockfile
pnpm run doctor
pnpm dev
```

在 `.env.local` 中配置 `NEXT_PUBLIC_AGORA_APP_ID`、服务端 `NEXT_AGORA_APP_CERTIFICATE`、`AGENT_TOOL_SERVER_URL`、`AGORA_CUSTOMER_ID` 和 `AGORA_CUSTOMER_SECRET`。后两项是 RTM 推送使用的 Agora REST 凭据，不是 App Certificate。启用 Conversational AI 和 RTM。

本地执行 `ngrok http 3000`，将 HTTPS 源地址（不含路径）填入工具地址，修改后重启应用。完整语音流程需要所有配置；请先解决 doctor 警告。不要公开服务端密钥。

仅使用当前会话界面提供的虚构姓名、生日和卡尾号。新会话会选择不同的客户和交易记录，同一通话内的数据保持一致。操作需先查看确认内容，再明确确认或拒绝。不要输入真实身份资料或银行卡密码。

## 状态与验证

无需银行 API、Redis 或数据库。状态保存在单个 Node 进程中，到期或重启后失效。多实例或无服务器部署必须先添加共享状态存储；不能直接认为 Vercel 部署与本地等价。浏览器存储不是银行数据来源。

运行 `pnpm run verify`。离线检查和构建不能证明语音与 RTM 已正常运行，需另行验证语音、工具结果、模型响应和 UI 更新的完整流程。

更多配置与扩展说明见 [English README](README.md)、[开发步骤](RECIPE.md)、[架构](ARCHITECTURE.md) 和 [开发计划](docs/CARD-SUPPORT-BUILD-PLAN.md)。
