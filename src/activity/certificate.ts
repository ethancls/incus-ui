// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/**
 * A self-signed ECDSA certificate; WebCrypto makes keys but no X.509.
 * One for a server also carries the host it answers at.
 */
export async function createCertificate(
	name: string,
	host?: string,
): Promise<{ certificate: string; key: string }> {
	const algorithm = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
	const pair = await crypto.subtle.generateKey(algorithm, true, ["sign"]);
	const signatureType = sequence(oid(0x2a, 0x86, 0x48, 0xce, 0x3d, 4, 3, 2));
	const subject = sequence(
		der(0x31, sequence(oid(0x55, 4, 3), der(0x0c, text(name)))),
	);
	const now = Date.now();
	const day = 24 * 60 * 60_000;
	const body = sequence(
		// Extensions need version 3 of the format.
		...(host ? [der(0xa0, der(0x02, Uint8Array.of(2)))] : []),
		der(0x02, random()),
		signatureType,
		subject,
		sequence(utcTime(now - day), utcTime(now + 3650 * day)),
		subject,
		new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey)),
		...(host
			? [
					der(
						0xa3,
						sequence(
							sequence(
								oid(0x55, 0x1d, 0x11),
								der(0x04, sequence(alternativeName(host))),
							),
						),
					),
				]
			: []),
	);
	const signature = new Uint8Array(
		await crypto.subtle.sign(algorithm, pair.privateKey, body),
	);
	const certificate = sequence(
		body,
		signatureType,
		der(
			0x03,
			Uint8Array.of(0),
			sequence(
				integer(signature.subarray(0, 32)),
				integer(signature.subarray(32)),
			),
		),
	);
	const key = new Uint8Array(
		await crypto.subtle.exportKey("pkcs8", pair.privateKey),
	);
	return {
		certificate: base64(certificate),
		key: pem("PRIVATE KEY", base64(key)),
	};
}

export const pem = (label: string, body: string) =>
	`-----BEGIN ${label}-----\n${body.match(/.{1,64}/g)?.join("\n")}\n-----END ${label}-----\n`;

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const text = (value: string) => new TextEncoder().encode(value);

function der(tag: number, ...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const content = parts.flatMap((part) => [...part]);
	const length = content.length;
	const header =
		length < 128
			? [length]
			: length < 256
				? [0x81, length]
				: [0x82, length >> 8, length & 255];
	return Uint8Array.from([tag, ...header, ...content]);
}

const sequence = (...parts: Uint8Array[]) => der(0x30, ...parts);
const oid = (...bytes: number[]) => der(0x06, Uint8Array.from(bytes));
const utcTime = (time: number) =>
	der(
		0x17,
		text(`${new Date(time).toISOString().replace(/\D/g, "").slice(2, 14)}Z`),
	);

/** An address as its bytes, or a name as its text. */
function alternativeName(host: string) {
	if (/^\d+(\.\d+){3}$/.test(host))
		return der(0x87, Uint8Array.from(host.split("."), Number));
	if (!host.startsWith("[")) return der(0x82, text(host));
	// A URL already writes an IPv6 address in its shortest form.
	const [left = "", right] = host.slice(1, -1).split("::");
	const groups = (part = "") => (part ? part.split(":") : []);
	const zeros = 8 - groups(left).length - groups(right).length;
	return der(
		0x87,
		Uint8Array.from(
			[
				...groups(left),
				...Array.from({ length: zeros }, () => "0"),
				...groups(right),
			].flatMap((group) => {
				const value = Number.parseInt(group, 16);
				return [value >> 8, value & 255];
			}),
		),
	);
}

/** DER integers are signed and as short as possible. */
function integer(bytes: Uint8Array) {
	let start = 0;
	while (start < bytes.length - 1 && bytes[start] === 0) start++;
	const value = bytes.subarray(start);
	return (value[0] ?? 0) & 0x80
		? der(0x02, Uint8Array.of(0), value)
		: der(0x02, value);
}

function random() {
	const serial = crypto.getRandomValues(new Uint8Array(16));
	serial[0] = ((serial[0] ?? 0) & 0x3f) | 0x40;
	return serial;
}
