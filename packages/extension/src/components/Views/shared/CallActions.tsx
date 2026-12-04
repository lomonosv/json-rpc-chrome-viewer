import React, { useState } from 'react';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { useInterceptorContext } from '~/logic/Interceptor/InterceptorContext';
import useEditRequestModal from '~/components/RequestList/Request/EditRequestModal/useEditRequestModal';
import CopyButton from '~/components/common/CopyButton';
import styles from './views.scss';

interface IComponentProps {
  item: IRequest;
}

// Resend and mock act from the inspected page, so neither applies to a
// websocket frame, an in-flight call or one the server made (see Request.tsx).
export const isReplayable = (item: IRequest): boolean => !item.isWebSocket && !item.isPending && !item.isServerSide;

const CallActions = ({ item }: IComponentProps) => {
  const { addRuleFromRequest } = useInterceptorContext();
  const { EditRequestModal, isEditRequestModalVisible, showEditRequestModal, hideEditRequestModal } =
    useEditRequestModal();
  const [isRuleAdded, setIsRuleAdded] = useState<boolean>(false);

  const handleMock = () => {
    addRuleFromRequest(item);
    setIsRuleAdded(true);
    setTimeout(() => setIsRuleAdded(false), 700);
  };

  return (
    // Clicks stay here: the card's own click would otherwise collapse it.
    <div className={styles.actions} onClick={(e) => e.stopPropagation()}>
      <CopyButton text={getRequestLabel(item)} hint="Copy method name" className={styles.actionIcon} />
      {isReplayable(item) && (
        <>
          <button type="button" className={styles.actionButton} onClick={showEditRequestModal}>
            Resend
          </button>
          <button type="button" className={styles.actionButtonPrimary} onClick={handleMock}>
            {isRuleAdded ? 'Rule added' : 'Mock response'}
          </button>
        </>
      )}
      {isEditRequestModalVisible && (
        <EditRequestModal isVisible={isEditRequestModalVisible} item={item} close={hideEditRequestModal} />
      )}
    </div>
  );
};

export default CallActions;
