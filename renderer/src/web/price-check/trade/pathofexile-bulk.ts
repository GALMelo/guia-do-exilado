// Body of the search sent to the exchange market.
import type { Listing } from '../filters/interfaces';

/** Body of POST /api/trade2/exchange (exchange market). */
export function buildExchangeQuery(want: string, have: string[], listing: Listing, minimum?: number): unknown {
  return {
    engine: 'new',
    query: { status: { option: listing === 'any' ? 'any' : 'online' }, have, want: [want], ...(minimum ? { minimum } : {}) },
    sort: { have: 'asc' },
  };
}
