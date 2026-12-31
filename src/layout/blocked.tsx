// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import { type ReactNode, useEffect, useState } from "react";

/** An action that cannot be done now: greyed, it says why when pointed at, focused or tapped. */
export function Blocked({
	reason,
	label,
	className = "control",
	children,
}: {
	reason: string;
	/** For a button that shows only an icon. */
	label?: string;
	className?: string;
	children: ReactNode;
}) {
	const [hovered, setHovered] = useState(false);
	const [tapped, setTapped] = useState(false);
	// A finger has nothing to move away, so the reason leaves by itself.
	useEffect(() => {
		if (!tapped) return;
		const timer = setTimeout(() => setTapped(false), 4000);
		return () => clearTimeout(timer);
	}, [tapped]);
	return (
		<Tooltip open={hovered || tapped} onOpenChange={setHovered}>
			<TooltipTrigger
				render={
					<button
						type="button"
						aria-disabled="true"
						aria-label={label ? `${label}. ${reason}` : undefined}
						className={`${className} blocked`}
						onClick={() => setTapped(true)}
					>
						{children}
						{!label && <span className="sr-only">. {reason}</span>}
					</button>
				}
			/>
			<TooltipContent side="bottom" data-tapped={tapped || undefined}>
				{reason}
			</TooltipContent>
		</Tooltip>
	);
}
