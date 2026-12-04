import { defineConfig, devices } from "@playwright/test";

// Os e-mails de confirmação apontam para 127.0.0.1:3000 (SiteURL do Supabase) e os cookies são presos ao host.
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  workers: 1, // os testes compartilham o banco local
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start -- -H 127.0.0.1 -p 3000",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 180000,
    env: { IA_PROVEDOR: "simulado" }, // o .env.local tem chave real: os E2E nunca chamam o Claude
  },
});
