import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, CategoryBadge, Chevron, H2, Icon, ListItem, Sub } from '@/components/ui';
import type { ReactNode } from 'react';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { SIDELOAD } from '@/lib/env';
import { useDataVersion, useLoader } from '@/lib/hooks';
import { formatDateTime, monthKey, monthRange } from '@/lib/money';
import { backupToIcloud, icloudAvailable, isIOS, listBackups, restoreFromIcloud, writeExportFile } from '@/lib/native';
import { getMonthSummary, getSetting, listAccounts, listImports, listTransactions, notifyChanged, setSetting, type ImportRow } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

export default function SettingsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const version = useDataVersion();
  const [busy, setBusy] = useState('');

  const { data } = useLoader(
    async () => {
      const month = monthKey(Date.now());
      const [accounts, summary, imports, icloud, lastBackup] = await Promise.all([
        listAccounts(),
        getMonthSummary(month),
        listImports(),
        icloudAvailable(),
        getSetting<number | null>('lastBackupAt', null),
      ]);
      return { accounts, summary, imports, icloud, lastBackup };
    },
    [version],
  );

  const pickScreenshots = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('需要相册权限', '请在系统设置里允许简账访问相册，才能识别截图。');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, selectionLimit: 9, mediaTypes: ['images'] });
    if (result.canceled) return;
    const uris = result.assets.map((a) => encodeURIComponent(a.uri)).join(',');
    router.push({ pathname: '/ocr', params: { images: uris } });
  };

  const backup = async () => {
    setBusy('backup');
    try {
      const info = await backupToIcloud();
      await setSetting('lastBackupAt', Date.now());
      Alert.alert('备份完成', `已保存到 iCloud 云盘（简账/Backups/${info.name}）。`);
    } catch (e: unknown) {
      Alert.alert('备份失败', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  const restore = async () => {
    try {
      const backups = await listBackups();
      if (!backups.length) return Alert.alert('没有备份', 'iCloud 云盘里还没有找到简账的备份文件。');
      Alert.alert(
        '从 iCloud 恢复',
        `将用最新备份（${backups[0].name}）覆盖本机当前的所有记录，此操作不可撤销。确定继续吗？`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '恢复',
            style: 'destructive',
            onPress: async () => {
              setBusy('restore');
              try {
                await restoreFromIcloud(backups[0]);
                Alert.alert('恢复完成', '数据已从 iCloud 备份恢复。');
              } catch (e: unknown) {
                Alert.alert('恢复失败', e instanceof Error ? e.message : String(e));
              } finally {
                setBusy('');
              }
            },
          },
        ],
      );
    } catch (e: unknown) {
      Alert.alert('读取备份失败', e instanceof Error ? e.message : String(e));
    }
  };

  const exportCsv = async () => {
    setBusy('export');
    try {
      const rows = await listTransactions({});
      const head = '时间,类型,金额,分类,账户,商户,备注,来源\n';
      const body = rows
        .map((r) => [formatDateTime(r.happenedAt), r.type, (r.amount / 100).toFixed(2), r.categoryId, r.accountName, csv(r.merchant), csv(r.note), r.source].join(','))
        .join('\n');
      const uri = await writeExportFile(`\uFEFF${head}${body}`);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri);
      else Alert.alert('已导出', uri);
    } catch (e: unknown) {
      Alert.alert('导出失败', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  const loadDemo = async () => {
    setBusy('demo');
    try {
      const db = await getDb();
      const accounts = await listAccounts();
      const alipay = accounts.find((a) => a.key === 'alipay')!;
      const wechat = accounts.find((a) => a.key === 'wechat')!;
      const samples: [string, string][] = [
        ['美团外卖 午餐套餐', 'food'],
        ['瑞幸咖啡 拿铁', 'food'],
        ['滴滴出行 快车', 'transport'],
        ['盒马鲜生 生鲜订单', 'shopping'],
        ['京东商城 数码配件', 'shopping'],
        ['国家电网 电费', 'home'],
        ['中国移动 话费充值', 'telecom'],
        ['腾讯视频 会员', 'fun'],
        ['叮当大药房 感冒灵', 'medical'],
        ['新华书店 图书', 'education'],
        ['微信红包', 'social'],
        ['全季酒店 住宿', 'travel'],
        ['Apple iCloud 云盘', 'subscription'],
      ];
      let seed = 7;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      const now = Date.now();
      const rows: (string | number)[][] = [];
      for (let d = 0; d < 120; d++) {
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const s = samples[Math.floor(rnd() * samples.length)];
          const amount = Math.round((5 + rnd() * 180) * 100);
          const time = now - d * 86400000 - Math.floor(rnd() * 60000 * 14);
          const useWechat = rnd() > 0.5;
          rows.push(['expense', amount, s[1], useWechat ? wechat.id : alipay.id, time, s[0], '', 'demo', `demo-${d}-${k}`]);
        }
      }
      for (let m = 0; m < 4; m++) {
        const { start } = monthRange(monthKey(now));
        rows.push(['income', 1500000, 'salary', alipay.id, start - m * 30 * 86400000 + 9 * 3600000, '工资', '', 'demo', `demo-salary-${m}`]);
      }
      const createdAt = now;
      await db.withTransactionAsync(async () => {
        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200);
          const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(',');
          await db.runAsync(
            `INSERT OR IGNORE INTO transactions (type, amount, category_id, account_id, happened_at, merchant, note, source, source_id, created_at, updated_at) VALUES ${placeholders}`,
            ...chunk.flatMap((r) => [...r, createdAt, createdAt]),
          );
        }
      });
      notifyChanged();
    } catch (e: unknown) {
      Alert.alert('失败', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  const clearDemo = async () => {
    const db = await getDb();
    await db.runAsync("DELETE FROM transactions WHERE source = 'demo'");
    notifyChanged();
  };

  const accSpent = new Map((data?.summary.byAccount ?? []).map((a) => [a.accountId, a.amount]));
  const versionName = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <Text style={{ fontSize: 28, fontWeight: '700', color: t.text, marginBottom: 16 }}>设置</Text>

        <Section title="数据来源">
          <Card style={{ paddingVertical: 4 }}>
            <ListItem onPress={() => router.push('/import')} left={<Ico name="square.and.arrow.down" />} title="导入支付宝 / 微信账单" subtitle="解析导出的账单文件，自动分类并去重" right={<Chevron />} />
            <ListItem onPress={pickScreenshots} left={<Ico name="photo.on.rectangle" />} title="从相册识别付款截图" subtitle="可一次选多张，金额和商户自动识别" right={<Chevron />} />
          </Card>
          <Sub style={{ marginTop: 10, lineHeight: 19 }}>
            {SIDELOAD
              ? '当前是免签侧载版，没有系统分享扩展。请用上面的“从相册识别付款截图”记账；账单文件请在 App 内选择。'
              : '付款后在支付宝或微信里截图，点分享按钮选择“简账”，再打开 App 确认即可自动记账。账单文件也可以直接分享给简账导入。'}
          </Sub>
          <Card style={{ marginTop: 12 }}>
            {data?.imports.length ? (
              <>
                <H2 style={{ marginBottom: 4 }}>最近导入</H2>
                {data.imports.slice(0, 5).map((im: ImportRow) => (
                  <Sub key={im.id} style={{ marginTop: 6 }}>
                    {formatDateTime(im.createdAt)} · {im.source === 'alipay' ? '支付宝' : '微信'} · 新增 {im.imported} 笔{im.skipped ? `，跳过 ${im.skipped} 笔` : ''}
                  </Sub>
                ))}
              </>
            ) : (
              <Sub>还没有导入过账单。</Sub>
            )}
          </Card>
        </Section>

        <Section title="iCloud 备份">
          <Card>
            <Sub>{SIDELOAD ? '免签侧载版不支持 iCloud 容器，备份功能不可用。需要备份请用 EAS 正式版。' : !isIOS ? 'iCloud 备份只在 iPhone 上可用。' : data?.icloud ? 'iCloud 可用。备份文件保存在你自己的 iCloud 云盘（简账/Backups），不会上传到任何其它服务器。' : 'iCloud 暂不可用：请确认已登录 iCloud 并打开“iCloud 云盘”。'}</Sub>
            {data?.lastBackup ? <Sub style={{ marginTop: 6 }}>上次备份：{formatDateTime(data.lastBackup)}</Sub> : <Sub style={{ marginTop: 6 }}>还没有备份过</Sub>}
            <Button title={busy === 'backup' ? '正在备份…' : '立即备份到 iCloud'} onPress={backup} disabled={!!busy || !data?.icloud || SIDELOAD} style={{ marginTop: 14 }} />
            <Button title="从 iCloud 恢复" variant="secondary" onPress={restore} disabled={!!busy || !data?.icloud || SIDELOAD} style={{ marginTop: 8 }} />
          </Card>
        </Section>

        <Section title="账户">
          <Card style={{ paddingVertical: 4 }}>
            {data?.accounts.map((a) => (
              <ListItem key={a.id} left={<CategoryBadge categoryId={a.key === 'alipay' || a.key === 'wechat' ? 'shopping' : 'other'} size={32} />} title={a.name} subtitle={a.key === 'alipay' ? '账单导入后自动归入' : a.key === 'wechat' ? '账单导入后自动归入' : '手动记账时选择'} right={<Text style={{ color: t.sub, fontSize: 13 }}>本月 {(accSpent.get(a.id) ?? 0) / 100}</Text>} />
            ))}
          </Card>
        </Section>

        <Section title="其它">
          <Card style={{ paddingVertical: 4 }}>
            <ListItem onPress={exportCsv} left={<Ico name="square.and.arrow.up" />} title="导出全部记录（CSV）" right={<Chevron />} />
            <ListItem onPress={loadDemo} left={<Ico name="sparkles" />} title="载入示例数据" subtitle="先看看统计和预算长什么样" right={<Chevron />} />
            <ListItem onPress={clearDemo} left={<Ico name="trash" color={t.danger} />} title="清除示例数据" right={<Chevron />} />
          </Card>
          <Sub style={{ marginTop: 16, textAlign: 'center' }}>简账 v{versionName} · 数据只保存在你的手机和 iCloud</Sub>
          <Sub style={{ marginTop: 6, textAlign: 'center' }}>
            分类：{EXPENSE_CATEGORIES.length} 类支出 / {INCOME_CATEGORIES.length} 类收入，按商户关键词自动归类
          </Sub>
        </Section>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: t.sub, marginBottom: 8 }}>{title}</Text>
      {children}
    </View>
  );
}

function Ico({ name, color }: { name: string; color?: string }) {
  const t = useTheme();
  return <Icon name={name} size={20} color={color ?? t.primary} />;
}

function csv(s: string): string {
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
