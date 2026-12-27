import { defineConfig } from "@playwright/test";

const PORT = process.env.E2E_PORT ?? "6130";

export default defineConfig({
	testDir: "./tests/e2e",
	timeout: 90_000,
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: [["list"]],
	use: {
		baseURL: `http://127.0.0.1:${PORT}`,
		viewport: { width: 1440, height: 900 },
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	webServer: {
		command: "go run .",
		url: `http://127.0.0.1:${PORT}/health`,
		reuseExistingServer: true,
		timeout: 120_000,
		env: {
			PORT,
			DIST_DIR: "./dist",
			LEADERBOARD_PATH: "data/e2e-leaderboard.json",
		},
	},
});
