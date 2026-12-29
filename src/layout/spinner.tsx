// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { useT } from "@/i18n";

/** Box and line width in pixels. */
const sizes = {
	xs: [12, 1.5],
	sm: [16, 2],
	md: [20, 2],
	lg: [24, 2.5],
	xl: [32, 3],
} as const;

export type SpinnerSize = keyof typeof sizes;

/** The arc drawn at three scales, in multiples of the line width. */
const layers = [
	{ width: 4, blur: 1.6, opacity: 0.32, arc: 110, trailing: 22 },
	{ width: 2, blur: 0.6, opacity: 0.6, arc: 200, trailing: 9 },
	{ width: 1, blur: 0, opacity: 1, arc: 290, trailing: 0 },
];

/** An orbiting light in the current colour. Pass `decorative` where something else already says it is busy. */
export function Spinner({
	size = "md",
	track = true,
	decorative = false,
	className = "",
}: {
	size?: SpinnerSize;
	track?: boolean;
	decorative?: boolean;
	className?: string;
}) {
	const t = useT();
	const [box, line] = sizes[size];
	const radius = box / 2 - line / 2;
	return (
		<span
			className={`spinner ${className}`}
			style={{ width: box, height: box }}
			{...(decorative
				? { "aria-hidden": true }
				: { role: "progressbar", "aria-label": t("Loading") })}
		>
			{track && (
				<span
					className="spinner-track"
					style={{ borderWidth: line }}
					aria-hidden="true"
				/>
			)}
			<span className="spinner-orbit" aria-hidden="true">
				{layers.map((layer) => {
					const half = (line * layer.width) / 2;
					const blur = line * layer.blur;
					const inner = radius - half;
					const outer = radius + half;
					const mask = `radial-gradient(circle, transparent ${inner - 0.5}px, #000 ${inner + 0.5}px, #000 ${outer - 0.5}px, transparent ${outer + 0.5}px)`;
					return (
						// The blur sits on the parent, or the mask would clip it.
						<span
							key={layer.width}
							style={{
								inset: box / 2 - outer - blur,
								opacity: layer.opacity,
								filter: blur ? `blur(${blur}px)` : undefined,
							}}
						>
							<span
								style={{
									inset: blur,
									borderRadius: "50%",
									background: `conic-gradient(from ${-layer.trailing}deg, transparent ${360 - layer.arc}deg, currentColor 360deg)`,
									maskImage: mask,
								}}
							/>
						</span>
					);
				})}
				<span
					className="spinner-head"
					style={{ width: line, height: line, marginLeft: -line / 2 }}
				/>
			</span>
		</span>
	);
}

/** A button label that gives its place to the spinner while busy, keeping the width and the name. */
export function BusyLabel({
	busy,
	children,
}: {
	busy: boolean;
	children: ReactNode;
}) {
	return (
		<span className="inline-grid place-items-center *:[grid-area:1/1]">
			<span className={busy ? "opacity-0" : undefined}>{children}</span>
			{busy && <Spinner size="sm" decorative />}
		</span>
	);
}
