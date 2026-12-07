import type { ConfigContext, ExpoConfig } from 'expo/config';

const APP_GROUP = 'group.com.wb29179.jianzhang';

/**
 * 免签侧载版：用 GitHub Actions 构建未签名 IPA，再用 AltStore / Sideloadly 自签。
 * 免费 Apple ID 签名不支持 iCloud 容器与 App Group，所以这一版去掉分享扩展和 iCloud 功能。
 */
const LITE = process.env.EXPO_PUBLIC_SIDELOAD === '1';

const basePlugins: ExpoConfig['plugins'] = [
  'expo-router',
  [
    'expo-splash-screen',
    {
      backgroundColor: '#4F6BED',
      image: './assets/images/splash-icon.png',
      imageWidth: 120,
    },
  ],
  [
    'expo-image-picker',
    {
      photosPermission: '识别你选择的付款截图，自动读出金额和商户。图片只在本机处理。',
    },
  ],
  'react-native-text-reader',
  '@react-native-community/datetimepicker',
];

const fullOnlyPlugins: ExpoConfig['plugins'] = [
  [
    'expo-document-picker',
    {
      iCloudContainerEnvironment: 'Production',
    },
  ],
  '@oleg_svetlichnyi/expo-icloud-storage',
  [
    'expo-share-extension',
    {
      activationRules: [
        { type: 'image', max: 9 },
        { type: 'file', max: 5 },
      ],
      height: 220,
      backgroundColor: { red: 255, green: 255, blue: 255, alpha: 1 },
    },
  ],
];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  // 侧载版用英文工程名，避免 xcodebuild 处理中文 scheme 出问题；桌面名称仍是“简账”
  name: LITE ? 'Jianzhang' : '简账',
  slug: 'jianzhang',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'jianzhang',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.wb29179.jianzhang',
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      CFBundleDisplayName: '简账',
      NSPhotoLibraryUsageDescription: '识别你选择的付款截图，自动读出金额和商户。图片只在本机处理。',
      CFBundleURLTypes: [{ CFBundleURLSchemes: ['jianzhang'] }],
      // 让账单文件可以用“用简账打开”
      CFBundleDocumentTypes: [
        {
          CFBundleTypeName: '账单文件',
          LSHandlerRank: 'Alternate',
          LSItemContentTypes: ['public.comma-separated-values-text', 'public.zip-archive', 'org.openxmlformats.spreadsheetml.sheet', 'com.microsoft.excel.xls', 'public.plain-text'],
        },
      ],
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
      ],
    },
  },
  android: {
    package: 'com.wb29179.jianzhang',
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [...basePlugins, ...(LITE ? [] : fullOnlyPlugins)],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appGroup: APP_GROUP,
    sideload: LITE,
  },
});
