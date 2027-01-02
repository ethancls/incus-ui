// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import {
	type ComponentType,
	createContext,
	type ReactElement,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { useT } from "@/i18n";
import { useReadOnly } from "@/layout/read-only";
import { BusyLabel } from "@/layout/spinner";
import {
	ArrowDownIcon,
	CheckIcon,
	CheckMarkIcon,
	CopyIcon,
	InfoIcon,
	MinusIcon,
	MoreIcon,
	PlusIcon,
	TrashIcon,
} from "./icons";

type Icon = ComponentType<{ className?: string }>;

const glyphs = {
	open: "↗",
	back: "←",
	up: "↑",
	forward: "→",
	falling: "↓",
	next: "›",
	down: "›",
	add: "+",
	remove: "×",
};

/** Arrows and signs drawn by the text font, so they weigh the same as the words. */
export function Glyph({
	name,
	className = "",
}: {
	name: keyof typeof glyphs;
	className?: string;
}) {
	return (
		<span aria-hidden="true" data-glyph={name} className={`glyph ${className}`}>
			{glyphs[name]}
		</span>
	);
}

/** Takes one line out of a form. */
export function RemoveButton({
	label,
	onClick,
}: {
	label: string;
	onClick(): void;
}) {
	const t = useT();
	return (
		<button
			type="button"
			aria-label={t(label)}
			onClick={onClick}
			className="remove-button"
		>
			<TrashIcon className="size-[18px]" />
		</button>
	);
}

/** Adds one line to a form. */
export function AddButton({
	children,
	onClick,
}: {
	children: ReactNode;
	onClick(): void;
}) {
	return (
		<button type="button" onClick={onClick} className="add-button">
			<PlusIcon className="size-4" />
			{children}
		</button>
	);
}

const documentation = "https://linuxcontainers.org/incus/docs/main/";

/** Explains a field people may not know, with a way to read more. */
export function Info({
	about,
	children,
	page = "",
}: {
	about: string;
	children: ReactNode;
	/** Path in the Incus documentation, such as "reference/instance_options/#boot". */
	page?: string;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	return (
		<BasePopover.Root open={open} onOpenChange={setOpen}>
			<BasePopover.Trigger
				aria-label={t("About {about}", { about: t(about) })}
				openOnHover
				delay={250}
				className="info-button"
			>
				<InfoIcon />
			</BasePopover.Trigger>
			<BasePopover.Portal>
				<BasePopover.Positioner sideOffset={6} className="z-70 outline-none">
					<BasePopover.Popup className="floating info-popup">
						<BasePopover.Close aria-label={t("Close")} className="info-close">
							<Glyph name="remove" />
						</BasePopover.Close>
						<BasePopover.Description render={<div />} className="info-body">
							{children}
						</BasePopover.Description>
						<a
							href={documentation + page}
							target="_blank"
							rel="noreferrer"
							className="info-doc"
						>
							{t("Documentation")}
							<Glyph name="open" />
						</a>
					</BasePopover.Popup>
				</BasePopover.Positioner>
			</BasePopover.Portal>
		</BasePopover.Root>
	);
}

/** A short name or value shown on hover and focus. */
export function Hint({
	text,
	side = "top",
	children,
}: {
	text: ReactNode;
	side?: "top" | "bottom" | "left" | "right";
	children: ReactElement;
}) {
	const t = useT();
	return (
		<Tooltip>
			<TooltipTrigger render={children} />
			<TooltipContent side={side}>
				{typeof text === "string" ? t(text) : text}
			</TooltipContent>
		</Tooltip>
	);
}

/** Works alone with `checked`, or in a form with `name` and `defaultChecked`. */
export function Checkbox({
	label,
	hideLabel = false,
	mixed,
	onChange,
	...props
}: {
	label: string;
	hideLabel?: boolean;
	name?: string;
	/** Sent with the form when checked. */
	value?: string;
	checked?: boolean;
	defaultChecked?: boolean;
	mixed?: boolean;
	disabled?: boolean;
	onChange?(checked: boolean): void;
}) {
	const t = useT();
	const readOnly = useReadOnly();
	const text = t(label);
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: The checkbox is the child.
		<label className="inline-flex cursor-pointer items-center gap-2.5 text-sm has-data-disabled:cursor-default has-data-disabled:opacity-50">
			<BaseCheckbox.Root
				{...props}
				disabled={props.disabled || readOnly}
				indeterminate={mixed}
				aria-label={hideLabel ? text : undefined}
				onCheckedChange={(checked) => onChange?.(checked)}
				className="checkbox"
			>
				<BaseCheckbox.Indicator className="checkbox-mark" keepMounted>
					{mixed ? <MinusIcon /> : <CheckMarkIcon />}
				</BaseCheckbox.Indicator>
			</BaseCheckbox.Root>
			{!hideLabel && text}
		</label>
	);
}

