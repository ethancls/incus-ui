// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type RefObject, useLayoutEffect, useState } from "react";

/** Kept between the toasts and what they stay clear of, and from the edge of the screen. */
const GAP = 8;
const MARGIN = 12;

/** Narrow or under a finger, fixed things and a keyboard sit where the toasts go. */
const QUERY = "(max-width: 63.99rem), (pointer: coarse)";

export interface Span {
	top: number;
	bottom: number;
}

/** The lowest stretch of the screen that is free and holds `need`, or else the tallest one. */
export function freeSpan(
	screen: Span,
	obstacles: readonly Span[],
	need: number,
): Span {
	const free: Span[] = [];
	let bottom = screen.bottom;
	for (const item of [...obstacles].sort((a, b) => b.bottom - a.bottom)) {
		if (item.bottom + GAP < bottom)
			free.push({ top: Math.max(screen.top, item.bottom + GAP), bottom });
		bottom = Math.min(bottom, item.top - GAP);
	}
	if (bottom > screen.top) free.push({ top: screen.top, bottom });
	const size = (span: Span) => span.bottom - span.top;
	return (
		free.find((span) => size(span) >= need) ??
		free.sort((a, b) => size(b) - size(a))[0] ??
		screen
	);
}

/** What is typed in: the field, or for a terminal the textarea it keeps on its cursor. */
const FIELD =
	"textarea, select, [contenteditable=true], input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=file])";

const OPEN_WINDOW =
	':is(.drawer, .dialog-window, .app-sidebar[data-mobile="true"]):not([data-ending-style])';

function measure(stack: HTMLElement, need: number) {
	const view = window.visualViewport;
	const safe =
		Number.parseFloat(
			getComputedStyle(stack).getPropertyValue("--safe-bottom"),
		) || 0;
	const screen = {
		top: (view?.offsetTop ?? 0) + GAP,
		bottom:
			Math.min(
				view ? view.offsetTop + view.height : window.innerHeight,
				window.innerHeight - safe,
			) - MARGIN,
	};
	const { left, right } = stack.getBoundingClientRect();
	// Behind an open window, nothing can be pressed.
	const scope = [...document.querySelectorAll(OPEN_WINDOW)].at(-1) ?? document;
	const kept = [...scope.querySelectorAll("[data-keep-clear]")];
	const field = document.activeElement;
	if (field?.matches(FIELD)) kept.push(field);
	const obstacles = kept
		.map((element) => element.getBoundingClientRect())
		.filter(
			(box) =>
				box.height > 0 &&
				box.right > left &&
				box.left < right &&
				box.bottom > screen.top &&
				box.top < screen.bottom + MARGIN,
		);
	const span = freeSpan(screen, obstacles, need);
	return {
		bottom: Math.round(window.innerHeight - span.bottom),
		room: Math.round(span.bottom - span.top),
	};
}

/**
 * Where the toasts fit on a phone or a tablet, measured while they show. Elements marked
 * `data-keep-clear` and the field being typed in are never covered.
 */
export function useToastRoom(
	stack: RefObject<HTMLElement | null>,
	need: number,
	shown: boolean,
) {
	const [place, setPlace] = useState<{ bottom: number; room: number }>();
	useLayoutEffect(() => {
		const media = window.matchMedia?.(QUERY);
		if (!shown || !media) return;
		let frame = 0;
		const update = () => {
			frame = 0;
			const next =
				media.matches && stack.current
					? measure(stack.current, need)
					: undefined;
			setPlace((last) =>
				last?.bottom === next?.bottom && last?.room === next?.room
					? last
					: next,
			);
		};
		const soon = () => {
			frame ||= requestAnimationFrame(update);
		};
		const moves = [
			"scroll",
			"focusin",
			"focusout",
			"input",
			"transitionend",
			"animationend",
		];
		for (const name of moves) document.addEventListener(name, soon, true);
		const view = window.visualViewport;
		view?.addEventListener("resize", soon);
		view?.addEventListener("scroll", soon);
		window.addEventListener("resize", soon);
		const changes = new MutationObserver(soon);
		changes.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
		});
		update();
		return () => {
			cancelAnimationFrame(frame);
			for (const name of moves) document.removeEventListener(name, soon, true);
			view?.removeEventListener("resize", soon);
			view?.removeEventListener("scroll", soon);
			window.removeEventListener("resize", soon);
			changes.disconnect();
		};
	}, [stack, need, shown]);
	return shown ? place : undefined;
}
