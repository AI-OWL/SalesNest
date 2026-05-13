import { notFound } from 'next/navigation';
import CourseRoomsDemoClient from './CourseRoomsDemoClient';

/**
 * Hard-disable demo flow outside development so it never surfaces in production.
 */
export default function CourseRoomsDemoPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }
  return <CourseRoomsDemoClient />;
}
