/* 苏子记账 · 离线「一句话速记」解析器（纯本地规则，不调用 AI / 网络）
 * 目标：用户打「午饭13」→ 支出 / 餐饮 / 备注午饭 / 13 元 / 默认微信，直接落账。 */
'use strict';

function quickInferCategory(text, type) {
  const n = String(text || '');
  if (type === 'income') {
    if (/二手|闲置|转卖|转手|转票|卖票|卖了|卖掉|出售|闲鱼/.test(n)) return '二手闲置';
    if (/工资|薪资|薪水|发薪|月薪/.test(n)) return '工资';
    if (/奖金|年终|绩效|提成|红包.*奖/.test(n)) return '奖金';
    if (/兼职|外快|副业|私活/.test(n)) return '兼职';
    if (/基金|股票|利息|理财|收益|分红/.test(n)) return '理财收益';
    if (/红包|礼金|压岁|份子/.test(n)) return '红包礼金';
    if (/退款|退费|返现|报销/.test(n)) return '退款';
    return '其他收入';
  }
  // User's own corrections learned on this phone take priority over generic rules.
  if (typeof smartClassify === 'function') { const remembered = smartClassify(n, 'expense', { memoryOnly: true }); if (remembered) return remembered.category; }
  if (/香烟|买烟|抽烟|烟钱|烟酒|一包烟|一条烟|电子烟|雪茄|烟丝|烟弹|雾化弹|烟草|烟叶|戒烟|(?:^|买|抽|来|要|拿|整)烟/.test(n)) return '香烟';
  if (/啤酒|白酒|红酒|洋酒|酒水|黄酒|清酒|威士忌|白兰地|伏特加|龙舌兰|朗姆|金酒|鸡尾酒|烧酒|梅酒|果酒|米酒|香槟|干红|干邑|茅台|五粮液|二锅头|汾酒/.test(n)) return '酒';
  if (/咖啡|奶茶|果茶|茶饮|瑞幸|星巴克|蜜雪|喜茶|奈雪|霸王茶姬|茶颜悦色|茶颜|古茗|沪上阿姨|一点点|CoCo|库迪|饮料|可乐|雪碧|矿泉|纯净水|苏打水|果汁|椰汁|酸奶/.test(n)) return '饮品';
  if (/早餐|早饭|午餐|午饭|中饭|晚餐|晚饭|夜宵|宵夜|外卖|餐饮|餐|饭|火锅|烧烤|小吃|麦当劳|肯德基|华莱士|沙县|黄焖鸡|水果|零食|买菜|菜市场|食堂|面馆|粉店|酒楼|雪糕|冰淇淋|蛋糕|面包|包子|馒头|饺子|馄饨|米线|麻辣烫|冒菜|炸鸡|汉堡|披萨|寿司|日料|烤肉|串串/.test(n)) return '餐饮';
  if (/爱车|养车|洗车|保养|车险|年检|加油|油费|停车|过路费|高速费/.test(n)) return '爱车养车';
  if (/猫砂|猫粮|狗粮|宠粮|宠物|铲屎|猫条|罐头.*猫|猫罐头|狗零食|宠物医院|驱虫|绝育/.test(n)) return '宠物';
  if (/奶粉|纸尿裤|尿不湿|母婴|宝宝|婴儿|亲子|早教|奶瓶|辅食|儿童玩具|童车|绘本/.test(n)) return '母婴亲子';
  if (/保险|税费|手续费|贷款利息|个税|契税|印花税|车船税|保费/.test(n)) return '保险税费';
  if (/健身|健身房|游泳|球馆|篮球|足球|羽毛球|网球|乒乓|瑜伽|普拉提|徒步|登山|露营|钓鱼|跑步|马拉松|运动|私教|蛋白粉|运动装备|跑鞋/.test(n)) return '运动健身';
  if (/地铁|公交|打车|滴滴|出租|高铁|火车|机票|航空|共享单车|单车|通勤|车费|轮渡|船票|网约车|曹操|高德|哈啰|青桔/.test(n)) return '交通出行';
  if (/淘宝|天猫|京东|拼多多|唯品会|网购|快递|邮费|日用|超市|便利店|购物|商场|抽纸|纸巾|洗衣液|垃圾袋|锅|碗|家电|数码|耳机|充电器|手机壳|数据线/.test(n)) return '购物';
  if (/房租|租金|物业|水费|电费|燃气|煤气|宽带|网费|家居|家具|维修|家政|水电|取暖|暖气|房贷|装修/.test(n)) return '居家生活';
  if (/电影|游戏|KTV|ktv|娱乐|会员|视频|音乐|旅游|旅行|演出|剧本杀|门票|景点|酒店|民宿|住宿|按摩|足疗|桌游|密室|演唱会|会员费|视频会员|爱奇艺|腾讯视频|优酷|哔哩哔哩|B站|Steam|steam/.test(n)) return '休闲娱乐';
  if (/医院|药房|药店|买药|吃药|挂号|体检|看病|牙科|牙医|口腔|医疗|感冒药|感冒|退烧|止痛|维生素|保健品|门诊|住院|眼科|配镜|打针|疫苗/.test(n)) return '医疗健康';
  if (/买书|书|课程|培训|学习|考试|报名费|网课|教材|辅导|题库|文具|笔记本|打印|复印|学费|驾校|证书/.test(n)) return '学习提升';
  if (/衣服|衣裤|裤子|裙子|鞋|帽子|袜|内衣|外套|卫衣|羽绒服|化妆|护肤|口红|面膜|洗面奶|防晒|美发|理发|美甲|美容|服饰|香水|首饰|包包|箱包|眼镜|隐形/.test(n)) return '服饰美容';
  if (/份子钱|份子|随礼|礼金|礼物|送礼|请客|红包|压岁钱|孝敬|人情|生日礼/.test(n)) return '人情往来';
  // Offline household-goods vocabulary and fuzzy fallback for descriptions not covered above.
  if (typeof smartClassify === 'function') { const smart = smartClassify(n, 'expense'); if (smart) return smart.category; }
  return '其他支出';
}

