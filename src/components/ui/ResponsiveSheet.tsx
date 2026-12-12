import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/format';

interface ResponsiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
  headerRight?: ReactNode;
}

export function ResponsiveSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'md:max-w-lg',
  headerRight,
}: ResponsiveSheetProps) {
  const prefersReduced = useReducedMotion();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    setIsMobile(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.16 }}
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 md:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            key="sheet-panel"
            initial={
              prefersReduced
                ? { opacity: 0 }
                : isMobile
                  ? { y: '100%' }
                  : { opacity: 0, scale: 0.97, y: 8 }
            }
            animate={
              prefersReduced
                ? { opacity: 1 }
                : isMobile
                  ? { y: 0 }
                  : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReduced
                ? { opacity: 0 }
                : isMobile
                  ? { y: '100%' }
                  : { opacity: 0, scale: 0.97, y: 6 }
            }
            transition={
              prefersReduced
                ? { duration: 0.08 }
                : isMobile
                  ? { type: 'spring', stiffness: 460, damping: 40, mass: 0.85 }
                  : { duration: 0.17, ease: [0.22, 1, 0.36, 1] }
            }
            drag={isMobile && !prefersReduced ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={isMobile ? handleDragEnd : undefined}
            className={cn(
              'w-full max-h-[90vh] flex flex-col surface rounded-t-2xl md:rounded-xl overflow-hidden border-[var(--border-strong)]',
              maxWidthClass
            )}
          >
            {/* Mobile drag handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden cursor-grab active:cursor-grabbing">
              <div className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
            </div>

            <div className="flex items-start justify-between gap-3 px-4 py-3 md:px-5 md:py-3.5 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <h2 className="text-sm md:text-base font-semibold tracking-tight text-[var(--text-primary)] truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11px] font-num text-[var(--text-secondary)] mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {headerRight}
                <span className="hidden md:inline-flex kbd-chip">ESC</span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] md:min-h-[30px] md:min-w-[30px] -mr-2 -mt-1.5 md:m-0 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors tap-press"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-4 py-4 md:px-5 md:py-4 safe-bottom">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
