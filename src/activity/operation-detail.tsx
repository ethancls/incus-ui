// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { Failure, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Copy, Drawer } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";
import { Status } from "@/monitoring/panels";
import { cancelOperation, type Operation, readOperation } from "./api.ts";
import { EntityLink, formatDuration, formatTime } from "./parts.tsx";
import { hasFailed, isRunning } from "./stream.ts";

const targets = ({ resources }: Operation) => [
	...new Set(Object.values(resources ?? {}).flat()),
];

function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div>
			<dt className="text-[13px] text-muted-foreground">{label}</dt>
			<dd className="mt-0.5 break-words">{children}</dd>
		</div>
	);
}

export function OperationDetail({
	operation,
	onClose,
	onChanged,
}: {
	operation: Operation;
	onClose(): void;
	onChanged(): void;
}) {
	const t = useT();
	const url = `/1.0/operations/${encodeURIComponent(operation.id)}`;
	const { data, error, refresh } = useLoad(url, (signal) =>
		readOperation(operation.id, signal),
	);
	const [cancelling, setCancelling] = useState(false);
	const [cancelError, setCancelError] = useState<string>();
	const detail = data ?? operation;
	const running = isRunning(detail);
	const paths = targets(detail);
	const metadata = detail.metadata;
	const cancel = async () => {
		setCancelError(undefined);
		setCancelling(true);
		try {
			await cancelOperation(detail.id);
			refresh();
			onChanged();
		} catch (cause) {
			setCancelError(cause instanceof Error ? cause.message : String(cause));
		}
		setCancelling(false);
	};
	return (
		<Drawer
			title={detail.description || "Operation"}
			open
			onClose={onClose}
			actions={
				running &&
				detail.may_cancel && (
					<button
						type="button"
						className="control"
						disabled={cancelling}
						aria-busy={cancelling}
						onClick={() => void cancel()}
					>
						<BusyLabel busy={cancelling}>{t("Cancel")}</BusyLabel>
					</button>
				)
			}
		>
			<div className="space-y-4 text-sm">
				{error && <Failure>{error}</Failure>}
				{cancelError && <Failure>{cancelError}</Failure>}
				{!data && !error && <Lines />}
				<dl className="space-y-3">
					<Row label={t("Status")}>
						<span
							className={`flex items-center gap-2 ${hasFailed(detail) ? "text-destructive" : ""}`}
						>
							<Status status={detail.status} busy={running}>
								{detail.status}
							</Status>
							{hasFailed(detail) && detail.err && (
								<span className="whitespace-normal text-destructive">
									{detail.err}
								</span>
							)}
						</span>
					</Row>
					<Row label="ID">
						<Copy value={detail.id} />
					</Row>
					{detail.class && <Row label={t("Class")}>{detail.class}</Row>}
					{detail.project && <Row label={t("Project")}>{detail.project}</Row>}
					{detail.location && (
						<Row label={t("Location")}>{detail.location}</Row>
					)}
					<Row label={t("Started")}>
						<span className="tabular-nums">
							{formatTime(detail.created_at)}
						</span>
					</Row>
					<Row label={t("Updated")}>
						<span className="tabular-nums">
							{formatTime(detail.updated_at)}
						</span>
					</Row>
					<Row label={t("Duration")}>
						<span className="tabular-nums">
							{formatDuration(
								Date.parse(detail.updated_at) - Date.parse(detail.created_at),
							)}
						</span>
					</Row>
					<Row label={t("Targets")}>
						{paths.length ? (
							<span className="flex flex-wrap gap-2">
								{paths.map((path) => (
									<EntityLink key={path} path={path} />
								))}
							</span>
						) : (
							t("None")
						)}
					</Row>
				</dl>
				{metadata && Object.keys(metadata).length > 0 && (
					<div>
						<p className="mb-1 text-[13px] text-muted-foreground">
							{t("Metadata")}
						</p>
						<pre className="log max-h-80">
							{JSON.stringify(metadata, null, 2)}
						</pre>
					</div>
				)}
			</div>
		</Drawer>
	);
}
