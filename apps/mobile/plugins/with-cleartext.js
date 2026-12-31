const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/** Plain HTTP in a preview build only (app.config.ts): the API runs on the tester's own computer. */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:usesCleartextTraffic'] = 'true';
    return c;
  });
