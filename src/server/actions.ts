'use server';

import 'server-only';

import { getAuth } from './auth';
import { createSignOut } from './session';

// Server Actions used by forms. Each one only wires the request's auth
// instance to logic that is tested on its own.

export const signOut = async () => createSignOut(getAuth())();
