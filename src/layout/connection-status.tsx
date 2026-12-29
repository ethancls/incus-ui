// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { client } from "virtual:incus-client";
import { useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n";
import { Announcement, readErrorHelp } from "./announcement";
import { InfoIcon, RefreshIcon } from "./icons";
import { BusyLabel } from "./spinner";

export function ConnectionStatus() {
	const t = useT();
	const [upgrading, setUpgrading] = useState(false);
	const [upgradeError, setUpgradeError] = useState<string>();
	const connection = useSyncExternalStore(
		client.subscribe,
		client.connectionSnapshot,
		client.connectionSnapshot,
	);
	const updateAvailable =
		connection.phase === "ready" && connection.updateAvailable;
	if (
		!upgrading &&
		!updateAvailable &&
		(connection.phase === "ready" || connection.phase === "connecting")
	)
		return null;
	const upgrade = async () => {
		setUpgrading(true);
		setUpgradeError(undefined);
		try {
			const result = await client.upgrade();
			if (result.ready) {
				location.reload();
				return;
			}
			setUpgradeError(
				result.reason ?? t("The application could not update yet."),
			);
		} catch (error) {
			setUpgradeError(error instanceof Error ? error.message : String(error));
		}
		setUpgrading(false);
	};
	const help = connection.error ? readErrorHelp(connection.error) : {};
	const state = upgrading
		? ("upgrading" as const)
		: updateAvailable
			? ("update" as const)
			: connection.phase === "incompatible"
				? ("incompatible" as const)
				: ("interrupted" as const);
	const contents = {
		upgrading: {
			tone: "info",
			title: t("Updating Incus UI"),
			message: t(
				"Preparing the update and waiting for the shared session to close.",
			),
			icon: InfoIcon,
		},
		update: {
			tone: "info",
			title: t("Update available"),
			message: t(
				"A newer application version is available. The shared session is still using the previous version.",
			),
			icon: InfoIcon,
		},
		incompatible: {
			tone: "danger",
			title: t("Incompatible versions"),
			message: t(
				"This page and the active application session use incompatible versions. Close the other Incus UI tabs, then reconnect.",
			),
			icon: undefined,
		},
		interrupted: {
			tone: "warning",
			title: t("Connection interrupted"),
			message: t(
				"The connection was interrupted. Accepted server work may still be running.",
			),
			icon: undefined,
		},
	} as const;
	const content = contents[state];
	return (
		<Announcement
			title={content.title}
			message={content.message}
			tone={content.tone}
			icon={content.icon}
			flush
			hint={help.hint}
			error={upgradeError}
			details={
				connection.error ? (
					<p className="break-words">{connection.error}</p>
				) : undefined
			}
			docs={help.docs}
			actions={
				<button
					type="button"
					disabled={upgrading}
					aria-busy={upgrading}
					onClick={updateAvailable ? upgrade : () => location.reload()}
					className="control"
				>
					<BusyLabel busy={upgrading}>
						<span className="inline-flex items-center gap-1.5">
							<RefreshIcon className="size-4" />
							{upgrading || updateAvailable
								? t("Update and reload")
								: t("Reconnect")}
						</span>
					</BusyLabel>
				</button>
			}
		/>
	);
}
