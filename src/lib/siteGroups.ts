import { CATEGORIES_BY_ID } from './categories';

export type Site = {
  id: string;
  domain: string;
  enabled: boolean;
  categoryId?: string;
  createdAt: number;
};

export type SiteRow =
  | { kind: 'site'; key: string; site: Site; createdAt: number }
  | {
      kind: 'group';
      key: string;
      category: (typeof CATEGORIES_BY_ID)[string];
      sites: Site[];
      allEnabled: boolean;
      createdAt: number;
    };

// Ported from focus-mode-web/lib/siteGroups.js — sites added via a category collapse into
// one row for that category (mainly for Adult Content: nobody wants 48 explicit domain
// names listed on screen), while a site typed in by hand keeps its own row.
export function groupSitesIntoRows(sites: Site[]): SiteRow[] {
  const individual: SiteRow[] = [];
  const grouped = new Map<string, Site[]>();
  for (const site of sites) {
    const category = site.categoryId && CATEGORIES_BY_ID[site.categoryId];
    if (!category) {
      individual.push({ kind: 'site', key: site.id, site, createdAt: site.createdAt });
      continue;
    }
    if (!grouped.has(category.id)) grouped.set(category.id, []);
    grouped.get(category.id)!.push(site);
  }
  const groups: SiteRow[] = Array.from(grouped.entries()).map(([categoryId, groupSites]) => ({
    kind: 'group',
    key: `category:${categoryId}`,
    category: CATEGORIES_BY_ID[categoryId],
    sites: groupSites,
    allEnabled: groupSites.every(s => s.enabled),
    createdAt: groupSites.reduce((earliest, s) => (s.createdAt < earliest ? s.createdAt : earliest), groupSites[0].createdAt),
  }));
  return [...individual, ...groups].sort((a, b) => a.createdAt - b.createdAt);
}
