import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Locale-aware Link and router helpers for client and server components.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
