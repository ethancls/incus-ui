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

/**
 * A login shell, like "incus shell". NixOS keeps su outside the PATH Incus gives a virtual
 * machine. su only keeps PROMPT_COMMAND where it can whitelist it: shadow su (NixOS) cannot,
 * and with a command it drops the controlling terminal, so the login shell is run directly
 * there to keep the prompt, job control and no blank line before the NixOS prompt.
 */
const LOGIN = `PATH="$PATH:/run/wrappers/bin:/run/current-system/sw/bin"
su -l -w PROMPT_COMMAND -c true </dev/null >/dev/null 2>&1 && exec su -l -w PROMPT_COMMAND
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
