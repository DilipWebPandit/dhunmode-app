import { apiFetch } from './http';

export type ApiSite = {
  id: string;
  domain: string;
  enabled: boolean;
  categoryId: string | null;
  createdAt: string;
};

export const fetchSites = () => apiFetch<{ sites: ApiSite[] }>('/sites').then(r => r.sites);

export const addSite = (domain: string, categoryId?: string) =>
  apiFetch<{ site: ApiSite }>('/sites', { method: 'POST', body: JSON.stringify({ domain, categoryId }) }).then(r => r.site);

export const toggleSite = (id: string, enabled: boolean) =>
  apiFetch<{ site: ApiSite }>(`/sites/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }).then(r => r.site);

export const removeSite = (id: string) => apiFetch<void>(`/sites/${id}`, { method: 'DELETE' });
