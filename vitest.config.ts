import { defineConfig } from "vitest/config";
export default defineConfig({ test: { env: { FREYA_MODE: "standard" } } });
