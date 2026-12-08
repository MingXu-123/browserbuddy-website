# BrowserBuddy Alipay API (CloudBase)

本目录只用于 china 分支和腾讯云 CloudBase。不要部署到海外 Cloudflare Worker。

## 当前安全状态
- 真实支付默认关闭：必须由环境变量 ALIPAY_PAYMENTS_ENABLED=true 才会生成收银台表单。
- 订单金额由服务端固定为 CNY 1.00，忽略浏览器传入金额。
- 仅在 RSA2 通知验签通过，并核对 app_id、可选 seller_id、商户订单号和金额后才标记 PAID。
- 同步 return_url 不作为付款凭证。
- 下载接口要求每单独立的 256 位随机 token，且订单必须为 PAID。
- 私钥绝不放入 GitHub 或浏览器代码。

## CloudBase 部署
1. 在环境中创建文档型数据库集合：browserbuddy_orders。
2. 创建普通云函数，名称 alipay-api，入口 index.js，导出 main。
3. 运行时：Cloud Function V2 使用 Node.js 24；V1 使用 Node.js 18 或更高版本。
4. 安装 package.json 中的依赖。
5. 若当前环境是 Cloud Function V2，在函数环境变量设置中启用 API Key Settings，选择本环境 API Key，使平台注入 CLOUDBASE_APIKEY。
6. 在 HTTP 网关创建以下路由，全部关联同一个 alipay-api 函数：POST /api/alipay/create、POST /api/alipay/notify、GET /api/alipay/status、GET /api/alipay/download、GET /health。

## 服务端环境变量
- ALIPAY_PAYMENTS_ENABLED=false（先保持 false，产品签约、应用审核和端到端测试完成后才可改 true）
- ALIPAY_APP_ID：支付宝开放平台应用 ID。
- ALIPAY_APP_PRIVATE_KEY_B64：本地重新生成密钥对后，将 PEM 私钥 base64 编码为单行再放进函数环境变量。
- ALIPAY_PUBLIC_KEY：支付宝公钥，可使用 PEM 或裸 Base64 公钥内容。
- ALIPAY_GATEWAY_URL=https://openapi.alipay.com/gateway.do
- ALIPAY_NOTIFY_URL：HTTP 网关的 /api/alipay/notify 完整 HTTPS 地址。
- ALIPAY_RETURN_PAGE：静态网站 /payment-success.html 的完整 HTTPS 地址。
- ALIPAY_SITE_ORIGIN：静态站点 origin，不带末尾斜杠。
- ALIPAY_API_BASE_URL：HTTP 网关 base URL，不带末尾斜杠。
- ALIPAY_DMG_DOWNLOAD_URL：暂时留空，待安装包放入国内私有对象存储后再配置。
- ALIPAY_SELLER_ID：可选；如后台提供商户 PID，建议配置。

## 支付流程
浏览器 POST /create → 服务端生成唯一订单并签名 → 支付宝返回异步通知 → 服务端验签并更新订单 → 用户返回页面轮询 /status → 下载链接经 /download 授权。

电脑网站支付必须在支付宝开放平台完成相应应用审核和产品签约。RSA2 配置本身不代表已获得线上支付权限。此前泄露到聊天中的应用私钥必须作废并重新生成，不能复用。