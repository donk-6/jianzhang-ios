import { toCents } from './money';

export type CategoryKind = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'refund';
export type Source = 'alipay' | 'wechat' | 'manual' | 'ocr' | 'demo';

export interface CategoryDef {
  key: string;
  name: string;
  icon: string;
  /** 圆形底色 */
  color: string;
  kind: CategoryKind;
  /** 自动分类关键词（小写匹配） */
  keywords: string[];
}

type ExpenseDef = Omit<CategoryDef, 'kind'>;
type IncomeDef = ExpenseDef;
const e = (c: ExpenseDef): CategoryDef => ({ ...c, kind: 'expense' });
const i = (c: IncomeDef): CategoryDef => ({ ...c, kind: 'income' });

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  e({
    key: 'food',
    name: '餐饮',
    icon: 'fork.knife',
    color: '#F97362',
    keywords: ['美团', '饿了么', '饿了么', '口碑', '肯德基', '麦当劳', '汉堡王', '必胜客', '星巴克', '瑞幸', '库迪', '喜茶', '奈雪', '蜜雪冰城', '茶百道', '古茗', '沪上阿姨', '霸王茶姬', '奶茶', '咖啡', '餐', '饭', '面馆', '小吃', '烧烤', '火锅', '外卖', '食', '烘焙', '面包', '糕点', '便利店餐饮'],
  }),
  e({
    key: 'transport',
    name: '交通',
    icon: 'car.fill',
    color: '#3B82F6',
    keywords: ['滴滴', '高德', '曹操出行', 't3出行', '首汽', '出租', '地铁', '公交', '轨道交通', '共享单车', '哈啰', '美团单车', '青桔', '单车', '12306', '铁路', '中国铁路', '航空', '机场', '加油', '中石化', '中石油', '中海油', '壳牌', '停车', '高速', 'etc', '打车', '网约车'],
  }),
  e({
    key: 'shopping',
    name: '购物',
    icon: 'bag.fill',
    color: '#A855F7',
    keywords: ['淘宝', '天猫', '京东', '拼多多', '苏宁', '唯品会', '得物', '盒马', '山姆', '超市', '便利', '7-eleven', '711', '罗森', '全家', '喜士多', '美宜佳', '名创优品', '屈臣氏', '优衣库', 'zara', '无印良品', '商场', '百货', '药店', '大药房', '药房', '母婴', '宠物', '数码', 'apple.com', 'app store', '商城', '旗舰店', '专卖店', '电商'],
  }),
  e({
    key: 'home',
    name: '居住',
    icon: 'house.fill',
    color: '#0EA5A4',
    keywords: ['房租', '租金', '物业', '水电', '水费', '电费', '燃气', '煤气', '国家电网', '供暖', '宽带', '家政', '维修', '家具', '家电', '装修'],
  }),
  e({
    key: 'telecom',
    name: '通讯',
    icon: 'iphone',
    color: '#6366F1',
    keywords: ['中国移动', '中国联通', '中国电信', '话费', '手机充值', '流量', '10086', '10010', '10000', '广电'],
  }),
  e({
    key: 'fun',
    name: '娱乐',
    icon: 'party.popper.fill',
    color: '#EC4899',
    keywords: ['电影', '影院', '万达影城', '淘票票', '猫眼', '腾讯视频', '爱奇艺', '优酷', '哔哩哔哩', 'b站', '网易云音乐', 'qq音乐', '酷狗', '游戏', 'steam', '任天堂', 'psn', 'xbox', '米哈游', '王者', 'KTV', 'ktv', '演出', '门票', '棋牌', '健身', '运动', '游泳', '酒吧'],
  }),
  e({
    key: 'medical',
    name: '医疗',
    icon: 'cross.case.fill',
    color: '#14B8A6',
    keywords: ['医院', '诊所', '卫生院', '门诊', '挂号', '体检', '牙科', '口腔', '眼科', '药房', '大药房', '药店', '医保'],
  }),
  e({
    key: 'education',
    name: '教育',
    icon: 'graduationcap.fill',
    color: '#F59E0B',
    keywords: ['学费', '书', '课程', '培训', '教育', '网校', '考试', '报名费', '学杂费', '幼儿园', '学校', '大学', '知网', '书店', '得到', '慕课'],
  }),
  e({
    key: 'social',
    name: '人情',
    icon: 'gift.fill',
    color: '#EF4444',
    keywords: ['红包', '转账', '群收款', '收款', '礼品', '礼物', '鲜花', '蛋糕', '婚礼', '份子', '请客', '亲属卡'],
  }),
  e({
    key: 'travel',
    name: '旅行',
    icon: 'airplane',
    color: '#06B6D4',
    keywords: ['酒店', '民宿', '旅馆', '住宿', '携程', '飞猪', '去哪儿', '途家', '爱彼迎', '景点', '门票', '旅游', '度假', '签证'],
  }),
  e({
    key: 'subscription',
    name: '订阅',
    icon: 'arrow.triangle.2.circlepath',
    color: '#8B5CF6',
    keywords: ['自动扣费', '自动续费', '自动扣款', '订阅', 'icloud', 'apple', 'netflix', 'spotify', '云盘', '网盘', '包月', '续费', '代扣'],
  }),
  e({
    key: 'other',
    name: '其他',
    icon: 'questionmark.circle',
    color: '#64748B',
    keywords: [],
  }),
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  i({ key: 'salary', name: '工资', icon: 'banknote.fill', color: '#16A34A', keywords: ['工资', '薪资', '薪酬', '代发'] }),
  i({ key: 'redpacket', name: '红包', icon: 'envelope.fill', color: '#F43F5E', keywords: ['红包', '红包退回'] }),
  i({ key: 'in_transfer', name: '转账', icon: 'arrow.left.arrow.right', color: '#0EA5E9', keywords: ['转账', '收款', '群收款', '亲属卡'] }),
  i({ key: 'invest', name: '理财', icon: 'chart.line.uptrend.xyaxis', color: '#D97706', keywords: ['利息', '收益', '余额宝', '基金', '理财', '分红', '股票'] }),
  i({ key: 'in_refund', name: '退款', icon: 'arrow.counterclockwise', color: '#64748B', keywords: ['退款'] }),
  i({ key: 'in_other', name: '其他收入', icon: 'questionmark.circle', color: '#64748B', keywords: [] }),
];

