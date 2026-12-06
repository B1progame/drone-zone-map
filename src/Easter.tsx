import { useEffect, useRef, useState } from 'react';

const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
const LINES = ['Spotter says all clear.','Battery 100%. Ego 100%.','Keep it in sight.','Fly safe, land softer.','Checking the sky for you.'];

function DroneSvg({ small = false }: { small?: boolean }) {
  return <svg className={`miniDroneSvg${small ? ' small' : ''}`} viewBox="0 0 64 40" aria-hidden="true">
    <g className="mdRotors">
      <ellipse className="mdRotor r1" cx="10" cy="9" rx="9" ry="2.2"/>
      <ellipse className="mdRotor r2" cx="54" cy="9" rx="9" ry="2.2"/>
    </g>
    <path d="M14 11 26 20M50 11 38 20" stroke="#8e8e93" strokeWidth="2.5" strokeLinecap="round"/>
    <rect x="22" y="17" width="20" height="10" rx="5" fill="#2a2d35" stroke="#6cb4ff" strokeWidth="1.4"/>
    <circle cx="32" cy="29.5" r="3.2" fill="#0a0b0e" stroke="#6cb4ff" strokeWidth="1.2"/>
    <circle className="mdLed" cx="32" cy="22" r="1.6" fill="#6cb4ff"/>
  </svg>;
}

/** Hidden extras: a tiny patrol drone, a Konami code and a five-tap logo. Nothing here loads data or blocks anything. */
export function Easter({ page }: { page: string }) {
  const [clicks, setClicks] = useState(0), [toast, setToast] = useState(''), [swarm, setSwarm] = useState(false), [spin, setSpin] = useState(0);
  const typed = useRef<string[]>([]), logoTaps = useRef(0), logoTimer = useRef<number | undefined>(undefined), toastTimer = useRef<number | undefined>(undefined);
  const say = (text: string) => { setToast(text); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 2600); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && /input|textarea|select/i.test(event.target.tagName)) return;
      typed.current = [...typed.current, event.key.length === 1 ? event.key.toLowerCase() : event.key].slice(-KONAMI.length);
      if (typed.current.join() === KONAMI.join()) {
        const on = document.documentElement.classList.toggle('nightVision');
        say(on ? 'Night vision on.' : 'Night vision off.');
      }
    };
    const onLogo = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.brand')) return;
      logoTaps.current += 1; window.clearTimeout(logoTimer.current); logoTimer.current = window.setTimeout(() => { logoTaps.current = 0 }, 900);
      if (logoTaps.current >= 5) { logoTaps.current = 0; try { sessionStorage.removeItem('aeris:splash') } catch {} say('Reloading the intro…'); window.setTimeout(() => location.reload(), 700) }
    };
    window.addEventListener('keydown', onKey); window.addEventListener('click', onLogo);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('click', onLogo) };
  }, []);

  const poke = () => {
    const next = clicks + 1; setClicks(next); setSpin(value => value + 1);
    if (next % 5 === 0) { setSwarm(true); say('Swarm launched. Not legal, just cute.'); window.setTimeout(() => setSwarm(false), 6500) }
    else say(LINES[next % LINES.length]);
  };

  return <>
    {page === 'home' && <button className="miniDrone" onClick={poke} aria-label="Tiny drone. Tap it.">
      <span className="miniDroneBob" key={spin} style={{ animation: spin ? 'mdFlip .8s var(--hx-ease)' : undefined }}><DroneSvg/></span>
    </button>}
    {swarm && page !== 'map' && [1, 2, 3, 4, 5].map(i => <span className="miniDrone swarm" style={{ '--i': i } as React.CSSProperties} key={i} aria-hidden="true"><span className="miniDroneBob"><DroneSvg small/></span></span>)}
    {toast && <div className="eggToast" role="status">{toast}</div>}
  </>;
}
