import { NavLink } from "react-router-dom";

interface PillSubNavTab {
  to: string;
  label: string;
  end?: boolean;
}

interface PillSubNavProps {
  tabs: PillSubNavTab[];
  ariaLabel: string;
}

export function PillSubNav({ tabs, ariaLabel }: PillSubNavProps) {
  return (
    <nav
      className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-surface p-1"
      aria-label={ariaLabel}
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `shrink-0 rounded-md px-3.5 py-2 text-sm font-medium transition-colors focus-ring ${
              isActive
                ? "bg-primary-600 text-white"
                : "text-text-muted hover:bg-surface-muted hover:text-text"
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
