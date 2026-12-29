// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useLocale } from "@/i18n";
import { Announcement, documentation } from "./announcement";
import { Glyph } from "./controls";
import { InfoIcon, RefreshIcon } from "./icons";

const copy = {
	en: {
		next: "Next tone",
		hide: "Hide",
		tones: [
			[
				"Test · Update available",
				"A newer application version is available. The shared session is still using the previous version.",
				"Test hint: updating reloads this page.",
			],
			[
				"Test · Connection interrupted",
				"The connection was interrupted. Accepted server work may still be running.",
				"Test hint: check that the Incus server is reachable.",
			],
			[
				"Test · Incus could not be read",
				"Get https://incus.example:8443/1.0: dial tcp: connection refused",
				"Test hint: check the server certificate and client certificate configuration.",
			],
		],
	},
	fr: {
		next: "Ton suivant",
		hide: "Masquer",
		tones: [
			[
				"Test · Mise à jour disponible",
				"Une nouvelle version de l’application est disponible. La session partagée utilise encore la précédente.",
				"Conseil de test : la mise à jour recharge cette page.",
			],
			[
				"Test · Connexion interrompue",
				"La connexion a été interrompue. Les opérations acceptées par le serveur peuvent continuer.",
				"Conseil de test : vérifiez que le serveur Incus est joignable.",
			],
			[
				"Test · Lecture d’Incus impossible",
				"Get https://incus.example:8443/1.0: dial tcp: connection refused",
				"Conseil de test : vérifiez la configuration des certificats serveur et client.",
			],
		],
	},
};

const tones = ["info", "warning", "danger"] as const;

/** A temporary sample of the announcement bar, for the dev server only. */
export function TestAnnouncement() {
	const locale = useLocale();
	const [index, setIndex] = useState(0);
	const [hidden, setHidden] = useState(false);
	if (hidden) return null;
	const text = copy[locale];
	const tone = tones[index];
	const [title, message, hint] = text.tones[index];
	return (
		<Announcement
			flush
			tone={tone}
			icon={tone === "info" ? InfoIcon : undefined}
			title={title}
			message={message}
			hint={hint}
			details={<p>Test: GET /1.0 → 503 Service Unavailable</p>}
			docs={documentation.api}
			actions={
				<>
					<button
						type="button"
						onClick={() => setIndex((index + 1) % tones.length)}
						className="control"
					>
						<RefreshIcon className="size-4" />
						{text.next}
					</button>
					<button
						type="button"
						onClick={() => setHidden(true)}
						className="control"
					>
						<Glyph name="remove" />
						{text.hide}
					</button>
				</>
			}
		/>
	);
}
