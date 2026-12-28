/* 苏子记账 · 本机智能分类增强（纯本地词库 + 你的历史纠错记忆，不调用任何 AI/网络）
 * 1) 内置词库按“长词优先”匹配具体物品，避免把夹子等日用品落入其他支出。
 * 2) 字符二元组相似度兜底，对词库中近义的新写法给出候选，低置信度不强行猜。
 * 3) 你新增/修改账单时，本机记住“备注→分类/二级”，以后相同或包含该关键词的速记优先按你的习惯。 */
const SUZI_SMART_LEXICON = [];
function smartAdd(category, subcategory, words) { for (const word of words.split(/\s+/)) if (word) SUZI_SMART_LEXICON.push({ word: word.toLowerCase(), category, subcategory }); }
smartAdd('购物', '日用百货', `夹子 票夹 文件夹 燕尾夹 长尾夹 封口夹 晾衣夹 晾晒夹 衣夹 被夹 发夹 抓夹 发卡 发箍 收纳 整理箱 收纳箱 收纳盒 收纳袋 压缩袋 真空袋 衣架 裤架 晾衣杆 晾衣绳 衣篓 洗衣篮 挂钩 粘钩 置物架 沥水架 鞋架 垃圾桶 垃圾袋 保鲜袋 保鲜膜 密封袋 自封袋 抹布 洗碗布 钢丝球 百洁布 拖把 拖布 扫把 扫帚 簸箕 尘推 马桶刷 刷子 毛巾 浴巾 方巾 毛巾架 牙刷 牙刷杯 牙膏 漱口杯 漱口水 牙线 牙签 棉签 棉柔巾 洗脸巾 湿巾 纸巾 抽纸 卫生纸 卷纸 洗手液 香皂 肥皂 皂盒 洗发水 护发素 沐浴露 沐浴球 浴帽 发膜 护手霜 身体乳 润唇膏 唇膏 剃须刀 刮胡刀 指甲刀 指甲剪 指甲钳 挖耳勺 梳子 发绳 皮筋 镜子 化妆镜 水杯 杯子 保温杯 保温壶 水瓶 饭盒 便当盒 餐具 筷子 勺子 叉子 碗 盘子 碟子 锅铲 汤勺 漏勺 菜板 砧板 菜刀 水果刀 剪刀 美工刀 胶带 透明胶 双面胶 胶水 固体胶 订书机 订书针 回形针 工字钉 橡皮 铅笔 圆珠笔 中性笔 荧光笔 记号笔 笔袋 笔筒 尺子 文具盒 雨伞 雨衣 雨披 手套 口罩 暖宝宝 热水袋 暖手宝 手电筒 电池 灯泡 灯管 台灯 小夜灯 电风扇 风扇 加湿器 除湿袋 香薰 蚊香 电蚊香 花露水 杀虫剂 樟脑丸 干燥剂 针线包 别针 纽扣 鞋带 鞋垫 鞋油 擦鞋 旅行枕 眼罩 耳塞 坐垫 靠垫 抱枕 床单 被套 枕套 毯子 凉席 蚊帐 窗帘 地垫 脚垫 桌布 沙发套 防尘罩 洗脸盆 水桶 旅行收纳 行李牌 行李箱`);
smartAdd('购物', '数码电器', `充电宝 移动电源 蓝牙耳机 耳机 音箱 键盘 鼠标 鼠标垫 U盘 优盘 移动硬盘 硬盘 摄像头 麦克风 录音笔 相机 镜头 三脚架 游戏机 手柄 智能手表 手环 路由器 网线 读卡器 自拍杆 手机支架 平板支架 手机 手机壳 充电器 充电头 充电线 数据线 插线板 排插 插座 转换插头`);
smartAdd('购物', '服饰鞋包', `衣服 上衣 外套 羽绒服 卫衣 毛衣 衬衫 T恤 背心 裤子 牛仔裤 短裤 裙子 连衣裙 内衣 内裤 文胸 睡衣 家居服 袜子 丝袜 鞋子 运动鞋 皮鞋 靴子 拖鞋 凉鞋 雨鞋 帽子 围巾 披肩 领带 皮带 腰带 包包 背包 书包 手提包 斜挎包 钱包 卡包 首饰 项链 戒指 耳环 耳钉 手链 手镯 手表 墨镜 太阳镜`);
smartAdd('购物', '美妆护肤', `护肤品 化妆品 面膜 口红 唇釉 粉底 气垫 遮瑕 眼影 眼线 睫毛膏 腮红 高光 散粉 定妆 卸妆水 卸妆油 精华 面霜 乳液 爽肤水 隔离霜 防晒霜 防晒喷雾 香水 香体喷雾 美妆蛋 化妆刷 化妆棉 假睫毛 指甲油`);
smartAdd('购物', '食品生鲜', `零食 饼干 薯片 坚果 糖果 巧克力 蛋糕 面包 牛奶 酸奶 水果 苹果 香蕉 橙子 橘子 葡萄 西瓜 草莓 蓝莓 蔬菜 青菜 白菜 土豆 番茄 西红柿 鸡蛋 大米 面粉 食用油 酱油 醋 盐 糖 调味料`);
smartAdd('宠物', '用品玩具', `猫抓板 猫爬架 猫窝 狗窝 牵引绳 遛狗绳 逗猫棒 宠物玩具 猫碗 狗碗 宠物背包 航空箱 猫抓柱 宠物沐浴露 宠物尿垫 宠物梳 猫砂盆`);
smartAdd('学习提升', '文具打印', `中性笔 圆珠笔 荧光笔 记号笔 笔袋 笔筒 文具盒 橡皮 铅笔 尺子 回形针 订书机 订书针 胶带 笔芯 替换芯 草稿纸 作业本 错题本 便签 便利贴`);
smartAdd('医疗健康', '药品', `创可贴 纱布 碘伏 酒精棉 棉球 体温计 体温枪 血压计 血糖仪 口罩 感冒药 退烧药 止痛药 消炎药 眼药水 维生素 钙片`);
smartAdd('母婴亲子', '母婴用品', `奶嘴 奶瓶 奶瓶刷 尿垫 隔尿垫 口水巾 围兜 吸奶器 储奶袋 婴儿湿巾 爽身粉 护臀膏 婴儿车 安全座椅`);
smartAdd('运动健身', '运动装备', `瑜伽垫 哑铃 壶铃 弹力带 跳绳 护膝 护腕 泳镜 泳帽 泳衣 运动水壶 运动腰包 登山杖 帐篷 睡袋 野餐垫 飞盘 羽毛球拍 篮球 足球`);
// Longest specific word wins. E.g. “文件夹” -> 购物/日用百货 rather than a broad one-character rule.
SUZI_SMART_LEXICON.sort((a, b) => b.word.length - a.word.length);

