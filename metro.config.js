const path = require('path');
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const defaultConfig = getDefaultConfig(__dirname);

// node_modules is a symlink → node_modules.nosync (iCloud Drive avoidance).
// Metro 0.80 lists the symlink in its search path but does not traverse into
// it reliably.  Fix: tell Metro the real on-disk path via both watchFolders
// (file watcher) and nodeModulesPaths (resolver), and enable symlink support.
const realNodeModules = path.resolve(__dirname, 'node_modules.nosync');

const config = {
  watchFolders: [realNodeModules],
  resolver: {
    nodeModulesPaths: [realNodeModules],
    unstable_enableSymlinks: true,
    sourceExts: [...defaultConfig.resolver.sourceExts, 'svg'],
  },
};

module.exports = mergeConfig(defaultConfig, config);
