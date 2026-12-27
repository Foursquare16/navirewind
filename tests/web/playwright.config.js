import { defineConfig } from "@playwright/test";

const address = "http://127.0.0.1:4601"; // Not the usual port, so it never tests a program that is already running.

export default defineConfig({
  fullyParallel: true,
  use: { baseURL: address, viewport: { width: 390, height: 664 } }, // An iPhone 13 with Safari's toolbars.
  projects: ["chromium", "webkit"].map((browserName) => ({ name: browserName, use: { browserName } })),
  webServer: {
    command: "cargo run --locked -- demo",
    env: { PORT: "4601" },
    url: address,
    timeout: 10 * 60 * 1000, // The first run compiles the program.
  },
});
