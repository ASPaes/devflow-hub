import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["supabase/functions/_shared/**/*.test.ts", "supabase/functions/sincronizar-modulos/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
  },
});
