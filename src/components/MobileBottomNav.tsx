import { motion, useReducedMotion } from 'framer-motion';
import { LayoutDashboard, GraduationCap, Plus, CheckSquare, Wallet } from 'lucide-react';
import type { NavTab } from '@/types';
import { cn } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';
import { useAppStore } from '@/store/useAppStore';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickCapture: () => void;
}

const LEFT_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'today', label: 'Hari Ini', icon: LayoutDashboard },
  { id: 'courses', label: 'Kuliah', icon: GraduationCap },
];

const RIGHT_ITEMS: Array<{ id: NavTab; label: string; icon: typeof CheckSquare }> = [
  { id: 'tasks', label: 'Tugas', icon: CheckSquare },
  { id: 'wallet', label: 'Dompet', icon: Wallet },
];

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenQuickCapture,
}: MobileBottomNavProps) {
  const prefersReduced = useReducedMotion();
  const pendingReviewCount = useAppStore(
    (s) => s.transactions.filter((t) => !t.deletedAt && t.status === 'pending_review').length
  );

  const handleNav = (tab: NavTab) => {
    triggerHaptic(8);
    onSelectTab(tab);
  };

  const renderSlot = (item: { id: NavTab; label: string; icon: typeof LayoutDashboard }) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNav(item.id)}
        className={cn(
          'relative min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors tap-press',
          active ? 'text-[#10B981] font-semibold' : 'text-[var(--text-secondary)]'
        )}
      >
        {active && (
          <motion.span
            layoutId="mobile-nav-pill"
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: 'spring', stiffness: 520, damping: 36, mass: 0.7 }
            }
            className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-[#10B981]"
          />
        )}
        <Icon className="w-5 h-5" />
        <span>{item.label}</span>
        {item.id === 'wallet' && pendingReviewCount > 0 && (
          <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-amber-400 animate-live-dot" />
        )}
      </button>
    );
  };

  return (
    <nav
      aria-label="Navigasi utama"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)] border-t border-[var(--border-strong)] safe-bottom select-none"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1 max-w-full">
        {LEFT_ITEMS.map(renderSlot)}

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              onOpenQuickCapture();
            }}
            aria-label="Quick Capture"
            className="w-12 h-12 rounded-xl bg-[#10B981] text-[#041B11] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] tap-press"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {RIGHT_ITEMS.map(renderSlot)}
      </div>
    </nav>
  );
}
