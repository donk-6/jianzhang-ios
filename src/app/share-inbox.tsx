import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { readShareInbox } from '@/lib/native';
import { useTheme } from '@/lib/theme';

/** 分享扩展打开 App 后的落点：根据收件箱内容跳到截图识别或账单导入。 */
export default function ShareInboxScreen() {
  const t = useTheme();
  useEffect(() => {
    const inbox = readShareInbox();
    if (inbox.images.length) router.replace({ pathname: '/ocr', params: { inbox: '1' } });
    else if (inbox.files.length) router.replace({ pathname: '/import', params: { inbox: '1' } });
    else router.replace('/');
  }, []);
  return (
    <View style={[styles.center, { backgroundColor: t.bg }]}>
      <ActivityIndicator color={t.primary} />
      <Text style={{ color: t.sub, marginTop: 10 }}>正在处理分享的内容…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
