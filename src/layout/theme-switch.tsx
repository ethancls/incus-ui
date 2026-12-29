// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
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
}: {
	label: string;
	icon: Icon;
	value: T;
	choices: Choice<T>[];
	onChange(value: T): void;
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
					side="top"
					align="start"
					sideOffset={6}
					alignItemWithTrigger={false}
					className="z-70 outline-none"
				>
					<BaseSelect.Popup className="floating max-h-[min(20rem,var(--available-height))] min-w-40 overflow-y-auto">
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

/** The choices laid out in place, with a line that slides under the one in use. */
function InlineChoices<T extends string>({
	label,
	value,
	choices,
	onChange,
	icons,
}: {
	label: string;
	value: T;
	choices: Choice<T>[];
	onChange(value: T): void;
	/** Names the choices by their icons alone, with the name kept for screen readers. */
	icons?: boolean;
}) {
	return (
		<RadioGroup
			aria-label={label}
			value={value}
			onValueChange={(next) => {
				if (typeof next === "string") onChange(next as T);
			}}
			className={`flex items-center ${icons ? "gap-2.5" : "gap-3"}`}
		>
			{choices.map((choice) => {
				const active = choice.value === value;
				return (
					<Radio.Root
						key={choice.value}
						value={choice.value}
						aria-label={icons ? choice.label : undefined}
						title={icons ? choice.label : undefined}
						className={`relative inline-flex cursor-pointer items-center gap-1.5 pb-1 text-[13px] outline-none transition-colors duration-150 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/60 ${active ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
					>
						{choice.icon && (
							<choice.icon
								className={`shrink-0 ${icons ? "size-4" : "size-[15px]"}`}
							/>
						)}
						{!icons && choice.label}
						<span
							aria-hidden="true"
							className={`absolute inset-x-0 bottom-0 h-px origin-center bg-primary transition-transform duration-200 ${active ? "scale-x-100" : "scale-x-0"}`}
						/>
					</Radio.Root>
				);
			})}
		</RadioGroup>
	);
}

export function ThemeSwitch() {
	const t = useT();
	const theme = useTheme();
	const locale = useLocale();
	const { pathname } = useLocation();
	const themes = [
		{ value: "light" as const, label: t("Light"), icon: SunIcon },
		{ value: "dark" as const, label: t("Dark"), icon: MoonIcon },
		{ value: "system" as const, label: t("System"), icon: SystemIcon },
	];
	const offered = locales.map((value) => ({
		value,
		label: languages[value].name,
	}));
	// Sign-in pages show every choice in place, with no list to open.
	if (pathname.startsWith("/auth"))
		return (
			<div className="sidebar-switches items-center gap-5">
				<InlineChoices
					label={t("Theme")}
					value={theme}
					choices={themes}
					onChange={setTheme}
					icons
				/>
				<span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
				<InlineChoices
					label={t("Language")}
					value={locale}
					choices={offered}
					onChange={setLocale}
				/>
			</div>
		);
	return (
		<div className="sidebar-switches">
			<PreferenceMenu
				label={t("Theme")}
				icon={themes.find(({ value }) => value === theme)?.icon ?? SystemIcon}
				value={theme}
				choices={themes}
				onChange={setTheme}
			/>
			<PreferenceMenu
				label={t("Language")}
				icon={LanguageIcon}
				value={locale}
				choices={offered}
				onChange={setLocale}
			/>
		</div>
	);
}
