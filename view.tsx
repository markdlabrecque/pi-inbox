// Which view the sidebar shows and which project the Inbox is narrowed to, both kept on this device, and their controls.
import { SegmentedControl } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useMessages, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useSyncExternalStore } from "react";
import styles from "./inbox.module.css";
import { messages } from "./messages.ts";
import { Projects } from "./sessions.ts";
import { createStored } from "./stored.ts";

export const view = createStored("mark.inbox.view", "tree");

export function useInboxShown(): boolean {
	return useSyncExternalStore(view.subscribe, view.get) === "inbox";
}

const project = createStored("mark.inbox.project", "");

/** The projects below `root`, and the one the Inbox is narrowed to: none while it isn't among them (archived, gone). */
export function useProjects(root: WorkspaceId) {
	const projects = useSelection(Projects, { workspace: root, screen: "pi.page" });
	const stored = useSyncExternalStore(project.subscribe, project.get);
	const rows = projects.kind === "ready" ? projects.rows : [];
	const selected = rows.find((row) => row.row === stored)?.row as WorkspaceId | undefined;
	return { rows, selected };
}

function ProjectFilter({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const { rows, selected } = useProjects(root);
	return (
		<select
			aria-label={t("project")}
			className={styles.filter}
			data-inbox-filter=""
			onChange={(event) => project.set(event.target.value)}
			value={selected ?? ""}
		>
			<option value="">{t("allProjects")}</option>
			{rows.map((row) => (
				<option key={row.row} value={row.row}>
					{row.name}
				</option>
			))}
		</select>
	);
}

export function ViewSwitch({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const shown = useInboxShown() ? "inbox" : "tree";
	return (
		<>
			<SegmentedControl.Root
				aria-label={t("view")}
				className={styles.switch}
				data-inbox-switch=""
				// Pressing the shown view answers none: it stays.
				onValueChange={(next) => view.set(next[0] ?? shown)}
				value={[shown]}
			>
				<SegmentedControl.Item data-inbox-view="tree" value="tree">
					{t("tree")}
				</SegmentedControl.Item>
				<SegmentedControl.Item data-inbox-view="inbox" value="inbox">
					{t("inbox")}
				</SegmentedControl.Item>
			</SegmentedControl.Root>
			{shown === "inbox" ? <ProjectFilter root={root} /> : null}
		</>
	);
}
