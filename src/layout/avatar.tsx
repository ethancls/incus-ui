// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { CertificateIcon, UserIcon } from "./icons";

/** How many tints styles.css gives the generated avatar. */
const tones = 5;

/** One or two letters: the first of an address, else of the first and last word. */
export function initials(name = "") {
	const text = name.normalize("NFC").split("@")[0];
	const letters = text
		.split(/[\s._]+/)
		.map((word) => word.match(/[\p{L}\p{N}]\p{M}*/u)?.[0])
		.filter((letter) => letter !== undefined);
	const last = letters.length > 1 && !name.includes("@") ? letters.at(-1) : "";
	return `${letters[0] ?? ""}${last}`.toLocaleUpperCase();
}

/** The same tint for the same seed, by FNV-1a. */
export function tone(seed: string) {
	let hash = 2166136261;
	for (const char of seed)
		hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
	return hash % tones;
}

/** The Gravatar of an address, which answers 404 when there is none. */
async function gravatar(email: string): Promise<string> {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(email.trim().toLowerCase()),
	);
	const hash = Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
	return `https://www.gravatar.com/avatar/${hash}?s=72&d=404`;
}

/**
 * A person's Gravatar, or their initials on a tint when there is none. Incus
 * passes on no picture from single sign-on, only a name, which is often an email
 * address. A certificate is named by its fingerprint, so it gets an icon.
 */
export function Avatar({
	name,
	certificate,
}: {
	name?: string;
	certificate?: boolean;
}) {
	const [picture, setPicture] = useState<{ email: string; url: string }>();
	const [loaded, setLoaded] = useState<string>();
	const address = !certificate && name?.includes("@") ? name : undefined;
	useEffect(() => {
		if (!address) return;
		let current = true;
		// Without a secure context there is no digest, and the initials stay.
		gravatar(address).then(
			(url) => current && setPicture({ email: address, url }),
			() => {},
		);
		return () => {
			current = false;
		};
	}, [address]);
	const url = picture && picture.email === address ? picture.url : undefined;
	const shown = !!url && loaded === url;
	const letters = certificate ? "" : initials(name);
	const Icon = certificate ? CertificateIcon : UserIcon;
	return (
		<span
			aria-hidden="true"
			className="account-avatar"
			data-tone={!shown && name ? tone(name) : undefined}
		>
			{!shown && (letters || <Icon className="size-4" />)}
			{url && (
				<img
					src={url}
					alt=""
					referrerPolicy="no-referrer"
					className={shown ? undefined : "opacity-0"}
					onLoad={() => setLoaded(url)}
					onError={() => setPicture(undefined)}
				/>
			)}
		</span>
	);
}
