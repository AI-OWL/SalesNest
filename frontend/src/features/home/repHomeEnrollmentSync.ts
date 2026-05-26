/** Dispatched when the rep home active course enrollment changes (e.g. course picker on home). */
export const REP_HOME_ENROLLMENT_EVENT = 'sn-rep-home-enrollment';

export function dispatchRepHomeEnrollmentChanged(enrollmentId: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REP_HOME_ENROLLMENT_EVENT, { detail: { enrollmentId } }));
}
