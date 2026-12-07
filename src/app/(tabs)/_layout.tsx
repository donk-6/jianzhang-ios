import { Tabs } from 'expo-router';

import { Icon } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export default function TabLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.faint,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '明细',
          tabBarIcon: ({ color }) => <Icon name="list.bullet" size={22} color={color} fallback="☰" />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: '统计',
          tabBarIcon: ({ color }) => <Icon name="chart.pie.fill" size={22} color={color} fallback="◍" />,
        }}
      />
      <Tabs.Screen
        name="budget"
        options={{
          title: '预算',
          tabBarIcon: ({ color }) => <Icon name="target" size={22} color={color} fallback="◎" />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: '设置',
          tabBarIcon: ({ color }) => <Icon name="gearshape" size={22} color={color} fallback="⚙" />,
        }}
      />
    </Tabs>
  );
}
