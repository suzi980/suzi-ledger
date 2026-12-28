<div align="center">

<img src="docs/icon-1024.png" width="128" alt="苏子记账图标">

# 苏子记账 · Suzi Ledger

**本地优先、端到端加密云备份、可选手机端 AI 的中文私人记账 App**

Android · arm64-v8a · 无广告 · 无账号也能记账 · 数据默认只在本机

</div>

> 说明：这是苏子记账的**公开发布分支**，使用独立包名 `com.suzi.ledger`。个人开发版与公开版互不覆盖安装。仓库只包含可公开的源码、文档、测试与虚构截图，不包含任何真实账本、真实凭据、签名私钥或大模型权重。

> **来源与许可边界（请先读）**：本项目是个人、非商业、免费分享的本地优先记账实验，不是任何原版商业软件的官方版、授权版或关联项目。它最早从个人学习性复刻工程逐步演变，早期待核查部分可能参考过同类产品的功能、交互或界面表达；我们没有做过正式 clean-room 审计或逐行同源性／法律鉴定，不能宣称全部历史代码绝对原创。`LICENSE` 的 MIT 只覆盖维护者有权授权的原创贡献；任何第三方既有权利仍归原权利人。详见 [PROVENANCE.md](PROVENANCE.md)。如你是权利人并认为某片段不当使用，请通过 GitHub `suzi980/suzi-ledger` 联系具体文件与依据，我们会核查并删除、替换或下架有依据的内容。

---

## 为什么会有这个项目

很多记账 App 功能不少，但要么广告/会员/社区越来越重，要么账本默认上传到别人的服务器；本地工具又常常缺少完整的预算、退款、分期、导入导出与灾备。

苏子记账想做一个**真正属于用户的私人账本**：

- 记账、统计、预算全部本机完成，飞行模式也能用；
- 不登录、不手机号注册、无广告、无云端 Token；
- 需要灾难备份时，不用作者的云，也不把明文交出去：用**你自己的坚果云 WebDAV + 端到端 AES-256-GCM**；
- 可选本地 AI：模型你自己导入，推理只连本机 `127.0.0.1`；不导入模型也能用全部记账功能。

## 功能

### 记账与分类

- **一句话速记**：`午饭13`、`打车26.5`、`买咖啡18支付宝`、`工资8000`、`昨天早餐8.5`、`午饭13，晚饭20` 自动拆分。
- 首页默认扣款账户按钮：微信 / 支付宝 / 银行卡 / 花呗 / 现金；文字里明确写出的账户优先。
- **详细手动记账**：收入/支出、金额、一级+二级分类、账户、日期时间、账本、备注。
- **手续费**：支出成本=金额+手续费；收入净额=金额−手续费。
- **不计入预算**：垫付、代购、待报销仍保留流水，只不占预算。
- 预设 18 个支出大类 + 收入大类、细分百余项；香烟、酒独立分类，不混入饮品；饮品只保留咖啡/奶茶/饮料等。
- **自定义分类**：新增自己的支出/收入分类、emoji、多个二级分类。
- **本机智能分类**：离线物品词库 + 字形相似兜底 + 用户纠错记忆。例：夹子/文件夹/晾衣夹 → 购物-日用百货；充电宝 → 购物-数码电器。分错时在账单改成正确分类保存，以后该关键词优先按你的习惯。

### 账户与账务

- 五个默认账户 + 期初余额，**新增/编辑/删除/恢复账单自动联动账户余额**；校准实际余额自动反推期初。
- **退款关联原消费**：从原支出一键发起，支持部分退款和多次退款；退款不算新收入，冲减原分类/预算/排行；累计超额拦截；有退款的原消费受删除保护。
- **分期计划**：本金、总手续费、期数、首期日、还款账户/分类；本金和手续费按期均摊、最后一期补尾差；到期打开 App 自动补记；每期计划可展开；提前结清；删除计划保留已入账账单。
- **周期账单**：每日/周/月/年规则，到期自动补记，不重复。
- **批量操作**：按当前月或筛选结果多选，统一改账户/分类、切换预算标记、移入回收站。

