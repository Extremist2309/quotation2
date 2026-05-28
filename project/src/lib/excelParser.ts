export interface DetectedSlabColumn {
  header: string;
  quantityFrom: number;
  quantityTo: number;
  unit: string;
  originalHeaderIndex: number;
}

export interface ParsedProductRow {
  product_name: string;
  cas_number: string;
  end_use_api_name: string;
  category: string;
  remarks: string;
  slabs: { quantity_from: number; quantity_to: number; unit: string; price: number }[];
}

export interface ParseResult {
  productColumns: { header: string; field: string; index: number }[];
  slabColumns: DetectedSlabColumn[];
  rows: ParsedProductRow[];
  totalSlabs: number;
  headerRowIndex: number;
  skippedRows: number;
}

// Fuzzy match patterns for product columns
const PRODUCT_COLUMN_PATTERNS: { patterns: RegExp[]; field: string }[] = [
  { patterns: [/^product\s*name$/i, /^product$/i, /^name$/i, /^item\s*name$/i], field: 'product_name' },
  { patterns: [/^cas\s*no\.?$/i, /^cas\s*number$/i, /^cas\s*#$/i, /^cas$/i], field: 'cas_number' },
  { patterns: [/^end\s*use$/i, /^end\s*use\s*api$/i, /^api\s*name$/i, /^api$/i, /^application$/i], field: 'end_use_api_name' },
  { patterns: [/^category$/i, /^type$/i, /^class$/i], field: 'category' },
  { patterns: [/^remarks$/i, /^notes$/i, /^comment$/i], field: 'remarks' },
];

// Columns to ignore (not product data, not pricing)
const IGNORE_PATTERNS: RegExp[] = [
  /^sr\s*no\.?$/i, /^s\.?no\.?$/i, /^sl\.?no\.?$/i, /^\d+$/,
  /^lt$/i, /^lead\s*time$/i,
  /^delivery$/i, /^pack$/i, /^packing$/i,
  /^origin$/i, /^country$/i,
  /^hs\s*code$/i, /^hsn$/i,
  /^gst\s*%$/i, /^tax$/i,
  /^min\s*order$/i, /^moq$/i,
];

function fuzzyMatchHeader(header: string): string | null {
  const trimmed = header.trim().toLowerCase();

  // Check ignore patterns first
  for (const pattern of IGNORE_PATTERNS) {
    if (pattern.test(trimmed)) return 'IGNORE';
  }

  // Check empty or decorative
  if (!trimmed || trimmed.length < 2) return null;

  // Check product column patterns
  for (const { patterns, field } of PRODUCT_COLUMN_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(trimmed)) return field;
    }
  }

  return null;
}

