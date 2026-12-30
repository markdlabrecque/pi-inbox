// The Inbox view: every session below the rail's root under Waiting, Working or Archived. Waiting is whatever isn't
// working. Each row is the rail's own (its link, mark, time and menu), its name led by its project (inbox.module.css
// draws it), with Archive or Restore at its end. Archived is the Inbox's own (sessions.ts), and after it the sessions
// in Pi's archive.
import { Button, IconButton, SideNavigation, Text } from "@earendil-works/elanor-react";
import {
	type ArchivedRow,
	type Context,
	MyMarks,
	type SelectionRow,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ArchiveIcon,
	ErrorLine,
	KeyboardArrowDownIcon,
	UnarchiveIcon,
	useAction,
	useArchived,
	useHeld,
	useLinks,
	useMessages,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { type RailModel, type RailRow, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { type CSSProperties, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import styles from "./inbox.module.css";
import { messages } from "./messages.ts";
import { Filed, FiledAt, FiledSessions, Sessions } from "./sessions.ts";
import { createStored } from "./stored.ts";
import { useInboxShown, useProjects } from "./view.tsx";

/** One list for the page's life, so switching sessions keeps what More loaded. */
const PAGE = { screen: "pi.page" } as const;

/** How long Undo stays after an archive. */
const UNDO_MS = 8000;

type Archived = { readonly name: string; readonly workspace: WorkspaceId };

/** Archives a session in the Inbox as of `at`, or restores it (`at` 0); `undefined` until the marks are held. */
type File = ((session: WorkspaceId, at: number, ctx: Context) => Promise<void>) | undefined;

const NO_READ = [] as const;

function useFile(): File {
	const marks = useHeld(MyMarks, {}, NO_READ);
	const held = marks.kind === "ready" ? marks.held : undefined;
	if (held === undefined) return undefined;
	return async (session, at, ctx) => {
		const on = { workspace: session, row: session };
		// When before whether: the archive's list never has a row without its time.
		await held.plain.set({ ...on, mark: FiledAt.name, value: at }, ctx);
		await held.plain.set({ ...on, mark: Filed.name, value: at > 0 }, ctx);
	};
}

type ListProps = { readonly root: WorkspaceId; readonly model: RailModel };

export function InboxList(props: ListProps) {
	return useInboxShown() ? <Inbox {...props} /> : null;
}

function Inbox({ root, model }: ListProps) {
	const { t } = useMessages(messages);
	// What all three lists show: the chosen project's sessions, else every one.
	const scope = useProjects(root).selected ?? root;
	const sessions = useSelection(Sessions, { workspace: scope, ...PAGE });
	const file = useFile();
	const [last, setLast] = useState<Archived>();
	useEffect(() => {
		if (last === undefined) return;
		const timer = setTimeout(() => setLast(undefined), UNDO_MS);
		return () => clearTimeout(timer);
	}, [last]);

	if (sessions.kind === "loading") return <div data-inbox="loading" />;
	if (sessions.kind === "unavailable") return <Note text={sessions.why ?? t("notAvailable")} />;
	if (sessions.kind === "failed") return <ErrorLine text={sessions.error} />;

	const working = sessions.rows.filter((row) => row.attention === "working");
	const waiting = sessions.rows.filter((row) => row.attention !== "working");
	const rows = (list: readonly SelectionRow[]) =>
		list.map((row) => <Session file={file} key={row.row} model={model} onArchived={setLast} root={root} row={row} />);
	return (
		<div className={styles.inbox} data-inbox="ready">
			{last === undefined ? null : (
				<Undo archived={last} file={file} key={last.workspace} onDone={() => setLast(undefined)} />
			)}
			<Group count={waiting.length} id="waiting" more={sessions.moreAfter} title={t("waiting")}>
				<SideNavigation.Root>
					<SideNavigation.List>
						{rows(waiting)}
						{sessions.moreAfter ? <More more={sessions.more} /> : null}
					</SideNavigation.List>
				</SideNavigation.Root>
			</Group>
			<div className={styles.pinned} data-inbox-pinned="">
				<Group count={working.length} id="working" title={t("working")}>
					<SideNavigation.Root>
						<SideNavigation.List>{rows(working)}</SideNavigation.List>
					</SideNavigation.Root>
				</Group>
				<Group closedAtFirst id="archived" title={t("archived")}>
					<ArchivedSessions file={file} model={model} root={root} scope={scope} />
				</Group>
			</div>
		</div>
	);
}

const folds = {
	waiting: createStored("mark.inbox.fold.waiting", "open"),
	working: createStored("mark.inbox.fold.working", "open"),
	archived: createStored("mark.inbox.fold.archived", "closed"),
};

/** A collapsible section; its rows are drawn (and held) only while it is open. */
function Group({
	id,
	title,
	count,
	more = false,
	closedAtFirst = false,
	children,
}: {
	readonly id: keyof typeof folds;
	readonly title: string;
	readonly count?: number;
	readonly more?: boolean;
	readonly closedAtFirst?: boolean;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const fold = folds[id];
	const open = useSyncExternalStore(fold.subscribe, fold.get) === "open";
	const empty = !closedAtFirst && count === 0 && !more;
	return (
		<section data-inbox-group={id}>
			<button
				aria-expanded={open}
				className={styles.heading}
				onClick={() => fold.set(open ? "closed" : "open")}
				type="button"
			>
				<span aria-hidden className={styles.chevron}>
					<KeyboardArrowDownIcon />
				</span>
				<span>{title}</span>
				{count === undefined ? null : (
					<span className={styles.count} data-inbox-count="">
						{more ? `${count}+` : count}
					</span>
				)}
			</button>
			{open ? empty ? <Note text={t("none")} /> : children : null}
		</section>
	);
}

/** A session: the rail's row, its project before its name, and Archive, or Restore where it is `archived`. */
function Session({
	row,
	root,
	model,
	file,
	archived = false,
	onArchived,
}: {
	readonly row: SelectionRow;
	readonly root: WorkspaceId;
	readonly model: RailModel;
	readonly file: File;
	readonly archived?: boolean;
	readonly onArchived?: (archived: Archived) => void;
}) {
	const { t } = useMessages(messages);
	const { touchedAt, attention, summary, marks, parent, name } = row;
	const workspace = row.row as WorkspaceId;
	const railRow: RailRow = {
		kind: "workspace",
		workspace,
		workspaceKind: row.kind,
		name,
		path: [parent, workspace],
		presence: { kind: "present", touchedAt, attention, summary, marks },
		access: undefined,
	};
	const facts = model.source.useFacts(parent);
	const action = useAction();
	const toggle = () =>
		action.run(async (ctx) => {
			await file?.(workspace, archived ? 0 : touchedAt, ctx);
			if (!archived) onArchived?.({ name, workspace });
		});
	return (
		<SideNavigation.Item
			data-inbox-session={workspace}
			// A session right in the rail's root has no project to name.
			style={projectStyle(parent === root || facts.kind !== "ready" ? undefined : facts.value.name)}
		>
			<div className={styles.line}>
				<div className={styles.row}>
					<RailRowView model={model} row={railRow} />
				</div>
				{attention === "needs-you" ? <span className={styles.needsYou}>{t("needsYou")}</span> : null}
				{/* A working session has nothing to archive: it shows under Working until it answers. */}
				{attention === "working" ? (
					<span className={styles.spacer} />
				) : (
					<IconButton
						aria-label={t(archived ? "restoreNamed" : "archiveNamed", name)}
						className={styles.act}
						{...(archived ? { "data-inbox-restore": "" } : { "data-inbox-archive": "" })}
						density="compact"
						disabled={file === undefined || action.pending}
						hierarchy="tertiary"
						onClick={toggle}
					>
						{archived ? <UnarchiveIcon /> : <ArchiveIcon />}
					</IconButton>
				)}
			</div>
			<ErrorLine text={action.error} />
		</SideNavigation.Item>
	);
}

/** The project's name as the CSS string a row draws before its session's name. */
function projectStyle(project: string | undefined): CSSProperties | undefined {
	return project === undefined ? undefined : ({ "--inbox-project": JSON.stringify(project) } as CSSProperties);
}

function Undo({
	archived,
	file,
	onDone,
}: {
	readonly archived: Archived;
	readonly file: File;
	readonly onDone: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction();
	const undo = () =>
		action.run(async (ctx) => {
			await file?.(archived.workspace, 0, ctx);
			onDone();
		});
	return (
		<output className={styles.undo} data-inbox-undo="">
			<span className={styles.notice}>{t("archivedNamed", archived.name)}</span>
			<Button disabled={file === undefined || action.pending} hierarchy="tertiary" onClick={undo}>
				{t("undo")}
			</Button>
			<ErrorLine text={action.error} />
		</output>
	);
}

function ArchivedSessions({
	root,
	scope,
	model,
	file,
}: ListProps & { readonly scope: WorkspaceId; readonly file: File }) {
	const { t } = useMessages(messages);
	const filed = useSelection(FiledSessions, { workspace: scope, ...PAGE });
	const pi = useArchived(scope, PAGE);
	if (filed.kind === "loading" || pi.kind === "loading") return null;
	if (filed.kind === "unavailable") return <Note text={filed.why ?? t("notAvailable")} />;
	if (filed.kind === "failed") return <ErrorLine text={filed.error} />;
	if (pi.kind === "unavailable") return <Note text={pi.why ?? t("notAvailable")} />;
	if (pi.kind === "failed") return <ErrorLine text={pi.error} />;
	// Without those a newer message brought back (sessions.ts).
	const rows = filed.rows.filter(
		(row) => row.attention !== "working" && row.touchedAt <= Number(row.marks[FiledAt.name] ?? 0),
	);
	// Archived places stay in the tree view's Archive.
	const inPi = pi.rows.filter((row) => row.kind === SessionWorkspace.name);
	if (rows.length + inPi.length === 0 && !filed.moreAfter && !pi.moreAfter) return <Note text={t("none")} />;
	return (
		<SideNavigation.Root>
			<SideNavigation.List>
				{rows.map((row) => (
					<Session archived file={file} key={row.row} model={model} root={root} row={row} />
				))}
				{filed.moreAfter ? <More more={filed.more} /> : null}
				{inPi.map((row) => (
					<PiArchivedSession file={file} key={row.workspace} model={model} root={root} row={row} />
				))}
				{pi.moreAfter ? <More more={pi.more} /> : null}
			</SideNavigation.List>
		</SideNavigation.Root>
	);
}

/**
 * A session in Pi's archive (archived from the tree), which nobody can read. Opening it moves it to the Inbox's
 * archive, then opens it; Restore brings it back to Waiting.
 */
function PiArchivedSession({ row, root, model, file }: ListProps & { readonly row: ArchivedRow; readonly file: File }) {
	const { t } = useMessages(messages);
	const facts = model.source.useFacts(row.parent);
	const move = facts.kind === "ready" ? facts.value.may.move : undefined;
	const links = useLinks();
	const action = useAction();
	const restore = (ctx: Context) => move?.archiveWorkspace({ workspace: row.workspace, archived: false }, ctx);
	const open = () =>
		action.run(async (ctx) => {
			await restore(ctx);
			// Its last message is before Pi archived it.
			await file?.(row.workspace, row.archivedAt, ctx);
			links.open({ kind: "workspace", workspace: row.workspace });
		});
	const name = (
		<>
			{row.parent === root || facts.kind !== "ready" ? null : (
				<span className={styles.project} data-inbox-project="">
					{facts.value.name}
				</span>
			)}
			{row.name}
		</>
	);
	return (
		<SideNavigation.Item data-inbox-pi-archived={row.workspace}>
			<div className={styles.line}>
				{move === undefined ? (
					<span className={styles.archived}>{name}</span>
				) : (
					<>
						<button
							className={styles.archived}
							data-inbox-open=""
							disabled={file === undefined || action.pending}
							onClick={open}
							type="button"
						>
							{name}
						</button>
						<IconButton
							aria-label={t("restoreNamed", row.name)}
							className={styles.act}
							data-inbox-restore=""
							density="compact"
							disabled={action.pending}
							hierarchy="tertiary"
							onClick={() => action.run(async (ctx) => void (await restore(ctx)))}
						>
							<UnarchiveIcon />
						</IconButton>
					</>
				)}
			</div>
			<ErrorLine text={action.error} />
		</SideNavigation.Item>
	);
}

function More({ more }: { readonly more: Parameters<ReturnType<typeof useAction>["run"]>[0] }) {
	const { t } = useMessages(messages);
	const action = useAction();
	return (
		<SideNavigation.Item>
			<Button hierarchy="tertiary" onClick={() => action.run(more)}>
				{t("more")}
			</Button>
			<ErrorLine text={action.error} />
		</SideNavigation.Item>
	);
}

function Note({ text }: { readonly text: string }) {
	return <Text className={styles.note}>{text}</Text>;
}
