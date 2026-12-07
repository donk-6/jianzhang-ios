import { ScrollView, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { categoryByKey } from '../lib/categories';
import { formatCompact, labelOfMonth } from '../lib/money';
import { PALETTE, useTheme } from '../lib/theme';

/** 环形图：中间显示总额 */
export function Donut({ data, size = 180, thickness = 22, label = '总支出' }: { data: { categoryId: string; amount: number }[]; size?: number; thickness?: number; label?: string }) {
  const t = useTheme();
  const total = data.reduce((s, d) => s + d.amount, 0);
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={center} cy={center} r={r} stroke={t.cardAlt} strokeWidth={thickness} fill="none" />
        {data.map((d) => {
          const len = total > 0 ? (d.amount / total) * circumference : 0;
          const drawn = Math.max(0, len - 2);
          const el = (
            <Circle
              key={d.categoryId}
              cx={center}
              cy={center}
              r={r}
              stroke={categoryByKey(d.categoryId).color}
              strokeWidth={thickness}
              fill="none"
              strokeDasharray={`${drawn} ${circumference - drawn}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${center} ${center})`}
            />
          );
          offset += len;
          return el;
        })}
      </Svg>
      <Text style={{ fontSize: 12, color: t.sub }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '700', color: t.text, marginTop: 2 }}>{formatCompact(total)}</Text>
    </View>
  );
}

/** 每日支出柱状图 */
export function DailyBars({ series, today }: { series: { day: number; expense: number }[]; today: number }) {
  const t = useTheme();
  const max = Math.max(1, ...series.map((s) => s.expense));
  const barW = 6;
  const gap = 4;
  const width = series.length * (barW + gap);
  const height = 120;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={Math.max(width, 300)} height={height + 16}>
        {series.map((s, i) => {
          const h = Math.max(2, (Math.max(0, s.expense) / max) * height);
          const x = i * (barW + gap);
          const isToday = s.day === today;
          return (
            <G key={s.day}>
              <Rect x={x} y={height - h} width={barW} height={h} rx={3} fill={s.expense > 0 ? (isToday ? PALETTE.primary : t.primary) : t.cardAlt} opacity={isToday ? 1 : 0.7} />
              {(s.day === 1 || s.day % 10 === 0) ? (
                <SvgText x={x + barW / 2} y={height + 14} fontSize={10} fill={t.faint} textAnchor="middle">
                  {s.day}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
    </ScrollView>
  );
}

/** 近 N 个月支出 / 收入对比 */
export function TrendBars({ series }: { series: { month: string; expense: number; income: number }[] }) {
  const t = useTheme();
  const max = Math.max(1, ...series.map((s) => Math.max(s.expense, s.income)));
  const height = 110;
  const slot = 52;
  const width = series.length * slot;
  const barW = 14;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={Math.max(width, 300)} height={height + 18}>
        <Line x1={0} y1={height} x2={width} y2={height} stroke={t.border} strokeWidth={1} />
        {series.map((s, i) => {
          const eh = (Math.max(0, s.expense) / max) * height;
          const ih = (Math.max(0, s.income) / max) * height;
          const x = i * slot + slot / 2;
          const isCurrent = i === series.length - 1;
          return (
            <G key={s.month}>
              <Rect x={x - barW - 1} y={height - eh} width={barW} height={eh} rx={3} fill={t.primary} opacity={isCurrent ? 1 : 0.65} />
              <Rect x={x + 1} y={height - ih} width={barW} height={ih} rx={3} fill={t.income} opacity={isCurrent ? 1 : 0.65} />
              <SvgText x={x} y={height + 14} fontSize={10} fill={isCurrent ? t.text : t.faint} textAnchor="middle">
                {labelOfMonth(s.month)}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </ScrollView>
  );
}
