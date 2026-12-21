/** The Outhold ring. The ball sits outside when you're ahead and inside when you're behind. */
export function Mark({ inside = false, ring, ball, size, busy = false, label }: { inside?: boolean; ring: string; ball: string; size?: number; busy?: boolean; label?: string }) {
  return (
    <svg className={"mark" + (busy ? " busy" : "")} viewBox="0 0 100 100" width={size} height={size} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <circle cx="46" cy="54" r="30" fill="none" stroke={ring} strokeWidth="16" />
      <circle className="ball" cx="46" cy="54" r="11" fill={ball} style={{ transform: inside || busy ? "translate(0,11px)" : "translate(37px,-37px)" }} />
    </svg>
  );
}
export const Logo = ({ light = false }: { light?: boolean }) => (
  <span className="logo"><Mark ring={light ? "#fff" : "#1F3DFF"} ball={light ? "#FFB3D4" : "#FF6FAE"} size={34} />outhold</span>
);
