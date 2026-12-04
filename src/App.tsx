import { useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { AppNav, type AppTabKey } from './components/AppNav';
import { OwnerPinProvider } from './context/OwnerPinContext';
import { ThemeProvider } from './context/ThemeContext';
import { seedDatabaseIfEmpty } from './db/seed';
import { AdminPage } from './pages/AdminPage';
import { CustomersCreditPage } from './pages/CustomersCreditPage';
import { LoungePage } from './pages/LoungePage';
import { ShiftClosingPage } from './pages/ShiftClosingPage';

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTabKey>('lounge');
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    let active = true;
    seedDatabaseIfEmpty()
      .catch((err) => {
        console.error('Failed to seed local IndexedDB:', err);
      })
      .finally(() => {
        if (active) setDbReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-bg text-primary">
      <AppHeader />
      <AppNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 pt-3 pb-24 sm:px-5 sm:py-6 md:pb-8">
        {!dbReady ? (
          <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-surface text-sm font-semibold text-muted">
            جاري تجهيز قاعدة البيانات المحلية...
          </div>
        ) : (
          <>
            {activeTab === 'lounge' && <LoungePage />}
            {activeTab === 'shift' && <ShiftClosingPage />}
            {activeTab === 'customers' && <CustomersCreditPage />}
            {activeTab === 'admin' && <AdminPage />}
          </>
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <OwnerPinProvider>
        <AppShell />
      </OwnerPinProvider>
    </ThemeProvider>
  );
}

export default App;
