const {
  AndroidConfig,
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
  withDangerousMod,
} = require('expo/config-plugins');
const { copyFileSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

/**
 * The first second of the app: the mark on the dark ground, in both themes, then the ground of the
 * theme until the first screen is drawn. The template alone shows Expo's logo on white.
 * Colours: packages/ui, bg of dark and light, accent and accentText.
 */
const DARK = '#0B0E11';
const LIGHT = '#F5F2EC';
const AMBER = '#FFB020';
const BROWN = '#8A5000';

const colours = (values) => (config) => {
  for (const [name, value] of Object.entries(values))
    config.modResults = AndroidConfig.Colors.assignColorValue(config.modResults, { name, value });
  return config;
};

const SPLASH = `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
  <item>
    <bitmap android:gravity="center" android:src="@drawable/splashscreen_logo"/>
  </item>
</layer-list>
`;
/** Android 12 and later show only a circle of two thirds of the picture; without one, the launcher icon cut square. */
const LOGO_V31 = `<inset xmlns:android="http://schemas.android.com/apk/res/android"
  android:drawable="@drawable/splashscreen_logo" android:inset="20%"/>
`;
const V31 = `<resources>
  <style name="Theme.App.SplashScreen" parent="AppTheme">
    <item name="android:windowBackground">@drawable/splash</item>
    <item name="android:windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/splash_logo</item>
  </style>
</resources>
`;

module.exports = (config) => {
  config = withAndroidColors(
    config,
    colours({ splashscreen_background: DARK, colorPrimary: BROWN, ground: LIGHT }),
  );
  config = withAndroidColorsNight(config, colours({ colorPrimary: AMBER, ground: DARK }));
  config = withAndroidStyles(config, (c) => {
    for (const style of c.modResults.resources.style) {
      const set = (value) => {
        style.item = (style.item ?? []).filter((i) => i.$.name !== 'android:windowBackground');
        style.item.push({ $: { name: 'android:windowBackground' }, _: value });
      };
      if (style.$.name === 'AppTheme') {
        set('@color/ground');
        // no veil of the system behind Android's buttons: the app paints that strip itself
        style.item.push({
          $: { name: 'android:enforceNavigationBarContrast', 'tools:targetApi': '29' },
          _: 'false',
        });
      }
      if (style.$.name === 'Theme.App.SplashScreen') set('@drawable/splash');
    }
    return c;
  });
  return withDangerousMod(config, [
    'android',
    (c) => {
      const res = join(c.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'])
        rmSync(join(res, `drawable-${d}/splashscreen_logo.png`), { force: true });
      mkdirSync(join(res, 'values-v31'), { recursive: true });
      mkdirSync(join(res, 'drawable-xxxhdpi'), { recursive: true });
      copyFileSync(
        join(c.modRequest.projectRoot, 'assets/splash-icon.png'),
        join(res, 'drawable-xxxhdpi/splashscreen_logo.png'),
      );
      writeFileSync(join(res, 'drawable/splash.xml'), SPLASH);
      mkdirSync(join(res, 'drawable-v31'), { recursive: true });
      writeFileSync(join(res, 'drawable-v31/splash_logo.xml'), LOGO_V31);
      writeFileSync(join(res, 'values-v31/styles.xml'), V31);
      return c;
    },
  ]);
};
