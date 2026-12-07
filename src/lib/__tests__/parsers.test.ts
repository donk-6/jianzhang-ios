import { describe, expect, it } from 'vitest';

import { decodeBillBytes, decodeGbk } from '../bills/decode';
import { parseAlipayCsv } from '../bills/alipay';
import { parseWechatCsv } from '../bills/wechat';
import { parseBillFile, prepareImport, linkRefunds } from '../bills/parse';
import { classify } from '../categories';
import { parseOcrLines } from '../ocr/parse';
import { toCents, formatMoney, monthKey, monthRange } from '../money';

const ALIPAY_NEW = `姓名：张三
起始时间：[2026-11-01 00:00:00]    终止时间：[2026-11-30 23:59:59]
导出类型：[交易记录]
导出时间：[2026-12-02 10:00:00]
共6笔记录
------------------------------------------------------------------------------------
交易号,商家订单号,交易创建时间,付款时间,最近修改时间,交易来源地,类型,交易对方,商品名称,金额（元）,收/支,交易状态,服务费（元）,成功退款（元）,备注,资金状态
2026110112001234567890,SHOP001,2026-11-01 12:00:17,2026-11-01 12:00:18,2026-11-01 12:00:18,支付宝网站,即时到账交易,美团,美团外卖-午饭,28.50,支出,交易成功,0.00,0.00,,
2026110220101234567891,SHOP002,2026-11-02 20:10:00,2026-11-02 20:10:01,2026-11-02 20:10:01,支付宝网站,即时到账交易,叮当智慧药房（浙江）有限公司,感冒灵颗粒,35.00,支出,交易成功,0.00,0.00,,
2026110320151234567892,SHOP002,2026-11-03 20:15:00,2026-11-03 20:15:01,2026-11-03 20:15:01,支付宝网站,即时到账交易,叮当智慧药房（浙江）有限公司,叮当智慧药房（浙江）有限公司-退款,-35.00,不计收支,退款成功,0.00,0.00,,
2026110509001234567893,,2026-11-05 09:00:00,2026-11-05 09:00:00,2026-11-05 09:00:00,支付宝网站,转账,李四,转账,200.00,支出,交易成功,0.00,0.00,,
2026111009301234567894,,2026-11-10 09:30:00,2026-11-10 09:30:00,2026-11-10 09:30:00,支付宝网站,余额宝,余额宝,余额宝-转入,1000.00,不计收支,交易成功,0.00,0.00,已收入,
2026111512001234567895,,2026-11-15 12:00:00,2026-11-15 12:00:00,2026-11-15 12:00:00,支付宝网站,转账,王五,转账,500.00,收入,交易成功,0.00,0.00,,
2026111812001234567897,SHOP003,2026-11-18 12:00:00,2026-11-18 12:00:00,2026-11-18 12:00:00,支付宝网站,即时到账交易,优衣库,羽绒服,300.00,支出,交易成功,0.00,50.00,,
2026112012001234567896,,2026-11-20 12:00:00,,,2026-11-20 12:00:00,支付宝网站,即时到账交易,某店铺,已关闭订单,66.00,支出,交易关闭,0.00,0.00,,
------------------------------------------------------------------------------------
友情提示：本文件为支付宝交易流水记录
`;

const WECHAT = `微信支付账单明细,微信昵称：[小明]
起始时间：[2026-11-01 00:00:00]    终止时间：[2026-11-30 23:59:59]
导出类型：[全部]
导出时间：[2026-12-02 10:00:00]
共6笔记录
----------------------微信支付账单明细列表--------------------
交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注
2026-11-02 08:30:11,商户消费,瑞幸咖啡（北京）有限公司, latte,支出,¥9.90,招商银行(1234),支付成功,4200001234567890123456789011,LD202611020001,
2026-11-03 12:10:45,二维码收款,张三,,收入,¥66.00,零钱,已存入零钱,4200001234567890123456789012,,
2026-11-04 19:00:00,转账,李四,,支出,¥100.00,零钱,已转账,4200001234567890123456789013,,
2026-11-05 10:00:00,零钱提现,,/,/,¥500.00,零钱,提现已到账,4200001234567890123456789014,,
2026-11-06 11:00:00,商户消费,叮当智慧药房,感冒灵颗粒,支出,¥35.00,零钱,支付成功,4200001234567890123456789015,M20261106001,
2026-11-07 09:00:00,退款,叮当智慧药房,退款,收入,¥35.00,零钱,已全额退款,4200001234567890123456789016,M20261106001,
2026-11-08 09:00:00,微信红包,李四,红包,支出,¥8.88,零钱,对方已收钱,4200001234567890123456789017,,
----------------------微信支付账单明细列表--------------------
`;

describe('金额工具', () => {
  it('把各种金额写法转成“分”', () => {
    expect(toCents('¥1,234.56')).toBe(123456);
    expect(toCents('-35.00')).toBe(-3500);
    expect(toCents('28.5 元')).toBe(2850);
  });
  it('格式化金额', () => {
    expect(formatMoney(123456)).toBe('1,234.56');
    expect(formatMoney(-500, { sign: true })).toBe('-5.00');
  });
  it('月份范围', () => {
    expect(monthKey(new Date(2026, 10, 15).getTime())).toBe('2026-11');
    const r = monthRange('2026-11');
    expect(new Date(r.end).getDate()).toBe(1);
    expect(r.end - r.start).toBe(30 * 86400000);
  });
});

