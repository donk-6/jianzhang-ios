import * as Linking from 'expo-linking';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { getDb } from '@/lib/db';
import { useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = useTheme();

  useEffect(() => {
    getDb().catch((e) => console.error('数据库初始化失败', e));
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  // 从“文件”App 或邮件附件用“用简账打开”时，会收到 file:// 地址
  useEffect(() => {
    const handle = (url: string | null) => {
      if (url && url.startsWith('file://')) {
        router.replace({ pathname: '/import', params: { file: encodeURIComponent(url), name: decodeURIComponent(url.split('/').pop() ?? '账单文件') } });
      }
    };
    Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);

  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="transaction" options={{ presentation: 'modal' }} />
        <Stack.Screen name="import" options={{ presentation: 'modal' }} />
        <Stack.Screen name="ocr" options={{ presentation: 'modal' }} />
        <Stack.Screen name="share-inbox" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
