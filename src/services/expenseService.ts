import { db, type M4m4Database } from '../db/database';
import type { ExpenseAndLog, ExpenseLogType } from '../db/types';
import { roundMoney } from './timerBillingService';

export interface RecordExpenseInput {
  type: Exclude<ExpenseLogType, 'void_log'>;
  amount: number;
  barberId?: number | null;
  note: string;
}

/**
 * Records a drawer expense, owner pocket expense, or barber advance.
 */
export async function recordExpenseOrAdvance(
  input: RecordExpenseInput,
  database: M4m4Database = db,
): Promise<ExpenseAndLog> {
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('يرجى إدخال مبلغ صحيح أكبر من صفر');
  }

  if (input.type === 'barber_advance' && !input.barberId) {
    throw new Error('يرجى اختيار الحلاق عند تسجيل سلفة');
  }

  const entry: Omit<ExpenseAndLog, 'id'> = {
    type: input.type,
    amount,
    barberId: input.type === 'barber_advance' ? (input.barberId ?? null) : null,
    note:
      input.note.trim() ||
      (input.type === 'cashier_advance' ? 'سلفة مسؤول الصالة' : 'مصروف عام'),
    createdAt: Date.now(),
  };

  const id = await database.expenses_and_logs.add(entry);
  return { ...entry, id };
}

/**
 * Deletes a closed order (Owner PIN gated in UI).
 */
export async function deleteClosedOrder(
  orderId: number,
  database: M4m4Database = db,
): Promise<void> {
  await database.orders.delete(orderId);
}
