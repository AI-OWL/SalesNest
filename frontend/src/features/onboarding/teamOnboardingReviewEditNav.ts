/** Team flow step index for the final review screen (before Company Information). */
export const TEAM_FINAL_REVIEW_STEP = 8;

export function reviewEditBackLabel(returnToFinalReview?: boolean): string {
  return returnToFinalReview ? 'Back to review' : 'Back';
}

export function reviewEditForwardLabel(
  returnToFinalReview: boolean | undefined,
  isReview: boolean,
  isLastQuestion: boolean,
): string {
  if (returnToFinalReview) return 'Save and return to review';
  if (isReview) return 'Continue';
  if (isLastQuestion) return 'Review';
  return 'Next';
}

export function handleReviewEditGoPrev(
  returnToFinalReview: boolean | undefined,
  onBack: () => void,
  defaultGoPrev: () => void,
): void {
  if (returnToFinalReview) {
    onBack();
    return;
  }
  defaultGoPrev();
}

export function handleReviewEditGoForward(
  returnToFinalReview: boolean | undefined,
  canProceed: boolean,
  onContinue: () => void,
  defaultGoForward: () => void,
): void {
  if (returnToFinalReview) {
    if (!canProceed) return;
    void onContinue();
    return;
  }
  defaultGoForward();
}
