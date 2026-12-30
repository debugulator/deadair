import js from "@eslint/js";
import globals from "globals";

// Data flows one way: feeds, then intel, then ui. core knows about none of them.
const layer = (folder, ...banned) => ({
  files: [`site/${folder}/**/*.js`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: banned.map(b => ({
          group: [`**/${b}/**`],
          message: `site/${folder} can't use site/${b}. See "How it works" in the README.`,
        })),
      },
    ],
  },
});
export default [
  layer("core", "feeds", "intel", "ui"),
  layer("feeds", "intel", "ui"),
  layer("intel", "feeds", "ui"),
  { ignores: ["site/vendor/"] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
      "no-duplicate-imports": "error",
      "no-shadow-restricted-names": "error",
      "one-var": ["error", "never"],
      "prefer-const": ["error", { destructuring: "all" }],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]",
          message: "Draw through render() in core/html.js, which escapes text.",
        },
      ],
    },
  },
  {
    files: ["site/**/*.js"],
    languageOptions: { globals: globals.browser },
    rules: { complexity: ["error", 36], "max-depth": ["error", 5] }, // when one trips, split the function instead of raising the number
  },
  { files: ["relay/src/**"], languageOptions: { globals: globals.serviceworker } },
  { files: ["site/sw.js"], languageOptions: { globals: globals.serviceworker } },
  { files: ["site/core/html.js"], rules: { "no-restricted-syntax": "off" } },
  {
    files: ["scripts/**", "tests/**", "*.js"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { "no-restricted-syntax": "off" },
  },
];
