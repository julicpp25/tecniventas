import { ParsedVoiceResult, TransactionCategory, PaymentMethod, TransactionType } from '../types';
import { getApiUrl } from '../firebase';

// Map of common Spanish number words
const NUMBER_WORDS: Record<string, number> = {
  cero: 0,
  uno: 1,
  un: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciséis: 16,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintidos: 22,
  veintidós: 22,
  veintitrés: 23,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiséis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
  mil: 1000,
};

/**
 * Extracts a numeric value from text, supporting both digits (e.g. 80, 150.50)
 * and common spoken Spanish numbers (e.g. "ochenta", "ciento veinte", "cincuenta y cinco").
 */
export function extractAmountFromSpanish(text: string): { amount: number; matchedString?: string } {
  const clean = text.toLowerCase().replace(/,/g, '.');

  // 1. Look for explicit currency symbols or words followed/preceded by numbers:
  // e.g., "s/ 80", "80 soles", "80.50", "80$", "$80", "80 pesos"
  const regexPatterns = [
    /(?:s\/|\$|soles|pesos|dolares|dólares)?\s*(\d+(?:\.\d{1,2})?)\s*(?:soles|pesos|dolares|dólares|lucas)?/i,
    /(\d+(?:\.\d{1,2})?)/,
  ];

  for (const regex of regexPatterns) {
    const match = clean.match(regex);
    if (match && match[1]) {
      const val = parseFloat(match[1]);
      if (!isNaN(val) && val > 0) {
        return { amount: val, matchedString: match[0] };
      }
    }
  }

  // 2. Word-based numbers in Spanish: e.g. "ciento cincuenta", "ochenta y cinco", "veinte"
  const words = clean.split(/\s+/);
  let totalWordVal = 0;
  let currentWordAcc = 0;
  let matchedWords: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[.,]/g, '');
    if (w === 'y') continue;

    if (NUMBER_WORDS[w] !== undefined) {
      const val = NUMBER_WORDS[w];
      matchedWords.push(w);

      if (val === 1000) {
        currentWordAcc = (currentWordAcc || 1) * 1000;
        totalWordVal += currentWordAcc;
        currentWordAcc = 0;
      } else if (val >= 100) {
        currentWordAcc += val;
      } else {
        currentWordAcc += val;
      }
    } else {
      if (currentWordAcc > 0 || totalWordVal > 0) {
        // Stop accumulation if we hit a non-number word after finding numbers
        break;
      }
    }
  }

  totalWordVal += currentWordAcc;
  if (totalWordVal > 0) {
    return { amount: totalWordVal, matchedString: matchedWords.join(' ') };
  }

  return { amount: 0 };
}

/**
 * Fast client-side natural language parser for Spanish speech in a computer repair & sales shop.
 */
