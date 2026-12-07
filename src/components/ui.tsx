import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ColorValue, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { categoryByKey } from '../lib/categories';
import { addMonths, formatMoney, labelOfMonth } from '../lib/money';
import { useTheme } from '../lib/theme';

/* ---------- 图标 ---------- */

const FALLBACK: Record<string, string> = {
  'list.bullet': '☰', 'chart.pie.fill': '◍', target: '◎', gearshape: '⚙', plus: '+', xmark: '✕', trash: '🗑',
  'square.and.arrow.down': '⬇', 'square.and.arrow.up': '⬆', 'photo.on.rectangle': '▣', sparkles: '✦', tray: '▢',
  'chevron.left': '‹', 'chevron.right': '›', 'checkmark.circle.fill': '☑', circle: '☐', 'checkmark': '✓',
  'fork.knife': '餐', 'car.fill': '车', 'bag.fill': '购', 'house.fill': '家', iphone: '讯', 'party.popper.fill': '娱',
  'cross.case.fill': '医', 'graduationcap.fill': '学', 'gift.fill': '礼', airplane: '旅', 'arrow.triangle.2.circlepath': '订',
  'questionmark.circle': '?', 'banknote.fill': '¥', 'envelope.fill': '红包', 'arrow.left.arrow.right': '转',
  'chart.line.uptrend.xyaxis': '理财', 'arrow.counterclockwise': '退', 'a.circle.fill': '支', 'w.circle.fill': '微',
  'creditcard.fill': '卡',
};

export function Icon({ name, size = 20, color, fallback, style }: { name: string; size?: number; color: ColorValue; fallback?: string; style?: StyleProp<ViewStyle> }) {
  const [SymbolView] = useState(() => (Platform.OS === 'ios' ? (require('expo-symbols') as typeof import('expo-symbols')).SymbolView : null));
  if (SymbolView) {
    return <SymbolView name={name as Parameters<typeof SymbolView>[0]['name']} size={size} tintColor={color} style={[{ width: size, height: size }, style]} />;
  }
  return (
    <Text style={[{ color, fontSize: size * 0.72, lineHeight: size * 1.1, fontWeight: '600', width: size, textAlign: 'center' }, style]} numberOfLines={1}>
      {fallback ?? FALLBACK[name] ?? '●'}
    </Text>
  );
}

export function CategoryBadge({ categoryId, size = 36 }: { categoryId: string; size?: number }) {
  const c = categoryByKey(categoryId);
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: `${c.color}22` }]}>
      <Icon name={c.icon} size={size * 0.55} color={c.color} fallback={c.name[0]} />
    </View>
  );
}

/* ---------- 容器 ---------- */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderRadius: 16, padding: 16 }, style]}>{children}</View>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ fontSize: 28, fontWeight: '700', color: t.text, letterSpacing: -0.5 }, style]}>{children}</Text>;
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ fontSize: 16, fontWeight: '600', color: t.text }, style]}>{children}</Text>;
}

export function Sub({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ fontSize: 13, color: t.sub }, style]}>{children}</Text>;
}

export function Amount({ cents, type, size = 17, style }: { cents: number; type?: 'expense' | 'income' | 'refund' | 'plain'; size?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const color = type === 'income' ? t.income : type === 'refund' ? t.refund : type === 'expense' ? t.text : t.text;
  const prefix = cents <= 0 ? '' : type === 'income' ? '+' : type === 'refund' ? '−' : type === 'expense' ? '-' : '';
  return (
    <Text style={[{ fontSize: size, fontWeight: '600', color, fontVariant: ['tabular-nums'] }, style]} numberOfLines={1}>
      {prefix}
      {formatMoney(cents)}
    </Text>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

/* ---------- 月份切换 ---------- */

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const t = useTheme();
  const arrow = (dir: 'left' | 'right') => (
    <Pressable
      onPress={() => onChange(addMonths(month, dir === 'left' ? -1 : 1))}
      style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: t.card }}
      hitSlop={6}
    >
      <Icon name={dir === 'left' ? 'chevron.left' : 'chevron.right'} size={16} color={t.text} fallback={dir === 'left' ? '‹' : '›'} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      {arrow('left')}
      <Text style={{ fontSize: 17, fontWeight: '600', color: t.text, minWidth: 96, textAlign: 'center' }}>{labelOfMonth(month)}</Text>
      {arrow('right')}
    </View>
  );
}

/* ---------- 分段控件 ---------- */

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.cardAlt, borderRadius: 12, padding: 3 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: 9,
              alignItems: 'center',
              backgroundColor: active ? t.card : 'transparent',
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: active ? '600' : '400', color: active ? t.text : t.sub }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- 进度条 ---------- */

export function Progress({ ratio, color, height = 8 }: { ratio: number; color: string; height?: number }) {
  const t = useTheme();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: t.cardAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, ratio * 100))}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/* ---------- 按钮 ---------- */

export function Button({ title, onPress, variant = 'primary', disabled, style }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'danger' ? t.dangerSoft : t.cardAlt;
  const fg = variant === 'primary' ? '#FFFFFF' : variant === 'danger' ? t.danger : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { backgroundColor: bg, borderRadius: 12, paddingVertical: 14, alignItems: 'center', opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      <Text style={{ color: fg, fontSize: 16, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

/* ---------- 列表行 ---------- */

export function ListItem({ left, title, subtitle, right, onPress }: { left?: ReactNode; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12, opacity: pressed ? 0.7 : 1 })}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, color: t.text }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, color: t.sub, marginTop: 2 }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function Chevron() {
  const t = useTheme();
  return <Icon name="chevron.right" size={14} color={t.faint} fallback="›" />;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
        <Icon name="tray" size={28} color={t.faint} fallback="□" />
      </View>
      <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>{title}</Text>
      {hint ? <Text style={{ fontSize: 13, color: t.sub, marginTop: 6, textAlign: 'center', lineHeight: 20 }}>{hint}</Text> : null}
    </View>
  );
}

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ flex: 1, backgroundColor: t.bg }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
});
