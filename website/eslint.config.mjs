import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// @next/eslint-plugin-next reads settings.next.rootDir as a glob. Brackets
// make (, ), {, }, |, + and [ literal, so a parent folder named like
// "Projects (1)" doesn't stop the path matching. When rootDir matches
// nothing, @next/next/no-html-link-for-pages switches itself off without
// failing lint.
const rootDir = __dirname.replace(/[(){}|+[]/g, "[$&]");

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    settings: {
      next: {
        // Absolute, so the rule finds src/app whichever folder ESLint runs
        // from. A relative "website/" matched nothing when run from website/.
        rootDir,
      },
    },
  },
  {
    // These links open pages in other apps and a static file, which Next's
    // Link cannot open.
    files: [
      "src/components/home/FeaturedResearchBanner.tsx",
      "src/app/\\[countryId\\]/ai-agents/ClaudePluginClient.tsx",
    ],
    rules: {
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    files: ["src/app/layout.tsx", "src/components/ui/OptimisedImage.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
      "@next/next/no-page-custom-font": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    // A link to app/public; scripts/build.sh swaps in a copy of its built
    // assets during a build.
    "public/**",
    "next-env.d.ts",
  ]),
]);
