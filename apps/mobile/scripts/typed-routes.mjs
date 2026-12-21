// Generates expo-router's typed-route declarations (.expo/types/router.d.ts) without starting
// Metro, so `tsc` in CI checks every href against the real route files (D-030).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const typesDir = path.join(root, '.expo/types');
fs.mkdirSync(typesDir, { recursive: true });
process.env.EXPO_ROUTER_APP_ROOT = path.join(root, 'src/app');

const fromApp = createRequire(path.join(root, 'package.json'));
const fromRouter = createRequire(fromApp.resolve('expo-router/package.json'));
fromRouter('@expo/router-server/build/typed-routes').regenerateDeclarations(typesDir, {});
// tsconfig includes this; `expo start` writes the same file (gitignored)
fs.writeFileSync(path.join(root, 'expo-env.d.ts'), '/// <reference types="expo/types" />\n');
console.log('typed routes → .expo/types/router.d.ts');
