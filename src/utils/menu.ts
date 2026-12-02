import { APP_MODULES, USER_HIDDEN_MODULES } from '@/constants';
import type { ShellMenu, ShellViewer } from '@/types';

const hiddenFromUser: readonly string[] = USER_HIDDEN_MODULES;

// What the menu shows: an Admin sees every module, Settings and the AI
// Assistant; a User sees only the granted modules, never Tax (spec T-06). The
// System Admin has no Business, so it sees no module, no Settings and no Ask AI,
// whatever its role says (spec m1-auth-permissions, m1-foundation, T-17).
export const getMenu = ({
  role,
  modules,
  isSystemAdmin,
}: Pick<ShellViewer, 'role' | 'modules' | 'isSystemAdmin'>): ShellMenu => {
  if (isSystemAdmin)
    return { modules: [], showSettings: false, showAskAi: false };
  const isAdmin = role === 'admin';

  return {
    modules: APP_MODULES.filter(
      code =>
        isAdmin || (modules.includes(code) && !hiddenFromUser.includes(code)),
    ),
    showSettings: isAdmin,
    showAskAi: isAdmin,
  };
};
