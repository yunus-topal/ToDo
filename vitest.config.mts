import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const widgetLibrary = './node_modules/react-native-android-widget/lib/module/index.js';

export default defineConfig({
  // The widget library imports `react-native`, which Node can't load. Using its ES module build
  // inline lets tests replace that import.
  resolve: {
    alias: {
      'react-native-android-widget': fileURLToPath(new URL(widgetLibrary, import.meta.url)),
    },
  },
  test: { server: { deps: { inline: ['react-native-android-widget'] } } },
});
