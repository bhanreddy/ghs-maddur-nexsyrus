const { withInfoPlist } = require('@expo/config-plugins');
module.exports = function withMaxxFluency(config) {
  return withInfoPlist(config, config => {
    config.modResults.NSMicrophoneUsageDescription = 'With parental consent, use the microphone for offline reading and speaking practice. Child audio is not saved or uploaded.';
    return config;
  });
};
