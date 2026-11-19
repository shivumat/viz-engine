import globals from "globals";
import shared from "@shivumat/config/eslint";

export default [
  { ignores: ["**/demo-dist/**", "**/test-results/**", "**/playwright-report/**"] },
  ...shared,
  {
    files: ["packages/viz-react/src/**", "packages/viz-react/demo/**"],
    languageOptions: { globals: { ...globals.browser } },
  },
];
