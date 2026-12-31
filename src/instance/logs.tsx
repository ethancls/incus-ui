// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { ConfirmDialog, Segmented, Select } from "@/layout/controls";
import { DeleteIcon, DownloadIcon, LogsIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import {
	type InstanceId,
	instancePath,
	lastSegment,
	list,
	readText,
	run,
} from "./api.ts";
import { useInstance } from "./context.ts";
import { Failure, IconAction, Lines, StartButton } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** The end of a log is what matters, and a huge one would freeze the page. */
const SHOWN = 500_000;

export const logViews = ["instance", "console", "commands"] as const;
export type LogView = (typeof logViews)[number];

type LogTarget = InstanceId & { status: string };

/** Incus keeps its own two logs, and anything that is not a log. */
const isDeletable = (file: string) =>
	file.endsWith(".log") && file !== "lxc.log" && file !== "qemu.log";

/** The files Incus writes for the instance, or the output it kept of commands. */
function LogFiles({
	instance,
	commands,
}: {
	instance: LogTarget;
	commands: boolean;
}) {
	const t = useT();
	const folder = commands ? "/logs/exec-output" : "/logs";
	const index = instancePath(instance, folder);
	const logs = useLoad(index, async (signal) => {
		const files = commands
			? // Incus answers "not found" when no command output was ever recorded.
				await list<string>(index, signal).catch(() => [] as string[])
			: await list<string>(index, signal);
		return files.map(lastSegment).filter((name) => name !== "exec-output");
	});
	const [chosen, setChosen] = useState<string>();
	const [removing, setRemoving] = useState(false);
	const selected =
		(chosen && logs.data?.includes(chosen) ? chosen : undefined) ??
		logs.data?.[0];
	const path = selected
		? instancePath(instance, `${folder}/${encodeURIComponent(selected)}`)
		: "";
	const content = useLoad(path, (signal) =>
		path ? readText(path, signal) : Promise.resolve(""),
	);

	if (logs.error) return <Failure>{logs.error}</Failure>;
	if (!logs.data) return <Lines />;
	if (!selected)
		return (
			<Empty icon={LogsIcon}>
				{commands ? t("No command output was kept") : t("No logs yet")}
			</Empty>
		);
	return (
		<>
			<div className="flex items-center gap-2">
				<div className="min-w-0 max-w-md flex-1">
					<Select
						label={t("Log file")}
						value={selected}
						onChange={setChosen}
						options={logs.data.map((name) => ({ value: name, label: name }))}
					/>
				</div>
				<a className="control ml-auto" href={path} download={selected}>
					<DownloadIcon className="size-4 text-primary" />
					{t("Download")}
				</a>
				{(commands || isDeletable(selected)) && (
					<IconAction
						label={t("Delete {selected}", { selected })}
						icon={DeleteIcon}
						danger
						onClick={() => setRemoving(true)}
					/>
				)}
			</div>
			{content.error && <Failure>{content.error}</Failure>}
			{content.data === undefined && !content.error && <Lines />}
			{content.data === "" && (
				<Empty icon={LogsIcon}>{t("This log is empty")}</Empty>
			)}
			{content.data && <pre className="log">{content.data.slice(-SHOWN)}</pre>}
			{removing && (
				<ConfirmDialog
					title={t("Delete {selected}?", { selected })}
					submit={t("Delete")}
					onClose={() => setRemoving(false)}
					onConfirm={async () => {
						await run(path, { method: "DELETE" });
						setChosen(undefined);
						logs.refresh();
					}}
				>
					<p className="text-muted-foreground">
						{t("This log file is removed from the instance.")}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}

/** What the instance wrote on its console, which Incus buffers. */
function ConsoleLog({ instance }: { instance: LogTarget }) {
	const t = useT();
	const path = instancePath(instance, "/console");
	const { data, error, refresh } = useLoad(path, (signal) =>
		readText(path, signal),
	);
	const [clearing, setClearing] = useState(false);
	if (error) return <Failure>{error}</Failure>;
	if (data === undefined) return <Lines />;
	if (!data)
		return (
			<Empty
				icon={LogsIcon}
				action={
					instance.status === "Stopped" && <StartButton instance={instance} />
				}
			>
				{t("The console log is empty")}
			</Empty>
		);
	return (
		<>
			<div className="flex justify-end">
				<button
					type="button"
					className="control text-destructive!"
					onClick={() => setClearing(true)}
				>
					<DeleteIcon className="size-4" />
					{t("Clear")}
				</button>
			</div>
			<pre className="log">{data.slice(-SHOWN)}</pre>
			{clearing && (
				<ConfirmDialog
					title={t("Clear the console log?")}
					submit={t("Clear")}
					onClose={() => setClearing(false)}
					onConfirm={async () => {
						await run(path, { method: "DELETE" });
						refresh();
					}}
				>
					<p className="text-muted-foreground">
						{t("The buffered console output is erased.")}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}

export function LogsView({
	instance,
	view = "instance",
	onView,
}: {
	instance: LogTarget;
	view?: LogView;
	onView(view: LogView): void;
}) {
	const t = useT();
	return (
		<div className="space-y-3">
			<Segmented
				label={t("Log source")}
				value={view}
				onChange={onView}
				choices={[
					{ value: "instance", label: t("Instance") },
					{ value: "console", label: t("Console") },
					{ value: "commands", label: t("Commands") },
				]}
				className="mt-0! max-w-sm"
			/>
			{view === "console" ? (
				<ConsoleLog instance={instance} />
			) : (
				<LogFiles
					key={view}
					instance={instance}
					commands={view === "commands"}
				/>
			)}
		</div>
	);
}

export function InstanceLogs(props: {
	view?: LogView;
	onView(view: LogView): void;
}) {
	return <LogsView instance={useInstance().instance} {...props} />;
}