export const ALL_CATEGORIES: CategoryDef[] = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

const byKey = new Map(ALL_CATEGORIES.map((c) => [c.key, c]));

export function categoryByKey(key: string | null | undefined): CategoryDef {
  return byKey.get(key ?? '') ?? byKey.get('other')!;
}

/**
 * 根据交易文本自动分类。priority 里的词优先匹配，避免“叮当药房（外卖）”被分到餐饮。
 */
export function classify(text: string, kind: CategoryKind, hints: { type?: string; method?: string } = {}): string {
  if (kind === 'income') {
    const hay = text.toLowerCase();
    for (const c of INCOME_CATEGORIES) {
      if (c.key === 'in_refund' || c.key === 'in_other') continue;
      if (c.keywords.some((k) => hay.includes(k))) return c.key;
    }
    return 'in_other';
  }
  const hay = `${text} ${hints.type ?? ''}`.toLowerCase();
  // 先看强优先类
  for (const key of ['medical', 'education', 'telecom', 'home', 'travel', 'subscription', 'transport']) {
    const c = byKey.get(key)!;
    if (c.keywords.some((k) => hay.includes(k))) return key;
  }
  for (const c of EXPENSE_CATEGORIES) {
    if (['medical', 'education', 'telecom', 'home', 'travel', 'subscription', 'transport', 'other'].includes(c.key)) continue;
    if (c.keywords.some((k) => hay.includes(k))) return c.key;
  }
  return 'other';
}

export interface AccountDef {
  key: string;
  name: string;
  icon: string;
  color: string;
}

export const DEFAULT_ACCOUNTS: AccountDef[] = [
  { key: 'alipay', name: '支付宝', icon: 'a.circle.fill', color: '#1677FF' },
  { key: 'wechat', name: '微信', icon: 'w.circle.fill', color: '#07C160' },
  { key: 'cash', name: '现金', icon: 'banknote.fill', color: '#F59E0B' },
  { key: 'bank', name: '银行卡', icon: 'creditcard.fill', color: '#64748B' },
];

export interface TransactionInput {
  type: TransactionType;
  amount: number; // 分，正数
  categoryId: string;
  accountId: number;
  happenedAt: number;
  merchant?: string;
  note?: string;
  source?: Source;
  sourceId?: string;
  relatedId?: number | null;
  /** 原始账单字段（JSON），退款关联时用于匹配商户单号 */
  raw?: string | null;
}

export function parseUserAmount(text: string): number {
  return toCents(text);
}
