import { supabase } from './supabase';
import { PriceMaster } from './types';
import { normalizeToKg } from './utils';

/**
 * Find matching price slab for a given product + quantity.
 * Normalizes grams to kg before matching.
 */
export async function findMatchingSlab(
  productId: string,
  quantity: number,
  unit: string
): Promise<PriceMaster | null> {
  const quantityKg = normalizeToKg(quantity, unit);

  const { data, error } = await supabase
    .from('price_master')
    .select('*')
    .eq('product_id', productId)
    .lte('quantity_from', quantityKg)
    .gte('quantity_to', quantityKg)
    .maybeSingle();

  if (error || !data) {
    // Try to find closest slab if exact match fails (e.g., quantity exceeds max slab)
    const { data: allSlabs } = await supabase
      .from('price_master')
      .select('*')
      .eq('product_id', productId)
      .order('quantity_to', { ascending: false });

    if (!allSlabs || allSlabs.length === 0) return null;

    // Return largest slab if quantity exceeds all slabs
    const lastSlab = allSlabs[0];
    if (quantityKg >= lastSlab.quantity_from) return lastSlab as PriceMaster;

    // Return smallest slab if quantity is below all slabs
    const sorted = allSlabs.sort((a, b) => a.quantity_from - b.quantity_from);
    return sorted[0] as PriceMaster;
  }

  return data as PriceMaster;
}

/**
 * Get all price slabs for a product
 */
export async function getProductSlabs(productId: string): Promise<PriceMaster[]> {
  const { data } = await supabase
    .from('price_master')
    .select('*')
    .eq('product_id', productId)
    .order('quantity_from', { ascending: true });

  return (data || []) as PriceMaster[];
}

/**
 * Format quantity range label for display
 */
export function formatSlabLabel(slab: PriceMaster): string {
  const from = slab.quantity_from;
  const to = slab.quantity_to;
  const u = slab.unit;
  return `${from}–${to} ${u}`;
}
