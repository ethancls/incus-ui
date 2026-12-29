// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

export function formatBytes(value: number | undefined): string {
	if (value === undefined) return "None";
	let amount = value;
	let unit = 0;
	while (amount >= 1024 && unit < UNITS.length - 1) {
		amount /= 1024;
		unit++;
	}
	const digits = unit === 0 || amount >= 100 ? 0 : 1;
	return `${amount.toFixed(digits)} ${UNITS[unit]}`;
}

export const formatRate = (value: number | undefined) =>
	value === undefined ? "None" : `${formatBytes(value)}/s`;

export function formatPercent(value: number | undefined): string {
	if (value === undefined) return "None";
	const digits = value >= 10 ? 0 : value < 1 ? 2 : 1;
	return `${Number(value.toFixed(digits))}%`;
}
