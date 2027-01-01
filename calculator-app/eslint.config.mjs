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

// The Next.js rules the website uses. ESLint lints only this folder; the
// shared code it imports from ../app/src is linted by app/'s own config.
export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    settings: {
      next: {
        // Absolute, so the rule finds src/app whichever folder ESLint runs
        // from.
        rootDir,
      },
    },
  },
  {
    // The calculator's routes are written in app/'s TypeScript style, so
    // they follow app/'s rules for `any` and unused variables.
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          args: "all",
          argsIgnorePattern: "^_",
          caughtErrors: "none",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    // A link to app/public, which holds built assets.
    "public/**",
    "next-env.d.ts",
  ]),
]);
