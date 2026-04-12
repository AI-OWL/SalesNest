/**
 * Same canvas + tokens as Training / Hatch — see `.sn-training-canvas` in globals.css.
 */
export default function LeaderboardLayout({ children }: { children: React.ReactNode }) {
  return <div className="sn-training-canvas">{children}</div>;
}
