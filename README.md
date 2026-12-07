# 简账 · iPhone 记账 App

一个只在手机上保存数据的记账 App。可以导入支付宝、微信账单，识别付款截图，并做分类统计与预算管理。

## 先说清楚：iOS 的限制

苹果不允许第三方 App 读取支付宝、微信的账户或交易通知，所以**做不到后台实时监听支出**。本 App 采用 iOS 上可行的方式：

1. **账单导入**（数据完整）：在支付宝/微信里申请导出“用于个人对账”的账单，把收到的压缩包分享给简账或直接选择文件导入。
2. **截图识别**（近乎实时）：付完款截图，分享给简账；文字识别用苹果自带的 Vision 框架，在手机本地完成，图片不上传。
3. **手动记账**：现金等其它支出补录。

## 功能

- 支付宝 / 微信账单解析：自动识别 GBK / UTF-8 CSV 与 Excel，支持带密码压缩包
- 自动区分支出、收入、退款、转账、不计收支；退款关联到原消费，重复导入自动去重
- 12 类支出、6 类收入的关键词自动分类
- 付款截图文字识别，自动提取金额、商户、时间与账户
- 明细（按天分组、账户筛选）、月度统计（环形图、日趋势、12 个月趋势）、分类预算
- 本机 SQLite 存储 + iCloud 云盘备份/恢复 + CSV 导出

## 在电脑上预览界面

```bash
cd jianzhang
npm install
npx expo start --web
```

浏览器里会显示完整界面。网页预览只用于看界面：截图识别和 iCloud 只在 iPhone 上可用；网页端的 SQLite 同时只支持一个标签页。

## 免签侧载版（不需要付费苹果开发者账号）

项目里带了一个 GitHub Actions 工作流 `.github/workflows/build-ipa.yml`，在云端 Mac 上生成**未签名 IPA**，下载后用 AltStore / Sideloadly 以你自己的普通 Apple ID 签名安装。

限制：
- 免费 Apple ID 签名 **7 天过期**，需要用 AltStore/Sideloadly 重新签名；同时最多 3 个侧载 App。
- 免费签名不支持 iCloud 容器与 App Group，所以侧载版**没有 iCloud 备份，也没有系统分享扩展**。其它功能（账单导入、截图识别、统计、预算、本机存储）都在。
- 建议在手机「设置 → 通用 → VPN 与设备管理」中信任你的开发者证书，并开启开发者模式（iOS 16+）。

步骤：
1. 在 GitHub 新建一个**空仓库**（public 仓库免费 Actions 额度更宽松）。
2. 在本项目目录执行：

   ```bash
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git branch -M main
   git add -A && git commit -m "简账 iOS 项目"
   git push -u origin main
   ```

3. 打开仓库页面 → **Actions** → 左侧选 `Build unsigned iOS IPA (sideload)` → **Run workflow**。
4. 等 15～25 分钟，在本次运行的 **Artifacts** 里下载 `Jianzhang-unsigned-ipa`，解压得到 `Jianzhang.ipa`。
5. 用数据线把 iPhone 连到电脑，通过 **AltStore** 或 **Sideloadly** 导入该 IPA，输入你自己的 Apple ID（需要开启双重认证时在工具里生成 App 专用密码），安装完成后在手机上信任证书。

首次构建若失败，去 Actions 的运行日志里把红色报错复制给我。

## 打包安装到 iPhone

需要**苹果开发者账号**（约 ¥688/年，个人账号即可）。Windows 电脑不需要装 Xcode，由 Expo 的云服务器编译。

1. 安装 EAS 命令行：`npm install -g eas-cli`
2. 登录：`eas login`（用苹果开发者账号绑定的 Expo 账号）
3. 首次打包前配置签名：`eas credentials`（按提示登录 Apple ID、完成双重验证；证书和描述文件交给 EAS 托管）
4. 在苹果开发者中心创建 iCloud Container：`iCloud.com.wb29179.jianzhang`
   （Bundle ID 是 `com.wb29179.jianzhang`；如果想改成自己的 ID，请同步修改 `app.config.ts` 中的 bundleIdentifier、App Group 和 iCloud 容器插件配置）
5. 打包开发内测版：`eas build --platform ios --profile preview --wait`
6. 打包完成后，用 iPhone 打开 EAS 给出的安装链接，按提示安装。

开发内测版有效期通常是一年（免费账号的签名 7 天过期，付费账号一年）；到期重新打包即可。也可以 `eas submit --platform ios` 提交 TestFlight。

> 本项目的原生配置（App Group、iCloud 授权、分享扩展）已通过 Expo 配置插件的内存校验，但**尚未在真机上打包运行过**。第一次打包若遇到签名或授权问题，把 EAS 的报错发给我即可继续修。

## 怎么导入账单

- **支付宝**：我的 → 账单 → 右上角「…」→ 开具交易流水证明 → 用于个人对账 → 选时间范围 → 填邮箱。
- **微信**：我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → 用于个人对账 → 填邮箱。

收到的压缩包有解压密码，密码在支付宝消息或「微信支付」公众号通知里。在 App 的「设置 → 导入账单」里选这个压缩包、输入密码即可；也可以把压缩包直接分享给简账。

## 测试

```bash
npm test          # 账单解析 / 退款关联 / 截图文字解析，17 项测试
npm run typecheck # TypeScript 类型检查
```

## 数据说明

账单属于敏感数据。所有解析、识别、统计都在手机本地完成；备份上传到你自己拥有的 iCloud 云盘，项目里没有任何服务器、账号系统或统计上报。
