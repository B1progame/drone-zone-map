import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';

const ease = Easing.bezier(0.65, 0, 0.2, 1);
const rot = (-14 * Math.PI) / 180;
const point = (a: number) => {
  const x = 44 * Math.cos(a), y = 14 * Math.sin(a);
  return [64 + x * Math.cos(rot) - y * Math.sin(rot), 74 + x * Math.sin(rot) + y * Math.cos(rot)];
};

export const Logo = () => {
  const f = useCurrentFrame(), t = f / 30;
  const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
  const tile = interpolate(t, [0, 0.5], [0.8, 1], { ...clamp, easing: Easing.out(Easing.exp) });
  const tileOpacity = interpolate(t, [0, 0.35], [0, 1], clamp);
  const draw = interpolate(t, [0.3, 1.05], [1, 0], { ...clamp, easing: ease });
  const orbit = interpolate(t, [0.8, 1.5], [1, 0], clamp);
  const angle = interpolate(t, [1.05, 2.05], [0, Math.PI * 2], { ...clamp, easing: ease });
  const droneOpacity = interpolate(t, [1.05, 1.2], [0, 1], clamp);
  const [dx, dy] = point(angle);
  const shift = interpolate(t, [1.9, 2.6], [0, -150], { ...clamp, easing: ease });
  const wordOpacity = interpolate(t, [2.1, 2.7], [0, 1], clamp);
  const wordX = interpolate(t, [2.1, 2.7], [-40, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse 60% 55% at 50% 50%, #0d1220, #050608 70%)', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: 1000, height: 440, margin: '-220px 0 0 -500px', transform: `translateX(${shift}px)` }}>
        <svg viewBox="0 0 128 128" style={{ position: 'absolute', width: 440, height: 440, opacity: tileOpacity, transform: `scale(${tile})`, filter: 'drop-shadow(0 0 60px rgba(59,130,246,.5))' }}>
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22262f"/><stop offset="1" stopColor="#0a0b0e"/></linearGradient>
            <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#6cb4ff"/></linearGradient>
            <clipPath id="front"><rect x="0" y="70" width="128" height="40"/></clipPath>
          </defs>
          <rect width="128" height="128" rx="30" fill="url(#bg)"/>
          <ellipse cx="64" cy="74" rx="44" ry="14" fill="none" stroke="#6cb4ff" strokeOpacity=".35" strokeWidth="2.5" transform="rotate(-14 64 74)" pathLength={1} strokeDasharray={1} strokeDashoffset={orbit}/>
          <path d="M30 100 64 26 98 100" fill="none" stroke="url(#ag)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={draw}/>
          <ellipse cx="64" cy="74" rx="44" ry="14" fill="none" stroke="#6cb4ff" strokeWidth="3" transform="rotate(-14 64 74)" clipPath="url(#front)" pathLength={1} strokeDasharray={1} strokeDashoffset={orbit}/>
          <g transform={`translate(${dx} ${dy})`} opacity={droneOpacity}><circle r="11" fill="#6cb4ff" fillOpacity=".35"/><circle r="6" fill="#fff"/></g>
        </svg>
        <div style={{ position: 'absolute', left: 520, top: 128, fontSize: 190, fontWeight: 700, letterSpacing: '-0.045em', color: '#f5f5f7', lineHeight: 1, opacity: wordOpacity, transform: `translateX(${wordX}px)` }}>Aeris</div>
        <div style={{ position: 'absolute', left: 526, top: 330, fontSize: 40, fontWeight: 500, color: '#8e8e93', opacity: interpolate(t, [2.4, 2.9], [0, 1], clamp) }}>Check the sky before you launch.</div>
      </div>
    </AbsoluteFill>
  );
};
