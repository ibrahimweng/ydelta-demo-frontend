/**
 * Where "Read more" in a tip goes. Set DOCS_URL to the hosted docs (no
 * trailing slash) and each section's path below; until then tips show
 * without the link.
 */
export const DOCS_URL = '';

export type DocSection = 'summary' | 'glossary' | 'built' | 'vaults' | 'rates' | 'borrowing' | 'lenders' | 'liquidation' | 'keepers' | 'parameters';

export const DOC_PATHS: Record<DocSection, string> = {
  summary: '',
  glossary: '/glossary',
  built: '/how-yDelta-is-built',
  vaults: '/credit-vaults',
  rates: '/rates-and-fees',
  borrowing: '/borrowing',
  lenders: '/lender-capital-return-and-exits',
  liquidation: '/liquidation-settlement-and-losses',
  keepers: '/keeper-operations',
  parameters: '/parameters',
};

export const docLink = (d: DocSection) => (DOCS_URL ? `${DOCS_URL}${DOC_PATHS[d]}` : null);
