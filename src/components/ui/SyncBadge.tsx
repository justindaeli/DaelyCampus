import { RefreshCw } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/format';

interface SyncBadgeProps {
  onClick?: () => void;
}

export function SyncBadge({ onClick }: SyncBadgeProps) {
  const syncState = useAppStore((s) => s.syncState);
  const queueLen = useAppStore((s) => s.syncQueue.length);

  const config = {
    synced: {
      label: 'SYNC // LIVE',
      dot: 'bg-[#10B981] animate-live-dot',
      cls: 'text-[#34D399] border-[#10B981]/30 bg-[#10B981]/10',
    },
    syncing: {
      label: 'SYNC // BUSY',
      dot: 'bg-[#38BDF8]',
      cls: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
    },
    offline: {
      label: queueLen > 0 ? `OFFLINE // Q:${queueLen}` : 'SYNC // OFFLINE',
      dot: 'bg-amber-400',
      cls: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
    },
    local: {
      label: 'SYNC // LOCAL',
      dot: 'bg-[#10B981] animate-live-dot',
      cls: 'text-[var(--text-secondary)] border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
    },
    error: {
      label: 'SYNC // ERR',
      dot: 'bg-rose-400',
      cls: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
    },
  }[syncState];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-num text-[10px] tracking-wide font-medium transition-colors whitespace-nowrap tap-press',
        config.cls
      )}
    >
      {syncState === 'syncing' ? (
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
      ) : (
        <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', config.dot)} />
      )}
      <span>{config.label}</span>
    </button>
  );
}
