// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Checkbox } from "./controls";
import { PageHeader } from "./page-header";
import { Group, Groups, Row } from "./pairs";
import { usePreference } from "./preferences";
import { shortcutLabel } from "./shortcut";

const shortcuts = [
	{ label: "New", shortcut: "n" },
	{ label: "Refresh", shortcut: "r" },
	{ label: "Search this page", shortcut: "/" },
	{ label: "Toggle navigation", shortcut: "mod+b" },
	{ label: "Search everywhere", shortcut: "mod+k" },
	{ label: "Save", shortcut: "mod+s" },
] as const;

const keyClass = "rounded-[4px] border px-1.5 font-sans text-xs leading-4";

export function ShortcutsPage() {
	const t = useT();
	const [singleKeys, setSingleKeys] = usePreference<"on" | "off">(
		"shortcuts",
		"on",
		["on", "off"],
	);
	return (
		<>
			<PageHeader title={t("Keyboard shortcuts")} />
			<div className="space-y-4">
				<Groups>
					<Group title={t("Shortcuts")}>
						{shortcuts.map(({ label, shortcut }) => (
							<Row key={label} label={t(label)}>
								<kbd className={keyClass}>{shortcutLabel(shortcut)}</kbd>
							</Row>
						))}
						<Row label={t("Close or go back")}>
							<kbd className={keyClass}>{t("Esc")}</kbd>
						</Row>
					</Group>
					<Group title={t("Options")}>
						<Row label={t("Single-key shortcuts")}>
							<Checkbox
								label="Single-key shortcuts"
								hideLabel
								checked={singleKeys !== "off"}
								onChange={(checked) => setSingleKeys(checked ? "on" : "off")}
							/>
						</Row>
					</Group>
				</Groups>
			</div>
		</>
	);
}
