import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DailyBars, Donut, TrendBars } from '@/components/charts';
import { Amount, Card, H2, Icon, ListItem, MonthSwitcher, Progress, Sub } from '@/components/ui';
import { categoryByKey } from '@/lib/categories';
import { useDataVersion, useLoader } from '@/lib/hooks';
import { formatCompact, monthKey } from '@/lib/money';
import { getDailySeries, getMonthSummary, getMonthlySeries } from '@/lib/repo';
import { useTheme } from '@/lib/theme';

export default function StatsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const version = useDataVersion();
  const [month, setMonth] = useState(monthKey(Date.now()));

  const { data } = useLoader(
    async () => {
      const [summary, daily, trend] = await Promise.all([getMonthSummary(month), getDailySeries(month), getMonthlySeries(12)]);
      return { summary, daily, trend };
    },
    [version, month],
  );

  const today = useMemo(() => (month === monthKey(Date.now()) ? new Date().getDate() : -1), [month]);
  const s = data?.summary;
  const top = s?.byCategory.slice(0, 8) ?? [];
  const otherAmount = (s?.byCategory ?? []).slice(8).reduce((a, c) => a + c.amount, 0);
  const donutData = otherAmount > 0 ? [...top, { categoryId: 'other', amount: otherAmount, count: 0 }] : top;
  const total = donutData.reduce((a, c) => a + c.amount, 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <MonthSwitcher month={month} onChange={setMonth} />
        <Card style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Stat label="支出" cents={s?.expense ?? 0} color={t.text} />
          <Stat label="收入" cents={s?.income ?? 0} color={t.income} />
          <Stat label="结余" cents={(s?.income ?? 0) - (s?.expense ?? 0)} color={t.primary} />
        </Card>

        <Card style={{ marginTop: 12 }}>
          <H2>支出构成</H2>
          {total > 0 ? (
            <>
              <View style={{ alignItems: 'center', marginTop: 12 }}>
                <Donut data={donutData} />
              </View>
              <View style={{ marginTop: 8 }}>
                {s?.byCategory.map((c) => {
                  const cat = categoryByKey(c.categoryId);
                  return (
                    <Pressable key={c.categoryId} onPress={() => router.push({ pathname: '/', params: { month, category: c.categoryId } })}>
                      <ListItem
                        left={<Icon name={cat.icon} size={18} color={cat.color} fallback={cat.name[0]} style={{ width: 28 }} />}
                        title={cat.name}
                        subtitle={`${c.count} 笔`}
                        right={
                          <View style={{ alignItems: 'flex-end', width: 120 }}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>{formatCompact(c.amount)}</Text>
                            <Text style={{ fontSize: 11, color: t.sub }}>{((c.amount / total) * 100).toFixed(1)}%</Text>
                          </View>
                        }
                      />
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <Sub style={{ marginTop: 12 }}>这个月还没有支出记录。</Sub>
          )}
        </Card>

        <Card style={{ marginTop: 12 }}>
          <H2>每日支出</H2>
          <Sub style={{ marginTop: 4 }}>最高一天 {formatCompact(Math.max(0, ...(data?.daily ?? []).map((d) => d.expense)))}</Sub>
          <View style={{ marginTop: 12 }}>
            {data ? <DailyBars series={data.daily} today={today} /> : null}
          </View>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <H2>近 12 个月</H2>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 6 }}>
            <Legend color={t.primary} label="支出" />
            <Legend color={t.income} label="收入" />
          </View>
          <View style={{ marginTop: 12 }}>{data ? <TrendBars series={data.trend} /> : null}</View>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <H2>各账户支出</H2>
          {s?.byAccount.length ? (
            <View style={{ marginTop: 8, gap: 12 }}>
              {s.byAccount.map((a) => {
                const max = s.byAccount[0]?.amount ?? 1;
                return (
                  <View key={a.accountId}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: t.text, fontSize: 14 }}>{a.accountName}</Text>
                      <Amount cents={a.amount} type="plain" size={14} />
                    </View>
                    <View style={{ marginTop: 6 }}>
                      <Progress ratio={a.amount / max} color={t.primary} />
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <Sub style={{ marginTop: 8 }}>暂无数据</Sub>
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

function Stat({ label, cents, color }: { label: string; cents: number; color: string }) {
  return (
    <View>
      <Sub>{label}</Sub>
      <Text style={{ fontSize: 18, fontWeight: '700', color, marginTop: 4 }}>{formatCompact(cents)}</Text>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ fontSize: 12 }}>{label}</Text>
    </View>
  );
}
