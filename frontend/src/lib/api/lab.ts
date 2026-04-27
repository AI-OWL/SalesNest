/**
 * The Lab — data + create helpers.
 * Runtime fetches use the browser session (`fetchLabPageData`); do not import `fetchLabPageData` from RSC.
 */
export { fetchLabPageData, fetchLabData, type FetchLabPageDataResult } from './labFetch';
export { buildLabPageData } from './labMappers';
export { createModuleFromLab } from './labCreateModule';
