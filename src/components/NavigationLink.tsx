'use client';

import Link, { useLinkStatus } from 'next/link';
import type { ComponentProps } from 'react';

function PendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? <span className="route-progress" aria-hidden="true" /> : null;
}

export default function NavigationLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<PendingIndicator /></Link>;
}
