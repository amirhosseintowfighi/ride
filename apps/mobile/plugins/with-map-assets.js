const { withDangerousMod } = require('expo/config-plugins');
const { cpSync, rmSync } = require('node:fs');
const { join } = require('node:path');

/** Copies assets/map (glyphs and symbols) into the APK so MapLibre can read asset://map/... offline. */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (c) => {
      const to = join(c.modRequest.platformProjectRoot, 'app/src/main/assets/map');
      rmSync(to, { recursive: true, force: true });
      cpSync(join(c.modRequest.projectRoot, 'assets/map'), to, {
        recursive: true,
        filter: (f) => !f.endsWith('README.md'),
      });
      return c;
    },
  ]);
