const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite loads a .wasm file in the browser preview.
config.resolver.assetExts.push('wasm');

module.exports = config;
