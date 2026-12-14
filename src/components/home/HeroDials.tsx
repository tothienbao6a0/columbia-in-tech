'use client';

/**
 * Development-only DialKit panel for the hero entrance. HeroStage loads this
 * lazily behind `process.env.NODE_ENV === 'development'`, so dialkit and its styles never reach
 * the production bundle. Values flow back up through `onChange`.
 */
import { useEffect, useRef } from 'react';
import { DialRoot, useDialKit } from 'dialkit';
import 'dialkit/styles.css';
import type { HeroDialValues } from './HeroStage';

type Props = {
  defaults: HeroDialValues;
  onChange: (values: HeroDialValues) => void;
  onReplay: () => void;
};

export default function HeroDials({ defaults, onChange, onReplay }: Props) {
  const replayRef = useRef(onReplay);
  replayRef.current = onReplay;

  const params = useDialKit(
    'Hero entrance',
    {
      tileStagger: [defaults.tileStagger, 0, 0.3], // s between tile pairs
      tileSpring: {
        type: 'spring',
        visualDuration: defaults.tileSpring.visualDuration ?? 0.7,
        bounce: defaults.tileSpring.bounce ?? 0.18,
      },
      arcRadius: [defaults.arcRadius, 0.45, 0.8], // fraction of arc width
      driftSpeed: [defaults.driftSpeed, 0, 0.6], // slots per second
      headlineDelay: [defaults.headlineDelay, 0, 2000], // ms after hydration
      replay: { type: 'action', label: 'Replay entrance' },
    },
    { onAction: (action) => action === 'replay' && replayRef.current() },
  );

  const key = JSON.stringify(params);
  useEffect(() => {
    onChange({
      tileStagger: params.tileStagger,
      tileSpring: params.tileSpring as HeroDialValues['tileSpring'],
      arcRadius: params.arcRadius,
      driftSpeed: params.driftSpeed,
      headlineDelay: params.headlineDelay,
    });
    // `key` captures every value; `params` is a fresh object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, onChange]);

  return <DialRoot position="top-right" />;
}
