const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Only ignore this project's native folders (Gradle outputs) — not node_modules/.../android.
const projectAndroid = path.resolve(__dirname, 'android');
const projectIos = path.resolve(__dirname, 'ios');
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

config.resolver.blockList = [
  new RegExp(`^${escapeRegExp(projectAndroid)}(/|$)`),
  new RegExp(`^${escapeRegExp(projectIos)}(/|$)`),
];
config.watcher = {
  ...config.watcher,
  healthCheck: { enabled: false },
  ignored: [
    `${projectAndroid}/**`,
    `${projectIos}/**`,
    '**/.git/**',
  ],
};

module.exports = config;
