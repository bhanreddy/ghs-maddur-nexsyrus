// Read-only environment probe. It does not install packages, generate projects, or record audio.
const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function probe(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  return { available: !result.error && result.status === 0, detail: (result.stdout || result.stderr || result.error?.message || '').trim().slice(0, 500) };
}
const checks = {
  iosSdk: probe('xcrun', ['--sdk', 'iphoneos', '--show-sdk-path']),
  java: probe('java', ['-version']),
  iosProject: existsSync(path.join(root, 'ios')),
  devClient: existsSync(path.join(root, 'node_modules/expo-dev-client/package.json')),
  sherpaExpoModule: existsSync(path.join(root, 'modules/maxx-fluency/expo-module.config.json')),
  androidRuntimePrepared: existsSync(path.join(root,'modules/maxx-fluency/android/vendor/classes.jar')),
  modelAssetsPrepared: existsSync(path.join(root,'modules/maxx-fluency/android/vendor/assets/fluency-en-20m/tokens.txt')),
  iosRuntimePrepared: existsSync(path.join(root,'modules/maxx-fluency/ios/vendor/SherpaOnnxC.xcframework')),
};
const blockers = [];
if (!checks.iosSdk.available) blockers.push('IOS_SDK_MISSING');
if (!checks.java.available) blockers.push('JAVA_TOOLCHAIN_MISSING');
if (!checks.iosProject) blockers.push('IOS_PROJECT_NOT_GENERATED');
// expo run:android supports local native development without an EAS dev-client launcher.
if (!checks.sherpaExpoModule) blockers.push('NATIVE_SHERPA_MODULE_NOT_INSTALLED');
if(!checks.androidRuntimePrepared||!checks.modelAssetsPrepared)blockers.push('ANDROID_BUILD_ASSETS_NOT_PREPARED');
if(!checks.iosRuntimePrepared)blockers.push('IOS_SHERPA_RUNTIME_NOT_PREPARED');
blockers.push('REAL_DEVICE_OFFLINE_INFERENCE_NOT_RUN');
process.stdout.write(JSON.stringify({ status: 'blocked', checks, blockers, tested: 'environment-only', audioCaptured: false }, null, 2) + '\n');
process.exitCode = 2;
