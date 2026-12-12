import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

interface AnimatedNumberProps {
  value: number;
  formatter?: (val: number) => string;
  className?: string;
}

export function AnimatedNumber({
  value,
  formatter = (v) => Math.round(v).toLocaleString('id-ID'),
  className,
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const prevRef = useRef(value);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced || prevRef.current === value) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const controls = animate(prevRef.current, value, {
      duration: 0.34,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
      onComplete: () => {
        prevRef.current = value;
        setDisplay(value);
      },
    });

    return () => controls.stop();
  }, [value, prefersReduced]);

  return <span className={className}>{formatter(display)}</span>;
}