function detectSlabColumn(header: string): { from: number; to: number; unit: string } | null {
  const h = header.trim();
  const lower = h.toLowerCase();

  // Ignore non-slab columns
  for (const pattern of IGNORE_PATTERNS) {
    if (pattern.test(lower)) return null;
  }
  if (fuzzyMatchHeader(header)) return null;

  // Pattern: "1000Kg-5000 Kg", "1000kg-5000kg" (mixed case)
  const mixedCaseMatch = h.match(/^(\d+(?:\.\d+)?)\s*(kg|gm|g|kgm)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(kg|gm|g|kgm)\s*$/i);
  if (mixedCaseMatch) {
    let fromVal = parseFloat(mixedCaseMatch[1]);
    let toVal = parseFloat(mixedCaseMatch[3]);
    const fromUnit = mixedCaseMatch[2].toLowerCase();
    const toUnit = mixedCaseMatch[4].toLowerCase();

    // Normalize grams to kg
    if (fromUnit === 'gm' || fromUnit === 'g') fromVal = fromVal / 1000;
    if (toUnit === 'gm' || toUnit === 'g') toVal = toVal / 1000;

    return {
      from: fromVal,
      to: toVal,
      unit: 'kg',
    };
  }

  // Pattern: "101-250 Kg", "50-100 kg", "1-2 KG" (with space before unit on end)
  const rangeWithUnit = h.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(kg|gm|g|ltr|l)\s*$/i);
  if (rangeWithUnit) {
    let from = parseFloat(rangeWithUnit[1]);
    let to = parseFloat(rangeWithUnit[2]);
    const rawUnit = rangeWithUnit[3].toLowerCase();
    const unit = (rawUnit === 'g' || rawUnit === 'gm') ? 'kg' : (rawUnit === 'l' ? 'L' : rawUnit);

    if (rawUnit === 'g' || rawUnit === 'gm') {
      from = from / 1000;
      to = to / 1000;
    }

    return { from, to, unit };
  }

  // Pattern: "0-500 Gms", "0-500gms", "0-500 g"
  const gramsRange = h.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(gms?|grams?)\s*$/i);
  if (gramsRange) {
    const from = parseFloat(gramsRange[1]) / 1000;
    const to = parseFloat(gramsRange[2]) / 1000;
    return { from, to, unit: 'kg' };
  }

  // Pattern: "500gms-1kg", "500gm-1kg"
  const mixedGmsKg = h.match(/^(\d+(?:\.\d+)?)\s*(gms?|gm|g)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(kg|kgs)\s*$/i);
  if (mixedGmsKg) {
    const from = parseFloat(mixedGmsKg[1]) / 1000;
    const to = parseFloat(mixedGmsKg[3]);
    return { from, to, unit: 'kg' };
  }

  // Pattern: "1000Kg-5000Kg" (no spaces)
  const noSpaceRange = h.match(/^(\d+(?:\.\d+)?)\s*(kg|gm|g)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(kg|gm|g)\s*$/i);
  if (noSpaceRange) {
    let from = parseFloat(noSpaceRange[1]);
    let to = parseFloat(noSpaceRange[3]);
    const fromUnit = noSpaceRange[2].toLowerCase();
    const toUnit = noSpaceRange[4].toLowerCase();

    if (fromUnit === 'gm' || fromUnit === 'g') from = from / 1000;
    if (toUnit === 'gm' || toUnit === 'g') to = to / 1000;

    return { from, to, unit: 'kg' };
  }

  // Pattern: "2-10kg", "11-25kg" (compact)
  const compactKg = h.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(kg|kgs?)\s*$/i);
  if (compactKg) {
    return { from: parseFloat(compactKg[1]), to: parseFloat(compactKg[2]), unit: 'kg' };
  }

  // Pattern: "50-100" (plain range, assume kg)
  const plainRange = h.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*$/);
  if (plainRange) {
    const from = parseFloat(plainRange[1]);
    const to = parseFloat(plainRange[2]);
    if (to > from) {
      return { from, to, unit: 'kg' };
    }
  }

  // Pattern: "100+" or "1000+" (open-ended)
  const openRange = h.match(/^(\d+(?:\.\d+)?)\s*\+\s*(kg|gm|g)?\s*$/i);
  if (openRange) {
    let val = parseFloat(openRange[1]);
    const rawUnit = (openRange[2] || 'kg').toLowerCase();
    if (rawUnit === 'gm' || rawUnit === 'g') val = val / 1000;
    return { from: val, to: 999999, unit: 'kg' };
  }

  // Pattern: "Above 1000 Kg"
  const aboveRange = h.match(/^above\s*(\d+(?:\.\d+)?)\s*(kg|gm|g)?\s*$/i);
  if (aboveRange) {
    let val = parseFloat(aboveRange[1]);
    const rawUnit = (aboveRange[2] || 'kg').toLowerCase();
    if (rawUnit === 'gm' || rawUnit === 'g') val = val / 1000;
    return { from: val, to: 999999, unit: 'kg' };
  }

  return null;
}

function forwardFillRow(row: unknown[]): string[] {
  const out: string[] = [];
  let last = '';
  for (const cell of row) {
    const s = extractRawValue(cell);
    if (s) last = s;
    out.push(s || last);
  }
  return out;
}

function mergeHeaderRows(rowA: string[], rowB: string[]): string[] {
  const len = Math.max(rowA.length, rowB.length);
  const merged: string[] = [];
  for (let i = 0; i < len; i++) {
    const a = (rowA[i] || '').trim();
    const b = (rowB[i] || '').trim();
    if (!a) { merged.push(b); continue; }
    if (!b) { merged.push(a); continue; }
    if (detectSlabColumn(b) && !detectSlabColumn(a)) {
      merged.push(b);
    } else if (detectSlabColumn(a) && detectSlabColumn(b)) {
      merged.push(`${a} ${b}`.replace(/\s+/g, ' ').trim());
    } else {
      merged.push(a);
    }
  }
  return merged;
}

function resolveHeaderRows(wsData: unknown[][], startIndex: number): { headers: string[]; headerRowIndex: number } {
  const rowA = forwardFillRow((wsData[startIndex] as unknown[]) || []);
  let headerRowIndex = startIndex;
  let headers = rowA;

  if (startIndex + 1 < wsData.length) {
    const rowB = forwardFillRow((wsData[startIndex + 1] as unknown[]) || []);
    const slabInB = rowB.filter(h => detectSlabColumn(h)).length;
    const slabInA = rowA.filter(h => detectSlabColumn(h)).length;
    if (slabInB >= 2 || (slabInB >= 1 && slabInA >= 1)) {
      headers = mergeHeaderRows(rowA, rowB);
      headerRowIndex = startIndex + 1;
    }
  }

  return { headers, headerRowIndex };
}

function detectHeaderRow(wsData: unknown[][]): number {
  for (let i = 0; i < Math.min(50, wsData.length); i++) {
    const row = wsData[i];
    if (!row || !Array.isArray(row)) continue;

    let headerCount = 0;
    let slabCount = 0;

    for (const cell of row) {
      const cellStr = String(cell || '').trim();
      if (!cellStr) continue;

      const match = fuzzyMatchHeader(cellStr);
      if (match && match !== 'IGNORE') headerCount++;
      else if (detectSlabColumn(cellStr)) slabCount++;
    }

    if (headerCount >= 2 || (headerCount >= 1 && slabCount >= 2)) {
      return i;
    }
  }

  return 0;
}

function extractRawValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'string') return cell.trim();
  if (typeof cell === 'number') return cell.toString();
  return String(cell).trim();
}

function parsePrice(value: string): number {
  const cleaned = value.replace(/[₹,/$€\s]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function isProductRow(rowData: Record<string, string>, slabColumnHeaders: string[]): boolean {
  // Must have a product name
  const productName = rowData['product_name'] || '';
  if (!productName.trim()) return false;

  // Must have at least one slab price OR a CAS number
  const hasSlab = slabColumnHeaders.some(h => {
    const val = rowData[h] || '';
    return parsePrice(val) > 0;
  });

  const casNumber = rowData['cas_number'] || '';

  // Valid if has product name and either a slab price or CAS number
  return productName.trim().length > 2 && (hasSlab || casNumber.trim().length > 0);
}

export function parseExcelSheet(wsData: unknown[][]): ParseResult {
  const detectedStart = detectHeaderRow(wsData);

  if (detectedStart >= wsData.length) {
    return { productColumns: [], slabColumns: [], rows: [], totalSlabs: 0, headerRowIndex: 0, skippedRows: 0 };
  }

  const { headers: mergedHeaders, headerRowIndex } = resolveHeaderRows(wsData, detectedStart);

  // Identify columns
  const productColumns: { header: string; field: string; index: number }[] = [];
  const slabColumns: DetectedSlabColumn[] = [];
  const slabColumnHeaders: string[] = [];

  mergedHeaders.forEach((header, idx) => {
    if (!header) return;

    // Check if product column
    const productMatch = fuzzyMatchHeader(header);
    if (productMatch && productMatch !== 'IGNORE') {
      productColumns.push({ header, field: productMatch, index: idx });
      return;
    }

    // Check if slab column
    const slab = detectSlabColumn(header);
    if (slab) {
      slabColumns.push({
        header,
        quantityFrom: slab.from,
        quantityTo: slab.to,
        unit: slab.unit,
        originalHeaderIndex: idx,
      });
      slabColumnHeaders.push(header);
    }
  });

  // Extract product rows
  const rows: ParsedProductRow[] = [];

  for (let i = headerRowIndex + 1; i < wsData.length; i++) {
    const rawRow = wsData[i];
    if (!rawRow || !Array.isArray(rawRow)) continue;

    // Build row data map
    const rowData: Record<string, string> = {};

    // Map product columns (forward-fill sparse cells from merged rows)
    for (const col of productColumns) {
      let rawValue = extractRawValue(rawRow[col.index] ?? '');
      if (!rawValue && col.field === 'product_name') {
        for (let j = col.index - 1; j >= 0; j--) {
          const prev = extractRawValue(rawRow[j] ?? '');
          if (prev && !detectSlabColumn(prev)) { rawValue = prev; break; }
        }
      }
      rowData[col.field] = rawValue;
      rowData[col.header] = rawValue;
    }

    // Map slab columns by header
    for (const slabCol of slabColumns) {
      const rawValue = rawRow[slabCol.originalHeaderIndex] ?? '';
      rowData[slabCol.header] = extractRawValue(rawValue);
    }

    // Check if valid product row
    if (!isProductRow(rowData, slabColumnHeaders)) continue;

    // Extract slabs for this row
    const slabs: { quantity_from: number; quantity_to: number; unit: string; price: number }[] = [];

    for (const slabCol of slabColumns) {
      const priceStr = rowData[slabCol.header] || '';
      const price = parsePrice(priceStr);

      if (price > 0) {
        slabs.push({
          quantity_from: slabCol.quantityFrom,
          quantity_to: slabCol.quantityTo,
          unit: slabCol.unit,
          price,
        });
      }
    }

    // Sort slabs by quantity_from
    slabs.sort((a, b) => a.quantity_from - b.quantity_from);

    rows.push({
      product_name: (rowData['product_name'] || '').trim(),
      cas_number: (rowData['cas_number'] || '').trim(),
      end_use_api_name: (rowData['end_use_api_name'] || '').trim(),
      category: (rowData['category'] || '').trim(),
      remarks: (rowData['remarks'] || '').trim(),
      slabs,
    });
  }

  const totalSlabs = rows.reduce((sum, r) => sum + r.slabs.length, 0);

  return {
    productColumns,
    slabColumns,
    rows,
    totalSlabs,
    headerRowIndex,
    skippedRows: headerRowIndex,
  };
}

// Helper to parse file and return raw sheet data as 2D array
export async function readFileAsSheetData(file: File): Promise<unknown[][]> {
  const xlsx = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const wb = xlsx.read(buffer, { type: 'array' });

  // Get first sheet
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  // Convert to 2D array using sheet_to_json with header: 1 option
  const data = xlsx.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });

  return data;
}
