// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { MetricsText } from "../../src/activity/metrics.tsx";
import { tones } from "../../src/layout/json.tsx";

afterEach(cleanup);

test("colours the parts of a metric without changing the text", () => {
	const text = [
		"# TYPE incus_cpu_seconds_total counter",
		'incus_cpu_seconds_total{cpu="0",name="a \\"b\\", {c}"} 35.5',
		"incus_uptime_seconds 1.2e+06",
		"not a metric!",
	].join("\n");
	const { container } = render(<MetricsText text={`${text}\n`} />);
	const lines = [...container.querySelectorAll("pre > span")].map(
		(line) => line.textContent,
	);
	expect(lines.join("\n")).toBe(text);
	expect(screen.getByText("incus_cpu_seconds_total").className).toBe(tones.key);
	expect(screen.getByText("cpu").className).toBe(tones.literal);
	expect(screen.getByText('"a \\"b\\", {c}"').className).toBe(tones.string);
	expect(screen.getByText("35.5").className).toBe(tones.number);
	expect(screen.getByText("1.2e+06").className).toBe(tones.number);
});
