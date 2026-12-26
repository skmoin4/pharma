import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The 3D scene eases three.js objects (materials, uniforms, instance counts) inside useFrame,
    // every frame, outside React's render. That is how react-three-fiber is meant to be driven,
    // and it is exactly what this rule reports.
    files: ["components/three/**"],
    rules: { "react-hooks/immutability": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "tools/ifc/out/**",
  ]),
]);

export default eslintConfig;
