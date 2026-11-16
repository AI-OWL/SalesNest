/** Shared motion tokens for Teams UI. Animate opacity/transform only. */
export const teamsMotion = {
  duration: {
    fade: 0.28,
    number: 0.75,
    badge: 0.35,
  },
  ease: [0.22, 1, 0.36, 1] as const,
  stagger: 0.035,
  staggerCap: 12,
  slideY: 8,
};
