/**
 * Browser/BFF helper. Authoritative generation lives on the FastAPI course engine
 * (`POST /api/courses/generate`) so production ALB `/api/*` stays on one backend.
 */
export const COURSE_GENERATE_PATH = '/api/courses/generate'
