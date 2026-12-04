import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Coffee,
  Delete,
  Download,
  FileSpreadsheet,
  Gamepad2,
  Lock,
  Plus,
  Scissors,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { useOwnerPin } from '../context/OwnerPinContext';
import { db } from '../db/database';
import type {
  Barber,
  BarberPayModel,
  CatalogItem,
  Device,
  ItemCategory,
} from '../db/types';
import {
  adjustCatalogStock,
  deleteBarber,
  deleteCatalogItem,
  deleteDevice,
  saveBarber,
  saveCatalogItem,
  saveDetailedShopSettings,
  saveDevice,
  sumFixedCosts,
} from '../services/adminService';
import {
  exportDatabaseJSON,
  exportOrdersCSV,
  importDatabaseJSON,
} from '../services/backupService';

type AdminTab = 'devices' | 'barbers' | 'catalog' | 'settings' | 'audit';

export function AdminPage() {
  const { isUnlocked, verifyPin, lock, updateOwnerPin } = useOwnerPin();

  // PIN keypad state
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [activeSection, setActiveSection] = useState<AdminTab>('devices');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live data queries
  const devices = useLiveQuery(() => db.devices.toArray(), []) ?? [];
  const barbers = useLiveQuery(() => db.barbers.toArray(), []) ?? [];
  const catalog = useLiveQuery(() => db.catalog.toArray(), []) ?? [];
  const voidLogs =
    useLiveQuery(
      () =>
        db.expenses_and_logs
          .where('type')
          .equals('void_log')
          .reverse()
          .toArray(),
      [],
    ) ?? [];
  const settingsList = useLiveQuery(() => db.settings.toArray(), []) ?? [];

  // Device form state
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [devName, setDevName] = useState('');
  const [devSingleRate, setDevSingleRate] = useState('50');
  const [devMultiRate, setDevMultiRate] = useState('70');

  // Barber form state
  const [editingBarber, setEditingBarber] = useState<Barber | null>(null);
  const [barberName, setBarberName] = useState('');
  const [barberPayModel, setBarberPayModel] =
    useState<BarberPayModel>('percent');
  const [barberPayValue, setBarberPayValue] = useState('50');

  // Catalog form state
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [itemCategory, setItemCategory] = useState<ItemCategory>('drink');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemTrackStock, setItemTrackStock] = useState(true);
  const [itemStockCount, setItemStockCount] = useState('24');
  const [itemLowThreshold, setItemLowThreshold] = useState('6');

  // Settings form state
  const [fixedRent, setFixedRent] = useState('12000');
  const [fixedUtilities, setFixedUtilities] = useState('2500');
  const [fixedInternet, setFixedInternet] = useState('500');
  const [cashierSalary, setCashierSalary] = useState('4000');
  const [cashierName, setCashierName] = useState('يوسف');
  const [shopName, setShopName] = useState('m4m4 Barber Shop & Relax Zone');
  const [shopPhone, setShopPhone] = useState('01149711453');
  const [newOwnerPin, setNewOwnerPin] = useState('');

  useEffect(() => {
    const map = new Map(settingsList.map((s) => [s.key, s.value]));
    if (map.has('fixedRent')) setFixedRent(String(map.get('fixedRent')));
    if (map.has('fixedUtilities'))
      setFixedUtilities(String(map.get('fixedUtilities')));
    if (map.has('fixedInternet'))
      setFixedInternet(String(map.get('fixedInternet')));
    if (map.has('cashierSalary'))
      setCashierSalary(String(map.get('cashierSalary')));
    if (map.has('cashierName')) setCashierName(String(map.get('cashierName')));
    if (map.has('shopName')) setShopName(String(map.get('shopName')));
    if (map.has('shopPhone')) setShopPhone(String(map.get('shopPhone')));
  }, [settingsList]);

  const fixedSummary = sumFixedCosts(
    Number(fixedRent || 0),
    Number(fixedUtilities || 0),
    Number(fixedInternet || 0),
    Number(cashierSalary || 0),
  );

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  const handleKeypadDigit = (digit: string) => {
    setPinError('');
    setPinInput((prev) => (prev.length < 8 ? prev + digit : prev));
  };

  const handlePinSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (verifyPin(pinInput)) {
      setPinError('');
      setPinInput('');
    } else {
      setPinError('رمز المالك غير صحيح (الافتراضي: 1234)');
      setPinInput('');
    }
  };

  // PIN Lock Gate Keypad
  if (!isUnlocked) {
    return (
      <div className="mx-auto max-w-sm rounded-3xl border border-border bg-surface p-6 shadow-xl">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-orange/40 bg-brand-orange/15 text-brand-orange shadow-neon-orange">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-extrabold text-primary">
            بوابة إدارة المالك
          </h2>
          <p className="mt-1 text-xs text-muted">
            أدخل الرقم السري للمالك للتحكم في الأسعار والحلاقين والنسخ الاحتياطي
          </p>
        </div>

        <form onSubmit={handlePinSubmit} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => {
              setPinError('');
              setPinInput(e.target.value);
            }}
            placeholder="••••"
            className="font-mono w-full rounded-2xl border border-border bg-elevated px-4 py-3 text-center text-2xl font-extrabold tracking-[0.5em] text-primary focus:border-brand-orange focus:outline-none"
          />

          {pinError && (
            <p className="text-center text-xs font-bold text-status-danger">
              {pinError}
            </p>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5" dir="ltr">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleKeypadDigit(digit)}
                className="font-mono rounded-2xl border border-border bg-elevated py-3.5 text-lg font-extrabold text-primary transition hover:border-brand-orange active:scale-95"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setPinError('');
              }}
              className="rounded-2xl border border-border bg-elevated py-3.5 text-xs font-bold text-muted hover:text-primary"
            >
              مسح
            </button>
            <button
              type="button"
              onClick={() => handleKeypadDigit('0')}
              className="font-mono rounded-2xl border border-border bg-elevated py-3.5 text-lg font-extrabold text-primary transition hover:border-brand-orange active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPinInput((prev) => prev.slice(0, -1))}
              className="flex items-center justify-center rounded-2xl border border-border bg-elevated py-3.5 text-muted hover:text-primary"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <button
            type="submit"
            disabled={pinInput.length === 0}
            className="w-full rounded-2xl bg-brand-orange py-3.5 text-sm font-extrabold text-white shadow-neon-orange transition hover:opacity-95 disabled:opacity-40"
          >
            فتح لوحة الإدارة
          </button>
        </form>
      </div>
    );
  }

  const handleSaveDevice = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveDevice({
        id: editingDevice?.id,
        name: devName,
        singleRate: Number(devSingleRate),
        multiRate: Number(devMultiRate),
        isActive: editingDevice ? editingDevice.isActive : true,
      });
      notify(editingDevice ? 'تم تحديث بيانات الجهاز' : 'تمت إضافة الجهاز بنجاح');
      setEditingDevice(null);
      setDevName('');
      setDevSingleRate('50');
      setDevMultiRate('70');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حفظ الجهاز');
    }
  };

  const handleSaveBarber = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveBarber({
        id: editingBarber?.id,
        name: barberName,
        payModel: barberPayModel,
        payValue: Number(barberPayValue),
        isActive: editingBarber ? editingBarber.isActive : true,
      });
      notify(editingBarber ? 'تم تحديث بيانات الحلاق' : 'تمت إضافة الحلاق بنجاح');
      setEditingBarber(null);
      setBarberName('');
      setBarberPayModel('percent');
      setBarberPayValue('50');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حفظ الحلاق');
    }
  };

  const handleSaveCatalogItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveCatalogItem({
        id: editingItem?.id,
        category: itemCategory,
        name: itemName,
        price: Number(itemPrice),
        stockCount:
          itemCategory === 'drink' && itemTrackStock
            ? Number(itemStockCount || 0)
            : null,
        lowStockThreshold:
          itemCategory === 'drink' && itemTrackStock
            ? Number(itemLowThreshold || 0)
            : 0,
        isActive: editingItem ? editingItem.isActive : true,
      });
      notify(editingItem ? 'تم تحديث الصنف' : 'تمت إضافة الصنف بنجاح');
      setEditingItem(null);
      setItemName('');
      setItemPrice('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حفظ الصنف');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveDetailedShopSettings({
        fixedRent: Number(fixedRent || 0),
        fixedUtilities: Number(fixedUtilities || 0),
        fixedInternet: Number(fixedInternet || 0),
        cashierSalary: Number(cashierSalary || 0),
        cashierName,
        shopName,
        shopPhone,
      });
      if (newOwnerPin.trim()) {
        await updateOwnerPin(newOwnerPin);
        setNewOwnerPin('');
      }
      notify('تم حفظ المصاريف الثابتة وإعدادات المحل بنجاح');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
    }
  };

  const handleImportChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await importDatabaseJSON(file);
      notify(`تمت استعادة ${result.restoredRecords} سجل بنجاح.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل استيراد النسخة');
    } finally {
      e.target.value = '';
    }
  };

  const ADMIN_TABS: Array<{ key: AdminTab; label: string; icon: typeof Gamepad2 }> = [
    { key: 'devices', label: 'الأجهزة', icon: Gamepad2 },
    { key: 'barbers', label: 'الحلاقين', icon: Scissors },
    { key: 'catalog', label: 'الخدمات والبوفيه', icon: Coffee },
    { key: 'settings', label: 'المصاريف الثابتة', icon: Sliders },
    { key: 'audit', label: 'المراقبة والنسخ', icon: ShieldAlert },
  ];

  return (
    <div className="space-y-4 pb-12">
      {/* Admin Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-success/35 bg-surface p-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-status-success" />
          <div>
            <h2 className="text-base font-extrabold text-primary">
              لوحة تحكم المالك (Admin)
            </h2>
            <p className="text-xs text-muted">
              إدارة الأجهزة، نسب الحلاقين، المخزون، التكاليف الثابتة والنسخ الاحتياطي
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={lock}
          className="inline-flex items-center gap-1.5 rounded-xl border border-status-danger/40 bg-status-danger/10 px-3.5 py-2 text-xs font-extrabold text-status-danger transition hover:bg-status-danger/20"
        >
          <Lock className="h-3.5 w-3.5" />
          <span>قفل الإدارة</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-brand-gold/50 bg-brand-gold/15 px-4 py-2.5 text-xs font-extrabold text-primary">
          {statusMsg}
        </div>
      )}

      {/* 5 Section Tabs */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSection(tab.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition ${
                active
                  ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                  : 'border-border bg-surface text-muted hover:text-primary'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Devices Section */}
      {activeSection === 'devices' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <form
            onSubmit={handleSaveDevice}
            className="space-y-3 rounded-2xl border border-border bg-surface p-4"
          >
            <h3 className="text-sm font-extrabold text-primary">
              {editingDevice ? `تعديل ${editingDevice.name}` : 'إضافة جهاز جديد'}
            </h3>
            <input
              type="text"
              required
              value={devName}
              onChange={(e) => setDevName(e.target.value)}
              placeholder="اسم الجهاز (مثال: PS5 #3)"
              className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-muted">
                  سعر السنجل / س
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={devSingleRate}
                  onChange={(e) => setDevSingleRate(e.target.value)}
                  className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-muted">
                  سعر المالتي / س
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={devMultiRate}
                  onChange={(e) => setDevMultiRate(e.target.value)}
                  className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-orange py-2.5 text-xs font-extrabold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>{editingDevice ? 'حفظ التعديل' : 'إضافة جهاز'}</span>
              </button>
              {editingDevice && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingDevice(null);
                    setDevName('');
                  }}
                  className="rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-muted"
                >
                  إلغاء
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2.5 lg:col-span-2">
            {devices.map((dev) => (
              <div
                key={dev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
              >
                <div>
                  <div className="font-num text-base font-extrabold text-primary">
                    {dev.name}
                  </div>
                  <div className="font-mono tabular-nums text-xs text-muted">
                    سنجل: {dev.singleRate} ج.م/س • مالتي: {dev.multiRate} ج.م/س
                  </div>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDevice(dev);
                      setDevName(dev.name);
                      setDevSingleRate(String(dev.singleRate));
                      setDevMultiRate(String(dev.multiRate));
                    }}
                    className="rounded-xl border border-border bg-elevated px-3 py-1.5 text-xs font-bold text-primary hover:border-brand-orange"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveDevice({ ...dev, isActive: !dev.isActive })
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                      dev.isActive
                        ? 'bg-status-success/15 text-status-success'
                        : 'bg-status-danger/15 text-status-danger'
                    }`}
                  >
                    {dev.isActive ? 'مفعل' : 'معطل'}
                  </button>
                  {dev.id !== undefined && (
                    <button
                      type="button"
                      onClick={async () => {
                        const key = `device:${dev.id}`;
                        if (confirmDeleteKey !== key) {
                          setConfirmDeleteKey(key);
                          return;
                        }
                        try {
                          await deleteDevice(dev.id!);
                          setConfirmDeleteKey(null);
                          if (editingDevice?.id === dev.id) {
                            setEditingDevice(null);
                            setDevName('');
                          }
                          notify(`تم حذف الجهاز "${dev.name}" نهائياً`);
                        } catch (err) {
                          notify(
                            err instanceof Error ? err.message : 'تعذر حذف الجهاز',
                          );
                          setConfirmDeleteKey(null);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                        confirmDeleteKey === `device:${dev.id}`
                          ? 'border-status-danger bg-status-danger text-white'
                          : 'border-status-danger/40 bg-status-danger/10 text-status-danger hover:bg-status-danger/20'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirmDeleteKey === `device:${dev.id}`
                          ? 'تأكيد الحذف؟'
                          : 'حذف'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Barbers Section */}
      {activeSection === 'barbers' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <form
            onSubmit={handleSaveBarber}
            className="space-y-3 rounded-2xl border border-border bg-surface p-4"
          >
            <h3 className="text-sm font-extrabold text-primary">
              {editingBarber ? `تعديل ${editingBarber.name}` : 'إضافة حلاق جديد'}
            </h3>
            <input
              type="text"
              required
              value={barberName}
              onChange={(e) => setBarberName(e.target.value)}
              placeholder="اسم الحلاق..."
              className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
            />
            <select
              value={barberPayModel}
              onChange={(e) =>
                setBarberPayModel(e.target.value as BarberPayModel)
              }
              className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-primary focus:border-brand-orange focus:outline-none"
            >
              <option value="percent">نسبة مئوية من الشغل (%)</option>
              <option value="daily">يومية ثابتة (ج.م)</option>
              <option value="rent">إيجار كرسي يدفع للمحل (ج.م)</option>
            </select>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-muted">
                {barberPayModel === 'percent'
                  ? 'النسبة (%)'
                  : 'المبلغ اليومي (ج.م)'}
              </label>
              <input
                type="number"
                required
                min={0}
                value={barberPayValue}
                onChange={(e) => setBarberPayValue(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-orange py-2.5 text-xs font-extrabold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>{editingBarber ? 'حفظ التعديل' : 'إضافة حلاق'}</span>
              </button>
              {editingBarber && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBarber(null);
                    setBarberName('');
                  }}
                  className="rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-muted"
                >
                  إلغاء
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2.5 lg:col-span-2">
            {barbers.map((barber) => (
              <div
                key={barber.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
              >
                <div>
                  <div className="text-base font-extrabold text-primary">
                    {barber.name}
                  </div>
                  <div className="font-mono tabular-nums text-xs text-brand-gold">
                    {barber.payModel === 'percent'
                      ? `نسبة ${barber.payValue}%`
                      : barber.payModel === 'daily'
                        ? `يومية ${barber.payValue} ج.م`
                        : `إيجار كرسي ${barber.payValue} ج.م`}
                  </div>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBarber(barber);
                      setBarberName(barber.name);
                      setBarberPayModel(barber.payModel);
                      setBarberPayValue(String(barber.payValue));
                    }}
                    className="rounded-xl border border-border bg-elevated px-3 py-1.5 text-xs font-bold text-primary hover:border-brand-orange"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveBarber({ ...barber, isActive: !barber.isActive })
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                      barber.isActive
                        ? 'bg-status-success/15 text-status-success'
                        : 'bg-status-danger/15 text-status-danger'
                    }`}
                  >
                    {barber.isActive ? 'نشط' : 'موقوف'}
                  </button>
                  {barber.id !== undefined && (
                    <button
                      type="button"
                      onClick={async () => {
                        const key = `barber:${barber.id}`;
                        if (confirmDeleteKey !== key) {
                          setConfirmDeleteKey(key);
                          return;
                        }
                        await deleteBarber(barber.id!);
                        setConfirmDeleteKey(null);
                        if (editingBarber?.id === barber.id) {
                          setEditingBarber(null);
                          setBarberName('');
                        }
                        notify(`تم حذف الحلاق "${barber.name}"`);
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                        confirmDeleteKey === `barber:${barber.id}`
                          ? 'border-status-danger bg-status-danger text-white'
                          : 'border-status-danger/40 bg-status-danger/10 text-status-danger hover:bg-status-danger/20'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirmDeleteKey === `barber:${barber.id}`
                          ? 'تأكيد الحذف؟'
                          : 'حذف'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Catalog & Stock Section */}
      {activeSection === 'catalog' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <form
            onSubmit={handleSaveCatalogItem}
            className="space-y-3 rounded-2xl border border-border bg-surface p-4"
          >
            <h3 className="text-sm font-extrabold text-primary">
              {editingItem ? `تعديل ${editingItem.name}` : 'إضافة خدمة أو مشروب'}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setItemCategory('barber')}
                className={`rounded-xl border py-2 text-xs font-extrabold ${
                  itemCategory === 'barber'
                    ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                    : 'border-border bg-elevated text-muted'
                }`}
              >
                خدمة حلاقة
              </button>
              <button
                type="button"
                onClick={() => setItemCategory('drink')}
                className={`rounded-xl border py-2 text-xs font-extrabold ${
                  itemCategory === 'drink'
                    ? 'border-brand-gold bg-brand-gold/15 text-brand-gold'
                    : 'border-border bg-elevated text-muted'
                }`}
              >
                مشروب / بوفيه
              </button>
            </div>

            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="الاسم..."
              className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
            />
            <input
              type="number"
              required
              min={1}
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              placeholder="السعر (ج.م)"
              className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
            />

            {itemCategory === 'drink' && (
              <div className="space-y-2 rounded-xl border border-border bg-elevated p-3">
                <label className="flex items-center justify-between text-xs font-bold text-primary">
                  <span>تتبع الكمية بالمخزون (كانز / مياه)</span>
                  <input
                    type="checkbox"
                    checked={itemTrackStock}
                    onChange={(e) => setItemTrackStock(e.target.checked)}
                    className="h-4 w-4 accent-[#FF5E1A]"
                  />
                </label>
                {itemTrackStock && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={itemStockCount}
                      onChange={(e) => setItemStockCount(e.target.value)}
                      placeholder="الرصيد الحالي"
                      className="font-mono tabular-nums rounded-xl border border-border bg-surface px-3 py-2 text-xs font-bold text-primary"
                    />
                    <input
                      type="number"
                      min={0}
                      value={itemLowThreshold}
                      onChange={(e) => setItemLowThreshold(e.target.value)}
                      placeholder="تنبيه النقص"
                      className="font-mono tabular-nums rounded-xl border border-border bg-surface px-3 py-2 text-xs font-bold text-primary"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-orange py-2.5 text-xs font-extrabold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>{editingItem ? 'حفظ التعديل' : 'إضافة للكتالوج'}</span>
              </button>
              {editingItem && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setItemName('');
                    setItemPrice('');
                  }}
                  className="rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-muted"
                >
                  إلغاء
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2.5 lg:col-span-2">
            {catalog.map((item) => {
              const isLow =
                item.stockCount !== null &&
                item.stockCount <= item.lowStockThreshold;
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
                >
                  <div className="flex items-center gap-2.5">
                    {item.category === 'barber' ? (
                      <Scissors className="h-4 w-4 text-brand-orange" />
                    ) : (
                      <Coffee className="h-4 w-4 text-brand-gold" />
                    )}
                    <div>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-primary">
                        <span>{item.name}</span>
                        {isLow && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-status-warning/20 px-2 py-0.5 text-[10px] font-extrabold text-status-warning">
                            <AlertTriangle className="h-3 w-3" />
                            نقص مخزون ({item.stockCount})
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums text-xs text-muted">
                        {item.price} ج.م
                        {item.stockCount !== null
                          ? ` • الرصيد: ${item.stockCount}`
                          : ' • تحضير فوري'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.stockCount !== null && item.id !== undefined && (
                      <>
                        <button
                          type="button"
                          onClick={() => void adjustCatalogStock(item.id!, 24)}
                          className="font-mono rounded-xl border border-status-success/40 bg-status-success/10 px-3.5 py-2 text-xs font-extrabold text-status-success active:scale-95"
                        >
                          +24
                        </button>
                        <button
                          type="button"
                          onClick={() => void adjustCatalogStock(item.id!, 12)}
                          className="font-mono rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-3.5 py-2 text-xs font-extrabold text-brand-gold active:scale-95"
                        >
                          +12
                        </button>
                        <button
                          type="button"
                          onClick={() => void adjustCatalogStock(item.id!, -1)}
                          className="font-mono rounded-xl border border-status-danger/40 bg-status-danger/10 px-3.5 py-2 text-xs font-extrabold text-status-danger active:scale-95"
                        >
                          -1
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setItemCategory(item.category);
                        setItemName(item.name);
                        setItemPrice(String(item.price));
                        setItemTrackStock(item.stockCount !== null);
                        setItemStockCount(String(item.stockCount ?? 0));
                        setItemLowThreshold(String(item.lowStockThreshold));
                      }}
                      className="rounded-xl border border-border bg-elevated px-3 py-1.5 text-xs font-bold text-primary"
                    >
                      تعديل
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void saveCatalogItem({
                          ...item,
                          isActive: !item.isActive,
                        })
                      }
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                        item.isActive
                          ? 'bg-status-success/15 text-status-success'
                          : 'bg-status-danger/15 text-status-danger'
                      }`}
                    >
                      {item.isActive ? 'متاح' : 'مخفي'}
                    </button>

                    {item.id !== undefined && (
                      <button
                        type="button"
                        onClick={async () => {
                          const key = `catalog:${item.id}`;
                          if (confirmDeleteKey !== key) {
                            setConfirmDeleteKey(key);
                            return;
                          }
                          await deleteCatalogItem(item.id!);
                          setConfirmDeleteKey(null);
                          if (editingItem?.id === item.id) {
                            setEditingItem(null);
                            setItemName('');
                            setItemPrice('');
                          }
                          notify(`تم حذف "${item.name}" نهائياً`);
                        }}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                          confirmDeleteKey === `catalog:${item.id}`
                            ? 'border-status-danger bg-status-danger text-white'
                            : 'border-status-danger/40 bg-status-danger/10 text-status-danger hover:bg-status-danger/20'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>
                          {confirmDeleteKey === `catalog:${item.id}`
                            ? 'تأكيد الحذف؟'
                            : 'حذف'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Fixed Costs & Settings Section */}
      {activeSection === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-primary">
              <Settings className="h-4 w-4 text-brand-orange" />
              <span>تفصيل المصاريف الثابتة الشهرية وبيانات المحل</span>
            </div>
            <div className="font-mono tabular-nums rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-3 py-1.5 text-xs font-extrabold text-brand-gold">
              الإجمالي: {fixedSummary.monthlyTotal} ج.م/شهر ({fixedSummary.dailyTarget} ج.م/يوم)
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                إيجار المحل الشهري (ج.م)
              </label>
              <input
                type="number"
                min={0}
                required
                value={fixedRent}
                onChange={(e) => setFixedRent(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-base font-extrabold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                كهرباء ومياه (تقديري شهرياً)
              </label>
              <input
                type="number"
                min={0}
                required
                value={fixedUtilities}
                onChange={(e) => setFixedUtilities(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-base font-extrabold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                فاتورة الإنترنت الشهرية
              </label>
              <input
                type="number"
                min={0}
                required
                value={fixedInternet}
                onChange={(e) => setFixedInternet(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-base font-extrabold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                راتب مسؤول الصالة ({cashierName || 'يوسف'}) الشهري
              </label>
              <input
                type="number"
                min={0}
                required
                value={cashierSalary}
                onChange={(e) => setCashierSalary(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-base font-extrabold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                اسم مسؤول الصالة (الكاشير)
              </label>
              <input
                type="text"
                value={cashierName}
                onChange={(e) => setCashierName(e.target.value)}
                className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                اسم المكان
              </label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                رقم الهاتف
              </label>
              <input
                type="tel"
                dir="ltr"
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-left text-sm font-bold text-primary"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-muted">
              تغيير رمز المالك PIN (اتركه فارغاً للإبقاء على الرمز الحالي)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={newOwnerPin}
              onChange={(e) => setNewOwnerPin(e.target.value)}
              placeholder="رمز جديد (4 أرقام على الأقل)"
              className="font-mono w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-brand-orange px-6 py-3 text-xs font-extrabold text-white shadow-neon-orange"
          >
            حفظ الإعدادات
          </button>
        </form>
      )}

      {/* 5. Audit Log & Backup Section */}
      {activeSection === 'audit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={async () => {
                await exportDatabaseJSON();
                notify('تم تنزيل النسخة الاحتياطية JSON بنجاح.');
              }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-brand-orange/40 bg-surface p-4 text-sm font-extrabold text-primary transition hover:border-brand-orange hover:shadow-neon-orange"
            >
              <Download className="h-4 w-4 text-brand-orange" />
              <span>تنزيل نسخة احتياطية (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-2xl border border-brand-gold/40 bg-surface p-4 text-sm font-extrabold text-primary transition hover:border-brand-gold hover:shadow-neon-gold"
            >
              <Upload className="h-4 w-4 text-brand-gold" />
              <span>استعادة نسخة (JSON)</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                await exportOrdersCSV();
                notify('تم تصدير ملف الفواتير CSV لإكسيل بنجاح.');
              }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-status-success/40 bg-surface p-4 text-sm font-extrabold text-primary transition hover:border-status-success hover:shadow-neon-emerald"
            >
              <FileSpreadsheet className="h-4 w-4 text-status-success" />
              <span>تصدير إكسيل (CSV)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportChange}
              className="hidden"
            />
          </div>

          {/* Void Audit Log */}
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center gap-2 border-b border-border px-4 py-3">
              <ShieldAlert className="h-4 w-4 text-status-danger" />
              <h3 className="text-sm font-extrabold text-primary">
                سجل مراقبة الإلغاءات (&gt; 10 دقائق بدون تحصيل) — {voidLogs.length}
              </h3>
            </div>
            {voidLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted">
                لا توجد جلسات ملغاة بعد 10 دقائق.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {voidLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-primary">{log.note}</div>
                      <div className="font-mono tabular-nums text-[11px] text-muted">
                        {new Date(log.createdAt).toLocaleString('ar-EG')}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums rounded-lg bg-status-danger/15 px-2.5 py-1 font-extrabold text-status-danger">
                      قيمة مهدرة: {log.amount} ج.م
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
