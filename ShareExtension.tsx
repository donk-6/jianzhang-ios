import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { Text, View, close, openHostApp, type InitialProps } from 'expo-share-extension';

/**
 * iOS 分享扩展的界面。截图/文件已经由原生层放进 App Group 的 sharedData 目录，
 * 这里只做一件事：打开主 App 去识别或导入。识别放在主 App 里做，因为扩展的内存上限很低。
 */
export default function ShareExtension({ images = [], files = [], videos = [] }: InitialProps) {
  const count = images.length + files.length + videos.length;
  useEffect(() => {
    openHostApp('share-inbox');
    const timer = setTimeout(() => close(), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <Text style={styles.title}>已交给简账</Text>
        <Text style={styles.subtitle}>
          收到 {count} 项，正在打开简账确认{images.length ? '金额…' : '导入…'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: '600', color: '#17181C' },
  subtitle: { fontSize: 14, color: '#6B7280', marginTop: 8 },
});
