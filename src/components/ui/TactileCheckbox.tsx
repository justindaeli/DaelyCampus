import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/format';

interface TactileCheckboxProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  burst?: boolean;
  className?: string;
}

export function TactileCheckbox({
  checked,
  onChange,
  ariaLabel,
  size = 'md',
  burst = true,
  className,
}: TactileCheckboxProps) {
  const prefersReduced = useReducedMotion();
  const prevChecked = useRef(checked);
  const [showBurst, setShowBurst] = useState(false);

  useEffect(() => {
    if (!prevChecked.current && checked && burst && !prefersReduced) {
      setShowBurst(true);
      const t = window.setTimeout(() => setShowBurst(false), 360);
      prevChecked.current = checked;
      return () => window.clearTimeout(t);
    }
    prevChecked.current = checked;
    return undefined;
  }, [checked, burst, prefersReduced]);

  const boxSize = size === 'sm' ? 'w-4 h-4 rounded-[5px]' : 'w-5 h-5 rounded-[6px]';

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      whileTap={prefersReduced ? undefined : { scale: 0.88 }}
      animate={
        prefersReduced
          ? undefined
          : checked
            ? { scale: [0.92, 1.08, 1] }
            : { scale: 1 }
      }
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative flex items-center justify-center border shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/60',
        boxSize,
        checked
          ? 'bg-[#10B981] border-[#10B981] text-[#041B11]'
          : 'bg-[var(--bg-surface)] border-[var(--border-strong)] hover:border-[#10B981]/60',
        className
      )}
    >
      <svg
        viewBox="0 0 14 14"
        fill="none"
        className={size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'}
        aria-hidden="true"
      >
        <motion.path
          d="M2.5 7.4L5.6 10.3L11.5 3.7"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.18, ease: 'easeOut' }}
        />
      </svg>

      {/* Subtle burst ring when completing */}
      <AnimatePresence>
        {showBurst && (
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.7, opacity: 0.75 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0 rounded-full border border-[#34D399]"
          />
        )}
      </AnimatePresence>
    </motion.button>
  );
}
