const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
// Expo inlines public variables during transformation. A cached module from a
// different school build can otherwise keep the previous school ID or API URL.
const publicEnv = Object.keys(process.env)
    .filter(key => key.startsWith('EXPO_PUBLIC_'))
    .sort()
    .map(key => [key, process.env[key]]);
const environmentKey = require('node:crypto').createHash('sha256')
    .update(JSON.stringify(publicEnv)).digest('hex');
config.cacheVersion = `${config.cacheVersion || ''}:${environmentKey}`;

// Block macOS resource fork files (._*) from being bundled
if (config.resolver.blockList) {
  if (Array.isArray(config.resolver.blockList)) {
    config.resolver.blockList.push(/\._[^/]+$/);
  } else {
    config.resolver.blockList = [config.resolver.blockList, /\._[^/]+$/];
  }
} else {
  config.resolver.blockList = [/\._[^/]+$/];
}

// Exclude CMake downloads and build intermediates from Metro's module map.
config.resolver.blockList.push(/[/\\]sic-local-speech[/\\]android[/\\]\.cxx[/\\]/);

// Enable inline requires for smaller and faster JS bundle
config.transformer = {
    ...config.transformer,
    getTransformOptions: async () => ({
        transform: {
            experimentalImportSupport: false,
            inlineRequires: true,
        },
    }),
};

// Ensure 'react-native' field is prioritized over 'browser'
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

// Stub native-only modules that don't work on web
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'web' && moduleName === 'better-sqlite3') {
        return {
            filePath: path.resolve(__dirname, 'src/stubs/better-sqlite3.js'),
            type: 'sourceFile',
        };
    }
    if (originalResolveRequest) {
        return originalResolveRequest(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
