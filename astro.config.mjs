// Astro Config
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import fs from "node:fs";
import { customizeRedirects } from "./scripts/redirects";
import yaml from "js-yaml";
import { visualizer } from "rollup-plugin-visualizer";
import { DevTools } from "@vitejs/devtools";
import pagefind from "astro-pagefind";

const redirectsYaml = yaml.load(
  fs.readFileSync("./src/config/redirects.yaml", "utf8"),
);

const redirects = {};

for (const r of redirectsYaml) {
  if (Array.isArray(r.from)) {
    r.from.forEach((f) => {
      redirects[f] = r.to;
    });
  } else {
    redirects[r.from] = r.to;
  }
}

// --------------------------------------------------
// Astro Config
// --------------------------------------------------

export default defineConfig({
  vite: {
    server: {
      watch: {
        usePolling: true,
        interval: 1000,
      },
    },

    plugins: [tailwindcss(), visualizer(), DevTools()],

    build: {
      target: "esnext",
    },

    optimizeDeps: {
      esbuildOptions: {
        target: "esnext",
      },
    },
  },

  base: "",

  integrations: [
    sitemap(), // WICHTIG:
    customizeRedirects(redirects),
    pagefind(),
    mdx(),
    (await import("@playform/compress")).default({
      CSS: true,
      HTML: true,
      Image: true,
      JavaScript: true,
      JSON: true,
      SVG: true,
    }),
  ],

  site: "https://shadowdara.github.io",

  redirects,
});
