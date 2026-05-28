import { RefObject, KeyboardEvent } from 'react';

export type SheetField = 'company' | 'email' | 'product' | 'cas' | 'quantity' | 'unit' | 'price';

const FIELD_ORDER: SheetField[] = ['company', 'email', 'product', 'cas', 'quantity', 'unit', 'price'];

export function getNextField(current: SheetField): SheetField | null {
  const i = FIELD_ORDER.indexOf(current);
  return i >= 0 && i < FIELD_ORDER.length - 1 ? FIELD_ORDER[i + 1] : null;
}

export function focusFieldInRow(rowId: string, field: SheetField) {
  const el = document.querySelector<HTMLElement>(
    `[data-row-id="${rowId}"][data-field="${field}"] input, [data-row-id="${rowId}"][data-field="${field}"] button, [data-row-id="${rowId}"][data-field="${field}"] select`
  );
  el?.focus();
}

export function useFieldEnter(rowId: string, field: SheetField, onLastField?: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const next = getNextField(field);
    if (next) {
      focusFieldInRow(rowId, next);
    } else {
      onLastField?.();
    }
  };
}

export function focusFirstFieldInRow(rowId: string, ref?: RefObject<HTMLElement | null>) {
  focusFieldInRow(rowId, 'company');
  ref?.current?.focus();
}