describe('支付宝账单', () => {
  const parsed = parseAlipayCsv(ALIPAY_NEW);

  it('识别表头并解析行数', () => {
    expect(parsed.headerFound).toBe(true);
    expect(parsed.rows.length).toBe(6);
    expect(parsed.skipped).toBe(2); // 余额宝转入、已关闭订单
  });

  it('区分支出、收入、退款，部分退款记净额', () => {
    const kinds = parsed.rows.map((r) => `${r.kind}:${r.amount}`);
    expect(kinds).toEqual([
      'expense:2850',
      'expense:3500',
      'refund:3500',
      'expense:20000',
      'income:50000',
      'expense:25000',
    ]);
  });

  it('保留订单号、商户单号与支付方式', () => {
    const first = parsed.rows[0];
    expect(first.orderId).toBe('2026110112001234567890');
    expect(first.counterparty).toBe('美团');
    expect(first.title).toBe('美团外卖-午饭');
  });

  it('GBK 编码能正确解码', () => {
    const gbkBytes = new Uint8Array([0xd6, 0xa7, 0xb8, 0xb6, 0xb1, 0xa6, 0x20, 0x41, 0x42, 0x43]); // 支付宝 ABC
    expect(decodeGbk(gbkBytes)).toBe('支付宝 ABC');
    const decoded = decodeBillBytes(gbkBytes);
    expect(decoded.encoding).toBe('gbk');
    expect(decoded.text).toBe('支付宝 ABC');
    expect(decodeBillBytes(new TextEncoder().encode('微信支付账单')).encoding).toBe('utf-8');
  });
});

describe('微信账单', () => {
  const parsed = parseWechatCsv(WECHAT);

  it('识别表头并解析行数', () => {
    expect(parsed.headerFound).toBe(true);
    expect(parsed.rows.length).toBe(6);
    expect(parsed.skipped).toBe(1); // 零钱提现
  });

  it('金额带 ¥ 也能解析，退款单独标记', () => {
    const refund = parsed.rows.find((r) => r.kind === 'refund');
    expect(refund?.amount).toBe(3500);
    expect(refund?.altId).toBe('M20261106001');
    const latte = parsed.rows[0];
    expect(latte.amount).toBe(990);
    expect(latte.method).toBe('招商银行(1234)');
  });

  it('通过文件名与内容自动识别来源', () => {
    const bytes = new TextEncoder().encode(WECHAT);
    expect(parseBillFile(bytes, '微信支付账单(20261101-20261130).csv').source).toBe('wechat');
    expect(parseBillFile(bytes, '随便什么名字.csv').source).toBe('wechat');
  });
});

describe('分类与退款关联', () => {
  it('按关键词自动分类', () => {
    expect(classify('美团外卖-午饭 即时到账交易', 'expense')).toBe('food');
    expect(classify('叮当智慧药房（浙江）有限公司 感冒灵颗粒', 'expense')).toBe('medical');
    expect(classify('滴滴出行 快车', 'expense')).toBe('transport');
    expect(classify('腾讯视频 会员', 'expense')).toBe('fun');
    expect(classify('转账 李四', 'expense')).toBe('social');
    expect(classify('余额宝 收益', 'income')).toBe('invest');
    expect(classify('某某公司', 'expense')).toBe('other');
  });

  it('准备导入：分类、剔除跳过行，退款留待关联', async () => {
    const parsed = parseWechatCsv(WECHAT);
    const prepared = prepareImport(parsed.rows, 2);
    expect(prepared.entries.length).toBe(5);
    expect(prepared.refunds.length).toBe(1);
    expect(prepared.stats.expense).toBe(990 + 10000 + 3500 + 888);
    expect(prepared.stats.income).toBe(6600);
    expect(prepared.entries[0].categoryId).toBe('food');
  });

  it('退款关联到原消费，找不到则不入库', async () => {
    const parsed = parseWechatCsv(WECHAT);
    const prepared = prepareImport(parsed.rows, 2);
    const found = await linkRefunds(prepared.refunds, async () => ({ id: 99, categoryId: 'medical' }));
    expect(found.inputs[0].relatedId).toBe(99);
    expect(found.inputs[0].categoryId).toBe('medical');
    expect(found.inputs[0].sourceId).toBe('refund:4200001234567890123456789016');
    const none = await linkRefunds(prepared.refunds, async () => null);
    expect(none.inputs.length).toBe(0);
    expect(none.unlinked).toBe(1);
  });
});

describe('截图文字识别结果解析', () => {
  it('支付宝付款成功页', () => {
    const c = parseOcrLines(['付款成功', '-28.50', '美团', '付款方式', '余额宝', '付款时间', '2026-11-01 12:00:18']);
    expect(c?.amount).toBe(2850);
    expect(c?.type).toBe('expense');
    expect(c?.account).toBe('alipay');
    expect(c?.merchant).toBe('美团');
    expect(c?.time).toBe(new Date(2026, 10, 1, 12, 0, 18).getTime());
  });

  it('微信支付页：跳过优惠金额，取实付', () => {
    const c = parseOcrLines(['微信支付', '支付成功', '¥35.00', '优惠金额 ¥5.00', '商户全称', '叮当智慧药房', '付款方式 零钱', '支付时间 2026-11-06 11:00:02']);
    expect(c?.amount).toBe(3500);
    expect(c?.account).toBe('wechat');
    expect(c?.merchant).toBe('叮当智慧药房');
    expect(c?.time).toBe(new Date(2026, 10, 6, 11, 0, 2).getTime());
  });

  it('账单详情页：带标签的金额优先', () => {
    const c = parseOcrLines(['账单详情', '-¥128.00', '交易状态', '交易成功', '商家', '盒马鲜生', '商品说明', '生鲜订单', '创建时间 2026-11-20 18:30:00']);
    expect(c?.amount).toBe(12800);
    expect(c?.merchant).toBe('盒马鲜生');
  });

  it('没有金额时返回空', () => {
    expect(parseOcrLines(['你好', '世界'])).toBeNull();
  });
});
