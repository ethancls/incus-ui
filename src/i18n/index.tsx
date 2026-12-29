// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
} from "react";
import { setPreference, usePreference } from "@/layout/preferences";
import type { MessageKey } from "./en";
import { fr } from "./fr";

/**
 * Every language of the interface. A new one needs its catalog and a line here:
 * the selector, the default choice and the lookup all read this list.
 */
export const languages = {
	en: { name: "English", messages: undefined },
	fr: { name: "Français", messages: fr },
} satisfies Record<
	string,
	{ name: string; messages: Record<MessageKey, string> | undefined }
>;

export type Locale = keyof typeof languages;
export const locales = Object.keys(languages) as Locale[];
export type TranslateParams = Record<
	string,
	string | number | boolean | undefined | null
>;
export type Translate = (
	key: MessageKey | (string & {}),
	params?: TranslateParams,
) => string;

/** Locale used when nothing has been chosen yet: the browser's, or English. */
export function defaultLocale(): Locale {
	if (typeof navigator === "undefined") return "en";
	const wanted = (navigator.language ?? "").toLowerCase().split("-")[0];
	return locales.find((locale) => locale === wanted) ?? "en";
}

let activeLocale: Locale = defaultLocale();

export const getLocale = (): Locale => activeLocale;

function translateFor(
	locale: Locale,
	key: string,
	params?: TranslateParams,
): string {
	const template = languages[locale].messages?.[key as MessageKey] ?? key;
	if (!params) return template;
	return template.replace(/\{(\w+)\}/g, (match, name: string) => {
		const value = params[name];
		return value === undefined || value === null ? match : String(value);
	});
}

/** Translates outside React; subscribers re-render through the provider. */
export function translate(key: string, params?: TranslateParams): string {
	return translateFor(activeLocale, key, params);
}

export function setLocale(locale: Locale): void {
	activeLocale = locale;
	setPreference("locale", locale === defaultLocale() ? undefined : locale);
}

const LocaleContext = createContext<Locale>("en");

export function I18nProvider({ children }: { children: ReactNode }) {
	const [locale] = usePreference<Locale>("locale", defaultLocale(), locales);
	activeLocale = locale;
	useEffect(() => {
		document.documentElement.lang = locale;
	}, [locale]);
	return (
		<LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
	);
}

export function useLocale(): Locale {
	return useContext(LocaleContext);
}

/** Returns the translator and subscribes the component to locale changes. */
export function useT(): Translate {
	const locale = useLocale();
	return useCallback(
		(key: string, params?: TranslateParams) =>
			translateFor(locale, key, params),
		[locale],
	);
}

export function formatNumber(
	value: number,
	options?: Intl.NumberFormatOptions,
): string {
	return new Intl.NumberFormat(getLocale(), options).format(value);
}

export function formatDateTime(
	value: Date | number | string,
	options?: Intl.DateTimeFormatOptions,
): string {
	return new Intl.DateTimeFormat(getLocale(), options).format(new Date(value));
}

export function formatDate(
	value: Date | number | string,
	options?: Intl.DateTimeFormatOptions,
): string {
	return new Date(value).toLocaleDateString(getLocale(), options);
}

export function formatTime(
	value: Date | number | string,
	options?: Intl.DateTimeFormatOptions,
): string {
	return new Date(value).toLocaleTimeString(getLocale(), options);
}

const statusMessages: Record<string, MessageKey> = {
	Running: "Running",
	Stopped: "Stopped",
	Frozen: "Frozen",
	Error: "Error",
	Failure: "Failure",
	Online: "Online",
	Offline: "Offline",
	Success: "Success",
	Pending: "Pending",
	Ready: "Ready",
	Creating: "Creating",
	Starting: "Starting",
	Stopping: "Stopping",
	Restarting: "Restarting",
	Freezing: "Freezing",
	Thawing: "Thawing",
	Migrating: "Migrating",
	Evacuated: "Evacuated",
	Disabled: "Disabled",
	Created: "Created",
	Started: "Started",
	Active: "Active",
	Inactive: "Inactive",
	Unknown: "Unknown",
	Locked: "Locked",
	Unlocked: "Unlocked",
	Enabled: "Enabled",
	Suspended: "Suspended",
	Paused: "Paused",
	Resuming: "Resuming",
	Aborting: "Aborting",
	Aborted: "Aborted",
	Cancelling: "Cancelling",
	Cancelled: "Cancelled",
	Deleting: "Deleting",
	Copying: "Copying",
	Moving: "Moving",
	Restoring: "Restoring",
	Updating: "Updating",
	Refreshing: "Refreshing",
	Renaming: "Renaming",
	Rebuilding: "Rebuilding",
	new: "New",
	acknowledged: "Acknowledged",
	resolved: "Resolved",
};

/** Translates a known Incus status word; anything else is shown as served. */
export function statusLabel(status: string): string {
	const key = statusMessages[status];
	return key ? translate(key) : status;
}
