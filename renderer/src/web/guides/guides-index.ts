/**
 * The guide library. The content lives in content/guides/<id>/ (pt.json, en.json and images);
 * dataParser/build-content.mjs checks it and writes guides.generated.ts (npm run content). No registration needed.
 */
import type { Guide } from './guide-types';
import { GUIDES, GUIDES_EN } from './guides.generated';

export { GUIDES, GUIDES_EN };

/** Guide list in the interface language. */
export const guidesFor = (lang: string): Guide[] => (lang === 'en' ? GUIDES_EN : GUIDES);
