import { describe, expect, it } from 'vitest';
import { resolveHatchModuleId } from './resolveHatchModuleId';

const MODULE_ID = '8270999e-20a7-4e8d-b69c-c211dc2e2577';

describe('resolveHatchModuleId', () => {
  it('prefers explicit prop', () => {
    expect(
      resolveHatchModuleId({
        moduleIdProp: MODULE_ID,
        pathname: '/library/courses/x/modules/other',
      }),
    ).toBe(MODULE_ID);
  });

  it('reads hatch learn path', () => {
    expect(
      resolveHatchModuleId({
        pathname: `/hatch/learn/modules/${MODULE_ID}/assessment`,
      }),
    ).toBe(MODULE_ID);
  });

  it('reads library lesson editor path', () => {
    expect(
      resolveHatchModuleId({
        pathname: `/library/courses/course-1/modules/${MODULE_ID}/lessons/lesson-1`,
      }),
    ).toBe(MODULE_ID);
  });

  it('reads hatch admin module editor path', () => {
    expect(
      resolveHatchModuleId({
        pathname: `/hatch/admin/course/modules/${MODULE_ID}`,
      }),
    ).toBe(MODULE_ID);
  });

  it('reads module_id query param', () => {
    const params = new URLSearchParams({ module_id: MODULE_ID });
    expect(
      resolveHatchModuleId({
        pathname: '/training/abc/results',
        searchParams: params,
      }),
    ).toBe(MODULE_ID);
  });

  it('returns empty when nothing matches', () => {
    expect(resolveHatchModuleId({ pathname: '/library' })).toBe('');
  });
});
