import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export function OfflineBadge() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
        isOnline
          ? 'border-status-success/30 bg-status-success/10 text-status-success'
          : 'border-brand-gold/40 bg-brand-gold/15 text-brand-gold'
      }`}
      title={
        isOnline
          ? 'متصل بالإنترنت - كافة البيانات محفوظة محلياً وتعمل بدون إنترنت'
          : 'بدون إنترنت - النظام يعمل بالكامل أوفلاين على قاعدة البيانات المحلية'
      }
    >
      {isOnline ? (
        <Wifi className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <WifiOff className="h-3.5 w-3.5 shrink-0 animate-pulse" />
      )}
      <span className="whitespace-nowrap">
        {isOnline ? 'جاهز أوفلاين' : 'أوفلاين نشط'}
      </span>
    </div>
  );
}
