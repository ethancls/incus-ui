// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { setLocale, useLocale, useT } from "@/i18n";
import { Segmented } from "./controls";
import { MoonIcon, SunIcon, SystemIcon } from "./icons";
import { setTheme, useTheme } from "./theme";

export function ThemeSwitch() {
	const t = useT();
	const theme = useTheme();
	const locale = useLocale();
	const themes = [
		{ value: "light" as const, label: t("Light"), icon: SunIcon },
		{ value: "dark" as const, label: t("Dark"), icon: MoonIcon },
		{ value: "system" as const, label: t("System"), icon: SystemIcon },
	];
	const languages = [
		{ value: "en" as const, label: "English", short: "EN" },
		{ value: "fr" as const, label: "Français", short: "FR" },
	];
	return (
		<div className="sidebar-switches">
			<Segmented
				label={t("Theme")}
				value={theme}
				choices={themes}
				onChange={setTheme}
			/>
			<Segmented
				label={t("Language")}
				value={locale}
				choices={languages}
				onChange={setLocale}
				className="locale-switch"
			/>
		</div>
	);
}
