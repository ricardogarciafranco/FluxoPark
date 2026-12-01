import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["FluxoPark/src/**/*.test.js", "server/**/*.test.js", "scripts/**/*.test.js"],
		environment: "node",
		clearMocks: true
	}
});