function smartNormalize(text) {
  let s = String(text || '').toLowerCase();
  s = s.replace(/[¥￥$]?\d+(?:\.\d+)?\s*(?:元|块钱|块|圆|角|毛)?/g, '');
  // Only remove filler verbs/context words and amounts. Never strip measure characters globally:
  // 文件夹/书包/钱包/饭盒 contain 件/包/盒 as part of the noun itself.
  s = s.replace(/昨天|今天|前天|刚才|刚刚|早上|上午|中午|下午|晚上|晚饭后|买了|买回|买来|购买|购入|入手|新买|去了一趟|去了|网购|淘宝|天猫|京东|拼多多|唯品会|超市里|便利店|帮|的|了/g, '');
  s = s.replace(/^[在去给买]+/, '').replace(/[个只件]$/, '');
  s = s.replace(/[，,。.!！?？、:：;；\s\-_+＋/／\\|（）()【】\[\]“”"']/g, '');
  return s;
}
function smartBigrams(s) { const out = []; for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out; }
function smartClassify(text, type = 'expense', opts = {}) {
  const norm = smartNormalize(text); if (!norm) return null;
  // 1) Personal learned memory has highest priority (type-specific).
  const memories = (state?.categoryMemory || []).filter(m => m && m.key && m.type === type).slice().sort((a, b) => b.key.length - a.key.length);
  for (const m of memories) { if (norm === m.key || (m.key.length >= 2 && norm.includes(m.key)) || (norm.length >= 2 && m.key.includes(norm) && norm.length / m.key.length >= 0.5)) return { category: m.category, subcategory: m.subcategory || '', fromMemory: true, confidence: 1 }; }
  if (opts.memoryOnly) return null;
  // 2) Curated offline lexicon: substring match, longest phrase wins.
  let best = null;
  for (const e of SUZI_SMART_LEXICON) { if (norm.includes(e.word)) { if (!best || e.word.length > best.word.length) best = e; } }
  if (best) return { category: best.category, subcategory: best.subcategory, fromMemory: false, confidence: 0.95, matched: best.word };
  // 3) Fuzzy fallback for inflections/typos not directly in lexicon. Dice coefficient over Chinese character bigrams.
  let top = null, second = null;
  for (const e of SUZI_SMART_LEXICON) { if (e.word.length < 2 || norm.length < 2) continue; const a = smartBigrams(norm), b = smartBigrams(e.word); const map = new Map(); for (const x of b) map.set(x, (map.get(x) || 0) + 1); let common = 0; for (const x of a) { const n = map.get(x) || 0; if (n > 0) { common++; map.set(x, n - 1); } } const dice = 2 * common / (a.length + b.length); if (!top || dice > top.score) { second = top; top = { score: dice, e }; } else if (!second || dice > second.score) second = top && top.score === dice ? second : { score: dice, e }; }
  if (top && top.score >= 0.58 && (!second || top.score - second.score >= 0.08)) return { category: top.e.category, subcategory: top.e.subcategory, fromMemory: false, confidence: top.score, matched: top.e.word };
  return null;
}
function rememberSmartCategory(type, note, category, subcategory) {
  if (!state || !category || !note || type === 'income') return false;
  const key = smartNormalize(note); if (key.length < 1 || key.length > 32) return false;
  // Do not memorize generic fallback buckets.
  if (category === '其他支出') return false;
  state.categoryMemory ||= []; const old = state.categoryMemory.find(m => m.type === type && m.key === key);
  if (old) { if (old.category === category && (old.subcategory || '') === (subcategory || '')) return false; old.category = category; old.subcategory = subcategory || ''; old.updatedAt = Date.now(); old.count = (old.count || 1) + 1; return true; }
  state.categoryMemory.unshift({ key, type, category, subcategory: subcategory || '', updatedAt: Date.now(), count: 1 }); if (state.categoryMemory.length > 500) state.categoryMemory.length = 500; return true;
}
