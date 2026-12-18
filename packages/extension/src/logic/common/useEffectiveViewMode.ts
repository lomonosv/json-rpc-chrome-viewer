import { ViewMode } from '~/logic/SettingsContext/ViewMode';
import useMediaQuery from './useMediaQuery';
import { compactQuery, portraitQuery } from './breakpoints';
import useIsNarrowLayout from './useIsNarrowLayout';

// Beside the list when wide, below it when narrow or tall, over it when very narrow.
const useEffectiveViewMode = (): ViewMode => {
  const isNarrowLayout = useIsNarrowLayout();
  const isCompactLayout = useMediaQuery(compactQuery);
  const isPortrait = useMediaQuery(portraitQuery);

  if (isCompactLayout) {
    return ViewMode.DrillDown;
  }

  return isNarrowLayout || isPortrait ? ViewMode.Stacked : ViewMode.Panes;
};

export default useEffectiveViewMode;
