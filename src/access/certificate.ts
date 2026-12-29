// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

interface Node {
	tag: number;
	contentStart: number;
	end: number;
}

function readNode(data: Uint8Array, offset: number): Node | undefined {
	if (offset >= data.length) return undefined;
	const tag = data[offset];
	let index = offset + 1;
	if (index >= data.length) return undefined;
	let length = data[index++];
	if (length & 0x80) {
		const count = length & 0x7f;
		if (!count || count > 4 || index + count > data.length) return undefined;
		length = 0;
		for (let step = 0; step < count; step++)
			length = length * 256 + data[index++];
	}
	const contentStart = index;
	const end = contentStart + length;
	if (end > data.length) return undefined;
	return { tag, contentStart, end };
}

function children(data: Uint8Array, node: Node): Node[] {
	const result: Node[] = [];
	let offset = node.contentStart;
	while (offset < node.end) {
		const child = readNode(data, offset);
		if (!child) break;
		result.push(child);
		offset = child.end;
	}
	return result;
}

function text(data: Uint8Array, node: Node): string {
	return new TextDecoder().decode(data.slice(node.contentStart, node.end));
}

function parseTime(data: Uint8Array, node: Node): Date | undefined {
	const value = text(data, node);
	if (node.tag === 0x17 && /^\d{12}Z$/.test(value)) {
		const year = Number(value.slice(0, 2));
		return new Date(
			Date.UTC(
				year >= 50 ? 1900 + year : 2000 + year,
				Number(value.slice(2, 4)) - 1,
				Number(value.slice(4, 6)),
				Number(value.slice(6, 8)),
				Number(value.slice(8, 10)),
				Number(value.slice(10, 12)),
			),
		);
	}
	if (node.tag === 0x18 && /^\d{14}Z$/.test(value)) {
		return new Date(
			Date.UTC(
				Number(value.slice(0, 4)),
				Number(value.slice(4, 6)) - 1,
				Number(value.slice(6, 8)),
				Number(value.slice(8, 10)),
				Number(value.slice(10, 12)),
				Number(value.slice(12, 14)),
			),
		);
	}
	return undefined;
}

/** Reads the notAfter date of a PEM certificate. */
export function certificateExpiry(pem: string): Date | undefined {
	const match = pem.match(
		/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/,
	);
	if (!match) return undefined;
	try {
		const binary = atob(match[1].replace(/\s+/g, ""));
		const data = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		const root = readNode(data, 0);
		if (!root || root.tag !== 0x30) return undefined;
		const tbs = children(data, root)[0];
		if (!tbs || tbs.tag !== 0x30) return undefined;
		const fields = children(data, tbs);
		const validity = fields[fields[0]?.tag === 0xa0 ? 4 : 3];
		if (!validity || validity.tag !== 0x30) return undefined;
		const times = children(data, validity);
		return times[1] ? parseTime(data, times[1]) : undefined;
	} catch {
		return undefined;
	}
}
