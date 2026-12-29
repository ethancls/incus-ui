// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useLocale } from "@/i18n";
import { Announcement, documentation } from "./announcement";
import { HideIcon } from "./icons";

const copy = {
	en: {
		hide: "Hide",
		title: "Test · Update available",
		message:
			"A newer application version is available. The shared session is still using the previous version.",
		hint: "Test hint: updating reloads this page.",
	},
	fr: {
		hide: "Masquer",
		title: "Test · Mise à jour disponible",
		message:
			"Une nouvelle version de l’application est disponible. La session partagée utilise encore la précédente.",
		hint: "Conseil de test : la mise à jour recharge cette page.",
	},
};

/** A temporary sample of the announcement bar, for the dev server only. */
export function TestAnnouncement() {
	const text = copy[useLocale()];
	const [hidden, setHidden] = useState(false);
	if (hidden) return null;
	return (
		<Announcement
			flush
			tone="info"
			title={text.title}
			message={text.message}
			hint={text.hint}
			details={<p>Test: GET /1.0 → 503 Service Unavailable</p>}
			docs={documentation.api}
			actions={
				<button
					type="button"
					onClick={() => setHidden(true)}
					className="control"
				>
					<HideIcon className="size-4" />
					{text.hide}
				</button>
			}
		/>
	);
}
