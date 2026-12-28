# 来源说明与权利声明 / Provenance and rights notice

苏子记账是一个个人、非商业的本地优先记账实验项目，不是任何原版商业记账软件的官方版本、授权版本、分支或延续，也与任何原软件厂商、作者、商标权利人不存在隶属、合作、赞助或背书关系。

## 项目来源

- 项目最早从一个个人学习性的记账界面／功能复现工程逐步演变而来；早期阶段可能参考过同类产品的公开功能、交互思路、界面布局或描述。
- 后续功能、统计口径、预算、目标、分期、退款、导入导出、本地智能分类、可选本地 AI、加密云备份及 Android 原生桥等，由项目维护者在迭代中编写和修改。
- 公开版已更换为独立的名称、图标、包名、内部标识和存储键，不包含原软件的 APK、安装包、商标 Logo、专有图片素材或账号系统。
- 我们**没有**针对全部历史代码做过正式的 clean-room 隔离开发，也**没有**逐行同源性鉴定或法律意见。因此不能保证早期演进而来的每一行都是与任何第三方完全无关的独立表达。

## 许可范围

- 根目录 `LICENSE` 中的 MIT License 仅适用于项目维护者自己创作、且有权授权的部分，以及依法可再分发的开源组件；它不能替任何第三方原权利人就其仍享有著作权的材料授予许可。
- 如果某段历史材料被认定并非维护者有权以 MIT 发布，则该部分不在 MIT 授权范围内，其权利仍归原权利人。维护者不对第三方既有的商标、著作权、专利或其他权利作任何担保。
- 第三方开源组件不适用上述保留；它们分别遵循自己的许可证：
  - **SheetJS Community Edition 0.18.5**：Apache License 2.0，见 `app/assets/www/vendor/SheetJS-LICENSE.txt`。
  - **llama.cpp 运行时**：MIT License，见 `app/libs/llama.cpp.LICENSE.txt`。源码仓库默认不提交其二进制；GitHub Releases 中的公开 APK 包含可选的 arm64 运行时库，不包含任何 GGUF 模型权重。
  - 其余开发／测试工具仅用于构建或测试，不打包进 APK。

## 非商业目的与使用限制

- 本项目目前由个人免费分享，用于学习、个人记账和技术交流；没有付费版本、广告收入、会员、付费下载或商业授权。
- “非商业／免费”不代表对第三方权利免疫；若你计划再分发、商用、上架应用商店或用于品牌宣传，请自行评估并取得所需授权。
- 本项目按现状提供，不保证适用于任何特定目的，不对使用、数据丢失、云端备份失败、模型输出或权利瑕疵作明示或默示担保；备份密码遗失无法恢复，重要账本请自行保留额外的 JSON 导出。

## 权利通知与处理

如你是某项作品、商标、界面素材或其他权利的合法权利人，认为仓库中的某个文件或片段不当使用了你的材料：

1. 请通过 GitHub 仓库 `suzi980/suzi-ledger` 的 Issues 或 GitHub 提供的账号联系渠道联系维护者，注明具体文件、权利依据和处理请求；
2. 维护者会及时核查；对确有依据的内容，会删除、替换、下架相应源码或 Release 资产，而不影响其余原创功能；
3. 在核查期间，欢迎先停止使用或再分发有疑问的构建。

本说明旨在公开、诚实地交代来源边界，减少误解，并不构成法律意见，也不替代权利人的正式通知或司法判断。

---

## English summary

Suzi Ledger is a personal, non-commercial, local-first bookkeeping project. It is not affiliated with, endorsed by, sponsored by, or an official release of any commercial accounting product. It began as a personal learning/reimplementation project and may therefore contain early material derived from or similar to third-party designs or implementations. No independent clean-room audit or legal opinion has been obtained. The MIT License applies only to original contributions the maintainer is entitled to license; rights in any third-party material remain with their respective owners. Third-party components retain their own licenses (SheetJS: Apache-2.0; llama.cpp runtime: MIT). Rights holders may contact the maintainer through GitHub (`suzi980/suzi-ledger`) with a specific file and basis, and substantiated material will be reviewed and removed or replaced. This project is provided as-is for free personal and educational use, without warranties.
