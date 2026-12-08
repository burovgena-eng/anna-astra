'use client';

import { motion, useTransform, type MotionValue } from 'framer-motion';

const plates = [
  { ink: '#dfbfe9', path: 'M47 137 82 90 134 108 168 46 215 82 224 146 168 170 134 108', stars: [[47,137],[82,90],[134,108],[168,46],[215,82],[224,146],[168,170]] },
  { ink: '#f1d5a6', path: 'M86 40H174V176H86ZM130 67 155 108 130 149 105 108ZM130 91V125M113 108H147', stars: [[86,40],[174,40],[174,176],[86,176],[130,67],[155,108],[130,149]] },
  { ink: '#dfbfe9', path: 'M105 170V45L158 79 105 110 160 170M83 188 69 148 79 57 108 27 165 32 192 73 187 159 153 190Z', stars: [[105,170],[105,45],[158,79],[105,110],[160,170],[79,57],[187,159]] },
  { ink: '#f1d5a6', path: 'M130 36 201 77V151L130 192 59 151V77ZM130 67 165 114 130 161 95 114ZM59 151 201 77M59 77 201 151', stars: [[130,36],[201,77],[201,151],[130,192],[59,151],[59,77],[130,114]] },
];

export function AtlasPlate({ index, dashOffset }: { index: number; dashOffset?: MotionValue<number> }) {
  const plate = plates[index];
  return (
    <svg viewBox="0 0 260 218" aria-hidden="true" className="atlas-plate" style={{ color: plate.ink }}>
      <circle cx="130" cy="110" r="92" className="atlas-orbit" />
      <circle cx="130" cy="110" r="103" className="atlas-orbit atlas-orbit-outer" />
      <motion.path d={plate.path} pathLength="1" className="atlas-etch" style={dashOffset && { strokeDashoffset: dashOffset }} />
      {plate.stars.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.4 : 1.35} className="atlas-star" />)}
    </svg>
  );
}

function AtlasFrame({ index, progress }: { index: number; progress: MotionValue<number> }) {
  const center = (index + .5) / plates.length;
  const opacity = useTransform(progress, [center - .22, center, center + .22], [index === 0 ? 1 : 0, 1, index === plates.length - 1 ? 1 : 0]);
  const scale = useTransform(progress, [center - .22, center, center + .22], [.94, 1, 1.06]);
  const trace = useTransform(progress, [center - .2, center], [index === 0 ? .32 : .08, 1]);
  const dashOffset = useTransform(trace, value => 1 - value);
  return <motion.div className="atlas-frame" style={{ opacity, scale }}><AtlasPlate index={index} dashOffset={dashOffset} /></motion.div>;
}

export function ScrollAtlas({ progress }: { progress: MotionValue<number> }) {
  return (
    <div className="scroll-atlas" aria-hidden="true">
      {plates.map((plate, index) => <AtlasFrame key={plate.path} index={index} progress={progress} />)}
    </div>
  );
}
