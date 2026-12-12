import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/format';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  spotlightSize?: number;
  interactive?: boolean;
}

export function SpotlightCard({
  children,
  className,
  spotlightSize = 280,
  interactive = true,
}: SpotlightCardProps) {
  const prefersReduced = useReducedMotion();
  const [canHover, setCanHover] = useState(false);
  const [hovered, setHovered] = useState(false);

  const mouseX = useMotionValue(-999);
  const mouseY = useMotionValue(-999);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    setCanHover(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setCanHover(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const enabled = interactive && canHover && !prefersReduced;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!enabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const background = useMotionTemplate`radial-gradient(${spotlightSize}px circle at ${mouseX}px ${mouseY}px, var(--spotlight-color), transparent 72%)`;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => enabled && setHovered(true)}
      onMouseLeave={() => enabled && setHovered(false)}
      className={cn(
        'relative overflow-hidden surface rounded-xl transition-colors duration-150',
        enabled && 'hover:border-[var(--border-strong)]',
        className
      )}
    >
      {enabled && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-200"
          style={{ background, opacity: hovered ? 1 : 0 }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
