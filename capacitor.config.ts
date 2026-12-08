import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "vn.tphcm.anphu.khupho3",
  appName: "KP3 An Phú",
  webDir: "dist",
  server: {
    androidScheme: "https",
    allowNavigation: [
      "bdhkp3.vercel.app",
      "*.supabase.co",
      "*.zalo.me",
      "*.zadn.vn",
      "www.youtube-nocookie.com",
      "*.youtube.com",
      "*.ytimg.com",
      "github.com",
      "objects.githubusercontent.com",
      "release-assets.githubusercontent.com",
    ],
  },
  plugins: {
    CapacitorUpdater: {
      // Self-hosted manual OTA flow controlled by src/utils/appUpdater.ts + /api/app-version
      autoUpdate: false,
      resetWhenUpdate: true,
      appReadyTimeout: 10000,
      statsUrl: "",
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#B91C1C",
  },
  ios: {
    backgroundColor: "#B91C1C",
    contentInset: "never",
    allowsLinkPreview: false,
  },
};

export default config;
