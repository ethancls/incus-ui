// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Select } from "@/layout/controls";
import { formatBytes } from "@/monitoring/format";
import {
	type Placement,
	type Places,
	readPlaces,
	roomiest,
} from "./placement-api.ts";

const limits = [
	{ value: "512MiB", label: "512 MiB" },
	{ value: "1GiB", label: "1 GiB" },
	{ value: "2GiB", label: "2 GiB" },
	{ value: "4GiB", label: "4 GiB" },
];

/** Read again after each change, which moves free space around. */
export function usePlaces(changing: boolean) {
	const [places, setPlaces] = useState<Places>();
	useEffect(() => {
		if (changing) return;
		const abort = new AbortController();
		// Without this list Incus chooses, as it does for any new instance.
		readPlaces(abort.signal).then(setPlaces, () => {});
		return () => abort.abort();
	}, [changing]);
	return places;
}

/** The rows that choose where a container runs and the memory it may use. */
export function PlacementRows({
	places,
	value,
	used,
	disabled,
	onChange,
}: {
	places?: Places;
	value: Placement;
	/** Memory in use, once the container runs. */
	used?: number;
	disabled?: boolean;
	onChange(placement: Placement): void;
}) {
	const t = useT();
	const { member = "", pool = "", memory } = value;
	const room = (bytes: number | undefined) =>
		bytes === undefined
			? undefined
			: t("{size} free", { size: formatBytes(bytes) });
	const here = places?.pools.filter(({ free }) => member in free) ?? [];
	const free = room(here.find(({ name }) => name === pool)?.free[member]);
	const known = limits.some((limit) => limit.value === memory);
	return (
		<>
			{!!places?.members.length && (
				<>
					<dt className="self-center text-muted-foreground">{t("Member")}</dt>
					<dd>
						<Select
							label="Member"
							options={places.members.map(({ name, online }) => ({
								value: name,
								label: name,
								detail: room(
									places.pools.find((item) => item.name === pool)?.free[name],
								),
								disabled: !online,
							}))}
							value={member}
							disabled={disabled}
							onChange={(next) => {
								if (next === member) return;
								const kept = places.pools.some(
									({ name, free }) => name === pool && next in free,
								);
								onChange({
									memory,
									...(kept ? { member: next, pool } : roomiest(places, next)),
								});
							}}
							className="max-w-48"
						/>
					</dd>
				</>
			)}
			{here.length > 0 && (
				<>
					<dt className="self-center text-muted-foreground">{t("Storage")}</dt>
					<dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
						<Select
							label="Storage"
							options={here.map(({ name, free }) => ({
								value: name,
								label: name,
								detail: room(free[member]),
							}))}
							value={pool}
							disabled={disabled}
							onChange={(next) => {
								if (next !== pool) onChange({ ...value, pool: next });
							}}
							className="max-w-48"
						/>
						{free && (
							<span className="text-muted-foreground tabular-nums">{free}</span>
						)}
					</dd>
				</>
			)}
			<dt className="self-center text-muted-foreground">{t("Memory")}</dt>
			<dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<Select
					label="Memory"
					options={
						known
							? limits
							: [{ value: memory, label: memory || "No limit" }, ...limits]
					}
					value={memory}
					disabled={disabled}
					onChange={(next) => {
						if (next !== memory) onChange({ ...value, memory: next });
					}}
					className="max-w-48"
				/>
				{used !== undefined && (
					<span className="text-muted-foreground tabular-nums">
						{t("{size} used", { size: formatBytes(used) })}
					</span>
				)}
			</dd>
		</>
	);
}
