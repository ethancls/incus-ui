// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Terminal } from "@xterm/xterm";
import { type RefObject, useCallback, useRef, useState } from "react";
import { useT } from "@/i18n";
import { Glyph } from "@/layout/controls";

const arrows = [
	{ code: "A", glyph: "up", label: "Up arrow" },
	{ code: "B", glyph: "falling", label: "Down arrow" },
	{ code: "D", glyph: "back", label: "Left arrow" },
	{ code: "C", glyph: "forward", label: "Right arrow" },
] as const;

/** The keys a touch keyboard lacks, with a Ctrl that holds for the next key. */
export function useTerminalKeys(terminal: RefObject<Terminal | undefined>) {
	const [ctrl, setCtrl] = useState(false);
	const held = useRef(false);
	const hold = useCallback((value: boolean) => {
		held.current = value;
		setCtrl(value);
	}, []);
	/** What to send for typed input. */
	const apply = useCallback(
		(input: string) => {
			// Longer input is a paste or the terminal answering the shell.
			if (!held.current || input.length !== 1) return input;
			hold(false);
			const code = input.toUpperCase().charCodeAt(0);
			// Ctrl with @ to _ is the matching control byte.
			return code >= 64 && code <= 95 ? String.fromCharCode(code - 64) : input;
		},
		[hold],
	);
	return {
		ctrl,
		apply,
		toggleCtrl: () => hold(!held.current),
		press: (bytes: string) => terminal.current?.input(bytes),
		arrow(code: string) {
			const current = terminal.current;
			if (!current) return;
			if (held.current) {
				hold(false);
				current.input(`\x1b[1;5${code}`);
			} else
				current.input(
					`\x1b${current.modes.applicationCursorKeysMode ? "O" : "["}${code}`,
				);
		},
	};
}

export function TerminalKeys({
	ctrl,
	toggleCtrl,
	press,
	arrow,
}: Omit<ReturnType<typeof useTerminalKeys>, "apply">) {
	const t = useT();
	return (
		<div
			role="toolbar"
			aria-label={t("Terminal keys")}
			className="hidden shrink-0 gap-2 overflow-x-auto pb-[env(safe-area-inset-bottom,0px)] pointer-coarse:flex"
			// Keeps the focus, and so the keyboard, on the terminal.
			onMouseDown={(event) => event.preventDefault()}
		>
			<button type="button" className="control" onClick={() => press("\x1b")}>
				Esc
			</button>
			<button type="button" className="control" onClick={() => press("\t")}>
				Tab
			</button>
			<button
				type="button"
				className="control aria-pressed:bg-muted! aria-pressed:text-(--primary-text)!"
				aria-pressed={ctrl}
				onClick={toggleCtrl}
			>
				Ctrl
			</button>
			{arrows.map(({ code, glyph, label }) => (
				<button
					key={code}
					type="button"
					className="control min-w-11 justify-center"
					aria-label={t(label)}
					onClick={() => arrow(code)}
				>
					<Glyph name={glyph} />
				</button>
			))}
			<button
				type="button"
				className="control whitespace-nowrap"
				onClick={() => press("\x03")}
			>
				Ctrl+C
			</button>
		</div>
	);
}
