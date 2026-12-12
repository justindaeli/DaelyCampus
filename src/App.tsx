import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import type { NavTab, QuickCaptureTab } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { Sidebar } from '@/components/Sidebar';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { QuickCaptureModal } from '@/components/QuickCaptureModal';
import { DashboardView } from '@/modules/DashboardView';
import { CoursesView } from '@/modules/CoursesView';
import { TasksView } from '@/modules/TasksView';
import { WalletView } from '@/modules/WalletView';
import { HabitsView } from '@/modules/HabitsView';
import { FocusView } from '@/modules/FocusView';
import { NotesView } from '@/modules/NotesView';
import { SettingsView } from '@/modules/SettingsView';
import { registerAndroidNotificationBridge } from '@/lib/native';
import { cn } from '@/lib/format';

export function App() {
  const theme = useAppStore((s) => s.settings.theme);
  const hydrated = useAppStore((s) => s.hydrated);
  const supabaseUserEmail = useAppStore((s) => s.supabaseUserEmail);
  const refreshAuthStatus = useAppStore((s) => s.refreshAuthStatus);
  const syncNow = useAppStore((s) => s.syncNow);
  const ingestNotificationText = useAppStore((s) => s.ingestNotificationText);

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [zenFocusMode, setZenFocusMode] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickCaptureTab, setQuickCaptureTab] = useState<QuickCaptureTab>('transaction');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keluar dari Zen Mode otomatis saat berpindah dari tab Fokus
  useEffect(() => {
    if (activeTab !== 'focus' && zenFocusMode) {
      setZenFocusMode(false);
    }
  }, [activeTab, zenFocusMode]);

  // Sinkronkan class dark/light ke <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#09090B' : '#F7F7F8');
    }
  }, [theme]);

  // Auth status & network listener
  useEffect(() => {
    void refreshAuthStatus();
    const onNetChange = () => {
      void refreshAuthStatus();
      if (hydrated && navigator.onLine) void syncNow();
    };
    const onFocus = () => {
      if (hydrated && document.visibilityState === 'visible' && navigator.onLine) void syncNow();
    };
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('online', onNetChange);
      window.removeEventListener('offline', onNetChange);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [hydrated, refreshAuthStatus, syncNow]);

  useEffect(() => {
    if (!hydrated || !supabaseUserEmail || !navigator.onLine) return;
    void syncNow();
  }, [hydrated, supabaseUserEmail, syncNow]);

  useEffect(() => {
    if (!supabaseUserEmail) return;
    let timer: number | undefined;
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (state.syncQueue === previous.syncQueue || state.syncQueue.length === 0) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (navigator.onLine) void syncNow();
      }, 700);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [supabaseUserEmail, syncNow]);

  // Bridge notifikasi Android -> Auto-catat
  useEffect(() => {
    return registerAndroidNotificationBridge((payload) => {
      const combined = `${payload.title}: ${payload.text}`.trim();
      const res = ingestNotificationText(combined, payload.packageName);
      if (res.ok) {
        showToast(res.message);
      }
    });
  }, [ingestNotificationText, showToast]);

  // Keyboard shortcuts desktop: Ctrl+K Quick Capture, N tugas baru, Esc keluar Zen Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickCaptureTab('transaction');
        setQuickCaptureOpen(true);
        return;
      }

      if (e.key === 'Escape' && zenFocusMode && !quickCaptureOpen) {
        setZenFocusMode(false);
        return;
      }

      if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickCaptureTab('task');
        setQuickCaptureOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zenFocusMode, quickCaptureOpen]);

  const openQuickCapture = (tab: QuickCaptureTab = 'transaction') => {
    setQuickCaptureTab(tab);
    setQuickCaptureOpen(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full max-w-full flex text-[var(--text-primary)] overflow-x-hidden">
        {!zenFocusMode && (
          <Sidebar
            activeTab={activeTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onSelectTab={setActiveTab}
            onOpenQuickCapture={() => openQuickCapture('transaction')}
          />
        )}

        <main
          className={cn(
            'flex-1 min-w-0 w-full px-4 py-4 md:px-7 md:py-6 max-w-6xl mx-auto',
            zenFocusMode ? 'pb-8 flex flex-col justify-center min-h-screen' : 'pb-mobile-nav md:pb-8'
          )}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {activeTab === 'today' && (
                <DashboardView
                  onNavigate={setActiveTab}
                  onOpenQuickCapture={openQuickCapture}
                />
              )}
              {activeTab === 'courses' && <CoursesView onNotify={showToast} />}
              {activeTab === 'tasks' && <TasksView onNotify={showToast} />}
              {activeTab === 'wallet' && (
                <WalletView
                  onOpenQuickTransaction={() => openQuickCapture('transaction')}
                  onNotify={showToast}
                />
              )}
              {activeTab === 'habits' && <HabitsView onNotify={showToast} />}
              {activeTab === 'focus' && (
                <FocusView
                  onNotify={showToast}
                  zenMode={zenFocusMode}
                  onToggleZenMode={() => setZenFocusMode((z) => !z)}
                />
              )}
              {activeTab === 'notes' && (
                <NotesView
                  onNotify={showToast}
                  onConvertedToTask={() => setActiveTab('tasks')}
                />
              )}
              {activeTab === 'settings' && <SettingsView onNotify={showToast} />}
            </motion.div>
          </AnimatePresence>
        </main>

        {!zenFocusMode && (
          <MobileBottomNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenQuickCapture={() => openQuickCapture('transaction')}
          />
        )}

        <QuickCaptureModal
          open={quickCaptureOpen}
          initialTab={quickCaptureTab}
          onClose={() => setQuickCaptureOpen(false)}
          onNotify={showToast}
        />

        {/* Custom Tactile Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key="toast"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="fixed top-4 left-4 right-4 md:left-auto md:top-auto md:bottom-5 md:right-5 z-50 md:max-w-sm px-3.5 py-2.5 rounded-lg surface border-[var(--border-strong)] text-xs font-medium flex items-center gap-2.5 shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span className="text-[var(--text-primary)] leading-snug">{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
export default App;
