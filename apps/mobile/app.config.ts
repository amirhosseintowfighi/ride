import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json is the app. EXPO_PUBLIC_PREVIEW=1 makes the test build for phones out of it (D-070):
 * plain HTTP to a computer in the same network, and the version of its release tag.
 */
export function withPreview(
  config: ExpoConfig,
  env: Record<string, string | undefined>,
): ExpoConfig {
  if (env.EXPO_PUBLIC_PREVIEW !== '1') return config;
  const version = env.PREVIEW_VERSION ?? '0.0.0-preview.0';
  const [, numbers, major, minor, n] = /^((\d+)\.(\d+)\.\d+)-preview\.(\d+)$/.exec(version) ?? [];
  if (n === undefined) throw new Error(`PREVIEW_VERSION: 0.1.0-preview.1, not «${version}»`);
  return {
    ...config,
    // digits and dots only: expo-localization looks for that in build.gradle
    version: `${numbers}.${n}`,
    android: {
      ...config.android,
      // Android installs an update only when this grows
      versionCode: Number(major) * 1_000_000 + Number(minor) * 10_000 + Number(n),
    },
    plugins: [...(config.plugins ?? []), './plugins/with-cleartext'],
  };
}

export default ({ config }: ConfigContext) => withPreview(config as ExpoConfig, process.env);
