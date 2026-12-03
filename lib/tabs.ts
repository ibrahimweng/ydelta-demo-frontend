export type Tab = 'lend' | 'borrow' | 'money' | 'vaults' | 'mine' | 'keeper';

export const SIMPLE_TABS: { id: Tab; label: string }[] = [
  { id: 'lend', label: 'Lend' },
  { id: 'borrow', label: 'Borrow' },
  { id: 'money', label: 'Dashboard' },
];

export const PRO_TABS: { id: Tab; label: string }[] = [
  { id: 'vaults', label: 'All Vaults' },
  { id: 'mine', label: 'My Vaults' },
  { id: 'keeper', label: 'Keeper' },
];

export const isTab = (t: string | null): t is Tab => !!t && [...SIMPLE_TABS, ...PRO_TABS].some((x) => x.id === t);
export const isProTab = (t: Tab) => PRO_TABS.some((x) => x.id === t);
