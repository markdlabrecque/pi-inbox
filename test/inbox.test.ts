// A full page: the view is this plugin's wiring into the coding app's sidebar. Needs Chrome or Chromium.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type EpochMs, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { inboxPlugin } from "../plugin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

it("lists sessions under Waiting and archives one into Archived, with Undo and Restore", async () => {
	const dir = mkdtempSync(join(tmpdir(), "inbox-"));
	const plugin = join(dir, "pi-inbox");
	cpSync(ROOT, plugin, { recursive: true, filter: (from) => !["node_modules", "test"].includes(basename(from)) });
	const page = await openPage({ plugins: [plugin], as: owner, viewport: DESKTOP }, context);
	try {
		const things = await thingsStore(page.server.host, context);
		const by = { kind: "plugin", plugin: inboxPlugin.name } as const;
		const project = await things.makeWorkspace(
			{ kind: Project.name, workspace: things.pi, name: "Webshop", input: { folder: "/tmp" }, by },
			context,
		);
		const session = await things.makeWorkspace(
			{ kind: SessionWorkspace.name, workspace: project, name: "Fix the cart", input: {}, by },
			context,
		);
		const { browser } = page;
		const shows = (selector: string) => browser.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
		const gone = (selector: string) => browser.wait(`document.querySelector(${JSON.stringify(selector)}) === null`);
		const row = `[data-inbox-group="waiting"] [data-inbox-session="${session}"]`;

		await page.open(`/w/${things.pi}/${project}`);
		await browser.click('[data-inbox-view="inbox"]');
		await shows(row);
		await browser.wait(
			`(() => { const name = document.querySelector('[data-inbox-session] [data-coding-row-name]'); return name !== null && getComputedStyle(name, "::before").content === '"Webshop"' && document.querySelector('[data-coding-places]').offsetParent === null; })()`,
		);
		await shows('[data-inbox-group="working"] [data-inbox-count]');
		for (let i = 0; i < 30; i++)
			await things.makeWorkspace(
				{ kind: SessionWorkspace.name, workspace: project, name: `Filler ${i}`, input: {}, by },
				context,
			);
		await browser.wait(`document.querySelectorAll('[data-inbox-session]').length > 20`);
		// Working and Archived stay in view at the bottom however long Waiting is.
		await browser.wait(
			`(() => { const list = document.querySelector('[data-inbox-group="waiting"]'); const pinned = document.querySelector('[data-inbox-pinned]').getBoundingClientRect(); return list.scrollHeight > list.clientHeight && pinned.bottom <= innerHeight && pinned.top >= list.getBoundingClientRect().bottom - 1; })()`,
		);

		await shows(`${row} [data-inbox-archive]`);
		await browser.click(`${row} [data-inbox-archive]`);
		await gone(row);
		await browser.click("[data-inbox-undo] button");
		await shows(row);

		// Archived stays readable: opening it leaves it archived.
		const archived = `[data-inbox-group="archived"] [data-inbox-session="${session}"]`;
		await browser.click(`${row} [data-inbox-archive]`);
		await gone(row);
		await browser.click('[data-inbox-group="archived"] button[aria-expanded]');
		await browser.click(`${archived} [data-coding-row="${session}"]`);
		await browser.wait(`location.pathname.includes(${JSON.stringify(session)})`);
		await shows(archived);
		await gone(row);

		await browser.click(`${archived} [data-inbox-restore]`);
		await shows(row);
		await gone(archived);

		const other = await things.makeWorkspace(
			{ kind: Project.name, workspace: things.pi, name: "Blog", input: { folder: "/tmp" }, by },
			context,
		);
		const extra: string[] = [];
		for (const [name, workspace] of [
			["Draft a post", other],
			["Old checkout", project],
			["Ship it", other],
		] as const)
			extra.push(
				await things.makeWorkspace({ kind: SessionWorkspace.name, workspace, name, input: {}, by }, context),
			);
		const [draft, old] = extra;
		const inWaiting = (id?: string) => `[data-inbox-group="waiting"] [data-inbox-session="${id}"]`;
		await browser.click(`${inWaiting(draft)} [data-inbox-archive]`);
		await gone(inWaiting(draft));
		await page.server.host.root(
			async (ctx) => {
				const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
				await move?.archiveWorkspace({ workspace: old as typeof session, archived: true }, ctx);
			},
			context,
			{ principal: await owner(page.server, context) },
		);
		// Its row arriving moves the ones above: wait for it before the next click.
		await shows(`[data-inbox-pi-archived="${old}"]`);
		await browser.click(`${row} [data-inbox-archive]`);
		await shows(archived);

		// The project filter narrows every list.
		const pick = (value: string) =>
			browser.evaluate(
				`(() => { const e = document.querySelector('[data-inbox-filter]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`,
			);
		await pick(other);
		await gone(archived);
		await gone(`[data-inbox-pi-archived="${old}"]`);
		await shows(`[data-inbox-group="archived"] [data-inbox-session="${draft}"]`);
		await shows(inWaiting(extra[2]));
		await pick("");
		await shows(archived);
		await browser.click(`${archived} [data-inbox-restore]`);
		await shows(row);

		// A newer message brings it back.
		await browser.click(`${row} [data-inbox-archive]`);
		await shows(archived);
		await page.server.host.root(async (ctx) => {
			const facts = { row: session, touchedAt: (Date.now() + 1000) as EpochMs };
			await setRowFacts(await ctx.get(Things, {}), SessionWorkspace, facts, ctx);
		}, context);
		await shows(row);
		await gone(archived);

		// One in Pi's own archive: opening it moves it to the Inbox's, readable.
		await page.server.host.root(
			async (ctx) => {
				const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
				await move?.archiveWorkspace({ workspace: session, archived: true }, ctx);
			},
			context,
			{ principal: await owner(page.server, context) },
		);
		await browser.click(`[data-inbox-pi-archived="${session}"] [data-inbox-open]`);
		await shows(archived);
		await browser.wait(`location.pathname.includes(${JSON.stringify(session)})`);
		await gone(row);

		await browser.click('[data-inbox-view="tree"]');
		await gone("[data-inbox]");
		await browser.wait(`document.querySelector('[data-coding-places]').offsetParent !== null`);
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(context);
		rmSync(dir, { recursive: true, force: true });
	}
});
