// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Hint } from "./controls";
import { CheckIcon, CopyIcon, EyeIcon, HideIcon } from "./icons";
import { notifyFailure } from "./toast";

const DOTS = "••••••••••••";

const names =
	/pass(word|wd|phrase)|token|secret|credential|hmac|[._-]key$|private/i;
const harmless = /expir|fingerprint|public/i;
const texts =
	/(passw|secret|token|api[_-]?key|credential)[\w-]*["']?\s*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY|:\/\/[^/\s:@]+:[^/\s@]+@/i;

/** Whether a configuration key holds something to hide until it is asked for. */
export const isSecret = (key: string, value: string) =>
	value !== "" &&
	((names.test(key) && !harmless.test(key)) || texts.test(value));

/** A value hidden until asked for; copying takes the real one. */
export function Secret({
	name,
	value,
	onShow,
}: {
	/** What it is, for the buttons. */
	name: string;
	value: string;
	/** Shows it some other way, such as in a field. */
	onShow?(): void;
}) {
	const t = useT();
	const [shown, setShown] = useState(false);
	const [copied, setCopied] = useState(false);
	const label = t(shown ? "Hide {value}" : "Show {value}", { value: name });
	const copy = () => {
		void navigator.clipboard.writeText(value).then(
			() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 1400);
			},
			(cause) =>
				notifyFailure(t("Could not copy {value}", { value: name }), cause),
		);
	};
	const button = "icon-button size-9! shrink-0 pointer-coarse:size-11!";
	return (
		<div className="min-w-0">
			<div className="flex min-h-9 items-center gap-1">
				<span
					className={`ident min-w-0 wrap-anywhere whitespace-pre-wrap ${shown ? "" : "text-muted-foreground tracking-[0.25em]"}`}
				>
					{shown ? value : DOTS}
				</span>
				<Hint text={label}>
					<button
						type="button"
						aria-label={label}
						aria-pressed={onShow ? undefined : shown}
						className={button}
						onClick={onShow ?? (() => setShown(!shown))}
					>
						{shown ? (
							<HideIcon className="size-4" />
						) : (
							<EyeIcon className="size-4" />
						)}
					</button>
				</Hint>
				<Hint text={copied ? t("Copied") : t("Copy {value}", { value: name })}>
					<button
						type="button"
						aria-label={t("Copy {value}", { value: name })}
						className={button}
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
		</div>
	);
}