export interface SelectOption {
	value: string;
	label: string;
	detail?: string;
	disabled?: boolean;
	/** Shown on the closed control in place of the label. */
	short?: string;
}

/** Works alone with `value`, or in a form with `name` and `defaultValue`. */
export function Select({
	label,
	options,
	placeholder,
	icon: Leading,
	aside,
	onChange,
	className = "",
	...props
}: {
	/** Accessible name; put a visible label beside it when needed. */
	label: string;
	options: readonly SelectOption[];
	placeholder?: string;
	/** Leads the closed control. */
	icon?: Icon;
	/** A fact about the choice, at the end of the closed control. */
	aside?: string;
	name?: string;
	value?: string;
	defaultValue?: string;
	required?: boolean;
	disabled?: boolean;
	onChange?(value: string): void;
	className?: string;
}) {
	const t = useT();
	const items = options.map((option) => ({
		...option,
		label: t(option.label),
		detail: option.detail ? t(option.detail) : undefined,
		short: option.short ? t(option.short) : undefined,
	}));
	return (
		<BaseSelect.Root
			modal={false}
			{...props}
			items={items}
			onValueChange={(value) => value !== null && onChange?.(value)}
		>
			<BaseSelect.Trigger
				aria-label={t(label)}
				className={`select-trigger group w-full ${className}`}
			>
				{Leading && (
					<Leading className="size-4 shrink-0 text-muted-foreground" />
				)}
				<span className="truncate">
					<BaseSelect.Value>
						{(chosen) => {
							const item = items.find(({ value }) => value === chosen);
							return (
								item?.short ??
								item?.label ??
								(placeholder ? t(placeholder) : t("Select"))
							);
						}}
					</BaseSelect.Value>
				</span>
				<span className="ml-auto flex shrink-0 items-center gap-2 text-muted-foreground">
					{aside && <span className="text-[13px] tabular-nums">{aside}</span>}
					<ArrowDownIcon className="size-4" />
				</span>
			</BaseSelect.Trigger>
			<BaseSelect.Portal>
				<BaseSelect.Positioner
					sideOffset={6}
					alignItemWithTrigger={false}
					className="z-70 outline-none"
				>
					<BaseSelect.Popup className="floating max-h-[min(20rem,var(--available-height))] min-w-(--anchor-width) overflow-y-auto">
						<BaseSelect.List>
							{items.map((option) => (
								<BaseSelect.Item
									key={option.value}
									value={option.value}
									disabled={option.disabled}
									className="floating-item"
								>
									<BaseSelect.ItemText className="truncate">
										{option.label}
									</BaseSelect.ItemText>
									{option.detail && (
										<span className="text-muted-foreground">
											{option.detail}
										</span>
									)}
									<BaseSelect.ItemIndicator className="ml-auto pl-4">
										<CheckMarkIcon className="size-4 text-primary" />
									</BaseSelect.ItemIndicator>
								</BaseSelect.Item>
							))}
						</BaseSelect.List>
					</BaseSelect.Popup>
				</BaseSelect.Positioner>
			</BaseSelect.Portal>
		</BaseSelect.Root>
	);
}

