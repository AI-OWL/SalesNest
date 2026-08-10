import { describe, expect, it } from 'vitest'
import { rewriteLibraryCoursesApiPath } from './rewriteLibraryCoursesApiPath'

describe('rewriteLibraryCoursesApiPath', () => {
  it('maps list and create', () => {
    expect(rewriteLibraryCoursesApiPath('/api/library/courses', 'GET')).toBe(
      '/api/hatch/courses/list',
    )
    expect(rewriteLibraryCoursesApiPath('/api/library/courses/', 'POST')).toBe(
      '/api/hatch/courses/create',
    )
  })

  it('maps course id and nested routes', () => {
    const id = '36cfe443-c0fb-4deb-9a5b-fa723aa575b6'
    expect(rewriteLibraryCoursesApiPath(`/api/library/courses/${id}`, 'GET')).toBe(
      `/api/hatch/courses/${id}`,
    )
    expect(rewriteLibraryCoursesApiPath(`/api/library/courses/${id}/modules`, 'POST')).toBe(
      `/api/hatch/courses/${id}/modules`,
    )
  })

  it('preserves query strings', () => {
    expect(rewriteLibraryCoursesApiPath('/api/library/courses?x=1', 'GET')).toBe(
      '/api/hatch/courses/list?x=1',
    )
  })

  it('leaves hatch paths alone', () => {
    expect(rewriteLibraryCoursesApiPath('/api/hatch/courses/list', 'GET')).toBe(
      '/api/hatch/courses/list',
    )
  })
})
