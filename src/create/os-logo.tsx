// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import almalinux from "simple-icons/icons/almalinux.svg";
import alpinelinux from "simple-icons/icons/alpinelinux.svg";
import archlinux from "simple-icons/icons/archlinux.svg";
import cachyos from "simple-icons/icons/cachyos.svg";
import centos from "simple-icons/icons/centos.svg";
import debian from "simple-icons/icons/debian.svg";
import devuan from "simple-icons/icons/devuan.svg";
import fedora from "simple-icons/icons/fedora.svg";
import freebsd from "simple-icons/icons/freebsd.svg";
import gentoo from "simple-icons/icons/gentoo.svg";
import kalilinux from "simple-icons/icons/kalilinux.svg";
import linux from "simple-icons/icons/linux.svg";
import linuxmint from "simple-icons/icons/linuxmint.svg";
import netbsd from "simple-icons/icons/netbsd.svg";
import nixos from "simple-icons/icons/nixos.svg";
import opensuse from "simple-icons/icons/opensuse.svg";
import openwrt from "simple-icons/icons/openwrt.svg";
import rockylinux from "simple-icons/icons/rockylinux.svg";
import slackware from "simple-icons/icons/slackware.svg";
import ubuntu from "simple-icons/icons/ubuntu.svg";
import voidlinux from "simple-icons/icons/voidlinux.svg";

/** Logo and brand colour of each system, by its name in the image lists. */
const logos: Record<string, [logo: string, color?: string]> = {
	almalinux: [almalinux],
	alpine: [alpinelinux, "#0d597f"],
	archlinux: [archlinux, "#1793d1"],
	cachyos: [cachyos, "#00aa88"],
	centos: [centos, "#262577"],
	debian: [debian, "#a81d33"],
	devuan: [devuan, "#004489"],
	fedora: [fedora, "#51a2da"],
	freebsd: [freebsd, "#ab2b28"],
	gentoo: [gentoo, "#54487a"],
	kali: [kalilinux, "#557c94"],
	mint: [linuxmint, "#86be43"],
	netbsd: [netbsd, "#ff6600"],
	nixos: [nixos, "#5277c3"],
	opensuse: [opensuse, "#73ba25"],
	openwrt: [openwrt, "#00b5e2"],
	rockylinux: [rockylinux, "#10b981"],
	slackware: [slackware],
	ubuntu: [ubuntu, "#e95420"],
	voidlinux: [voidlinux, "#478061"],
};

function find(os: string | undefined) {
	const key = (os ?? "").toLowerCase().replace(/[^a-z]/g, "");
	return logos[key] ?? logos[key.replace(/linux$/, "")] ?? [linux];
}

/** The colour a system is known by, if its logo has one. */
export const osColor = (os: string | undefined): string | undefined =>
	find(os)[1];

/** The logo of a distribution, or Tux for one that has no logo in Simple Icons. */
export function OsLogo({
	os,
	className = "size-5",
}: {
	os: string | undefined;
	className?: string;
}) {
	const [logo, color] = find(os);
	return (
		<span
			aria-hidden
			className={`shrink-0 ${className}`}
			style={{
				mask: `url("${logo}") center / contain no-repeat`,
				// Mixed with the text colour, so dark brands stay visible in dark mode.
				backgroundColor: color
					? `color-mix(in oklab, ${color} 72%, var(--foreground))`
					: "var(--foreground)",
			}}
		/>
	);
}
