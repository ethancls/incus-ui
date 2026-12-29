// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { MoonIcon, SunIcon, SystemIcon } from "./icons";
import { setTheme, type ThemeChoice, useTheme } from "./theme";

const choices: { value: ThemeChoice; label: string; icon: typeof SunIcon }[] = [
	{ value: "light", label: "Light", icon: SunIcon },
	{ value: "dark", label: "Dark", icon: MoonIcon },
	{ value: "system", label: "System", icon: SystemIcon },
];

export function ThemeSwitch() {
	const theme = useTheme();
	const active = choices.findIndex(({ value }) => value === theme);
	return (
		<fieldset
			className="theme-switch"
			style={{ "--active": active } as React.CSSProperties}
		>
			<legend className="sr-only">Theme</legend>
			{choices.map(({ value, label, icon: Icon }) => (
				<label key={value}>
					<input
						type="radio"
						name="theme"
						className="sr-only"
						checked={theme === value}
						onChange={() => setTheme(value)}
					/>
					<Icon className="size-4" />
					<span className="sr-only">{label}</span>
				</label>
			))}
		</fieldset>
	);
}
