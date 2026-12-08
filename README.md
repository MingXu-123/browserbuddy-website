# BrowserBuddy 中国大陆版（CloudBase）

本分支 `china` 专用于腾讯云 CloudBase 静态网站托管。海外版继续使用 `main` 分支和 Cloudflare/Paddle；不要将本分支连接到海外 Worker 的生产构建。

## CloudBase 静态托管部署设置

在 CloudBase 环境 `typical-halibut-d7fh9mvo4bcf84ee` 的静态网站托管中选择「Git 仓库部署」：

- Git 平台：GitHub
- 仓库：`MingXu-123/browserbuddy-website`
- 分支：`china`
- 框架预设：Other / 其他
- 构建命令：留空（纯静态网站）
- 输出目录：`public`

只发布 `public/` 目录。不要把仓库根目录作为输出目录；根目录保留了海外版 Cloudflare/Paddle 文件和开发资料。

## 当前版本范围

- 中文官网首页、购买说明、使用指南和基础法律页面。
- 国内版计划价格：人民币 ¥1，一次性购买。
- 已从本分支的 CloudBase 发布目录移除 Paddle SDK、Paddle client token 和海外结账流程。
- 目前没有真实支付接口、订单写入、支付回调验签或自动下载授权；页面明确显示“支付暂未开放”，不得当作已可收款的正式站点。
- 不要将任何支付宝应用私钥、支付宝公钥或其他服务端密钥提交到 GitHub。

## 下一阶段

1. 在 CloudBase 静态托管预览并验证页面。
2. 根据免费套餐能力，单独开发云函数和订单存储；先做模拟支付回调测试。
3. 只有支付宝支付产品签约、应用审核和备案条件确认后，才启用真实收款。
4. 正式上线前把 DMG 放到适合国内访问的对象存储，并通过服务端验签后发放短时下载授权。
