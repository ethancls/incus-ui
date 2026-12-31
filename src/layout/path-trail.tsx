// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Fragment } from "react";
import { useT } from "@/i18n";

/** The folders leading to one, one step per segment; the last stays a button so the folder can be reread. */
export function PathTrail({
	path,
	onOpen,
}: {
	path: string;
	onOpen(target: string): void;
}) {
	const t = useT();
	const parts = path.split("/").filter(Boolean);
	const root = parts.length === 0;
	const trail = root
		? "text-foreground font-medium"
		: "text-muted-foreground hover:text-foreground";
	return (
		<nav
			aria-label={t("Path")}
			className="gives-way flex min-w-0 max-w-full flex-wrap items-center text-sm"
		>
			<button
				type="button"
				className={`row inline-flex h-9 shrink-0 items-center justify-center px-2 pointer-coarse:h-11 ${trail}`}
				aria-current={root ? "page" : undefined}
				onClick={() => onOpen("/")}
			>
				/
			</button>
			{parts.map((part, index) => {
				const last = index === parts.length - 1;
				const target = `/${parts.slice(0, index + 1).join("/")}`;
				return (
					<Fragment key={target}>
						{index > 0 && (
							<span aria-hidden="true" className="text-(--faint)">
								/
							</span>
						)}
						<button
							type="button"
							className={`row inline-flex h-9 min-w-0 max-w-full items-center break-all px-2 pointer-coarse:h-11 ${
								last
									? "text-foreground font-medium"
									: "text-muted-foreground hover:text-foreground"
							}`}
							aria-current={last ? "page" : undefined}
							onClick={() => onOpen(target)}
						>
							{part}
						</button>
					</Fragment>
				);
			})}
		</nav>
	);
}
