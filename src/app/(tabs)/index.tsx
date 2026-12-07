import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Amount, CategoryBadge, Chevron, Empty, Icon, ListItem, MonthSwitcher, Segmented, Sub } from '@/components/ui';
import { categoryByKey } from '@/lib/categories';
import { useDataVersion, useLoader } from '@/lib/hooks';
import { dayKey, formatDayHeader, monthKey, monthRange } from '@/lib/money';
import { getMonthSummary, listAccounts, listTransactions, type TxRow } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

type Filter = 'all' | 'expense' | 'income' | 'refund';

interface DayGroup {
  key: string;
  time: number;
  items: TxRow[];
  expense: number;
  income: number;
}

export default function LedgerScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const version = useDataVersion();
  const params = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(params.month ?? monthKey(Date.now()));
  const [filter, setFilter] = useState<Filter>('all');
  const [accountId, setAccountId] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (params.month) setMonth(params.month);
  }, [params.month]);

  const { data, loading } = useLoader(
    async () => {
      const { start, end } = monthRange(month);
      const [items, summary, accounts] = await Promise.all([
        listTransactions({ start, end, accountId, type: filter === 'all' ? undefined : filter }),
        getMonthSummary(month),
        listAccounts(),
      ]);
      return { items, summary, accounts };
    },
    [version, month, filter, accountId],
  );

  const groups = useMemo(() => {
    const map = new Map<string, DayGroup>();
    for (const it of data?.items ?? []) {
      const k = dayKey(it.happenedAt);
      const g = map.get(k) ?? { key: k, time: it.happenedAt, items: [], expense: 0, income: 0 };
      if (it.type === 'expense') g.expense += it.amount;
      else if (it.type === 'income') g.income += it.amount;
      else if (it.type === 'refund') g.expense -= it.amount;
      g.items.push(it);
      map.set(k, g);
    }
    return [...map.values()];
  }, [data]);

  const summary = data?.summary;
  const accounts = data?.accounts ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 16 }}>
        <MonthSwitcher month={month} onChange={setMonth} />
        <View style={styles.hero}>
          <Sub>本月支出</Sub>
          <Amount cents={summary?.expense ?? 0} type="expense" size={36} style={{ marginTop: 4 }} />
          <View style={{ flexDirection: 'row', gap: 24, marginTop: 10 }}>
            <View>
              <Sub>收入</Sub>
              <Amount cents={summary?.income ?? 0} type="income" size={15} style={{ marginTop: 2 }} />
            </View>
            <View>
              <Sub>退款</Sub>
              <Amount cents={summary?.refund ?? 0} type="plain" size={15} style={{ marginTop: 2, color: t.refund }} />
            </View>
          </View>
        </View>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: '全部' },
            { value: 'expense', label: '支出' },
            { value: 'income', label: '收入' },
            { value: 'refund', label: '退款' },
          ]}
        />
        {accounts.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label="全部账户" active={accountId === undefined} onPress={() => setAccountId(undefined)} />
            {accounts.map((a) => (
              <Chip key={a.id} label={a.name} active={accountId === a.id} onPress={() => setAccountId(accountId === a.id ? undefined : a.id)} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <FlatList
        data={groups}
        keyExtractor={(g) => g.key}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        ListEmptyComponent={loading ? undefined : <Empty title="这个月还没有记录" hint="点击右下角 + 手动记一笔，或在“设置”里导入支付宝、微信账单。" />}
        renderItem={({ item: g }) => (
          <View style={[styles.dayCard, { backgroundColor: t.card }]}>
            <View style={styles.dayHeader}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: t.sub }}>{formatDayHeader(g.time)}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {g.expense !== 0 ? <Text style={{ fontSize: 12, color: t.sub }}>支 {Math.abs(g.expense / 100).toFixed(2)}</Text> : null}
                {g.income !== 0 ? <Text style={{ fontSize: 12, color: t.income }}>收 {(g.income / 100).toFixed(2)}</Text> : null}
              </View>
            </View>
            {g.items.map((it, i) => (
              <View key={it.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border, marginLeft: 48 }} /> : null}
                <ListItem
                  onPress={() => router.push({ pathname: '/transaction', params: { id: String(it.id) } })}
                  left={<CategoryBadge categoryId={it.categoryId} />}
                  title={it.merchant || categoryByKey(it.categoryId).name}
                  subtitle={`${categoryByKey(it.categoryId).name} · ${it.accountName}${it.note ? ` · ${it.note}` : ''}`}
                  right={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Amount cents={it.amount} type={it.type} />
                      <Chevron />
                    </View>
                  }
                />
              </View>
            ))}
          </View>
        )}
      />

      <Pressable onPress={() => router.push({ pathname: '/transaction', params: { month } })} style={[styles.fab, { backgroundColor: t.primary }]} hitSlop={10}>
        <Icon name="plus" size={26} color="#fff" fallback="+" />
      </Pressable>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: active ? t.primary : t.card }}>
      <Text style={{ fontSize: 13, color: active ? '#fff' : t.sub, fontWeight: active ? '600' : '400' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 8 },
  dayCard: { borderRadius: 16, paddingHorizontal: 16, marginBottom: 12 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, paddingBottom: 4 },
  fab: { position: 'absolute', right: 20, bottom: 28, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
});
