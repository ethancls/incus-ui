// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { FreezeIcon, RestartIcon, StartIcon, StopIcon } from "@/layout/icons";
import { Several, track } from "@/layout/task";
import type { Failed } from "@/layout/toast";
import { changeState, type InstanceId, type StateAction } from "./api.ts";

const words = {
	start: {
		icon: StartIcon,
		title: ["Starting {name}", "Starting {length} instances"],
		done: ["{name} started", "{length} instances started"],
		failed: ["Could not start {name}", "Could not start {length} instances"],
	},
	stop: {
		icon: StopIcon,
		title: ["Stopping {name}", "Stopping {length} instances"],
		done: ["{name} stopped", "{length} instances stopped"],
		failed: ["Could not stop {name}", "Could not stop {length} instances"],
	},
	restart: {
		icon: RestartIcon,
		title: ["Restarting {name}", "Restarting {length} instances"],
		done: ["{name} restarted", "{length} instances restarted"],
		failed: [
			"Could not restart {name}",
			"Could not restart {length} instances",
		],
	},
	freeze: {
		icon: FreezeIcon,
		title: ["Freezing {name}", "Freezing {length} instances"],
		done: ["{name} frozen", "{length} instances frozen"],
		failed: ["Could not freeze {name}", "Could not freeze {length} instances"],
	},
	unfreeze: {
		icon: StartIcon,
		title: ["Resuming {name}", "Resuming {length} instances"],
		done: ["{name} resumed", "{length} instances resumed"],
		failed: ["Could not resume {name}", "Could not resume {length} instances"],
	},
} as const;

/** Changes the power of one instance, or of several at once, and follows it in one toast. */
export function changePower<T extends InstanceId>(
	targets: T[],
	action: StateAction,
	{
		retry,
		onEnd,
	}: {
		/** Starts again the ones that failed. */
		retry(targets: T[]): void;
		/** Called as each one ends, well or not. */
		onEnd?(target: T): void;
	},
): Promise<void> {
	const { icon, title, done, failed } = words[action];
	const say = ([one, many]: readonly [string, string]) =>
		targets.length === 1
			? translate(one, { name: targets[0]?.name })
			: translate(many, { length: targets.length });
	let broken: T[] = [];
	return track(
		{
			icon,
			title: say(title),
			done: say(done),
			failed: say(failed),
			retry: () => retry(broken),
		},
		async (report) => {
			const failures: Failed[] = [];
			let ended = 0;
			broken = [];
			await Promise.all(
				targets.map(async (target) => {
					try {
						await changeState(target, action);
					} catch (cause) {
						broken.push(target);
						failures.push({ name: target.name, cause });
					}
					onEnd?.(target);
					ended++;
					if (targets.length > 1)
						report({
							label: translate("{value} of {total}", {
								value: ended,
								total: targets.length,
							}),
							percent: (ended / targets.length) * 100,
						});
				}),
			);
			if (failures.length) throw new Several(failed[0], failed[1], failures);
		},
	);
}
