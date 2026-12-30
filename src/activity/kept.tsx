// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { ConfirmDialog, Select } from "@/layout/controls";
import type { Retention } from "./history-api.ts";

/** From the shortest to the longest. */
const retentions: readonly { value: Retention; label: string }[] = [
	{ value: "7d", label: "7 days" },
	{ value: "30d", label: "30 days" },
	{ value: "90d", label: "90 days" },
];
const days = (retention: Retention) => Number.parseInt(retention, 10);

/** The row that says how long something is kept; keeping less asks first. */
export function Kept({
	value = "7d",
	loss,
	disabled,
	onChange,
}: {
	value?: Retention;
	/** What keeping less deletes; absent while nothing is kept yet. */
	loss?: string;
	disabled?: boolean;
	onChange(retention: Retention): void;
}) {
	const t = useT();
	const [shorter, setShorter] = useState<Retention>();
	return (
		<>
			<dt className="self-center text-muted-foreground">{t("Kept")}</dt>
			<dd>
				<Select
					label="Kept"
					options={retentions}
					value={value}
					disabled={disabled}
					onChange={(chosen) => {
						const next = chosen as Retention;
						if (loss && days(next) < days(value)) setShorter(next);
						else if (next !== value) onChange(next);
					}}
					className="max-w-36"
				/>
				{shorter && (
					<ConfirmDialog
						title={t("Keep less history?")}
						submit={t("Keep less")}
						onClose={() => setShorter(undefined)}
						onConfirm={() => onChange(shorter)}
					>
						<p className="text-sm text-muted-foreground">{loss}</p>
					</ConfirmDialog>
				)}
			</dd>
		</>
	);
}
