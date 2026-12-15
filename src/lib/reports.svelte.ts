import { auth } from './auth.svelte';
import { reportsApi } from './api/reports';

/** Nombre de signalements à traiter (lien dans le menu). Rafraîchi au plus toutes les 60 s. */
class ReportsState {
	open = $state(0);
	sent = $state(0);
	private last = 0;
	private user = '';

	async refresh(force = false) {
		const id = auth.user?.id ?? '';
		if (!id) {
			this.open = 0;
			this.sent = 0;
			return;
		}
		if (!force && id === this.user && Date.now() - this.last < 60_000) return;
		this.user = id;
		this.last = Date.now();
		try {
			const c = await reportsApi.count();
			this.open = c.open;
			this.sent = c.sent;
		} catch {
			/* hors ligne : on garde l'ancien compte */
		}
	}
}

export const reportsState = new ReportsState();