function quickInferSubcategory(text, category, type) {
  const n = String(text || '');
  if (typeof smartClassify === 'function') { const remembered = smartClassify(n, type, { memoryOnly: true }); if (remembered && remembered.category === category && remembered.subcategory) return remembered.subcategory; }
  if (type === 'expense' && typeof smartClassify === 'function') { const lexicon = smartClassify(n, 'expense'); if (lexicon && lexicon.category === category && lexicon.subcategory) return lexicon.subcategory; }
  if (type === 'income') {
    if (category === '工资') return /加班/.test(n) ? '加班费' : (/绩效|提成/.test(n) ? '绩效提成' : '月薪');
    if (category === '奖金') return /年终/.test(n) ? '年终奖' : (/季度/.test(n) ? '季度奖' : (/全勤/.test(n) ? '全勤奖' : '其他'));
    if (category === '兼职') return /稿费/.test(n) ? '稿费' : (/外包/.test(n) ? '外包' : (/周末/.test(n) ? '周末兼职' : (/线上|网上/.test(n) ? '线上兼职' : '其他')));
    if (category === '理财收益') return /基金/.test(n) ? '基金' : (/股票/.test(n) ? '股票' : (/利息/.test(n) ? '利息' : (/分红/.test(n) ? '分红' : '其他')));
    if (category === '红包礼金') return /压岁/.test(n) ? '压岁钱' : (/红包/.test(n) ? '红包' : (/礼金|份子|随礼/.test(n) ? '礼金' : '其他'));
    if (category === '退款') return /报销/.test(n) ? '报销' : (/返现/.test(n) ? '返现' : (/退|退费/.test(n) ? '退货退款' : '其他'));
    if (category === '二手闲置') return /票/.test(n) ? '转票' : (/卖|闲置|转手/.test(n) ? '闲置出售' : '其他');
    return /赔偿/.test(n) ? '赔偿' : '其他';
  }
  switch (category) {
    case '餐饮':
      if (/早餐|早饭|豆浆|油条|包子|馒头/.test(n)) return '早餐';
      if (/夜宵|宵夜/.test(n)) return '夜宵';
      if (/晚餐|晚饭/.test(n)) return '晚餐';
      if (/午餐|午饭|中饭|工作餐|盖饭/.test(n)) return '午餐';
      if (/外卖/.test(n)) return '外卖';
      if (/买菜|菜市场|生鲜|蔬菜/.test(n)) return '买菜';
      if (/零食|小吃|蛋糕|面包|雪糕|冰淇淋|水果/.test(n)) return '零食';
      if (/聚餐|火锅|烧烤|烤肉|串串|日料|寿司|酒楼/.test(n)) return '聚餐';
      return '其他';
    case '香烟':
      if (/电子烟|烟弹|雾化弹/.test(n)) return '电子烟';
      if (/雪茄/.test(n)) return '雪茄';
      if (/烟丝|烟叶|手卷烟/.test(n)) return '烟丝';
      return '香烟';
    case '酒':
      if (/啤酒/.test(n)) return '啤酒';
      if (/白酒|茅台|五粮液|二锅头|汾酒|剑南春/.test(n)) return '白酒';
      if (/红酒|葡萄酒|干红|香槟/.test(n)) return '红酒';
      if (/洋酒|威士忌|白兰地|伏特加|朗姆|龙舌兰|金酒|干邑/.test(n)) return '洋酒';
      if (/清酒|烧酒/.test(n)) return '清酒';
      if (/鸡尾酒/.test(n)) return '鸡尾酒';
      return '其他';
    case '饮品':
      if (/咖啡|瑞幸|星巴克|库迪/.test(n)) return '咖啡';
      if (/奶茶|喜茶|奈雪|蜜雪|霸王茶姬|茶颜|古茗|沪上阿姨|一点点|CoCo|果茶|茶饮/.test(n)) return '奶茶';
      if (/饮料|可乐|雪碧|矿泉|纯净水|苏打水|果汁|椰汁|酸奶/.test(n)) return '饮料';
      return '其他';
    case '交通出行':
      if (/地铁/.test(n)) return '地铁';
      if (/公交/.test(n)) return '公交';
      if (/打车|滴滴|出租|网约车|曹操/.test(n)) return '打车';
      if (/共享单车|单车|骑行|哈啰|青桔/.test(n)) return '共享单车';
      if (/高铁|动车/.test(n)) return '火车';
      if (/机票|航空|飞机/.test(n)) return '飞机';
      return '其他';
    case '购物':
      if (/日用|便利店|超市|抽纸|纸巾|洗衣液|垃圾袋/.test(n)) return '日用百货';
      if (/衣服|卫衣|衣|裤|裙|鞋|帽|袜|包包|箱包/.test(n)) return '服饰鞋包';
      if (/化妆|护肤|口红|面膜|洗面奶|防晒|香水/.test(n)) return '美妆护肤';
      if (/手机壳|耳机|充电|数据线|数码|家电|电器|电脑|平板/.test(n)) return '数码电器';
      if (/生鲜|水果|蔬菜|零食|食品/.test(n)) return '食品生鲜';
      return '其他';
    case '居家生活':
      if (/房租|租金/.test(n)) return '房租';
      if (/房贷/.test(n)) return '房贷';
      if (/物业/.test(n)) return '物业';
      if (/水费|电费|燃气|煤气|水电|暖气|取暖/.test(n)) return '水电燃气';
      if (/宽带|网费|话费|流量|通讯/.test(n)) return '通讯网络';
      if (/维修|家政|保洁|开锁|装修/.test(n)) return '维修家政';
      if (/家具|家居|家电|锅|碗|收纳/.test(n)) return '家居用品';
      return '其他';
    case '休闲娱乐':
      if (/电影/.test(n)) return '电影';
      if (/游戏|Steam|steam/.test(n)) return '游戏';
      if (/会员|订阅|VIP|爱奇艺|腾讯视频|优酷|哔哩哔哩|B站/.test(n)) return '会员订阅';
      if (/旅游|旅行|景点|门票|度假/.test(n)) return '旅游';
      if (/酒店|民宿|住宿/.test(n)) return '酒店住宿';
      if (/演出|演唱会|剧本杀|密室|KTV|ktv|桌游/.test(n)) return '演出活动';
      return '其他';
    case '运动健身':
      if (/健身房|健身|私教/.test(n)) return '健身房';
      if (/篮球|足球|羽毛球|网球|乒乓|球馆/.test(n)) return '球类运动';
      if (/游泳/.test(n)) return '游泳';
      if (/徒步|登山|露营|钓鱼|跑步|马拉松|户外/.test(n)) return '户外运动';
      if (/运动装备|跑鞋|瑜伽垫|补剂|蛋白粉|运动手环/.test(n)) return '运动装备';
      return '其他';
    case '医疗健康':
      if (/牙科|牙医|口腔|洗牙|补牙|牙套/.test(n)) return '牙科';
      if (/眼科|配镜|视力|近视/.test(n)) return '眼科';
      if (/体检/.test(n)) return '体检';
      if (/保健|维生素|钙片|鱼油/.test(n)) return '保健品';
      if (/挂号|门诊|看病|问诊|住院|打针|手术/.test(n)) return '挂号问诊';
      if (/药|医院|感冒|发烧|退烧|止痛|就诊/.test(n)) return '药品';
      return '其他';
    case '学习提升':
      if (/书|教材|绘本/.test(n)) return '书籍';
      if (/课程|培训|网课|辅导|驾校|学费/.test(n)) return '课程培训';
      if (/考试|报名|证书|题库/.test(n)) return '考试报名';
      if (/文具|笔记本|打印|复印/.test(n)) return '文具打印';
      return '其他';
    case '服饰美容':
      if (/理发|美发|美甲|美容|剪发/.test(n)) return '美发美甲';
      if (/化妆|护肤|口红|面膜|洗面奶|防晒|香水/.test(n)) return '美妆护肤';
      return '服饰鞋包';
    case '人情往来':
      if (/份子|随礼/.test(n)) return '份子钱';
      if (/孝敬|父母|长辈|家用/.test(n)) return '孝敬长辈';
      if (/请客/.test(n)) return '请客';
      if (/红包/.test(n)) return '红包';
      if (/礼物|生日礼|送礼/.test(n)) return '礼物';
      return '其他';
    case '爱车养车':
      if (/加油|油费/.test(n)) return '加油';
      if (/停车/.test(n)) return '停车';
      if (/洗车|保养|打蜡/.test(n)) return '洗车保养';
      if (/车险|年检/.test(n)) return '车险年检';
      if (/维修|修车/.test(n)) return '维修';
      return '其他';
    case '宠物':
      if (/医院|医疗|看病|驱虫|绝育|疫苗/.test(n)) return '宠物医疗';
      if (/洗澡|美容|剪毛/.test(n)) return '洗澡美容';
      if (/玩具|用品|猫砂|猫爬架/.test(n)) return '用品玩具';
      if (/粮|零食|罐头|猫条|冻干/.test(n)) return '粮食零食';
      return '其他';
    case '母婴亲子':
      if (/奶粉|辅食|米粉/.test(n)) return '奶粉辅食';
      if (/纸尿裤|尿不湿/.test(n)) return '纸尿裤';
      if (/玩具|童车/.test(n)) return '玩具';
      if (/早教|亲子|绘本|课程/.test(n)) return '亲子早教';
      if (/母婴|宝宝|婴儿|奶瓶/.test(n)) return '母婴用品';
      return '其他';
    case '保险税费':
      if (/保险|保费/.test(n)) return '保险';
      if (/利息/.test(n)) return '贷款利息';
      if (/手续费/.test(n)) return '手续费';
      if (/税/.test(n)) return '税费';
      return '其他';
    default:
      return '其他';
  }
}

