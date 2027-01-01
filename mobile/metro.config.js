const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The web build is one self-contained index.html; Metro has to treat it as an asset
// so it can be bundled into the app and read at startup.
config.resolver.assetExts.push('html');

module.exports = config;
