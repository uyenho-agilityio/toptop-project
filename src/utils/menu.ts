import { APP_MODULES, USER_HIDDEN_MODULES } from '@/constants';
import type { ShellMenu, ShellViewer } from '@/types';

const hiddenFromUser: readonly string[] = USER_HIDDEN_MODULES;

// What the menu shows: an Admin sees every module, Settings and the AI
// Assistant; a User sees only the granted modules, never Tax (spec T-06).
export const getMenu = ({
  role,
  modules,
}: Pick<ShellViewer, 'role' | 'modules'>): ShellMenu => {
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
