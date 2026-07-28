import type { InteractionFormat } from '../resolveInteractionFormat';

/** Artifact produced by an interactive format for battlecard auto-harvest. */
export interface InteractionArtifact {
  sourceFormat: InteractionFormat;
  content: string;
  label?: string;
}

export interface InteractionBaseProps {
  onComplete: () => void;
  onArtifact?: (artifact: InteractionArtifact) => void;
  /** Admin preview — skip interaction gating. */
  variant?: 'learner' | 'admin';
}