/** Category fallback used by CSV import; old/alternative names are folded into the current primary taxonomy. */
function inferCategoryJS(text, type) {
  const n = String(text || '');
  if (type === 'income') {
    if (/二手|闲置|转卖|卖票|转票/.test(n)) return '二手闲置';
    return quickInferCategory(n, type);
  }
  if (/^交通$|交通出行/.test(n)) return '交通出行';
  return quickInferCategory(n, type);
}

function quickDetectAccount(text) {
  const t = String(text || '');
  if (/花呗/.test(t)) return '花呗';
  if (/信用卡/.test(t)) return '信用卡';
  if (/银行卡|储蓄卡|借记卡|工资卡|储蓄账户/.test(t)) return '银行卡';
  if (/支付宝|余额宝/.test(t)) return '支付宝';
  if (/微信/.test(t)) return '微信';
  if (/现金|现钞/.test(t)) return '现金';
  return '';
}

function quickExtractAmount(seg) {
  let m = seg.match(/(?:¥|￥)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:块钱|块|元|rmb|RMB|人民币)/);
  if (m) return parseFloat(m[1] || m[2]);
  const kw = '早饭|早餐|午饭|午餐|午饭|晚饭|晚餐|夜宵|宵夜|外卖|奶茶|咖啡|火锅|烧烤|水果|零食|打车|滴滴|地铁|公交|停车|加油|房租|水费|电费|燃气|宽带|话费|电影|游戏|门票|买药|感冒药|理发|衣服|鞋|工资|薪资|奖金|兼职|退款|报销|红包|到账|收入|进账|卖掉|闲鱼';
  m = seg.match(new RegExp('(?:' + kw + ')\\s*(?:花了|花|用了|收入|到账|发了|收到|赚了|退回|退了)?\\s*(\\d+(?:\\.\\d{1,2})?)(?:块钱|块|元)?'));
  if (m) return parseFloat(m[1]);
  // Generic fallback: last number that is not obviously a date/time component.
  const nums = [];
  for (const x of seg.matchAll(/(\d+(?:\.\d{1,2})?)/g)) {
    const before = seg.slice(Math.max(0, x.index - 1), x.index);
    const after = seg.slice(x.index + x[0].length, x.index + x[0].length + 1);
    if (/[月日号点时:：]/.test(before) || /[月日号点时:：]/.test(after)) continue;
    nums.push(x[1]);
  }
  if (nums.length) return parseFloat(nums[nums.length - 1]);
  return NaN;
}

