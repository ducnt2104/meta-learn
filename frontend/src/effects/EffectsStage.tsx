import React from 'react';
import { VisualFXProvider, type VisualFXStageProps } from './VisualFXProvider';

export interface EffectsStageProps extends Omit<VisualFXStageProps, 'children'> {
  /** Pauses the rAF particle loop and hides canvases (e.g. inside active `/exam/*` routes). */
  paused?: boolean;
}

/**
 * Single Unified Effects Stage (v8.0):
 * Delegates cleanly to `VisualFXProvider` so all callers render the upgraded
 * adaptive 60FPS desktop / 30FPS mobile Canvas 2D stage with `data-live-bg="true"`
 * and full Tier 1->7 escalation.
 */
export const EffectsStage: React.FC<EffectsStageProps> = (props) => {
  const { paused = false, lowSpecMode = false, intensity = 'off' === props.intensity ? 'off' : props.intensity } = props;
  if (paused || lowSpecMode || intensity === 'off') {
    return null;
  }
  return <VisualFXProvider {...props} />;
};

export default EffectsStage;
