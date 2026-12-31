// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { InstanceId } from "./api.ts";

export interface ShellTarget extends InstanceId {
	type?: string;
	status?: string;
	expanded_config?: Record<string, string>;
}

const PROMPT_COMMAND =
	'PS1="\\[\\e[38;5;208m\\]\\u@\\h\\[\\e[0m\\]:\\[\\e[34m\\]\\w\\[\\e[0m\\]\\\\$ "';
const SH_PS1 =
	'$(printf "\\033[38;5;208m%s@%s\\033[0m:\\033[34m%s\\033[0m%s " "$(id -un 2>/dev/null || echo "$USER")" "$(hostname -s 2>/dev/null || uname -n)" "$PWD" "$( [ "$(id -u)" = 0 ] && printf "#" || printf "$")")';

const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;

/**
 * su drops PROMPT_COMMAND unless it can whitelist it, and shadow su has no such option.
 * Starting an interactive bash after the login shell reads the profile sets the prompt after
 * it, which also replaces the NixOS prompt that opens with a blank line.
 */
const BOOTSTRAP = `export PROMPT_COMMAND=${quote(PROMPT_COMMAND)}; exec bash -i`;

/**
 * A login shell, like "incus shell". NixOS keeps su outside the PATH Incus gives a virtual
 * machine. Trying su first covers images without it and a root account it refuses.
 */
const LOGIN = `PATH="$PATH:/run/wrappers/bin:/run/current-system/sw/bin"
if su -l -c true </dev/null >/dev/null 2>&1; then
	if command -v bash >/dev/null 2>&1; then
		exec su -l -c ${quote(BOOTSTRAP)}
	fi
	exec su -l
fi
if command -v bash >/dev/null 2>&1; then
	exec bash -l
fi
export PS1='${SH_PS1}'
sh -l -c true </dev/null >/dev/null 2>&1 && exec sh -l
exec sh -i`;

/** An application image keeps its commands in its own environment, which a login would reset. */
const APPLICATION = `if command -v bash >/dev/null 2>&1; then
	exec bash -i
fi
export PS1='${SH_PS1}'
exec sh -i`;

/** The command and environment that open a shell suited to the guest. */
export function shell({ expanded_config: config = {} }: ShellTarget) {
	if (config["image.os"]?.toLowerCase() === "windows")
		return { command: ["cmd.exe"], environment: {} };
	const script =
		config["volatile.container.oci"] === "true" ? APPLICATION : LOGIN;
	return {
		command: ["sh", "-c", script],
		environment: { TERM: "xterm-256color", PROMPT_COMMAND },
	};
}