export function parseLocalVoiceInput(rawTranscript: string): ParsedVoiceResult {
  const text = rawTranscript.trim();
  const lower = text.toLowerCase();

  // 1. Detect Type (Ingreso vs Egreso)
  let tipo: TransactionType = 'ingreso'; // Default to income in a sales/service shop
  const egresoTriggers = [
    'egreso',
    'gasto',
    'gasté',
    'gaste',
    'compré',
    'compre',
    'compramos',
    'pagué',
    'pague',
    'pagamos',
    'salida',
    'retiro',
    'compra de',
  ];
  const ingresoTriggers = [
    'ingreso',
    'cobré',
    'cobre',
    'cobramos',
    'venta',
    'vendí',
    'vendi',
    'vendimos',
    'entró',
    'reparé',
    'repare',
    'servicio',
  ];

  let isEgreso = false;
  for (const trigger of egresoTriggers) {
    if (lower.includes(trigger)) {
      isEgreso = true;
      break;
    }
  }
  if (isEgreso) {
    tipo = 'egreso';
  } else {
    tipo = 'ingreso';
  }

  // 2. Extract Amount
  const { amount, matchedString } = extractAmountFromSpanish(text);

  // 3. Detect Payment Method
  let metodoPago: PaymentMethod = 'Efectivo';
  if (lower.includes('yape') || lower.includes('plin') || lower.includes('yapeo') || lower.includes('llape')) {
    metodoPago = 'Yape / Plin';
  } else if (
    lower.includes('transferencia') ||
    lower.includes('bcp') ||
    lower.includes('bbva') ||
    lower.includes('interbank') ||
    lower.includes('cuenta')
  ) {
    metodoPago = 'Transferencia';
  } else if (lower.includes('tarjeta') || lower.includes('pos') || lower.includes('visa') || lower.includes('mastercard')) {
    metodoPago = 'Tarjeta';
  } else if (lower.includes('efectivo') || lower.includes('cash')) {
    metodoPago = 'Efectivo';
  }

  // 4. Detect Category
  let categoria: TransactionCategory = 'Servicio Técnico';
  if (tipo === 'egreso') {
    if (
      lower.includes('repuesto') ||
      lower.includes('pantalla de repuesto') ||
      lower.includes('pasta térmica') ||
      lower.includes('pasta termica') ||
      lower.includes('estaño') ||
      lower.includes('componente')
    ) {
      categoria = 'Repuestos';
    } else if (
      lower.includes('almuerzo') ||
      lower.includes('comida') ||
      lower.includes('pasajes') ||
      lower.includes('taxi') ||
      lower.includes('luz') ||
      lower.includes('internet') ||
      lower.includes('agua') ||
      lower.includes('limpieza') ||
      lower.includes('tienda')
    ) {
      categoria = 'Gastos de Tienda';
    } else {
      categoria = 'Gastos de Tienda';
    }
  } else {
    // Ingresos
    if (
      lower.includes('mantenimiento') ||
      lower.includes('limpieza') ||
      lower.includes('pasta') ||
      lower.includes('sopladora') ||
      lower.includes('preventivo')
    ) {
      categoria = 'Mantenimiento';
    } else if (
      lower.includes('venta') ||
      lower.includes('mouse') ||
      lower.includes('teclado') ||
      lower.includes('disco') ||
      lower.includes('ssd') ||
      lower.includes('memoria') ||
      lower.includes('ram') ||
      lower.includes('cable') ||
      lower.includes('cargador') ||
      lower.includes('monitor') ||
      lower.includes('auriculares') ||
      lower.includes('audífonos') ||
      lower.includes('audifonos') ||
      lower.includes('cooler')
    ) {
      categoria = 'Venta Cómputo';
    } else if (
      lower.includes('formateo') ||
      lower.includes('reparación') ||
      lower.includes('reparacion') ||
      lower.includes('pantalla') ||
      lower.includes('bisagra') ||
      lower.includes('soldadura') ||
      lower.includes('placa') ||
      lower.includes('virus') ||
      lower.includes('windows') ||
      lower.includes('instalación')
    ) {
      categoria = 'Servicio Técnico';
    } else {
      categoria = 'Servicio Técnico';
    }
  }

  // 5. Clean Concept
  // Remove trigger words and amount patterns from the raw voice transcript to form a neat concept
  let concepto = text;

  // Remove common prefix triggers
  const prefixesToRemove = [
    /^(?:por favor\s+)?(?:ingreso|egreso|cobré|cobre|gasto|gasté|compré|compre|venta de|registro de|registra)\s+/i,
    /^(?:anota|anotar|poner|colocar)\s+/i,
  ];
  for (const p of prefixesToRemove) {
    concepto = concepto.replace(p, '');
  }

  // Remove currency/amount mentions from the concept text if matched
  if (matchedString) {
    const trimmedMatch = matchedString.trim();
    if (trimmedMatch) {
      const escapedMatch = trimmedMatch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      concepto = concepto.replace(new RegExp('\\b' + escapedMatch + '\\b', 'i'), '');
    }
  }

  // Also remove standalone amount if still present
  if (amount > 0) {
    concepto = concepto.replace(new RegExp(`\\b${amount}\\b`, 'g'), '');
  }

  // Remove trailing "soles", "en efectivo", "con yape", etc.
  concepto = concepto
    .replace(/(?:en\s+efectivo|con\s+yape|por\s+yape|con\s+plin|con\s+tarjeta|por\s+transferencia)/gi, '')
    .replace(/\b(?:soles|pesos|dolares|dólares|lucas)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Capitalize first letter
  if (concepto.length > 0) {
    concepto = concepto.charAt(0).toUpperCase() + concepto.slice(1);
  } else {
    concepto = tipo === 'ingreso' ? 'Servicio de Cómputo' : 'Gasto operativo de tienda';
  }

  return {
    tipo,
    concepto,
    monto: amount,
    categoria,
    metodoPago,
    rawTranscript: text,
  };
}

/**
 * Orchestrator: Calls server-side Gemini AI parser first for maximum accuracy.
 * If backend fails, offline, or takes > 2.5s, immediately uses client fallback.
 */
export async function parseVoiceTranscript(rawTranscript: string): Promise<ParsedVoiceResult> {
  const localFallback = parseLocalVoiceInput(rawTranscript);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(getApiUrl('/api/parse-voice'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: rawTranscript }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const result = await res.json();
      if (result.success && result.data && result.data.monto > 0) {
        return {
          tipo: result.data.tipo || localFallback.tipo,
          concepto: result.data.concepto || localFallback.concepto,
          monto: Number(result.data.monto) || localFallback.monto,
          categoria: result.data.categoria || localFallback.categoria,
          metodoPago: result.data.metodoPago || localFallback.metodoPago,
          cliente: result.data.cliente || '',
          rawTranscript,
        };
      }
    }
  } catch (err) {
    // Network or abort error; seamlessly fall back to local parser
    console.debug('Using local voice parser fallback', err);
  }

  return localFallback;
}
