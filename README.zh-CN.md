# Agora 银行卡支持助手

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

> **Conversational AI v3：** 此分支通过 `agora-agents` 3 使用 Agora Conversational AI v3 API。之前的 v2 Engine 版本保留在 [`v2` 分支](https://github.com/AgoraIO-Community/agora-financial-verification-demo/tree/v2)。

基于 Agora、Next.js 和服务端工具的虚构银行语音演示。界面随任务变化，显示身份验证、交易详情、操作确认和卡片状态或案件回执。工具结果返回模型，浏览器同步服务端状态。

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
```

在 Agora 项目启用 Conversational AI 和 RTM。安装 cloudflared（macOS 可执行 `brew install cloudflared`）。复制配置文件后，在 `.env.local` 中填写 `NEXT_PUBLIC_AGORA_APP_ID` 和服务端 `NEXT_AGORA_APP_CERTIFICATE`。

`pnpm dev:voice` 自动启动临时 Cloudflare 隧道，只转发带授权头的 `POST /api/bank/tools` 请求。按 Ctrl+C 关闭。已有公网 HTTPS 地址时，可填入 `AGENT_TOOL_SERVER_URL`，直接运行 `pnpm dev`。语音工具执行后，浏览器通过会话事件流收到通知并获取最新状态。重连和语音轮次切换时也会刷新。可同时配置 `AGORA_CUSTOMER_ID` 和 `AGORA_CUSTOMER_SECRET` 开启即时 RTM 推送。

```bash
pnpm run doctor
pnpm dev:voice
```

仅使用当前会话界面提供的虚构姓名、生日和卡尾号。新会话会选择不同的客户和交易记录，同一通话内的数据保持一致。操作需先查看确认内容，再明确确认或拒绝。不要输入真实身份资料或银行卡密码。

## 状态与验证

本地默认使用单进程内存，重启会清空会话。Vercel 或多实例部署需要配置服务端 `REDIS_URL`，连接同一个 Redis 6.2+ 主节点。会话在创建 30 分钟后过期。在 Vercel 启用系统环境变量，生产回调默认使用 `VERCEL_PROJECT_PRODUCTION_URL`。预览环境需设置 Agora 可访问的 `AGENT_TOOL_SERVER_URL`。

运行 `pnpm run verify`。离线检查和构建不能证明语音与 RTM 已正常运行，需另行验证语音、工具结果、模型响应和 UI 更新的完整流程。

更多配置与扩展说明见 [English README](README.md)、[开发步骤](RECIPE.md)、[架构](ARCHITECTURE.md) 和 [开发计划](docs/CARD-SUPPORT-BUILD-PLAN.md)。
