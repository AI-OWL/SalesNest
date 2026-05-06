'use client';

import { type ReactNode } from 'react';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';

export default function HatchPlacementLayout({ children }: { children: ReactNode }) {
  return <SnHatchPageCanvas>{children}</SnHatchPageCanvas>;
}