### 预算、目标、资产

- 总预算 + 分类预算，本机智能预算建议（按过去数月习惯）。
- 攒钱目标：手动 / **跟随账户余额自动更新** / **每月自动存自动累计并预测达成月份**；目标可删除。
- 净资产、账户余额自动计算。

### 统计与可视化

- 周期：本期 / 上月 / 近7天 / 近30天 / **年份（可选2025、2026、2027…）** / 指定月。
- 本期仪表盘：预算状态、本周每日支出柱状、近4周趋势、分类环图。
- 其他周期：总支出、收入、**带正负号的结余**、日均、日/月趋势、支出构成、收入构成。
- 支出与收入都可下钻：单笔 TOP 10 → 分类 → 每日明细；负结余用 `−¥` 粉红显示。
- **消费排行**、**收入排行**、日均/平均每笔/最高一天等。

### 查账与账单管理

- 月历 + 按今天/昨天/日期分组完整流水。
- **点日历某天 → “＋在这一天记一笔” → 日期锁定的一句话速记**，支持多笔和该面板的默认账户。
- 全历史关键词搜索（多关键词 AND）；搜索时底部导航让位隐藏，键盘可收起继续全屏看结果，系统返回退出。
- 结构化筛选：收支、日期范围、金额范围、账户、一级分类、来源、仅含手续费、仅不计入预算。
- 编辑、删除进回收站30天、恢复。
- 首页最近 **10** 笔账单，从新到旧，点一笔查看/编辑。

### 导入、导出、备份

- **Excel 导入**：离线 SheetJS 读取 `.xlsx/.xls`；特别兼容常见中文记账导出的「收支账单」格式（日期+时间分列、一级/二级分类、计入预算、标签等），映射到本 App 分类并去重。也支持通用 CSV/Excel。
- **CSV** 导出、**真实多工作表 XLSX** 导出（账单明细/月度汇总/预算对比/周期规则）。
- **专业财务报告**：六维本地评分、分类与明细；导出独立 HTML，可浏览器打印 PDF。
- **完整 JSON 备份/恢复**：用于跨手机、卸载前手动保存。
- **自动本地快照**：每天首次打开留一份，最近7份，可手动立即创建并回滚，只防误操作。
- **加密云端备份**：见下。

### 云端备份（BYOC：带自己的云）

支持**坚果云 WebDAV**，完全在手机内加解密：

- 配置：WebDAV 地址、账号、第三方应用密码、独立备份加密密码（≥8位）。
- **Android Keystore** 加密保存凭据；密码不以明文写文件、进 JSON 备份或云端。
- PBKDF2-HMAC-SHA256（12万次）派生 → AES-256-GCM；密文信封 `SZLDBK1`；云端只存密文 `.szbk` 和极小元数据 manifest。
- 每天首次打开且联网自动上传一次，同日不重复；手动可随时备份；离线失败不阻塞记账。
- 最近 **30 个自动 + 10 个手动**版本，自动清理更旧版本。
- 历史版本按钮明确为 **「下载并恢复」**：下载→解密→校验→恢复前本机自动快照→恢复全部状态→重算余额/迁移。
- 新手机/卸载重装：重新填同一坚果云账号、应用密码、备份加密密码 → 刷新版本 → 选有账单的旧版本恢复。
- **空账本保护**：重装后本机0笔时不自动上传空备份覆盖视线，页面提示旧版本恢复；避免把2746笔旧账压在0笔空版本下面不知道点哪个。
- 备份不含 GGUF 模型。

> 云端备份需自备坚果云账号。免费版目前月上传1GB/下载3GB，通常足够个人文本账本；政策以官方为准。你填的是可单独撤销的 WebDAV 应用密码，**不是坚果云主密码**；每个用户使用自己的账号。

### 可选本地 AI

- 不自带模型权重、不提供云 AI。可自行导入 GGUF，在手机 CPU 上由 llama.cpp 推理；模型文件与推理完全本机。
- 用法：基于本机真实账本回答查账、复盘、消费建议；**只读问答，不会自动改账**。
- 官方参考模型 Qwen3 系列；真机验证过轻量 Qwen3-0.6B-Q8（约610MB），速度约数秒；更大模型需更多内存。模型须另行下载并遵守其自身许可。
- 不需要 AI 可完全忽略，所有记账/统计/云端备份均不依赖模型。

