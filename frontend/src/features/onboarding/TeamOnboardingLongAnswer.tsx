'use client';

import { OnboardingExpandableTextField } from '@/features/onboarding/OnboardingExpandableTextField';
import { TeamOnboardingAttachInlineTextarea } from '@/features/onboarding/teamOnboardingDocAttach';

type Props = {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  modalTitle: string;
  modalDescription?: string;
  onAttach?: () => void;
  previewLines?: number;
  disabled?: boolean;
};

/** Long-answer field for team onboarding — compact preview, full editor in modal. */
export function TeamOnboardingLongAnswer({
  id,
  value,
  onChange,
  placeholder,
  modalTitle,
  modalDescription,
  onAttach,
  previewLines = 3,
  disabled,
}: Props) {
  return (
    <OnboardingExpandableTextField
      id={id}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      modalTitle={modalTitle}
      modalDescription={modalDescription}
      previewLines={previewLines}
      disabled={disabled}
      attachControl={
        onAttach ? <TeamOnboardingAttachInlineTextarea inline onClick={onAttach} /> : undefined
      }
    />
  );
}