function parseQuickEntries(raw, now = new Date(), fallbackExpenseAccount = '') {
  const text = String(raw || '').trim();
  if (!text) return { records: [], error: '先打字输入一笔，例如：午饭13' };
  const globalOffset = /前天/.test(text) ? 2 : /昨天/.test(text) ? 1 : 0;
  const segments = text.split(/[，,；;。\n]+/).map(s => s.trim()).filter(Boolean);
  const records = [];
  for (const seg of segments) {
    if (/多少|几笔|多少钱|还剩|预算/.test(seg) && !/\d/.test(seg.replace(/[年月日号点]/g, ''))) continue;
    const amount = quickExtractAmount(seg);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) continue;
    const isIncomeCue = /工资|薪资|发薪|月薪|奖金|年终|绩效|提成|兼职|外快|副业|私活|收益|利息|分红|基金|股票|红包|礼金|压岁|退款|退费|返现|报销|到账|进账|收入|赚了|收到|收了|卖掉|卖了|出售|转卖|转手|转票|二手|闲置|闲鱼/.test(seg);
    const isExpenseCue = /花了|花费|买了|付了|支付|消费|用了|支出/.test(seg);
    let type = isIncomeCue && !isExpenseCue ? 'income' : 'expense';
    if (/退款|退费|返现|报销/.test(seg)) type = 'income';
    const category = quickInferCategory(seg, type);
    const subcategory = quickInferSubcategory(seg, category, type);
    let account = quickDetectAccount(seg) || quickDetectAccount(text) || (type === 'income' ? '银行卡' : (fallbackExpenseAccount || state.settings?.quickAccount || '微信'));
    if (!state.accounts.some(a => a.name === account)) account = type === 'income' && state.accounts.some(a => a.name === '银行卡') ? '银行卡' : (state.accounts.some(a => a.name === '微信') ? '微信' : (state.accounts[0]?.name || '现金'));
    const dayOffset = /前天/.test(seg) ? 2 : /昨天/.test(seg) ? 1 : /今天/.test(seg) ? 0 : globalOffset;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset, now.getHours(), now.getMinutes(), 0);
    let note = seg
      .replace(/今天|昨天|前天|刚才|刚刚|早上|上午|中午|下午|晚上|今晚|今早|今晚/g, '')
      .replace(/微信支付|微信付的|微信付|支付宝支付|支付宝付的|支付宝付|支付宝|微信|花呗|信用卡|银行卡|储蓄卡|现金|余额宝/g, '')
      .replace(/人民币|块钱|块|元|rmb|RMB|¥|￥/g, '')
      .replace(/花了|花费了?|用了|付了|支付了?|消费了?|买了?|收到|到账|进账|收入|赚了|充值了?|一共|总共|大概|大约|左右|退回|退了/g, '')
      .replace(/[0-9.]+/g, '')
      .replace(/[的了吧啦呀哦呢嘛啊]/g, '')
      .replace(/[，,。.\s]+/g, '')
      .trim();
    if (!note) note = category;
    if (note.length > 24) note = note.slice(0, 24);
    records.push({ type, amount: round2(amount), category, subcategory, note, account, date: dtKey(d), ledger: currentLedger().name });
  }
  if (!records.length) return { records: [], error: '没有识别到金额，换个说法试试：午饭13、打车26.5、工资8000' };
  return { records, error: '' };
}