export interface SegmentedChoice<T extends string> {
	value: T;
	label: string;
	/** Shown in place of the label when the sidebar is collapsed. */
	short?: string;
	icon?: Icon;
	disabled?: boolean;
}

/** Figures that also choose what the chart under them shows. */
export function MetricTabs<T extends string>({
	value,
	choices,
	onChange,
	className = "",
}: {
	value: T;
	choices: readonly { value: T; content: ReactNode }[];
	onChange(value: T): void;
	className?: string;
}) {
	return (
		<div className={`metric-tabs ${className}`}>
			{choices.map((choice) => (
				<button
					key={choice.value}
					type="button"
					aria-pressed={choice.value === value}
					onClick={() => onChange(choice.value)}
					className="metric-tab"
				>
					{choice.content}
				</button>
			))}
		</div>
	);
}

/** A small set of mutually exclusive choices, drawn as one track. */
export function Segmented<T extends string>({
	label,
	value,
	choices,
	onChange,
	className = "",
}: {
	label: string;
	value: T;
	choices: readonly SegmentedChoice<T>[];
	onChange(value: T): void;
	className?: string;
}) {
	const active = choices.findIndex((choice) => choice.value === value);
	return (
		<RadioGroup
			aria-label={label}
			value={value}
			onValueChange={(next) => {
				if (typeof next === "string") onChange(next as T);
			}}
			className={`segmented-switch ${className}`}
			style={
				{
					"--active": Math.max(0, active),
					"--count": choices.length,
				} as React.CSSProperties
			}
			data-none={active < 0 ? "" : undefined}
		>
			{choices.map(
				({ value: option, label: name, short, icon: Icon, disabled }) => (
					<Radio.Root
						key={option}
						value={option}
						disabled={disabled}
						aria-label={name}
						className="segmented-item"
					>
						{Icon && <Icon className="size-4" />}
						{short ? (
							<>
								<span className="segmented-label">{name}</span>
								<span className="segmented-short" aria-hidden="true">
									{short}
								</span>
							</>
						) : (
							!Icon && name
						)}
					</Radio.Root>
				),
			)}
		</RadioGroup>
	);
}

export interface MenuEntry {
	label: string;
	icon?: Icon;
	onSelect?(): void;
	/** A router link, for an entry that opens a page. */
	link?: ReactElement;
	disabled?: boolean;
	/** Why the entry is disabled, under its name. */
	reason?: string;
	danger?: boolean;
	/** Draws a line above the entry. */
	separated?: boolean;
}

/** Opens from a three-dot button unless another trigger is given. */
export function ActionMenu({
	label,
	entries,
	trigger,
	side = "bottom",
	align = "end",
	open,
	onOpenChange,
}: {
	label: string;
	entries: readonly MenuEntry[];
	trigger?: ReactElement;
	side?: "bottom" | "right" | "top" | "left";
	align?: "start" | "center" | "end";
	open?: boolean;
	onOpenChange?(open: boolean): void;
}) {
	const t = useT();
	if (!entries.length) return null;
	return (
		<BaseMenu.Root modal={false} open={open} onOpenChange={onOpenChange}>
			<BaseMenu.Trigger
				aria-label={t(label)}
				render={
					trigger ?? (
						<button
							type="button"
							className="icon-button data-popup-open:bg-(--hover) data-popup-open:text-foreground pointer-coarse:size-11"
						>
							<MoreIcon className="size-[18px]" />
						</button>
					)
				}
			/>
			<BaseMenu.Portal>
				<BaseMenu.Positioner
					side={side}
					align={align}
					sideOffset={6}
					className="z-70 outline-none"
				>
					<BaseMenu.Popup className="floating min-w-44">
						{entries.map((entry) => (
							<div key={entry.label} className="contents">
								{entry.separated && (
									<BaseMenu.Separator className="mx-2 my-1 h-px bg-border" />
								)}
								<BaseMenu.Item
									render={entry.link}
									disabled={entry.disabled}
									onClick={entry.onSelect}
									data-danger={entry.danger ? "" : undefined}
									className="floating-item"
								>
									{entry.icon && <entry.icon className="size-4 shrink-0" />}
									{entry.reason ? (
										<span className="min-w-0">
											{t(entry.label)}
											<span className="floating-reason">{entry.reason}</span>
										</span>
									) : (
										t(entry.label)
									)}
								</BaseMenu.Item>
							</div>
						))}
					</BaseMenu.Popup>
				</BaseMenu.Positioner>
			</BaseMenu.Portal>
		</BaseMenu.Root>
	);
}

