module.exports = {
  preset: '@react-native/jest-preset',
  // The preset's own transformIgnorePatterns only covers react-native itself — it
  // doesn't know about React Navigation or its native peers, which ship ES module
  // output under node_modules. Without this, Jest skips transforming them and hits a
  // bare "Unexpected token 'export'" the moment anything imports @react-navigation.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-gesture-handler|lucide-react-native|react-native-svg)/)',
  ],
  // lucide-react-native's package "exports" map resolves to its .mjs ESM build, which
  // the preset's transform never covers (only .js/.ts/.tsx) regardless of
  // transformIgnorePatterns — so force resolution to its plain-CJS .js build instead.
  moduleNameMapper: {
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
};
