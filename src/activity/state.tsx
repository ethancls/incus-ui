// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType } from "react";
import { statusLabel, useT } from "@/i18n";
import {
	AccessIcon,
	AclIcon,
	ActivityIcon,
	ClusterIcon,
	ImagesIcon,
	InstancesIcon,
	LogsIcon,
	NetworksIcon,
	ProfilesIcon,
	ProjectIcon,
	SnapshotsIcon,
	StorageIcon,
	WarningIcon,
	ZonesIcon,
} from "@/layout/icons";
import { type Entry, targets } from "./entries.ts";

export const tone = (entry: Entry) => {
	if (entry.kind === "warning")
		return entry.warning.status === "new" ? "warning" : "quiet";
	if (entry.kind === "log")
		return entry.state === "failed"
			? "failed"
			: entry.event.level === "warning"
				? "warning"
				: "quiet";
	return entry.kind === "change" ? "quiet" : entry.state;
};

type Icon = ComponentType<{ className?: string }>;

/** The first match names the object, so parts of an object come before it. */
const icons: [pattern: RegExp, icon: Icon][] = [
	[/snapshot|backup/i, SnapshotsIcon],
	[/image/i, ImagesIcon],
	[/instance|container|virtual machine|command/i, InstancesIcon],
	[/acl|address-set/i, AclIcon],
	[/zone/i, ZonesIcon],
	[/network/i, NetworksIcon],
	[/storage|volume|bucket/i, StorageIcon],
	[/profile/i, ProfilesIcon],
	[/project/i, ProjectIcon],
	[/certificate|token/i, AccessIcon],
	[/cluster|member/i, ClusterIcon],
];

/** Collections only: an instance named "image" stays an instance. */
const collections = (path: string) =>
	new URL(path, "http://incus").pathname
		// A volume is named after its type, which would shift what follows.
		.replace(/(\/volumes)\/[^/]+/, "$1")
		.split("/")
		.filter((_, index) => index % 2 === 0)
		.join("/");

function iconOf(entry: Entry): Icon {
	if (entry.kind === "log") return LogsIcon;
	const path =
		entry.kind === "operation"
			? targets(entry.operation)[0]
			: entry.kind === "warning"
				? entry.warning.entity_url
				: entry.event.source;
	const text = path
		? collections(path)
		: entry.kind === "operation"
			? (entry.operation.description ?? "")
			: "";
	return (
		icons.find(([pattern]) => pattern.test(text))?.[1] ??
		(entry.kind === "warning" ? WarningIcon : ActivityIcon)
	);
}

/** What it happened to, with a dot that says how it went. */
export function Node({ entry, large }: { entry: Entry; large?: boolean }) {
	const kind = tone(entry);
	const Icon = iconOf(entry);
	return (
		<span
			className="timeline-node"
			data-tone={kind}
			data-large={large || undefined}
			aria-hidden="true"
		>
			<Icon className={large ? "size-6" : "size-[18px]"} />
			{kind !== "quiet" && <span className="timeline-badge" />}
		</span>
	);
}

/** How it went, in words; what went as expected needs none in the list. */
export function useStateText() {
	const t = useT();
	return (entry: Entry): string =>
		entry.kind === "warning"
			? statusLabel(entry.warning.status)
			: entry.kind === "log"
				? (entry.event.level ?? t("Server log"))
				: entry.kind === "change"
					? t("Event")
					: entry.state === "running"
						? t("Running")
						: entry.state === "failed"
							? t("Failed")
							: entry.state === "cancelled"
								? t("Cancelled")
								: t("Succeeded");
}
