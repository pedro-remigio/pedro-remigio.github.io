import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  site: "https://eventos.pedroremigio.com.br",
  output: "static",
  adapter: cloudflare({ imageService: "compile" }),
  build: { inlineStylesheets: "never", format: "file" },
  trailingSlash: "never",
  session: false,
  vite: { build: { assetsInlineLimit: 0 } },
});
