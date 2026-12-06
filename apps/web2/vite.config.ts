import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-*.png"],
      manifest: {
        name: "AutoResume", short_name: "AutoResume", start_url: "/resumes",
        display: "standalone", theme_color: "#f4f5f7", background_color: "#f4f5f7",
        icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,wasm,ttf,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 32 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api(?:\/|$)/],
      },
    }),
  ],
  assetsInclude: ["**/*.wasm"],
  worker: { format: "es" },
  server: {
    port: Number(process.env.PORT || 16001),
    host: "0.0.0.0", strictPort: true,
    allowedHosts: process.env.PORTLESS_URL ? [new URL(process.env.PORTLESS_URL).hostname] : [],
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
    proxy: { "/api": `http://127.0.0.1:${process.env.AUTORESUME_API_PORT || 16002}` },
  },
});
