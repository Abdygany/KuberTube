import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/node_modules/**",
      "**/migrations/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      // Catch bugs that the recommended set lets through.
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-throw-literal": "error",
      "no-return-await": "error",
      "no-implicit-coercion": ["error", { boolean: false }],
      "prefer-const": ["error", { destructuring: "all" }],
      "no-console": "off",
      // Tightenings on top of tseslint/recommended.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      // Lift to "error" once parserOptions.projectService is enabled
      // per-package. Today this rule is a no-op without type info.
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  prettier,
);