/** A centred window. Render it while it is open, or pass `open` to animate its exit. */
export function Dialog({
	title,
	open = true,
	size = "small",
	keepOnOutsidePress = false,
	onClose,
	footer,
	children,
}: {
	title: string;
	open?: boolean;
	size?: "small" | "medium" | "large";
	/** Keeps typed text or an upload safe from a stray click. */
	keepOnOutsidePress?: boolean;
	onClose(): void;
	footer?: ReactNode;
	children?: ReactNode;
}) {
	const t = useT();
	return (
		<BaseDialog.Root
			open={open}
			disablePointerDismissal={keepOnOutsidePress}
			onOpenChange={(next) => !next && onClose()}
		>
			<BaseDialog.Portal>
				<BaseDialog.Backdrop className="dialog-backdrop" />
				<BaseDialog.Popup className="dialog-window" data-size={size}>
					<div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-5">
						<BaseDialog.Title className="text-lg leading-7 font-medium tracking-tight break-words">
							{t(title)}
						</BaseDialog.Title>
						{children && <div className="mt-2.5 text-sm">{children}</div>}
					</div>
					{footer && (
						<div
							data-keep-clear
							className="flex shrink-0 justify-end gap-2 px-6 pb-5"
						>
							{footer}
						</div>
					)}
				</BaseDialog.Popup>
			</BaseDialog.Portal>
		</BaseDialog.Root>
	);
}

