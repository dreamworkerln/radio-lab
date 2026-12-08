import SimulatorPanel from './SimulatorPanel.tsx';
import { HOVERING_LEVEL } from '../levels/HoveringLevel.ts';
/** Совместимая обёртка первого уровня. */
export default function HoveringPanel() { return <SimulatorPanel level={HOVERING_LEVEL}/>; }
