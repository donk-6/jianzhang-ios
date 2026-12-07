import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, H2, Icon, Sub } from '@/components/ui';
import type { ExtractedFile, ImportSummary } from '@/lib/bills/importFlow';
import { runImport } from '@/lib/bills/importFlow';
import { formatDateTime } from '@/lib/money';
import { extractFiles, readBytes, readShareInbox } from '@/lib/native';
import { accountByKey, findRefundTarget, insertImported, recordImport } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

interface Picked {
  uri: string;
  name: string;
}

export default function ImportScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ file?: string; name?: string; inbox?: string }>();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [files, setFiles] = useState<ExtractedFile[]>([]);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  useEffect(() => {
    (async () => {
      if (params.file) {
        await handlePicked({ uri: decodeURIComponent(params.file), name: params.name ?? '账单文件' });
      } else if (params.inbox) {
        const inbox = readShareInbox();
        if (inbox.files[0]) await handlePicked(inbox.files[0]);
      }
    })().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.file, params.inbox]);

  const handlePicked = async (file: Picked) => {
    setPicked(file);
    setError('');
    setSummary(null);
    setBusy(true);
    try {
      const extracted = await extractFiles(file, null);
      if (extracted.needsPassword) {
        setNeedsPassword(true);
        setFiles([]);
      } else {
        setNeedsPassword(false);
        setFiles(extracted.files);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: ['text/csv', 'application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'public.comma-separated-values-text', 'public.zip-archive', 'public.plain-text', '*/*'] });
    if (result.canceled) return;
    const assets = result.assets.map((a) => ({ uri: a.uri, name: a.name ?? '账单文件' }));
    const zips = assets.filter((a) => a.name.toLowerCase().endsWith('.zip'));
    const plain = assets.filter((a) => !a.name.toLowerCase().endsWith('.zip'));
    if (zips.length) await handlePicked(zips[0]);
    if (plain.length) setFiles((f) => [...f, ...plain.map((p) => ({ path: p.uri, name: p.name }))]);
  };

  const unzip = async () => {
    if (!picked) return;
    setBusy(true);
    setError('');
    try {
      const extracted = await extractFiles(picked, password);
      if (extracted.needsPassword) throw new Error('解压密码不正确。');
      setFiles(extracted.files);
      setNeedsPassword(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const startImport = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await runImport(files, {
        readBytes,
        accountId: async (source) => (await accountByKey(source)).id,
        insert: (rows) => insertImported(rows),
        findRefundTarget: (row) =>
          findRefundTarget({ source: row.source, amount: row.amount, before: row.time, counterparty: row.counterparty, altId: row.altId }),
        record: (r) => recordImport(r),
      });
      setSummary(result);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 8 }}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Icon name="xmark" size={22} color={t.text} fallback="✕" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: t.text }}>导入账单</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Card style={{ marginBottom: 16 }}>
          <H2>怎么导出账单？</H2>
          <Sub style={{ marginTop: 8, lineHeight: 20 }}>
            {'支付宝：我的 → 账单 → 右上角“…” → 开具交易流水证明 → 用于个人对账\n微信：我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → 用于个人对账\n\n导出后邮箱会收到一个带密码的压缩包，在这里选择它即可。密码在支付宝消息 / 微信支付公众号通知里。'}
          </Sub>
        </Card>

        <Button title={picked ? '重新选择文件' : '选择账单文件（zip / csv / excel）'} onPress={pick} variant="secondary" />

        {picked ? (
          <Card style={{ marginTop: 12 }}>
            <Sub>已选择</Sub>
            <Text style={{ color: t.text, marginTop: 4 }}>{picked.name}</Text>
            {needsPassword ? (
              <View style={{ marginTop: 12 }}>
                <Sub>压缩包密码（在支付宝消息或微信支付通知里查看）</Sub>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="请输入解压密码"
                  placeholderTextColor={t.faint}
                  secureTextEntry
                  autoCorrect={false}
                  style={[styles.input, { borderColor: t.border, color: t.text }]}
                />
                <Button title="解压" onPress={unzip} disabled={!password || busy} style={{ marginTop: 10 }} />
              </View>
            ) : null}
          </Card>
        ) : null}

        {files.length ? (
          <Card style={{ marginTop: 12 }}>
            <H2>待导入 {files.length} 个文件</H2>
            {files.map((f) => (
              <Sub key={f.path} style={{ marginTop: 6 }}>
                · {f.name}
              </Sub>
            ))}
            <Button title="开始导入" onPress={startImport} disabled={busy} style={{ marginTop: 14 }} />
          </Card>
        ) : null}

        {busy ? <ActivityIndicator color={t.primary} style={{ marginTop: 20 }} /> : null}
        {error ? (
          <Card style={{ marginTop: 12, backgroundColor: t.dangerSoft }}>
            <Text style={{ color: t.danger, lineHeight: 20 }}>{error}</Text>
          </Card>
        ) : null}

        {summary ? (
          <Card style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="checkmark.circle.fill" size={22} color={t.income} fallback="✓" />
              <H2>导入完成</H2>
            </View>
            <Sub style={{ marginTop: 10 }}>
              {summary.files.join('、')}
              {summary.rangeStart && summary.rangeEnd ? `\n账单区间：${formatDateTime(summary.rangeStart)} ~ ${formatDateTime(summary.rangeEnd)}` : ''}
            </Sub>
            <View style={{ marginTop: 12, gap: 6 }}>
              <Line label="新增记录" value={`${summary.inserted} 笔`} color={t.text} />
              <Line label="跳过重复（之前导入过）" value={`${summary.skippedDuplicates} 笔`} color={t.text} />
              {summary.mergedOcr ? <Line label="已与截图记账合并" value={`${summary.mergedOcr} 笔`} color={t.text} /> : null}
              <Line label="支出合计" value={`¥${(summary.expense / 100).toFixed(2)}`} color={t.text} />
              <Line label="收入合计" value={`¥${(summary.income / 100).toFixed(2)}`} color={t.income} />
              <Line label="关联到原消费的退款" value={`${summary.refundsLinked} 笔`} color={t.refund} />
              {summary.refundsUnlinked ? <Line label="未找到原消费的退款（未计入）" value={`${summary.refundsUnlinked} 笔`} color={t.sub} /> : null}
              {summary.skippedRows ? <Line label="不计收支 / 已关闭的交易" value={`${summary.skippedRows} 笔`} color={t.sub} /> : null}
            </View>
            <Button title="完成" onPress={() => router.back()} style={{ marginTop: 16 }} />
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Line({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Sub>{label}</Sub>
      <Text style={{ color, fontSize: 13, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, marginTop: 6 },
});
