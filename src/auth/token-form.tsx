// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type FormEvent, Fragment, useState } from "react";
import { Copy } from "@/layout/controls";

/** A command to run elsewhere, copied by pressing it. */
export function Command({ value }: { value: string }) {
	return (
		<div className="rounded-lg border px-3 py-2 [&_span]:break-normal! [&_span]:wrap-anywhere">
			<Copy value={value} mono>
				{/* Lines break between words only, never inside an option such as -out. */}
				{value.split(" ").map((word, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: Words keep their place.
					<Fragment key={index}>
						{index > 0 && " "}
						<span className="inline-block">{word}</span>
					</Fragment>
				))}
			</Copy>
		</div>
	);
}

/** A pasted token and the button that spends it. */
export function TokenForm({
	label,
	action,
	busy,
	submit,
	done,
}: {
	label: string;
	action: string;
	busy: string;
	submit(token: string): Promise<void>;
	done(): void;
}) {
	const [token, setToken] = useState("");
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string>();
	const send = async (event: FormEvent) => {
		event.preventDefault();
		setSending(true);
		setError(undefined);
		try {
			await submit(token);
			done();
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : String(reason));
			setSending(false);
		}
	};
	return (
		<form className="flex flex-col gap-2" onSubmit={send}>
			<input
				type="password"
				autoComplete="off"
				spellCheck={false}
				className="field-input font-mono"
				aria-label={label}
				placeholder={label}
				value={token}
				onChange={(event) => setToken(event.target.value)}
			/>
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			<button
				type="submit"
				className="primary w-full"
				disabled={sending || !token.trim()}
			>
				{sending ? busy : action}
			</button>
		</form>
	);
}
