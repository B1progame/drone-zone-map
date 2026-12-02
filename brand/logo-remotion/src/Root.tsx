import { Composition } from 'remotion';
import { Logo } from './Logo';
export const Root = () => <Composition id="Logo" component={Logo} durationInFrames={90} fps={30} width={1920} height={1080}/>;
