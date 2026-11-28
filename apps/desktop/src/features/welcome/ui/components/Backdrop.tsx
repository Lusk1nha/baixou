/**
 * Soft colour glow behind the welcome screens, from the brand tokens only. Plain radial gradients, still: big blurred
 * layers that animate forever flicker and leave edges in WebKitGTK (the desktop webview), where the browser was fine.
 */
export function Backdrop() {
  const glow = (shape: string, token: string, percent: number) =>
    `radial-gradient(${shape}, color-mix(in oklab, ${token} ${percent}%, transparent), transparent)`;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: [
          glow('42rem 32rem at 50% -6rem', 'var(--primary)', 22),
          glow('30rem 26rem at 100% 100%', 'var(--accent)', 100),
          glow('24rem 22rem at 0% 100%', 'var(--primary)', 12),
        ].join(','),
      }}
    />
  );
}
