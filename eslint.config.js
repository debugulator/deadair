import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["site/vendor/"] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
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
  { files: ["site/**/*.js"], languageOptions: { globals: globals.browser } },
  { files: ["site/sw.js"], languageOptions: { globals: globals.serviceworker } },
  { files: ["site/core/html.js"], rules: { "no-restricted-syntax": "off" } },
  {
    files: ["scripts/**", "tests/**", "*.js"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { "no-restricted-syntax": "off" },
  },
];
