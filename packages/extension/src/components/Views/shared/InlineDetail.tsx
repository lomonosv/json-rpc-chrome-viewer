import React from 'react';
import cn from 'classnames';
import { Resizable, ResizeCallback } from 're-resizable';
import { useCacheContext } from '~/logic/CacheContext/CacheContext';
import RequestDetail from '~/components/RequestDetail';
import styles from './views.scss';

interface IComponentProps {
  className?: string;
}

/**
 * The selected call's detail, opened in place. It is the same RequestDetail
 * every layout uses - search highlighting, expand, copy, TypeScript - sized by
 * the Accordion's height so the two in-place styles share one remembered size.
 */
const InlineDetail = ({ className }: IComponentProps) => {
  const { accordionSectionHeight, updateAccordionSectionHeight } = useCacheContext();

  const handleResizeStop: ResizeCallback = (event, direction, elementRef) => {
    updateAccordionSectionHeight(elementRef.offsetHeight);
  };

  return (
    <Resizable
      className={cn(styles.inlineDetail, className)}
      enable={{
        top: false,
        right: false,
        bottom: true,
        left: false,
        topRight: false,
        bottomRight: false,
        bottomLeft: false,
        topLeft: false
      }}
      minHeight={160}
      defaultSize={{ width: '100%', height: accordionSectionHeight }}
      onResizeStop={handleResizeStop}
      handleClasses={{ bottom: styles.inlineDetailHandle }}
      // Inside the box: the cards around it clip their overflow, which cut the
      // default handle (half below the edge) in two.
      handleStyles={{ bottom: { bottom: 0, height: 8 } }}
    >
      <RequestDetail isClosable={false} />
    </Resizable>
  );
};

export default InlineDetail;
