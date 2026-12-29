// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Select as BaseSelect } from "@base-ui/react/select";
import { useLocation } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { languages, locales, setLocale, useLocale, useT } from "@/i18n";
import {
	CheckMarkIcon,
	LanguageIcon,
	MoonIcon,
	SunIcon,
	SystemIcon,
} from "./icons";
import { setTheme, useTheme } from "./theme";

type Icon = ComponentType<{ className?: string }>;

interface Choice<T extends string> {
	value: T;
	label: string;
	icon?: Icon;
}

/** A quiet button naming the current choice, with the others in a list. */
function PreferenceMenu<T extends string>({
	label,
	icon: TriggerIcon,
	value,
	choices,
	onChange,
	side,
}: {
	label: string;
	icon: Icon;
	value: T;
	choices: Choice<T>[];
	onChange(value: T): void;
	side: "top" | "bottom" | "right";
}) {
	const current = choices.find((choice) => choice.value === value)?.label;
	return (
		<BaseSelect.Root
			modal={false}
			items={choices}
			value={value}
			onValueChange={(next) => next !== null && onChange(next as T)}
		>
			<BaseSelect.Trigger
				aria-label={label}
				title={label}
				className="preference-trigger"
			>
				<TriggerIcon className="size-[18px] shrink-0" />
				<span className="preference-label">{current}</span>
			</BaseSelect.Trigger>
			<BaseSelect.Portal>
				<BaseSelect.Positioner
					side={side}
					align="start"
					sideOffset={6}
					alignItemWithTrigger={false}
					className="z-70 outline-none"
				>
					<BaseSelect.Popup className="floating max-h-[min(20rem,var(--available-height))] min-w-[max(10rem,var(--anchor-width))] overflow-y-auto">
						<BaseSelect.List>
							{choices.map((choice) => (
								<BaseSelect.Item
									key={choice.value}
									value={choice.value}
									className="floating-item"
								>
									{choice.icon && (
										<choice.icon className="size-[18px] text-muted-foreground" />
									)}
									<BaseSelect.ItemText>{choice.label}</BaseSelect.ItemText>
									<BaseSelect.ItemIndicator className="ml-auto pl-4">
										<CheckMarkIcon className="size-4 text-primary" />
									</BaseSelect.ItemIndicator>
								</BaseSelect.Item>
							))}
						</BaseSelect.List>
					</BaseSelect.Popup>
				</BaseSelect.Positioner>
			</BaseSelect.Portal>
		</BaseSelect.Root>
	);
}

export function ThemeSwitch({
	collapsed,
}: {
	/** The narrow sidebar, where the lists open beside the buttons. */
	collapsed?: boolean;
}) {
	const t = useT();
	const theme = useTheme();
	const locale = useLocale();
	const { pathname } = useLocation();
	const side = collapsed
		? "right"
		: pathname.startsWith("/auth")
			? "bottom"
			: "top";
	const themes = [
		{ value: "light" as const, label: t("Light"), icon: SunIcon },
		{ value: "dark" as const, label: t("Dark"), icon: MoonIcon },
		{ value: "system" as const, label: t("System"), icon: SystemIcon },
	];
	return (
		<div className="sidebar-switches">
			<PreferenceMenu
				label={t("Theme")}
				icon={themes.find(({ value }) => value === theme)?.icon ?? SystemIcon}
				value={theme}
				choices={themes}
				onChange={setTheme}
				side={side}
			/>
			<span aria-hidden="true" className="preference-divider" />
			<PreferenceMenu
				label={t("Language")}
				icon={LanguageIcon}
				value={locale}
				choices={locales.map((value) => ({
					value,
					label: languages[value].name,
				}))}
				onChange={setLocale}
				side={side}
			/>
		</div>
	);
}
