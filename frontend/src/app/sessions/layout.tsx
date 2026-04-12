/**
 * Same canvas + tokens as Training / Hatch course hub — see `.sn-training-canvas` in globals.css.
 */
export default function SessionsLayout({ children }: { children: React.ReactNode }) {
  return <div className="sn-training-canvas">{children}</div>;
}
