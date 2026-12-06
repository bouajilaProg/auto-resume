import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import IconButton from "@atlaskit/button/icon/button";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import ChevronRight from "@atlaskit/icon/core/chevron-right";
import Plus from "@atlaskit/icon/core/add";

export function SidebarGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return <section className="sidebar-group" aria-labelledby={id}>
    <h2 id={id} className="sidebar-group-label">{label}</h2>{children}
  </section>;
}

type RowProps = {
  label: string; icon?: ReactNode; selected?: boolean; onSelect: () => void;
  handle?: ReactNode; actions?: ReactNode; dropProps?: HTMLAttributes<HTMLDivElement>; dropTarget?: boolean;
};

function SidebarRow({ label, icon, selected, onSelect, handle, actions, dropProps, dropTarget, expanded, childrenId, onToggle, child = false }: RowProps & {
  expanded?: boolean; childrenId?: string; onToggle?: () => void; child?: boolean;
}) {
  return <div {...dropProps} className={`sidebar-row ${child ? "sidebar-item" : "sidebar-parent"} ${dropTarget ? "drop-target" : ""}`} data-selected={selected || undefined}>
    <span className="sidebar-drag">{handle}</span>
    <button type="button" className="sidebar-row-button" aria-current={selected ? "true" : undefined}
      aria-expanded={expanded} aria-controls={childrenId} onClick={onSelect} onKeyDown={event => {
        if (onToggle && ((event.key === "ArrowLeft" && expanded) || (event.key === "ArrowRight" && !expanded))) {
          event.preventDefault(); onToggle();
        }
      }}>
      <span className="sidebar-chevron" />
      <span className="sidebar-icon">{icon}</span><span className="sidebar-label">{label}</span>
    </button>
    {expanded !== undefined && <span className="sidebar-toggle"><IconButton appearance="subtle" spacing="compact"
      label={`${expanded ? "Collapse" : "Expand"} ${label}`} aria-expanded={expanded} aria-controls={childrenId}
      icon={expanded ? ChevronDown : ChevronRight} onClick={onToggle} /></span>}
    <div className="sidebar-actions">{actions}</div>
  </div>;
}

export function SidebarSection({ children, expanded, onToggle, onAdd, ...props }: RowProps & {
  children?: ReactNode; expanded?: boolean; onToggle?: () => void; onAdd?: () => void;
}) {
  const id = useId();
  return <section className="sidebar-section">
    <SidebarRow {...props} expanded={expanded} onToggle={onToggle} childrenId={expanded !== undefined ? id : undefined}
      actions={onAdd && <span className="sidebar-add"><IconButton appearance="subtle" spacing="compact" label={`Add to ${props.label}`} icon={Plus} onClick={onAdd} /></span>} />
    {expanded !== undefined && <div id={id} className="sidebar-children" hidden={!expanded}>{children}</div>}
  </section>;
}

export function SidebarItem(props: RowProps) {
  return <SidebarRow {...props} child />;
}
