import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
  size?: 'sm' | 'md';
  accent?: 'emerald' | 'neutral';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className,
  size = 'md',
  accent = 'neutral',
}: SegmentedControlProps<T>) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className={cn(
        'relative inline-flex items-center p-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] select-none',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              if (!active) {
                triggerHaptic(6);
                onChange(opt.value);
              }
            }}
            className={cn(
              'relative z-10 flex-1 inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors whitespace-nowrap tap-press',
              size === 'sm' ? 'min-h-[34px] px-1.5 sm:px-2.5 text-[11px] sm:text-xs' : 'min-h-[38px] px-3 text-xs',
              active
                ? accent === 'emerald'
                  ? 'text-[#041B11] font-semibold'
                  : 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 }
                }
                className={cn(
                  'absolute inset-0 -z-10 rounded-md',
                  accent === 'emerald'
                    ? 'bg-[#10B981]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-xs'
                )}
              />
            )}
            {opt.icon}
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={cn(
                  'font-num text-[10px] opacity-80',
                  active && accent === 'emerald' ? 'text-[#041B11]' : 'text-[var(--text-secondary)]'
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