/** The one confirmation window: it names the object, states the consequence and stays until Incus answers. */
export function ConfirmDialog({
	title,
	submit = "Delete",
	danger = true,
	size = "small",
	onClose,
	onConfirm,
	children,
}: {
	title: string;
	submit?: string;
	danger?: boolean;
	size?: "small" | "medium" | "large";
	onClose(): void;
	onConfirm(data: FormData): Promise<unknown> | unknown;
	children?: ReactNode;
}) {
	const t = useT();
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const confirm = async (data: FormData) => {
		setBusy(true);
		setError(undefined);
		try {
			await onConfirm(data);
			onClose();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
			setBusy(false);
		}
	};
	return (
		<Dialog
			title={title}
			size={size}
			keepOnOutsidePress
			onClose={() => {
				if (!busy) onClose();
			}}
			footer={
				<>
					<button
						type="button"
						className="control"
						disabled={busy}
						onClick={onClose}
					>
						{t("Cancel")}
					</button>
					<button
						type="submit"
						form={form}
						disabled={busy}
						aria-busy={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
					>
						<BusyLabel busy={busy}>{t(submit)}</BusyLabel>
					</button>
				</>
			}
		>
			<form
				id={form}
				className="space-y-3 text-sm"
				onSubmit={(event) => {
					event.preventDefault();
					void confirm(new FormData(event.currentTarget));
				}}
			>
				{children}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
			</form>
		</Dialog>
	);
}

/** Asks before losing edits: keep them, discard them, or save them. */
export function LeavePrompt({
	title = "Leave without saving?",
	description = "Your changes have not been saved.",
	onKeep,
	onDiscard,
	onSave,
	onSaved = onDiscard,
}: {
	title?: string;
	description?: string;
	onKeep(): void;
	onDiscard(): void;
	/** Saves the changes; return false or throw to stay. */
	onSave?(): Promise<unknown> | unknown;
	/** Called after a successful save; discards by default. */
	onSaved?(): void;
}) {
	const t = useT();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string>();
	const save = async () => {
		if (!onSave) return;
		setSaving(true);
		setError(undefined);
		try {
			if ((await onSave()) !== false) onSaved();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		}
		setSaving(false);
	};
	return (
		<Dialog
			title={t(title)}
			keepOnOutsidePress
			onClose={onKeep}
			footer={
				<>
					<button
						type="button"
						className="control"
						disabled={saving}
						onClick={onKeep}
					>
						{t("Keep editing")}
					</button>
					<button
						type="button"
						className="control text-destructive!"
						disabled={saving}
						onClick={onDiscard}
					>
						{t("Discard")}
					</button>
					{onSave && (
						<button
							type="button"
							className="primary"
							disabled={saving}
							aria-busy={saving}
							onClick={() => void save()}
						>
							<BusyLabel busy={saving}>{t("Save")}</BusyLabel>
						</button>
					)}
				</>
			}
		>
			<p className="text-muted-foreground">{t(description)}</p>
			{error && (
				<p role="alert" className="mt-2 break-words text-destructive">
					{error}
				</p>
			)}
		</Dialog>
	);
}

/** A value that copies itself when pressed; the icon answers with a check. */
export function Copy({
	value,
	children,
	mono = false,
}: {
	value: string;
	/** For machine identifiers such as fingerprints and addresses. */
	mono?: boolean;
	/** What to show when it differs from the copied value. */
	children?: ReactNode;
}) {
	const t = useT();
	const [copies, setCopies] = useState(0);
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copies) return;
		setCopied(true);
		const timer = setTimeout(() => setCopied(false), 1400);
		return () => clearTimeout(timer);
	}, [copies]);
	return (
		<button
			type="button"
			aria-label={
				copied ? t("{value} copied", { value }) : t("Copy {value}", { value })
			}
			data-copied={copied ? "" : undefined}
			className={mono ? "copy ident" : "copy"}
			onClick={() =>
				navigator.clipboard.writeText(value).then(
					() => setCopies((count) => count + 1),
					() => {},
				)
			}
		>
			<span className="min-w-0 break-all">{children ?? value}</span>
			<span aria-hidden="true" className="copy-icons">
				<CopyIcon />
				<CheckIcon />
			</span>
		</button>
	);
}

interface DrawerGuardEntry {
	hasSave(): boolean;
	save?(): Promise<unknown> | unknown;
	discard?(): void;
}

const DrawerCloseContext = createContext<() => void>(() => {});
const DrawerGuardContext = createContext<{
	register(entry: DrawerGuardEntry): () => void;
} | null>(null);
const DrawerClosingContext = createContext<{ closing: boolean } | null>(null);

/** Tells a page guard inside a drawer that the drawer itself is closing it. */
export function useDrawerClosing() {
	return useContext(DrawerClosingContext);
}

/** Closing the drawer the same way its X does, with unsaved changes checked. */
export function useDrawerClose() {
	return useContext(DrawerCloseContext);
}

/** A Cancel or Done button that leaves a drawer with unsaved changes checked. */
export function DrawerCancel({
	children,
	disabled,
	className = "control",
}: {
	children?: ReactNode;
	disabled?: boolean;
	className?: string;
}) {
	const t = useT();
	const close = useDrawerClose();
	return (
		<button
			type="button"
			// Stands for the row of buttons of its drawer.
			data-keep-clear
			className={className}
			disabled={disabled}
			onClick={close}
		>
			{children ?? t("Cancel")}
		</button>
	);
}

/** Registers a form inside a drawer, so closing it asks before losing edits. */
export function useDrawerGuard(
	dirty: boolean,
	onSave?: () => Promise<unknown> | unknown,
	onDiscard?: () => void,
) {
	const registry = useContext(DrawerGuardContext);
	const latest = useRef({ onSave, onDiscard });
	latest.current = { onSave, onDiscard };
	const entry = useMemo<DrawerGuardEntry>(
		() => ({
			hasSave: () => !!latest.current.onSave,
			save: () => latest.current.onSave?.(),
			discard: () => latest.current.onDiscard?.(),
		}),
		[],
	);
	useEffect(() => {
		if (!registry || !dirty) return;
		return registry.register(entry);
	}, [registry, dirty, entry]);
}

