import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';

interface OwnerPinContextValue {
  isUnlocked: boolean;
  verifyPin: (pin: string) => boolean;
  lock: () => void;
  updateOwnerPin: (newPin: string) => Promise<void>;
}

const OwnerPinContext = createContext<OwnerPinContextValue | undefined>(
  undefined,
);

export function OwnerPinProvider({ children }: { children: ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState(false);

  const pinSetting = useLiveQuery(() => db.settings.get('ownerPin'), []);
  const currentPin = String(pinSetting?.value ?? '1234');

  const verifyPin = useCallback(
    (pin: string): boolean => {
      const ok = pin.trim() === currentPin;
      if (ok) {
        setIsUnlocked(true);
      }
      return ok;
    },
    [currentPin],
  );

  const lock = useCallback(() => {
    setIsUnlocked(false);
  }, []);

  const updateOwnerPin = useCallback(async (newPin: string): Promise<void> => {
    const cleaned = newPin.trim();
    if (cleaned.length < 4) {
      throw new Error('رمز المالك يجب أن يكون 4 أرقام على الأقل');
    }
    await db.settings.put({ key: 'ownerPin', value: cleaned });
  }, []);

  return (
    <OwnerPinContext.Provider
      value={{
        isUnlocked,
        verifyPin,
        lock,
        updateOwnerPin,
      }}
    >
      {children}
    </OwnerPinContext.Provider>
  );
}

export function useOwnerPin(): OwnerPinContextValue {
  const ctx = useContext(OwnerPinContext);
  if (!ctx) {
    throw new Error('useOwnerPin must be used within an OwnerPinProvider');
  }
  return ctx;
}