## 截图

所有截图来自自动化测试的**虚构数据**。

<p align="center">
  <img src="docs/screenshots/statistics.png" width="240" alt="周期统计与负结余">
  <img src="docs/screenshots/income-ranking.png" width="240" alt="收入排行">
  <img src="docs/screenshots/quick-entry.png" width="240" alt="点日历后的一句话速记">
</p>
<p align="center">
  <img src="docs/screenshots/cloud-backup.png" width="240" alt="端到端加密云端备份">
  <img src="docs/screenshots/installments.png" width="240" alt="分期计划">
  <img src="docs/screenshots/spending-ranking.png" width="240" alt="单笔消费排行">
</p>

## 隐私与安全

- 记账、预算、统计、导入导出、快照均在本机处理；安装包无广告 SDK、无统计埋点、无作者服务器。
- 默认发行配置 `runtime-config.js` 为 `manualOnly: true`，云端 AI 代码路径不启用；本地 AI 推理仅回环地址。
- 笔记、账本、昵称头像、分类记忆、备份都只属于用户自己的手机；Android 系统备份/换机迁移不保证，需要灾备请导出 JSON 或开启加密云备份。
- 云端备份端到端加密，但**备份加密密码忘记后无法找回**。应用密码和备份密码请在安全地方保存。
- 公开仓库不包含签名私钥；Release APK 使用单独的发布密钥签名。自行构建时不要提交 keystore。

## 下载与安装

从 GitHub **Releases** 下载为公开版签名的 APK（arm64-v8a，Android 8.0+）。应用名为「苏子记账」，公开版包名 `com.suzi.ledger`，与个人分支互不覆盖。

> 请只从你信任的发布页下载 APK，并核对 SHA-256。自己构建最安全。

## 从源码构建

环境：Windows PowerShell、Android SDK（aapt/zipalign/apksigner/d8，build-tools 含 `android-14` 目录与 API 34 `android.jar`）、JDK 21。脚本默认沿用便携工具链布局：`%ANDROID_SDK_ROOT%` 下包含 `android-14` 构建工具、`android-34/android.jar`、`jdk-21.0.2`。使用标准 Android Studio SDK 时可调整 `tools/build-apk.ps1` 顶部路径。

```powershell
$env:ANDROID_SDK_ROOT = 'C:\your\portable-android-sdk'
$env:SUZI_KEYSTORE = 'C:\secure-outside-repo\suzi-release.keystore'
$env:SUZI_KEYSTORE_PASS = 'your-keystore-password'
$env:SUZI_KEY_ALIAS = 'suzi-release'
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\build-apk.ps1
```

输出在 `dist/SuziLedger-2.23.2-public.apk`。签名密钥和密码由环境变量提供，**不要提交到仓库**。

### 可选：带入本地 AI 运行时

默认源码仓库不提交约291MB的 llama.cpp Android 动态库/服务二进制。没有它们，App 其余功能完全正常，本地 AI 页面会提示当前安装包不含可用 arm64 推理库。

若要启用本地 AI：

1. 从 llama.cpp 官方 Android 构建取得 arm64-v8a 的 `libggml*.so`、`libllama*.so`、`libmtmd.so`、`libllama_server.so` 等；
2. 放到 `app/libs/arm64-v8a/`（此目录已 `.gitignore`，不要提交）；
3. 重新运行 `tools/build-apk.ps1`，脚本会把这些 `.so` 打包到 APK `lib/arm64-v8a/`；
4. `.gguf` 模型仍不打包，用户自行在手机上导入。

## 自动化验证

```powershell
npm install
$env:BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' # 任意 Chromium 内核路径
npm test
```

`tests/cloud-backup.test.mjs` 用 Playwright 打开真实 WebView HTML 源码，并注入原生桥替身（内存 WebDAV + 可逆加密替身 + Keystore 模拟），覆盖16类断言：配置校验/密码不落明文、自动上传密文与manifest、手动多版本、恢复旧版本、错误密码不变更账本、重装空账本不自动上传0笔、新手机重列旧版本恢复、每日只传一次、保留30自动+10手动。

