'use client';

import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';

type OpsPageFrameProps = {
  overline: string;
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function OpsPageFrame({
  overline,
  title,
  description,
  actions,
  children,
}: OpsPageFrameProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        overline={overline}
        title={title}
        description={description}
        actions={actions}
        layout="stacked"
      />
      <div className="flex-1 px-5 pb-10 pt-6 sm:px-8">{children}</div>
    </div>
  );
}
