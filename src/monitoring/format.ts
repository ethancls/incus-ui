// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { formatNumber, translate } from "@/i18n";

const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

export function formatBytes(value: number | undefined): string {
	if (value === undefined) return translate("None");
	let amount = value;
	let unit = 0;
	while (amount >= 1024 && unit < UNITS.length - 1) {
		amount /= 1024;
		unit++;
	}
	const digits = unit === 0 || amount >= 100 ? 0 : 1;
	return `${formatNumber(amount, {
		maximumFractionDigits: digits,
	})} ${translate(UNITS[unit] ?? "B")}`;
}

const SIZE_UNITS: Record<string, number> = {
	"": 1,
	b: 1,
	kib: 1024,
	mib: 1024 ** 2,
	gib: 1024 ** 3,
	tib: 1024 ** 4,
	pib: 1024 ** 5,
	kb: 1000,
	mb: 1000 ** 2,
	gb: 1000 ** 3,
	tb: 1000 ** 4,
	pb: 1000 ** 5,
};

/** The bytes in a size written for Incus, such as 10GiB; nothing for a share such as 50%. */
export function parseSize(value: string | undefined): number | undefined {
	const match = /^([0-9]+(?:\.[0-9]*)?|\.[0-9]+)\s*([a-z]*)$/i.exec(
		value?.trim() ?? "",
	);
	const unit = SIZE_UNITS[(match?.[2] ?? "").toLowerCase()];
	return match && unit ? Number(match[1]) * unit : undefined;
}

/** A size of Incus in the words of the page. */
export const formatSize = (value: string | undefined) => {
	const bytes = parseSize(value);
	return bytes ? formatBytes(bytes) : value || translate("Unlimited");
};

/** A size of Incus as a number of GiB, for a field that asks for one. */
export function toGib(value: string | undefined): string {
	const bytes = parseSize(value);
	return bytes === undefined
		? (value?.trim() ?? "")
		: String(Number((bytes / 1024 ** 3).toFixed(3)));
}

/** The number of GiB of a field as Incus takes it, which knows no decimals. */
export function fromGib(value: string): string {
	const text = value.trim();
	if (/^[0-9]+$/.test(text)) return `${text}GiB`;
	return /^[0-9]*\.[0-9]*$/.test(text) && Number(text)
		? `${Math.round(Number(text) * 1024)}MiB`
		: text;
}

export const formatRate = (value: number | undefined) =>
	value === undefined ? translate("None") : `${formatBytes(value)}/s`;

export function formatPercent(value: number | undefined): string {
	if (value === undefined) return translate("None");
	const digits = value >= 10 ? 0 : value < 1 ? 2 : 1;
	return formatNumber(value / 100, {
		style: "percent",
		maximumFractionDigits: digits,
	});
}
