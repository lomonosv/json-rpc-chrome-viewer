import React from 'react';
import cn from 'classnames';
import { IServerGroup } from '~/logic/HTTPArchive/IListRow';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import styles from './views.scss';

interface IComponentProps {
  group: IServerGroup;
  className?: string;
}

// The table's server group heading, for the in-place styles. Collapsing still
// happens in HttpArchiveContext, so ↑/↓ never lands on a hidden row.
const GroupHeading = ({ group, className }: IComponentProps) => {
  const { toggleServerGroup } = useRequestContext();

  return (
    <button
      type="button"
      className={cn(styles.groupHeading, className)}
      aria-expanded={group.isExpanded}
      title={group.isExpanded ? 'Collapse server-side calls' : 'Expand server-side calls'}
      onClick={() => toggleServerGroup(group.id)}
    >
      <span aria-hidden="true" className={cn(styles.chevron, { [styles.isOpen]: group.isExpanded })} />
      <span className={styles.groupTag}>SERVER</span>
      <span className={styles.groupLabel}>{group.label}</span>
      <span className={styles.groupCount}>
        {group.count} {group.count === 1 ? 'call' : 'calls'}
      </span>
    </button>
  );
};

export default GroupHeading;
