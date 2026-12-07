import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, CategoryBadge, Icon, Sub } from '@/components/ui';
import { EXPENSE_CATEGORIES, classify, parseUserAmount, type TransactionType } from '@/lib/categories';

import { clearShareInbox, isIOS, readShareInbox, recognizeScreenshot } from '@/lib/native';
import type { OcrCandidate } from '@/lib/ocr/parse';
import { accountByKey, insertTransaction } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

interface Item {
  uri: string;
  name: string;
  candidate: OcrCandidate | null;
  amountText: string;
  type: TransactionType;
  categoryId: string;
  accountKey: 'alipay' | 'wechat';
  time: number;
  merchant: string;
  included: boolean;
  failed: boolean;
}

export default function OcrScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ images?: string; inbox?: string }>();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const fromInbox = params.inbox ? readShareInbox().images : [];
      const fromParams = params.images ? params.images.split(',').map((u) => decodeURIComponent(u)) : [];
      const uris = [...fromInbox, ...fromParams];
      const initial: Item[] = uris.map((uri) => ({
        uri,
        name: uri.split('/').pop() ?? '截图',
        candidate: null,
        amountText: '',
        type: 'expense',
        categoryId: 'food',
        accountKey: 'alipay',
        time: Date.now(),
        merchant: '',
        included: true,
        failed: false,
      }));
      setItems(initial);
      setLoading(false);
      if (!isIOS) {
        setError('截图识别需要在 iPhone 上运行。你仍可以手动输入金额后保存。');
      }
      for (let i = 0; i < initial.length; i++) {
        try {
          const candidate = isIOS ? await recognizeScreenshot(initial[i].uri) : null;
          setItems((prev) =>
            prev.map((it, idx) =>
              idx === i
                ? {
                    ...it,
                    candidate,
                    amountText: candidate ? String(candidate.amount / 100) : '',
                    type: candidate?.type ?? 'expense',
                    categoryId: candidate ? classify(`${candidate.merchant} ${candidate.reason}`, candidate.type === 'income' ? 'income' : 'expense') : 'food',
                    accountKey: candidate?.account === 'wechat' ? 'wechat' : 'alipay',
                    time: candidate?.time ?? Date.now(),
                    merchant: candidate?.merchant ?? '',
                    included: !!candidate,
                    failed: !candidate,
                  }
                : it,
            ),
          );
        } catch {
          setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, failed: true, included: false } : it)));
        }
      }
    })();
  }, [params.images, params.inbox]);

  const update = (i: number, patch: Partial<Item>) => setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const alipay = await accountByKey('alipay');
      const wechat = await accountByKey('wechat');
      let saved = 0;
      for (const it of items) {
        if (!it.included) continue;
        const amount = parseUserAmount(it.amountText);
        if (amount <= 0) continue;
        await insertTransaction(
          {
            type: it.type,
            amount,
            categoryId: it.categoryId,
            accountId: it.accountKey === 'wechat' ? wechat.id : alipay.id,
            happenedAt: it.time,
            merchant: it.merchant,
            note: '截图识别',
            source: 'ocr',
            sourceId: `ocr:${it.uri}`,
          },
          { silent: true },
        );
        saved++;
      }
      if (params.inbox) clearShareInbox();
      router.dismissAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const valid = items.filter((i) => i.included && parseUserAmount(i.amountText) > 0).length;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 8 }}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Icon name="xmark" size={22} color={t.text} fallback="✕" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: t.text }}>截图记账</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Sub style={{ marginBottom: 12 }}>
          {items.length ? `识别到 ${items.length} 张截图，请核对金额后保存。识别只在本机进行，图片不会上传。` : '正在读取截图…'}
        </Sub>
        {error ? <Text style={{ color: t.danger, marginBottom: 10, lineHeight: 20 }}>{error}</Text> : null}

        {items.map((it, i) => (
          <View key={it.uri} style={[styles.card, { backgroundColor: t.card, opacity: it.included ? 1 : 0.6 }]}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Image source={{ uri: it.uri }} style={{ width: 64, height: 110, borderRadius: 8, backgroundColor: t.cardAlt }} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Pressable onPress={() => update(i, { included: !it.included })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name={it.included ? 'checkmark.circle.fill' : 'circle'} size={20} color={it.included ? t.primary : t.faint} fallback={it.included ? '☑' : '☐'} />
                    <Text style={{ color: t.sub, fontSize: 12 }}>{it.failed ? '未识别出金额' : it.candidate ? `可信度${it.candidate.confidence === 'high' ? '高' : it.candidate.confidence === 'medium' ? '中' : '低'}` : '识别中…'}</Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {(['expense', 'income'] as const).map((tp) => (
                      <Pressable key={tp} onPress={() => update(i, { type: tp })} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: it.type === tp ? (tp === 'income' ? t.incomeSoft : t.primarySoft) : 'transparent' }}>
                        <Text style={{ fontSize: 12, color: it.type === tp ? (tp === 'income' ? t.income : t.primary) : t.sub }}>{tp === 'income' ? '收入' : '支出'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 6 }}>
                  <Text style={{ fontSize: 18, color: t.sub, marginRight: 4 }}>¥</Text>
                  <TextInput
                    value={it.amountText}
                    onChangeText={(v) => update(i, { amountText: v, included: true })}
                    keyboardType="decimal-pad"
                    placeholder="金额"
                    placeholderTextColor={t.faint}
                    style={{ flex: 1, fontSize: 26, fontWeight: '700', color: t.text, paddingVertical: 0 }}
                  />
                </View>
                <TextInput
                  value={it.merchant}
                  onChangeText={(v) => update(i, { merchant: v })}
                  placeholder="商户 / 说明"
                  placeholderTextColor={t.faint}
                  style={{ fontSize: 14, color: t.text, marginTop: 4, paddingVertical: 2 }}
                />
                <Sub style={{ marginTop: 4 }}>{it.candidate?.time ? new Date(it.time).toLocaleString('zh-CN', { hour12: false }) : '使用当前时间'}{it.candidate?.method ? ` · ${it.candidate.method}` : ''}</Sub>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {(['alipay', 'wechat'] as const).map((k) => (
                <Pressable key={k} onPress={() => update(i, { accountKey: k })} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: it.accountKey === k ? t.primary : t.cardAlt }}>
                  <Text style={{ fontSize: 12, color: it.accountKey === k ? '#fff' : t.sub }}>{k === 'alipay' ? '支付宝' : '微信'}</Text>
                </Pressable>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
              {EXPENSE_CATEGORIES.map((c) => {
                const active = c.key === it.categoryId;
                return (
                  <Pressable key={c.key} onPress={() => update(i, { categoryId: c.key })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: active ? t.primarySoft : t.cardAlt }}>
                    <CategoryBadge categoryId={c.key} size={20} />
                    <Text style={{ fontSize: 12, color: active ? t.primary : t.text }}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ))}

        {loading ? <ActivityIndicator color={t.primary} /> : null}
        <Button title={`保存 ${valid} 笔`} onPress={save} disabled={busy || valid === 0} style={{ marginTop: 12 }} />
        <Button title="放弃" variant="secondary" onPress={() => (params.inbox ? (clearShareInbox(), router.dismissAll()) : router.back())} style={{ marginTop: 8 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8 },
  card: { borderRadius: 16, padding: 12, marginBottom: 12 },
});
