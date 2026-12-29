// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { Failure, Field, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Copy, Drawer, Select, useDrawerGuard } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";
import { patchWarning, readWarning, type Warning } from "./api.ts";
import { EntityLink, formatTime } from "./parts.tsx";

const labels: Record<string, string> = {
	new: "New",
	acknowledged: "Acknowledged",
	resolved: "Resolved",
};

function statusOptions(current: string) {
	const known = ["new", "acknowledged"];
	const values = known.includes(current) ? known : [...known, current];
	return values.map((value) => ({
		value,
		label: labels[value] ?? value,
	}));
}

function StatusEditor({
	warning,
	onSaved,
}: {
	warning: Warning;
	onSaved(): void;
}) {
	const t = useT();
	const [status, setStatus] = useState(warning.status);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const changed = status !== warning.status;
	const persist = async () => {
		setBusy(true);
		setError(undefined);
		try {
			await patchWarning(warning.uuid, { status });
			onSaved();
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	useDrawerGuard(changed, persist);
	return (
		<form
			className="space-y-3 border-t pt-4"
			onSubmit={async (event) => {
				event.preventDefault();
				if (!changed) return;
				try {
					await persist();
				} catch {
					// The message stays beside the form and in the leave prompt.
				}
			}}
		>
			<Field label={t("Status")}>
				<Select
					label={t("Status")}
					value={status}
					onChange={setStatus}
					options={statusOptions(warning.status)}
				/>
			</Field>
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			{changed && (
				<button
					type="submit"
					disabled={busy}
					aria-busy={busy}
					className="control primary disabled:opacity-50"
				>
					<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
				</button>
			)}
		</form>
	);
}

function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div>
			<dt className="text-[13px] text-muted-foreground">{label}</dt>
			<dd className="mt-0.5 break-words">{children}</dd>
		</div>
	);
}

export function WarningDetail({
	warning,
	onClose,
	onChanged,
}: {
	warning: Warning;
	onClose(): void;
	onChanged(): void;
}) {
	const t = useT();
	const { data, error, refresh } = useLoad(
		`/1.0/warnings/${warning.uuid}`,
		(signal) => readWarning(warning.uuid, signal),
	);
	const detail = data ?? warning;
	return (
		<Drawer title={detail.type} open onClose={onClose}>
			<div className="space-y-4 text-sm">
				{error && <Failure>{error}</Failure>}
				{!data && !error && <Lines />}
				{detail.last_message && (
					<p className="whitespace-pre-wrap text-muted-foreground">
						{detail.last_message}
					</p>
				)}
				<dl className="space-y-3">
					<Row label={t("Severity")}>{detail.severity}</Row>
					<Row label={t("Status")}>
						{t(labels[detail.status] ?? detail.status)}
					</Row>
					<Row label={t("Entity")}>
						{detail.entity_url ? (
							<EntityLink path={detail.entity_url} />
						) : (
							t("None")
						)}
					</Row>
					{detail.project && <Row label={t("Project")}>{detail.project}</Row>}
					{detail.location && (
						<Row label={t("Location")}>{detail.location}</Row>
					)}
					<Row label={t("Count")}>
						<span className="tabular-nums">{detail.count}</span>
					</Row>
					<Row label={t("First seen")}>
						<span className="tabular-nums">
							{formatTime(detail.first_seen_at)}
						</span>
					</Row>
					<Row label={t("Last seen")}>
						<span className="tabular-nums">
							{formatTime(detail.last_seen_at)}
						</span>
					</Row>
					<Row label="UUID">
						<Copy value={detail.uuid} />
					</Row>
				</dl>
				{data && (
					<StatusEditor
						key={detail.status}
						warning={detail}
						onSaved={() => {
							refresh();
							onChanged();
						}}
					/>
				)}
			</div>
		</Drawer>
	);
}
