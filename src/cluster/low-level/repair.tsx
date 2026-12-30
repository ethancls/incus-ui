// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { type InstanceDetail, instancePath, json, run } from "@/instance/api";
import { ConfirmDialog } from "@/layout/controls";

const actions = [
	{
		action: "rebuild-nvram",
		label: "Reset UEFI variables",
		effect: "Every variable goes back to its default.",
	},
	{
		action: "discard-bitmaps",
		label: "Discard dirty bitmaps",
		effect: "The next incremental backup copies everything.",
	},
	{
		action: "rebuild-config-volume",
		label: "Rebuild configuration volume",
		effect: "The configuration volume is formatted and filled again.",
	},
];

export function Repair({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const [open, setOpen] = useState<(typeof actions)[number]>();
	return (
		<>
			<div className="flex flex-wrap gap-2">
				{actions.map((item) => (
					<button
						key={item.action}
						type="button"
						className="control"
						onClick={() => setOpen(item)}
					>
						{t(item.label)}
					</button>
				))}
			</div>
			{open && (
				<ConfirmDialog
					title={t("{label}?", { label: t(open.label) })}
					submit={t("Run")}
					onClose={() => setOpen(undefined)}
					onConfirm={() =>
						run(
							instancePath(instance, "/debug/repair"),
							json("POST", { action: open.action }),
						)
					}
				>
					<p className="text-muted-foreground">{t(open.effect)}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
