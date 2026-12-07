import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, CategoryBadge, H2, Icon, Segmented } from '@/components/ui';
import { ALL_CATEGORIES, EXPENSE_CATEGORIES, parseUserAmount, type TransactionType } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { useDataVersion } from '@/lib/hooks';
import { fromCents } from '@/lib/money';
import { deleteTransaction, insertTransaction, listAccounts, updateTransaction, type AccountRow } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

export default function TransactionScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const version = useDataVersion();
  const params = useLocalSearchParams<{
    id?: string;
    type?: string;
    amount?: string;
    accountId?: string;
    categoryId?: string;
    merchant?: string;
    time?: string;
    source?: string;
    image?: string;
    month?: string;
  }>();
  const editingId = params.id ? Number(params.id) : null;

  const [type, setType] = useState<TransactionType>((params.type as TransactionType) || 'expense');
  const [amountText, setAmountText] = useState(params.amount ? String(fromCents(Number(params.amount))) : '');
  const [categoryId, setCategoryId] = useState(params.categoryId ?? 'other');
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [accountId, setAccountId] = useState<number | null>(params.accountId ? Number(params.accountId) : null);
  const [date, setDate] = useState(params.time ? new Date(Number(params.time)) : new Date());
  const [merchant, setMerchant] = useState(params.merchant ?? '');
  const [note, setNote] = useState('');
  const [showPicker, setShowPicker] = useState<'date' | 'time' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const list = await listAccounts();
      setAccounts(list);
      if (editingId) {
        const db = await getDb();
        const row = await db.getFirstAsync<{
          type: TransactionType;
          amount: number;
          category_id: string;
          account_id: number;
          happened_at: number;
          merchant: string;
          note: string;
        }>('SELECT * FROM transactions WHERE id = ?', editingId);
        if (row) {
          setType(row.type);
          setAmountText(String(fromCents(row.amount)));
          setCategoryId(row.category_id);
          setAccountId(row.account_id);
          setDate(new Date(row.happened_at));
          setMerchant(row.merchant);
          setNote(row.note);
        }
      } else if (!accountId) {
        setAccountId(list.find((a) => a.key === (params.source === 'wechat' ? 'wechat' : params.source === 'alipay' ? 'alipay' : 'alipay'))?.id ?? list[0]?.id ?? null);
      }
    })().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, version]);

  const categories = useMemo(() => (type === 'income' ? ALL_CATEGORIES.filter((c) => c.kind === 'income') : EXPENSE_CATEGORIES), [type]);

  useEffect(() => {
    if (!categories.some((c) => c.key === categoryId)) setCategoryId(categories[0].key);
  }, [categories, categoryId]);

  const save = async () => {
    const amount = parseUserAmount(amountText);
    if (amount <= 0) return setError('请输入正确的金额');
    if (!accountId) return setError('请选择账户');
    const input = {
      type,
      amount,
      categoryId,
      accountId,
      happenedAt: date.getTime(),
      merchant: merchant.trim(),
      note: note.trim(),
      source: (params.source as 'manual' | 'ocr' | undefined) ?? 'manual',
      sourceId: params.source === 'ocr' && params.image ? `ocr:${params.image}:${amount}` : undefined,
    };
    try {
      if (editingId) await updateTransaction(editingId, input);
      else await insertTransaction(input);
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async () => {
    if (editingId) await deleteTransaction(editingId);
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 8 }}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Icon name="xmark" size={22} color={t.text} fallback="✕" />
        </Pressable>
        <H2>{editingId ? '编辑记录' : '记一笔'}</H2>
        <Pressable onPress={remove} hitSlop={10} style={{ opacity: editingId ? 1 : 0 }}>
          <Icon name="trash" size={20} color={t.danger} fallback="删" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: '支出' },
            { value: 'income', label: '收入' },
            { value: 'refund', label: '退款' },
          ]}
        />

        <View style={[styles.amountBox, { borderColor: error ? t.danger : t.border }]}>
          <Text style={{ fontSize: 30, color: t.sub, marginRight: 6 }}>¥</Text>
          <TextInput
            value={amountText}
            onChangeText={(v) => {
              setAmountText(v);
              setError('');
            }}
            placeholder="0.00"
            placeholderTextColor={t.faint}
            keyboardType="decimal-pad"
            autoFocus={!editingId}
            style={{ flex: 1, fontSize: 36, fontWeight: '700', color: type === 'income' ? t.income : t.text, paddingVertical: 4 }}
          />
          {type === 'income' ? <Text style={{ color: t.income, fontWeight: '600' }}>收入</Text> : null}
        </View>
        {error ? <Text style={{ color: t.danger, marginTop: 8 }}>{error}</Text> : null}

        <H2 style={{ marginTop: 20, marginBottom: 10 }}>分类</H2>
        <View style={styles.grid}>
          {categories.map((c) => {
            const active = c.key === categoryId;
            return (
              <Pressable key={c.key} onPress={() => setCategoryId(c.key)} style={[styles.gridItem, active && { backgroundColor: t.primarySoft, borderRadius: 12 }]}>
                <CategoryBadge categoryId={c.key} size={40} />
                <Text style={{ fontSize: 12, color: active ? t.primary : t.text, marginTop: 4, fontWeight: active ? '600' : '400' }}>{c.name}</Text>
              </Pressable>
            );
          })}
        </View>

        <H2 style={{ marginTop: 12, marginBottom: 10 }}>账户</H2>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {accounts.map((a) => {
            const active = a.id === accountId;
            return (
              <Pressable key={a.id} onPress={() => setAccountId(a.id)} style={[styles.chip, { backgroundColor: active ? t.primary : t.card }]}>
                <Text style={{ color: active ? '#fff' : t.text, fontWeight: active ? '600' : '400' }}>{a.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <H2 style={{ marginTop: 20, marginBottom: 10 }}>时间</H2>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={() => setShowPicker('date')} style={[styles.chip, { backgroundColor: t.card, flex: 1, justifyContent: 'center' }]}>
            <Text style={{ color: t.text }}>{`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`}</Text>
          </Pressable>
          <Pressable onPress={() => setShowPicker('time')} style={[styles.chip, { backgroundColor: t.card, flex: 1, justifyContent: 'center' }]}>
            <Text style={{ color: t.text }}>{`${pad(date.getHours())}:${pad(date.getMinutes())}`}</Text>
          </Pressable>
        </View>
        {showPicker ? (
          <DateTimePicker
            value={date}
            mode={showPicker}
            display={showPicker === 'date' ? 'inline' : 'spinner'}
            onChange={(_, d) => {
              setShowPicker(null);
              if (d) setDate(d);
            }}
            locale="zh-CN"
          />
        ) : null}

        <H2 style={{ marginTop: 20, marginBottom: 10 }}>商户 / 说明</H2>
        <TextInput
          value={merchant}
          onChangeText={setMerchant}
          placeholder="例如：瑞幸咖啡"
          placeholderTextColor={t.faint}
          style={[styles.input, { backgroundColor: t.card, color: t.text, borderColor: t.border }]}
        />
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="备注（可选）"
          placeholderTextColor={t.faint}
          style={[styles.input, { backgroundColor: t.card, color: t.text, borderColor: t.border, marginTop: 10 }]}
        />

        <Button title={editingId ? '保存修改' : '保存'} onPress={save} style={{ marginTop: 24 }} />
        {editingId ? <Button title="删除这条记录" variant="danger" onPress={remove} style={{ marginTop: 10 }} /> : null}
      </ScrollView>
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8 },
  amountBox: { flexDirection: 'row', alignItems: 'center', marginTop: 16, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem: { width: '25%', alignItems: 'center', paddingVertical: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
});
