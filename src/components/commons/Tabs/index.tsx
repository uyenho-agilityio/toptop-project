import Link from 'next/link';

type TabItem = {
  key: string;
  label: string;
  /** The address of the tab; each tab is a link, so the page keeps its URL. */
  href: string;
};

type TabsProps = {
  items: TabItem[];
  /** The key of the tab that is open. */
  activeKey: string;
};

// A row of tabs drawn as links. The open tab is underlined and marked as the current page.
export const Tabs = ({ items, activeKey }: TabsProps) => (
  <nav className="mb-lg flex gap-lg border-b border-border">
    {items.map(item => {
      const isActive = item.key === activeKey;
      return (
        <Link
          key={item.key}
          href={item.href}
          aria-current={isActive ? 'page' : undefined}
          className={`shrink-0 border-b-2 px-xs pb-xs text-md ${
            isActive
              ? 'border-primary font-semibold text-foreground'
              : 'border-transparent text-muted-foreground'
          }`}
        >
          {item.label}
        </Link>
      );
    })}
  </nav>
);
