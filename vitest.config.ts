// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	oxc: { jsx: { runtime: "automatic" } },
	resolve: {
		tsconfigPaths: true,
		alias: {
			"virtual:incus-client": fileURLToPath(
				new URL("./tests/react/support/client.ts", import.meta.url),
			),
		},
	},
	test: {
		environment: "jsdom",
		include: [
			"tests/react/**/*.test.{ts,tsx}",
			"shared/{state,components}/tests/**/*.test.{ts,tsx}",
		],
		setupFiles: ["tests/react/support/setup.ts"],
		clearMocks: true,
		restoreMocks: true,
	},
});
