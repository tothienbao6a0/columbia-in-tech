'use client';

/**
 * Development-only DialKit panel for the hero type. HeroStage loads this
 * lazily behind `process.env.NODE_ENV === 'development'`, so dialkit and its
 * styles never reach the production bundle. Values flow back up through `onChange`.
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
  const { axes, spring } = defaults;

  const params = useDialKit(
    'Hero type',
    {
      waveSpeed: [defaults.waveSpeed, 0.25, 3], // × entrance crest and ambient loop speed
      radius: [defaults.radius, 0.3, 4], // em the cursor's swell reaches
      minWght: [axes.minWght, 100, 900],
      maxWght: [axes.maxWght, 100, 900],
      minRond: [axes.minRond, 0, 100],
      maxRond: [axes.maxRond, 0, 100],
      stiffness: [spring.stiffness, 20, 600], // spring pull
      damping: [spring.damping, 2, 60], // critical ≈ 2·√stiffness
      replay: { type: 'action', label: 'Replay entrance' },
    },
    { onAction: (action) => action === 'replay' && replayRef.current() },
  );

  const key = JSON.stringify(params);
  useEffect(() => {
    onChange({
      waveSpeed: params.waveSpeed,
      radius: params.radius,
      axes: { minWght: params.minWght, maxWght: params.maxWght, minRond: params.minRond, maxRond: params.maxRond },
      spring: { stiffness: params.stiffness, damping: params.damping },
    });
    // `key` captures every value; `params` is a fresh object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, onChange]);

  return <DialRoot position="top-right" />;
}
