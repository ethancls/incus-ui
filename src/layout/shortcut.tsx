// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import { type ComponentProps, useEffect, useRef } from "react";
import { useT } from "@/i18n";
import { getPreference, usePreference } from "./preferences";

const mac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** A key such as "r", or "mod+b" for Command on a Mac and Control elsewhere. */
export function useShortcut(shortcut: string, action: () => void) {
	const latest = useRef(action);
	useEffect(() => {
		latest.current = action;
	});
	useEffect(() => {
		const modified = shortcut.startsWith("mod+");
		const key = shortcut.replace("mod+", "");
		const listen = (event: KeyboardEvent) => {
			const { target } = event;
			if (
				event.defaultPrevented ||
				event.key.toLowerCase() !== key ||
				event.repeat ||
				event.altKey ||
				(event.metaKey || event.ctrlKey) !== modified ||
				(!modified && getPreference("shortcuts") === "off") ||
				document.querySelector(
					'[aria-modal="true"], [role="dialog"][aria-modal]',
				) ||
				(!modified &&
					target instanceof HTMLElement &&
					target.closest("input, textarea, select, [contenteditable]"))
			)
				return;
			event.preventDefault();
			latest.current();
		};
		window.addEventListener("keydown", listen);
		return () => window.removeEventListener("keydown", listen);
	}, [shortcut]);
}

/** Puts the cursor in the search field of the page when "/" is pressed. */
export function useSearchKey() {
	const input = useRef<HTMLInputElement>(null);
	useShortcut("/", () => {
		input.current?.focus();
		input.current?.select();
	});
	return input;
}

/** The "/" at the end of a page's search field, gone once the field is in use. */
export function SearchKey() {
	const [shortcuts] = usePreference<"on" | "off">("shortcuts", "on", [
		"on",
		"off",
	]);
	if (shortcuts === "off") return null;
	return <kbd className="search-key">/</kbd>;
}

/** An icon button that shows its name and shortcut on hover. */
export function ShortcutButton({
	label,
	shortcut,
	onPress,
	className = "",
	...props
}: Omit<ComponentProps<"button">, "onClick"> & {
	label: string;
	shortcut: string;
	onPress(): void;
}) {
	const t = useT();
	useShortcut(shortcut, onPress);
	const text = t(label);
	return (
		<Tooltip>
			<TooltipTrigger
				type="button"
				aria-label={text}
				className={`icon-button ${className}`}
				onClick={onPress}
				{...props}
			/>
			<TooltipContent side="bottom">
				{text}
				<kbd className="font-sans opacity-60">
					{shortcut
						.replace("mod+", mac() ? "⌘" : "Ctrl ")
						.replace(/\w$/, (key) => key.toUpperCase())}
				</kbd>
			</TooltipContent>
		</Tooltip>
	);
}

/** Saves a form with Command or Control and S, as its Save button would. */
export function useSaveShortcut(
	form: { current: HTMLFormElement | null },
	dirty: boolean,
) {
	const latest = useRef({ form, dirty });
	useEffect(() => {
		latest.current = { form, dirty };
	});
	useEffect(() => {
		const listen = (event: KeyboardEvent) => {
			if (
				event.key.toLowerCase() !== "s" ||
				event.repeat ||
				event.altKey ||
				event.shiftKey ||
				!(event.metaKey || event.ctrlKey) ||
				!latest.current.dirty
			)
				return;
			event.preventDefault();
			latest.current.form.current?.requestSubmit();
		};
		window.addEventListener("keydown", listen);
		return () => window.removeEventListener("keydown", listen);
	}, []);
}

/** The shortcut drawn inside a Save button, on devices with a keyboard. */
export function SaveKey() {
	return (
		<kbd className="hidden h-5 items-center rounded-[5px] border border-current/25 px-1 font-sans text-[11px] leading-none opacity-75 pointer-fine:inline-flex">
			{mac() ? "⌘S" : "Ctrl S"}
		</kbd>
	);
}
