// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { CheckIcon, CopyIcon, EyeIcon, HideIcon } from "@/layout/icons";

const DOTS = "••••••••••••";

/** A secret key stays hidden until asked for; copying takes its real value. */
export function SecretValue({ value }: { value: string }) {
	const t = useT();
	const [shown, setShown] = useState(false);
	const [copied, setCopied] = useState(false);
	const [failed, setFailed] = useState(false);
	const label = shown ? t("Hide secret key") : t("Show secret key");
	const copy = () => {
		setFailed(false);
		void navigator.clipboard.writeText(value).then(
			() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 1400);
			},
			() => setFailed(true),
		);
	};
	return (
		<div className="min-w-0">
			<p className="mb-1 text-[13px] text-muted-foreground">
				{t("Secret key")}
			</p>
			<div className="flex min-h-9 items-center gap-1">
				<span
					className={`ident min-w-0 break-all ${shown ? "" : "text-muted-foreground tracking-[0.25em]"}`}
				>
					{shown ? value : DOTS}
				</span>
				<Hint text={label}>
					<button
						type="button"
						aria-label={label}
						aria-pressed={shown}
						className="icon-button size-9! shrink-0 pointer-coarse:size-11!"
						onClick={() => setShown(!shown)}
					>
						{shown ? (
							<HideIcon className="size-4" />
						) : (
							<EyeIcon className="size-4" />
						)}
					</button>
				</Hint>
				<Hint text={copied ? t("Copied") : t("Copy secret key")}>
					<button
						type="button"
						aria-label={t("Copy secret key")}
						className="icon-button size-9! shrink-0 pointer-coarse:size-11!"
						onClick={copy}
					>
						{copied ? (
							<CheckIcon className="size-4 text-(--positive-text)" />
						) : (
							<CopyIcon className="size-4" />
						)}
					</button>
				</Hint>
			</div>
			{failed && (
				<p role="alert" className="mt-1 text-[13px] text-destructive">
					{t("The secret could not be copied.")}
				</p>
			)}
		</div>
	);
}
