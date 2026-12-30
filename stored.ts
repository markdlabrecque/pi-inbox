// A string kept in localStorage that components follow. Where the browser refuses storage it lasts for the page.

export function createStored(key: string, fallback: string) {
	const listeners = new Set<() => void>();
	let value: string | undefined;
	const get = (): string => {
		if (value === undefined) {
			try {
				value = localStorage.getItem(key) ?? fallback;
			} catch {
				value = fallback;
			}
		}
		return value;
	};
	return {
		get,
		set(next: string): void {
			value = next;
			try {
				localStorage.setItem(key, next);
			} catch {}
			for (const listener of listeners) listener();
		},
		subscribe(listener: () => void): () => void {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
	};
}