真实原生 AES-GCM、Android Keystore、坚果云 HTTPS 上传/下载需在真机验收；其余原生 HTTP 请求仅 GET/PUT/DELETE，不依赖 PROPFIND/MKCOL。

## 项目结构

```text
app/
  AndroidManifest.xml
  src/com/suzi/ledger/
    MainActivity.java       WebView 宿主、系统语音/保存器/云备份异步桥
    LocalAiManager.java     可选本机 llama.cpp 服务管理（仅127.0.0.1）
    CloudBackupCodec.java   PBKDF2 + AES-256-GCM
    CloudNet.java           HTTPS WebDAV GET/PUT/DELETE
    SecureStore.java        Android Keystore 加密凭据库
  res/                      应用名、图标、主题
  assets/www/
    index.html
    css/app.css
    img/suzi-icon.png
    vendor/xlsx.full.min.js + License (Apache-2.0)
    js/
      data.js               数据模型、账户、预算、统计、分类
      render.js             页面渲染、月历、明细、图表
      sheets.js             表单、底部弹层、目标、资产
      quick.js              本地规则解析与基础分类
      smart-classify.js     离线词库 + 用户纠错记忆
      local-ai.js          可选端侧AI界面
      v2.js v3.js v4.js v5.js v6.js v7.js  功能增强模块
      app.js                交互控制器/启动
  libs/                     可选 llama.cpp 运行时（.so 不入库）
docs/                       用户说明书、截图、图标
tools/build-apk.ps1         无 Gradle 便携构建脚本
tests/cloud-backup.test.mjs 云备份自动化回归
```

## 数据与兼容性

- 存储：WebView `localStorage`，键 `suzi-ledger-v1`；WebDAV/备份密码由 Android Keystore 保护，独立于账本状态。
- 云备份格式 `suzi-cloud-payload-v1` / manifest `suzi-cloud-manifest-v1`；密文信封 `SZLDBK1`。格式跨版本向后兼容需保留迁移函数。
- 公开版为独立包名，不读取也不覆盖其他记账软件的数据；首次打开是空白账本。

## 已知限制

- 仅 Android arm64-v8a；未提供 iOS、Web 正式版、桌面版。
- 构建脚本是作者环境验证过的便携 PowerShell 流程，尚未迁移标准 Gradle/CI；欢迎贡献可复现的 Gradle 构建与 GitHub Actions。
- 周期账/分期到期在**打开 App 时**自动补记，不是系统后台推送；没有预算系统通知。
- 无内部转账/还款、自定义账户（固定五个）、多账本独立统计、多币种、共享账本/实时多端同步、小票附件、报销、桌面小组件。
- 云端备份为单设备顺序备份到用户自己的坚果云，非多人实时合并；换用其他 WebDAV 服务商可能需要适配目录约定/清单兼容。
- 本地 AI 只读问答，不自动记账/改账；模型不随仓库分发，手机内存不足时可能加载失败。

## 参与贡献

Issue / PR 欢迎：可复现构建、Gradle 迁移、设备兼容性、分类词库、导入格式适配、测试扩展。提交前请确保不包含真实账单、个人昵称、邮箱、WebDAV 应用密码、备份密码、签名私钥或模型权重。安全漏洞请通过 GitHub Security 私下报告，不要在公开 issue 贴云端密文或凭据。

## License

维护者有权授权的自有源码采用 [MIT License](LICENSE)；该许可**不覆盖任何第三方既有权利或来源存疑的历史材料**，完整边界见 [PROVENANCE.md](PROVENANCE.md)。第三方开源组件许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与各目录 LICENSE。本项目目前为个人免费、非商业分享，不对权利瑕疵或特定用途作担保；如计划商业使用请独立评估并取得必要授权。用户说明书见 [docs/使用说明书.md](docs/使用说明书.md)。

---

**苏子记账 · 每一笔，都有迹可循。**