function submitQuickEntry(raw, opts = {}) {
  const parsed = parseQuickEntries(raw, opts.now || new Date(), opts.account || '');
  if (!parsed.records.length) {
    ui.quickFeedback = { ok: false, message: parsed.error };
    if (!opts.fromDateSheet) render({ keepScroll: true });
    return false;
  }
  const chosenNow = opts.now || new Date(); const chosenTime = `${pad2(chosenNow.getHours())}:${pad2(chosenNow.getMinutes())}`;
  const created = [];
  for (const r of parsed.records) {
    if (opts.dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(opts.dateOverride)) r.date = `${opts.dateOverride} ${chosenTime}`;
    const tx = { id: uid('tx'), type: r.type, amount: round2(r.amount), category: r.category, subcategory: r.subcategory || '', note: r.note, account: r.account, ledger: currentLedger().id, date: r.date, createdBy: 'quick' };
    state.tx.unshift(tx);
    created.push(tx);
  }
  ui.quickFeedback = { ok: true, ids: created.map(t => t.id) };
  saveState();
  if (opts.fromDateSheet) { closeSheet(); ui.tab = 'bills'; ui.billDate = opts.dateOverride; ui.searchOpen = false; ui.search = ''; render({ keepScroll: false }); }
  else render({ keepScroll: true });
  toast(created.length > 1 ? `已自动记入 ${created.length} 笔` : '已记好这一笔');
  return true;
}
