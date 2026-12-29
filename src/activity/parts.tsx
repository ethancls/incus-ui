// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { formatDateTime, translate, useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import { BellIcon } from "@/layout/icons";
import { useUnseenFailures } from "./stream.ts";

const pages: Record<string, { page: string; search?: string }> = {
	images: { page: "images", search: "image" },
	profiles: { page: "profiles", search: "profile" },
	networks: { page: "networks", search: "network" },
	"storage-pools": { page: "storage-pools", search: "pool" },
};

/** Turns an API path such as /1.0/instances/web into a link to what it names. */
export function EntityLink({ path, short }: { path: string; short?: string }) {
	const url = new URL(path, "http://incus");
	const [, , kind = "", name, ...rest] = url.pathname.split("/");
	if (!name) return <span>{kind || translate("None")}</span>;
	const label = decodeURIComponent([name, ...rest].join("/"));
	const shown = short ?? label;
	const content = (
		<>
			<span className="max-w-64 truncate">{shown}</span>
			<Glyph name="open" />
		</>
	);
	if (kind === "instances" && !rest.length)
		return (
			<Link
				to="/instances/$project/$name"
				params={{
					project: url.searchParams.get("project") ?? "default",
					name: label,
				}}
				className="item-link"
				onClick={(event) => event.stopPropagation()}
			>
				{content}
			</Link>
		);
	const target = rest.length ? undefined : pages[kind];
	if (!target)
		return <span className="inline-block max-w-64 truncate">{shown}</span>;
	return (
		<Link
			to={`/${target.page}` as never}
			search={{ [target.search ?? ""]: label } as never}
			className="item-link"
			onClick={(event) => event.stopPropagation()}
		>
			{content}
		</Link>
	);
}

export function formatTime(time: string | number): string {
	const date = new Date(time);
	const today = date.toDateString() === new Date().toDateString();
	return formatDateTime(date, {
		...(!today && { month: "short", day: "numeric" }),
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
}

export function formatDuration(milliseconds: number): string {
	const seconds = Math.max(0, Math.round(milliseconds / 1000));
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	return minutes < 60
		? translate("{minutes}m {value}s", {
				minutes: minutes,
				value: seconds % 60,
			})
		: translate("{value}h {value2}m", {
				value: Math.floor(minutes / 60),
				value2: minutes % 60,
			});
}

/** Rings beside the sidebar entry while a failed operation has not been looked at. */
export function FailureBell() {
	const t = useT();
	const unseen = useUnseenFailures();
	if (!unseen) return null;
	return (
		<span className="ml-auto mr-2.5 grid size-[18px] shrink-0 place-items-center self-center group-data-[collapsible=icon]:hidden">
			<BellIcon className="failure-bell size-[18px]" />
			<span className="sr-only">
				{unseen} {t("failed operations")}
			</span>
		</span>
	);
}
