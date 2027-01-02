// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { Checkbox } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { ReadOnly } from "@/layout/read-only";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { instancePath, json, readDefinition, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { SectionHeading, SnapshotList, type SnapshotRow } from "./entries.tsx";
import { DrawerForm, Failure, Field, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Snapshot extends SnapshotRow {
	stateful: boolean;
	size?: number;
}

function SnapshotDetails({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<Snapshot>(url, { signal });
		return metadata;
	});
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	return (
		<dl className="space-y-3">
			{typeof data.size === "number" && data.size > 0 && (
				<div>
					<dt className="text-[13px] text-muted-foreground">{t("Size")}</dt>
					<dd className="mt-0.5 tabular-nums">{formatBytes(data.size)}</dd>
				</div>
			)}
			<div>
				<dt className="text-[13px] text-muted-foreground">
					{t("Memory state")}
				</dt>
				<dd className="mt-0.5">
					{data.stateful ? t("Saved") : t("Not saved")}
				</dd>
			</div>
		</dl>
	);
}

function SnapshotScheduleDrawer({
	schedule,
	expiry,
	onClose,
	onDone,
}: {
	schedule: string;
	expiry: string;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const { instance } = useInstance();
	const [nextSchedule, setNextSchedule] = useState(schedule);
	const [nextExpiry, setNextExpiry] = useState(expiry);
	const dirty =
		nextSchedule.trim() !== schedule || nextExpiry.trim() !== expiry;
	const persist = async () => {
		const { instance: current, etag } = await readDefinition(instance);
		const config = { ...current.config };
		const nextScheduleValue = nextSchedule.trim();
		const nextExpiryValue = nextExpiry.trim();
		if (nextScheduleValue) config["snapshots.schedule"] = nextScheduleValue;
		else delete config["snapshots.schedule"];
		if (nextExpiryValue) config["snapshots.expiry"] = nextExpiryValue;
		else delete config["snapshots.expiry"];
		await run(instancePath(instance), {
			...json("PUT", {
				architecture: current.architecture,
				description: current.description,
				ephemeral: current.ephemeral,
				stateful: current.stateful,
				profiles: current.profiles,
				config,
				devices: current.devices,
			}),
			headers: { "Content-Type": "application/json", "If-Match": etag },
		});
	};
	return (
		<DrawerForm
			title={t("Snapshot schedule")}
			submit={t("Save")}
			dirty={dirty}
			changed={dirty}
			onClose={onClose}
			onSubmit={async () => {
				if (!dirty) return;
				await persist();
				onDone();
			}}
		>
			<Field label={t("Snapshot schedule")}>
				<input
					className="input"
					aria-label={t("Snapshot schedule")}
					placeholder="@daily"
					value={nextSchedule}
					onChange={(event) => setNextSchedule(event.target.value)}
				/>
			</Field>
			<Field label={t("Snapshot lifetime")}>
				<input
					className="input"
					aria-label={t("Snapshot lifetime")}
					placeholder="1 week"
					value={nextExpiry}
					onChange={(event) => setNextExpiry(event.target.value)}
				/>
			</Field>
		</DrawerForm>
	);
}

function SnapshotSchedule() {
	const t = useT();
	const { instance, refresh } = useInstance();
	const schedule = instance.config["snapshots.schedule"] ?? "";
	const expiry = instance.config["snapshots.expiry"] ?? "";
	const edits = useCan()("instance.edit", instance.project, instance.name);
	const [open, setOpen] = useState(false);
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
			<span className="text-muted-foreground">
				{t("Automatic: {value}", { value: schedule || t("Never") })}
			</span>
			{expiry && (
				<span className="text-muted-foreground">
					· {t("Lifetime: {value}", { value: expiry })}
				</span>
			)}
			{edits && (
				<button
					type="button"
					className="row h-9 px-2 text-primary"
					onClick={() => setOpen(true)}
				>
					{t("Edit")}
				</button>
			)}
			{open && (
				<SnapshotScheduleDrawer
					schedule={schedule}
					expiry={expiry}
					onClose={() => setOpen(false)}
					onDone={() => {
						setOpen(false);
						refresh();
					}}
				/>
			)}
		</div>
	);
}

export function InstanceSnapshots() {
	const t = useT();
	const { instance, refresh: refreshInstance } = useInstance();
	const keeps = useCan()("instance.snapshot", instance.project, instance.name);
	const base = instancePath(instance, "/snapshots");
	const rowPath = (row: Snapshot, name?: string) =>
		instancePath(
			instance,
			`/snapshots/${encodeURIComponent(name ?? row.name)}`,
		);
	const memoryColumn: Column<Snapshot> = {
		key: "stateful",
		label: t("Memory state"),
		priority: 2,
		value: (row) => (row.stateful ? t("Saved") : t("Not saved")),
	};
	return (
		<section aria-label={t("Snapshots")}>
			<ReadOnly when={!keeps}>
				<SnapshotList<Snapshot>
					heading={
						<SectionHeading
							title={t("Snapshots")}
							help={t("Kept beside the instance, to go back in place.")}
						>
							<SnapshotSchedule />
						</SectionHeading>
					}
					url={base}
					interval={10_000}
					rowName={(row) => row.name}
					extraColumns={[memoryColumn]}
					extraCreateFields={
						instance.status === "Running" &&
						instance.type === "virtual-machine" ? (
							<Checkbox name="stateful" label={t("Include memory state")} />
						) : undefined
					}
					extraCreateBody={(form) => ({ stateful: !!form.get("stateful") })}
					extra={(row) => <SnapshotDetails url={rowPath(row)} />}
					save={async (row, next) => {
						const renamed = next.name !== row.name;
						if (renamed)
							await run(rowPath(row), json("POST", { name: next.name }));
						if (next.expires_at !== row.expires_at)
							await run(
								rowPath(row, next.name),
								json(renamed ? "PUT" : "PATCH", {
									expires_at: next.expires_at,
								}),
							);
					}}
					restoreFields={(row) =>
						row.stateful && (
							<Checkbox
								name="stateful"
								label={t("Restore the memory too")}
								defaultChecked
							/>
						)
					}
					restore={(row, form, report) =>
						run(
							instancePath(instance),
							json("PUT", {
								restore: row.name,
								...(form.get("stateful") && { stateful: true }),
							}),
							report,
						)
					}
					remove={(row) => run(rowPath(row), { method: "DELETE" })}
					onChanged={refreshInstance}
				/>
			</ReadOnly>
		</section>
	);
}
