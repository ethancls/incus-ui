// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";

/** The space between two cards, in rem. */
const GAP = 0.75;
/** An open card takes this many columns, or the whole row when there are not more. */
const OPEN = 3;

const motion: KeyframeAnimationOptions = {
	duration: 380,
	easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};

interface Shot {
	opening: string;
	cards: Map<string, { card: DOMRect; logo?: DOMRect; open: boolean }>;
}

const logoOf = (card: HTMLElement) =>
	card.querySelector<HTMLElement>(".image-logo");

/**
 * Lays cards out in as many columns as fit their narrowest width in rem, opens one in its own place, and moves every card
 * from where it was to where it goes.
 */
export function useGallery(narrowest: number) {
	const grid = useRef<HTMLDivElement>(null);
	const glow = useRef<HTMLDivElement>(null);
	const shot = useRef<Shot>(undefined);
	const [columns, setColumns] = useState(4);

	useLayoutEffect(() => {
		const node = grid.current;
		if (!node) return;
		const measure = () => {
			const rem = Number.parseFloat(
				getComputedStyle(document.documentElement).fontSize,
			);
			// A form kept hidden has no width to lay out.
			if (!node.clientWidth || !rem) return;
			setColumns(
				Math.max(
					2,
					Math.floor((node.clientWidth / rem + GAP) / (narrowest + GAP)),
				),
			);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	}, [narrowest]);

	/** Notes where everything is, just before a card opens. */
	const before = (opening: string) => {
		const node = grid.current;
		if (!node) return;
		const cards: Shot["cards"] = new Map();
		for (const card of node.querySelectorAll<HTMLElement>("[data-card]"))
			cards.set(card.dataset.card ?? "", {
				card: card.getBoundingClientRect(),
				logo: logoOf(card)?.getBoundingClientRect(),
				open: card.dataset.open !== undefined,
			});
		shot.current = { opening, cards };
	};

	// Runs after every render: only one that follows `before` has something to move.
	useLayoutEffect(() => {
		const node = grid.current;
		const from = shot.current;
		shot.current = undefined;
		if (!node || !from) return;
		const opened = [...node.querySelectorAll<HTMLElement>("[data-card]")];
		const target = opened.find((card) => card.dataset.card === from.opening);
		const still =
			!node.animate ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (!still) {
			for (const card of opened) {
				const old = from.cards.get(card.dataset.card ?? "");
				if (old) move(card, old);
			}
		}
		target?.scrollIntoView?.({
			block: "nearest",
			behavior: still ? "auto" : "smooth",
		});
	});

	/** Where the card at `index` opens: on its own row, pulled left when the row is too short. */
	const place = (index: number): CSSProperties => {
		const span = Math.min(OPEN, columns);
		const start = Math.min(index % columns, columns - span) + 1;
		return {
			gridColumn: `${start} / span ${span}`,
			gridRow: `${Math.floor(index / columns) + 1} / span ${span < columns ? 2 : 1}`,
		};
	};

	return { grid, glow, columns, place, before };
}

function move(
	card: HTMLElement,
	old: { card: DOMRect; logo?: DOMRect; open: boolean },
) {
	const now = card.getBoundingClientRect();
	const x = old.card.left - now.left;
	const y = old.card.top - now.top;
	const open = card.dataset.open !== undefined;
	if (open === old.open) {
		if (x || y)
			card.animate(
				[{ translate: `${x}px ${y}px` }, { translate: "0 0" }],
				motion,
			);
		return;
	}
	// The box grows by its edges, so that its corners and its border keep their shape.
	card.querySelector(".image-surface")?.animate(
		[
			{
				inset: `${y}px ${now.right - old.card.right}px ${now.bottom - old.card.bottom}px ${x}px`,
			},
			{ inset: "0px" },
		],
		motion,
	);
	const logo = logoOf(card);
	if (logo && old.logo) {
		const to = logo.getBoundingClientRect();
		logo.animate(
			[
				{
					transform: `translate(${old.logo.left - to.left}px, ${old.logo.top - to.top}px) scale(${old.logo.width / to.width})`,
				},
				{ transform: "none" },
			],
			motion,
		);
	}
	for (const part of card.querySelectorAll("[data-words], [data-detail]"))
		part.animate(
			[
				{ opacity: 0, translate: "0 6px" },
				{ opacity: 1, translate: "0 0" },
			],
			{
				duration: 240,
				delay: open ? 110 : 60,
				easing: "ease-out",
				fill: "backwards",
			},
		);
}
