import { motion, useReducedMotion } from 'framer-motion';
import {
  LayoutDashboard,
  GraduationCap,
  CheckSquare,
  Wallet,
  Flame,
  Timer,
  FileText,
  Settings,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Terminal,
} from 'lucide-react';
import type { NavTab } from '@/types';
import { cn } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';

interface SidebarProps {
  activeTab: NavTab;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickCapture: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'today', label: 'Hari Ini', icon: LayoutDashboard },
  { id: 'courses', label: 'Kuliah', icon: GraduationCap },
  { id: 'tasks', label: 'Tugas', icon: CheckSquare },
  { id: 'wallet', label: 'Dompet', icon: Wallet },
  { id: 'habits', label: 'Habit', icon: Flame },
  { id: 'focus', label: 'Fokus', icon: Timer },
  { id: 'notes', label: 'Catatan', icon: FileText },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export function Sidebar({
  activeTab,
  collapsed,
  onToggleCollapse,
  onSelectTab,
  onOpenQuickCapture,
}: SidebarProps) {
  const prefersReduced = useReducedMotion();
  const pendingReviewCount = useAppStore(
    (s) => s.transactions.filter((t) => !t.deletedAt && t.status === 'pending_review').length
  );
  const name = useAppStore((s) => s.settings.name);
  const major = useAppStore((s) => s.settings.major);
  const semester = useAppStore((s) => s.settings.semester);

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col shrink-0 h-screen sticky top-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-150 select-none z-20',
        collapsed ? 'w-[68px]' : 'w-[240px]'
      )}
    >
      {/* Brand header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)]">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#10B981] text-[#041B11] flex items-center justify-center font-num font-bold text-xs shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
              DC
            </div>
            <div className="min-w-0">
              <span className="block font-semibold text-sm tracking-tight text-[var(--text-primary)] truncate leading-none">
                DaelyCampus
              </span>
              <span className="block font-num text-[9px] tracking-wider text-[var(--text-muted)] mt-1">
                WORKSTATION v1.0
              </span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors mx-auto md:mx-0 tap-press"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Quick Capture CTA */}
      <div className="p-3">
        <button
          type="button"
          onClick={onOpenQuickCapture}
          className={cn(
            'w-full h-9 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-xs flex items-center justify-center gap-2 transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press',
            collapsed ? 'px-0' : 'px-2.5'
          )}
          title="Quick Capture (Ctrl + K)"
        >
          <Plus className="w-4 h-4 shrink-0 stroke-[2.5]" />
          {!collapsed && (
            <>
              <span>Quick Capture</span>
              <span className="ml-auto font-num text-[10px] px-1.5 py-0.5 rounded bg-black/15 text-[#041B11]">
                ⌘K
              </span>
            </>
          )}
        </button>
      </div>

      {/* Nav links with shared-element sliding indicator */}
      <nav className="flex-1 px-2.5 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] transition-colors tap-press',
                active
                  ? 'text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/55'
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 500, damping: 36, mass: 0.7 }
                  }
                  className="absolute inset-0 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] -z-10"
                >
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#10B981]" />
                </motion.span>
              )}
              <Icon className={cn('w-4 h-4 shrink-0', active && 'text-[#10B981]')} />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && item.id === 'wallet' && pendingReviewCount > 0 && (
                <span className="ml-auto font-num text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  {pendingReviewCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Keyboard cheat-sheet + Profile footer */}
      {!collapsed && (
        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-num">
            <span className="inline-flex items-center gap-1">
              <Terminal className="w-3 h-3 text-[#10B981]" />
              SHORTCUTS
            </span>
            <div className="flex items-center gap-1">
              <span className="kbd-chip">⌘K</span>
              <span className="kbd-chip">N</span>
            </div>
          </div>

          <div className="p-2.5 rounded-lg surface-elevated text-xs">
            <p className="font-semibold text-[var(--text-primary)] truncate">{name}</p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
              {major} · <span className="font-num text-[#10B981]">S{semester}</span>
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
