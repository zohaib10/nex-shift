const { existsSync } = require("fs");

/**
 * app.json, plus what can't be static: Android push (Firebase Cloud
 * Messaging) needs google-services.json. It's used once it exists, either as
 * mobile/google-services.json or as an EAS file environment variable
 * GOOGLE_SERVICES_JSON (`eas env:create --type file`). Until then Android
 * builds work without push, and iOS is unaffected.
 *
 * @param {import("expo/config").ConfigContext} context
 * @returns {import("expo/config").ExpoConfig}
 */
module.exports = ({ config }) => {
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ?? (existsSync("./google-services.json") ? "./google-services.json" : undefined);
  return {
    ...config,
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
