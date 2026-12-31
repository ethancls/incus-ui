// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { UploadIcon } from "@/layout/icons";

/** A visible label above one control, which carries its own accessible name. */
export function Labelled({
	label,
	info,
	children,
}: {
	label: string;
	info?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="field min-w-0">
			<span className="mb-1 flex items-center gap-1 text-[13px] text-muted-foreground">
				{label}
				{info}
			</span>
			{children}
		</div>
	);
}

/** A drop area that stands in for the browser's file control. */
export function DropFile({ name, label }: { name: string; label: string }) {
	const t = useT();
	const [file, setFile] = useState<string>();
	return (
		<Labelled label={label}>
			<label className="relative flex h-16 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-muted-foreground transition-colors hover:bg-(--hover) hover:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/60">
				<UploadIcon className="size-4 shrink-0" />
				<span className="truncate">{file ?? t("Drop a file or browse")}</span>
				<input
					type="file"
					name={name}
					required
					aria-label={label}
					className="absolute inset-0 cursor-pointer opacity-0"
					onChange={(event) => setFile(event.target.files?.[0]?.name)}
				/>
			</label>
		</Labelled>
	);
}
