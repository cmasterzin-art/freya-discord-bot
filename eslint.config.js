import ts from "typescript-eslint";
export default [
  { ignores: ["src/generated/**"] },
  ...ts.configs.recommended,
  { rules: { "@typescript-eslint/no-explicit-any": "error" } },
];
