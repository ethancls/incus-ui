// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";

const colors = [
	"var(--series-2)",
	"var(--series-3)",
	"var(--primary)",
	"var(--link-docs)",
	"var(--link-github)",
	"var(--destructive)",
];

/** Coloured dots of random shapes and places, always the same for the same seed. */
export function dots(seed: string) {
	// FNV-1a feeds a small linear congruential generator.
	let state = 2166136261;
	for (const char of seed)
		state = Math.imul(state ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
	const random = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
	const first = Math.floor(random() * colors.length);
	// One dot per cell of a 3 by 3 grid, so the circle is always filled.
	return Array.from({ length: 9 }, (_, index) => ({
		x: 4 + (index % 3) * 8 + (random() - 0.5) * 3,
		y: 4 + Math.floor(index / 3) * 8 + (random() - 0.5) * 3,
		width: 4 + random() * 5,
		height: 4 + random() * 5,
		round: random(),
		turn: Math.floor(random() * 180),
		color: colors[(first + Math.floor(random() * 3)) % colors.length],
	}));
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
 * A person's Gravatar, or generated dots when there is none. Incus passes on no
 * picture from single sign-on, only a name, which is often an email address.
 */
export function Avatar({ seed, email }: { seed: string; email?: string }) {
	const [picture, setPicture] = useState<{ email: string; url: string }>();
	const [loaded, setLoaded] = useState<string>();
	const address = email?.includes("@") ? email : undefined;
	useEffect(() => {
		if (!address) return;
		let current = true;
		// Without a secure context there is no digest, and the dots stay.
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
	return (
		<span aria-hidden="true" className="account-avatar">
			{!shown && (
				<svg viewBox="0 0 24 24" aria-hidden="true">
					{dots(seed).map((dot) => (
						<rect
							key={`${dot.x}-${dot.y}`}
							x={dot.x - dot.width / 2}
							y={dot.y - dot.height / 2}
							width={dot.width}
							height={dot.height}
							rx={dot.round < 0.5 ? 6 : dot.round * 2}
							fill={dot.color}
							transform={`rotate(${dot.turn} ${dot.x} ${dot.y})`}
						/>
					))}
				</svg>
			)}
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
