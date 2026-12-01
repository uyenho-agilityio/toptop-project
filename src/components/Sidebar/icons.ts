import {
  FileChartColumn,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Package,
  ShoppingCart,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { ModuleCode } from '@/types';

export const MODULE_ICONS: Record<ModuleCode, LucideIcon> = {
  overview: LayoutDashboard,
  sales: ShoppingCart,
  marketing: Megaphone,
  inventory: Package,
  supplier: Truck,
  finance: Wallet,
  tax: Landmark,
  reports: FileChartColumn,
};
