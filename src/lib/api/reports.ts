import { gramRequest, callGram } from './_helpers';

export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface Report {
	id: string;
	exercise: string;
	attempt: string;
	evaluation: string;
	rule_name: string;
	position: number | null;
	context: string;
	message: string;
	status: ReportStatus;
	reply: string;
	reporter: string;
	reporter_username: string;
	reporter_role: string;
	student_username: string;
	recipients_label: string;
	to_admin: boolean;
	handled_by_username: string;
	handled_at: string;
	created: string;
	mine: boolean;
}

export interface NewReport {
	exercise: string;
	message: string;
	position?: number | null;
	context?: string;
	attempt?: string;
}

export const reportsApi = {
	create: (r: NewReport) => callGram<Report>('reports', r as unknown as Record<string, unknown>),
	list: (box: 'inbox' | 'sent', status: 'open' | 'all') =>
		gramRequest<{ items: Report[] }>('GET', `reports?box=${box}&status=${status}`),
	count: () => gramRequest<{ open: number; sent: number }>('GET', 'reports/count'),
	setStatus: (id: string, status: ReportStatus, reply: string) =>
		callGram<Report>(`reports/${id}`, { status, reply })
};

export const STATUS_LABELS: Record<ReportStatus, string> = {
	open: 'En attente',
	resolved: 'Corrigé',
	dismissed: 'Sans suite'
};
