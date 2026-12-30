// Enable only on a provisioned App Store build. Internal builds remain unsupported.
const { withEntitlementsPlist } = require('expo/config-plugins');
module.exports = function withSmartQrAppAttest(config) {
  if (process.env.SMARTQR_APP_ATTEST !== 'production') return config;
  return withEntitlementsPlist(config, (mod) => {
    mod.modResults['com.apple.developer.devicecheck.appattest-environment'] = 'production';
    return mod;
  });
};