/** Slides over an edge: details on the right, output such as logs at the bottom. */
export function Drawer({
	title,
	open,
	side = "right",
	actions,
	fill = false,
	dirty = false,
	onSave,
	onDiscard,
	onClose,
	children,
}: {
	title: ReactNode;
	open: boolean;
	side?: "right" | "bottom";
	/** Buttons shown beside the title. */
	actions?: ReactNode;
	/** Lets one child fill the drawer, instead of stacking scrolling content. */
	fill?: boolean;
	/** Whether the form in the drawer has changes. */
	dirty?: boolean;
	/** Saves the changes before closing; return false or throw to stay. */
	onSave?(): Promise<unknown> | unknown;
	/** Resets a draft when the drawer closes without saving. */
	onDiscard?(): void;
	onClose(): void;
	children?: ReactNode;
}) {
	const t = useT();
	const [leaving, setLeaving] = useState(false);
	const closing = useRef({ closing: false });
	const registered = useRef(new Set<DrawerGuardEntry>()).current;
	const register = useCallback(
		(entry: DrawerGuardEntry) => {
			registered.add(entry);
			return () => {
				registered.delete(entry);
			};
		},
		[registered],
	);
	const guardContext = useMemo(() => ({ register }), [register]);
	useEffect(() => {
		if (open) closing.current.closing = false;
		else setLeaving(false);
	}, [open]);
	const closeNow = useCallback(() => {
		registered.clear();
		closing.current.closing = true;
		setLeaving(false);
		onClose();
	}, [onClose, registered]);
	const requestClose = useCallback(() => {
		if (!dirty && registered.size === 0) {
			closeNow();
			return;
		}
		setLeaving(true);
	}, [dirty, registered, closeNow]);
	const discard = () => {
		for (const entry of registered) entry.discard?.();
		onDiscard?.();
		closeNow();
	};
	const guards = [...registered];
	const canSave = !!onSave || guards.some((entry) => entry.hasSave());
	const saveAll = async () => {
		if (onSave && (await onSave()) === false) return false;
		for (const entry of guards) {
			if (entry.hasSave() && (await entry.save?.()) === false) return false;
		}
		return true;
	};
	return (
		<>
			<BaseDialog.Root
				open={open}
				onOpenChange={(next) => !next && requestClose()}
			>
				<BaseDialog.Portal>
					<BaseDialog.Backdrop className="drawer-backdrop" />
					<BaseDialog.Popup className="drawer" data-side={side}>
						<DrawerGuardContext.Provider value={guardContext}>
							<DrawerClosingContext.Provider value={closing.current}>
								<DrawerCloseContext.Provider value={requestClose}>
									<div className="flex min-h-9 shrink-0 items-center gap-2 px-6 pt-4 pb-2">
										<BaseDialog.Title className="mr-auto min-w-0 truncate text-[15px] font-medium">
											{typeof title === "string" ? t(title) : title}
										</BaseDialog.Title>
										{actions}
										<BaseDialog.Close
											aria-label={t("Close")}
											className="close-button -mr-2"
										>
											<Glyph name="remove" />
										</BaseDialog.Close>
									</div>
									<div
										className={
											fill
												? "flex min-h-0 flex-1 flex-col overflow-hidden px-6 pt-2 pb-6"
												: "min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6"
										}
									>
										{children}
									</div>
								</DrawerCloseContext.Provider>
							</DrawerClosingContext.Provider>
						</DrawerGuardContext.Provider>
					</BaseDialog.Popup>
				</BaseDialog.Portal>
			</BaseDialog.Root>
			{leaving && (
				<LeavePrompt
					onKeep={() => setLeaving(false)}
					onDiscard={discard}
					onSave={canSave ? saveAll : undefined}
					onSaved={closeNow}
				/>
			)}
		</>
	);
}
