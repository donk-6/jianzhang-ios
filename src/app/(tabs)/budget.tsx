import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Amount, Button, Card, CategoryBadge, H2, ListItem, MonthSwitcher, Progress, Sub } from '@/components/ui';
import { EXPENSE_CATEGORIES } from '@/lib/categories';
import { useDataVersion, useLoader } from '@/lib/hooks';
import { fromCents, monthKey, toCents } from '@/lib/money';
import { categoryAverage, getMonthSummary, listBudgets, setBudget } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

export default function BudgetScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const version = useDataVersion();
  const [month, setMonth] = useState(monthKey(Date.now()));
  const [editing, setEditing] = useState<{ categoryId: string; value: string } | null>(null);

  const { data } = useLoader(
    async () => {
      const [summary, budgets, avg] = await Promise.all([getMonthSummary(month), listBudgets(month), categoryAverage(3)]);
      return { summary, budgets, avg: [...avg.entries()] };
    },
    [version, month],
  );

  const budgets = new Map((data?.budgets ?? []).map((b) => [b.categoryId, b.amount]));
  const spent = new Map((data?.summary?.byCategory ?? []).map((c) => [c.categoryId, c.amount]));
  const avg = new Map(data?.avg ?? []);
  const totalBudget = budgets.get('') ?? 0;
  const totalSpent = data?.summary?.expense ?? 0;

  const save = async (categoryId: string, text: string) => {
    const cents = toCents(text);
    await setBudget(month, categoryId, cents > 0 ? cents : null);
    setEditing(null);
  };

  const autoFill = async () => {
    const total = [...avg.values()].reduce((a, b) => a + Math.max(0, b), 0);
    await setBudget(month, '', total > 0 ? Math.ceil(total / 10000) * 10000 : null);
    for (const c of EXPENSE_CATEGORIES) {
      const v = avg.get(c.key) ?? 0;
      await setBudget(month, c.key, v > 0 ? Math.ceil(v / 10000) * 10000 : null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <MonthSwitcher month={month} onChange={setMonth} />
        <Card style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <H2>本月总预算</H2>
            <Pressable onPress={() => setEditing({ categoryId: '', value: totalBudget ? String(fromCents(totalBudget)) : '' })} hitSlop={8}>
              <Text style={{ color: t.primary, fontWeight: '600' }}>{totalBudget ? '修改' : '设置'}</Text>
            </Pressable>
          </View>
          {totalBudget > 0 ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}>
                <Amount cents={totalSpent} type="plain" size={30} />
                <Sub>
                  / {fromCents(totalBudget)} 元
                </Sub>
              </View>
              <Progress ratio={totalSpent / totalBudget} color={totalSpent > totalBudget ? t.danger : t.primary} height={12} />
              <Sub style={{ marginTop: 8 }}>
                {totalSpent > totalBudget ? `已超支 ${fromCents(totalSpent - totalBudget)} 元` : `还可花 ${fromCents(totalBudget - totalSpent)} 元`}
              </Sub>
            </>
          ) : (
            <Sub style={{ marginTop: 8 }}>还没有设置预算。点右上角“设置”，或用下面的按钮按近 3 个月平均自动生成。</Sub>
          )}
        </Card>

        <Button title="按近 3 个月平均生成预算" variant="secondary" onPress={autoFill} style={{ marginTop: 12 }} />

        <Card style={{ marginTop: 12 }}>
          <H2>分类预算</H2>
          {EXPENSE_CATEGORIES.every((c) => !budgets.get(c.key)) ? (
            <Sub style={{ marginTop: 10 }}>点击任意分类可单独设置预算。</Sub>
          ) : null}
          {EXPENSE_CATEGORIES.map((c) => {
            const b = budgets.get(c.key) ?? 0;
            const s = spent.get(c.key) ?? 0;
            if (!b && !s) return null;
            return (
              <Pressable key={c.key} onPress={() => setEditing({ categoryId: c.key, value: b ? String(fromCents(b)) : '' })}>
                <ListItem
                  left={<CategoryBadge categoryId={c.key} size={32} />}
                  title={c.name}
                  subtitle={b ? `预算 ${fromCents(b)} 元${avg.get(c.key) ? ` · 近3月均 ${Math.round(fromCents(avg.get(c.key)!))} 元` : ''}` : '未设预算'}
                  right={
                    <View style={{ width: 110 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 13, color: b && s > b ? t.danger : t.text, fontWeight: '600' }}>{fromCents(s)}</Text>
                          {b ? <Text style={{ fontSize: 12, color: t.sub }}>/{fromCents(b)}</Text> : null}
                        </View>
                        {b ? <Progress ratio={s / b} color={s > b ? t.danger : t.primary} height={6} /> : null}
                      </View>
                  }
                />
              </Pressable>
            );
          })}
        </Card>
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={styles.overlay} onPress={() => setEditing(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: t.card }]} onPress={() => undefined}>
            <H2>{editing?.categoryId === '' ? '总预算' : EXPENSE_CATEGORIES.find((c) => c.key === editing?.categoryId)?.name} · {month}</H2>
            <TextInput
              autoFocus
              value={editing?.value ?? ''}
              onChangeText={(v) => editing && setEditing({ ...editing, value: v })}
              placeholder="金额（元），留空表示不设预算"
              placeholderTextColor={t.faint}
              keyboardType="decimal-pad"
              style={[styles.input, { borderColor: t.border, color: t.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Button title="清除预算" variant="secondary" onPress={() => editing && save(editing.categoryId, '')} style={{ flex: 1 }} />
              <Button title="保存" onPress={() => editing && save(editing.categoryId, editing.value)} style={{ flex: 1 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 48 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginTop: 14 },
});
