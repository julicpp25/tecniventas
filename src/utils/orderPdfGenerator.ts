import { jsPDF } from 'jspdf';
import { ServiceOrder, StoreLocal, Transaction } from '../types';
import { resolveLegalClause } from './rubroPresets';

export const MANDATORY_LEGAL_TEXT =
  'IMPORTANTE: Una vez notificado el diagnóstico o la reparación vía teléfono/WhatsApp, el cliente tiene un plazo máximo de 30 días calendario para recoger su equipo. Pasado este tiempo, el taller no se responsabiliza por el equipo dejado, ni por daños, extravíos o almacenaje.';

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function generateServiceOrderPDFDoc(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): jsPDF {
  const effectiveLocal: Partial<StoreLocal> = {
    ...localConfig,
    name: localConfig?.name || storeName,
    customOrderText: customOrderText ?? localConfig?.customOrderText,
  };
  const resolvedClause =
    (order.clausulaAbandonoSnapshot || '').trim() ||
    resolveLegalClause(effectiveLocal).text ||
    MANDATORY_LEGAL_TEXT;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  let y = 12;

  // Header Banner
  doc.setFillColor(2, 132, 199); // Sky 600
  doc.roundedRect(margin, y, contentWidth, 21, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text((storeName || 'TECNICONTROL 360').toUpperCase().slice(0, 26), margin + 5, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const subParts = [
    localConfig?.direccion ? localConfig.direccion.slice(0, 34) : 'Servicio Tecnico y Atencion',
    localConfig?.telefono ? `Tel: ${localConfig.telefono}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  doc.text(subParts, margin + 5, y + 13.5);

  // Order Code Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('ORDEN DE INGRESO', pageWidth - margin - 5, y + 8, { align: 'right' });
  doc.setFontSize(11);
  doc.text(`N° ${order.code}`, pageWidth - margin - 5, y + 15, { align: 'right' });

  y += 26;

  // Date & Technician Bar
  doc.setTextColor(60, 60, 60);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Fecha de Recepcion:`, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`${order.fecha}  ${order.hora}`, margin + 32, y);

  doc.setFont('helvetica', 'bold');
  doc.text(`Recibido por:`, pageWidth / 2 + 2, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`${order.tecnicoNombre}`, pageWidth / 2 + 23, y);

  y += 5;
  doc.setDrawColor(210, 210, 210);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // SECTION 1: CUSTOMER INFO
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'F');

  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DATOS DEL CLIENTE', margin + 4, y + 5.5);

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(9.5);
  doc.text(`Cliente: ${order.cliente || 'Cliente'}`, margin + 4, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Celular / WhatsApp: ${order.clienteTelefono || 'No especificado'}`,
    margin + 4,
    y + 16
  );

  y += 23;

  // SECTION 2: EQUIPMENT / ITEM DETAILS (with optional dynamic preset fields)
  const dynamicEntries = Object.entries(order.camposDinamicos || {}).filter(
    ([, v]) => typeof v === 'string' && v.trim().length > 0
  );
  const dynamicSummary = dynamicEntries
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v.trim()}`)
    .join(' | ');
  const extraHeight = (dynamicSummary ? 5 : 0) + (order.claveObservacion ? 4.5 : 0);

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 24 + extraHeight, 2, 2, 'F');

  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ITEM / EQUIPO RECIBIDO', margin + 4, y + 5.5);

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(9.5);
  doc.text(`Tipo: ${order.tipoEquipo}`, margin + 4, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const modelLines = doc.splitTextToSize(
    `Marca / Modelo / Ref.: ${order.equipoModelo || order.tipoEquipo}`,
    contentWidth - 8
  );
  doc.text(modelLines[0], margin + 4, y + 16.5);

  const accLines = doc.splitTextToSize(
    `Accesorios: ${order.accesorios || 'Sin accesorios'}`,
    contentWidth - 8
  );
  doc.text(accLines[0], margin + 4, y + 21.2);

  let nextItemY = y + 25.8;
  if (dynamicSummary) {
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    const dynLines = doc.splitTextToSize(dynamicSummary, contentWidth - 8);
    doc.text(dynLines[0], margin + 4, nextItemY);
    nextItemY += 4.5;
  }
  if (order.claveObservacion) {
    doc.setFontSize(7.6);
    doc.setTextColor(180, 83, 9);
    const noteLines = doc.splitTextToSize(
      `Clave/Obs.: ${order.claveObservacion}`,
      contentWidth - 8
    );
    doc.text(noteLines[0], margin + 4, nextItemY);
  }

  y += 29 + extraHeight;

  // SECTION 3: DIAGNOSIS / REPORTED FAULT
  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('FALLA REPORTADA / DIAGNOSTICO INICIAL:', margin, y);
  y += 3;

  const diagLines = doc.splitTextToSize(
    order.diagnostico || 'Por diagnosticar en taller.',
    contentWidth - 8
  );
  const diagBoxHeight = Math.max(18, diagLines.length * 4.5 + 7);

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentWidth, diagBoxHeight, 2, 2, 'FD');

  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(diagLines, margin + 4, y + 6);

  y += diagBoxHeight + 5;

  // SECTION 4: FINANCIAL SUMMARY (COST / ADVANCE)
  const costo = Number(order.costoEstimado) || 0;
  const adelanto = Number(order.adelanto) || 0;
  const saldo = Math.max(0, costo - adelanto);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  doc.text(
    `Presupuesto: ${costo > 0 ? `${currency} ${costo.toFixed(2)}` : 'Por confirmar'}`,
    margin + 4,
    y + 8.5
  );
  doc.text(`Adelanto: ${currency} ${adelanto.toFixed(2)}`, margin + 50, y + 8.5);
  doc.setTextColor(2, 132, 199);
  doc.text(
    `Saldo: ${costo > 0 ? `${currency} ${saldo.toFixed(2)}` : 'Por confirmar'}`,
    pageWidth - margin - 4,
    y + 8.5,
    { align: 'right' }
  );

  y += 20;

  // CUSTOMIZABLE OR DEFAULT LEGAL TERMS BOX AT THE BOTTOM
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  const legalLines = doc.splitTextToSize(resolvedClause, contentWidth - 8);
  const legalBoxHeight = legalLines.length * 3.5 + 6;

  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(239, 68, 68);
  doc.roundedRect(margin, y, contentWidth, legalBoxHeight, 2, 2, 'FD');

  doc.setTextColor(153, 27, 27);
  doc.text(legalLines, margin + 4, y + 4.5);

  return doc;
}

export function getOrderPDFFileName(order: ServiceOrder): string {
  const cleanClient = (order.cliente || 'Cliente').replace(/[^a-zA-Z0-9]/g, '_');
  return `Orden_${order.code}_${cleanClient}.pdf`;
}

/**
 * Helper to save or share a jsPDF document reliably on both mobile phones (Android/iOS) and desktop PC
 */
export async function saveOrSharePDFDocument(
  doc: jsPDF,
  fileName: string,
  shareTitle: string,
  shareText?: string
): Promise<'shared' | 'downloaded'> {
  const pdfBlob = doc.output('blob');
  const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

  // On mobile phones, prioritize the native Share Sheet so Android WebView / Chrome mobile doesn't block blob downloads
  if (
    isMobileDevice() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText || shareTitle,
        files: [file],
      });
      return 'shared';
    } catch (err: any) {
      if (err && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Standard download + Data URI fallback for mobile WebViews
  try {
    doc.save(fileName);
  } catch {
    const dataUri = doc.output('datauristring');
    openExternalLinkSafely(dataUri);
  }
  return 'downloaded';
}

export function downloadServiceOrderPDF(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): void {
  const doc = generateServiceOrderPDFDoc(order, currency, storeName, customOrderText, localConfig);
  const fileName = getOrderPDFFileName(order);
  saveOrSharePDFDocument(
    doc,
    fileName,
    `Orden de Ingreso ${order.code} - ${storeName}`,
    buildServiceOrderWhatsAppText(order, currency, storeName, customOrderText, localConfig)
  );
}

export function buildServiceOrderWhatsAppText(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): string {
  const costo = Number(order.costoEstimado) || 0;
  const adelanto = Number(order.adelanto) || 0;
  const saldo = Math.max(0, costo - adelanto);
  const effectiveLocal: Partial<StoreLocal> = {
    ...localConfig,
    name: localConfig?.name || storeName,
    customOrderText: customOrderText ?? localConfig?.customOrderText,
  };
  const resolvedClause =
    (order.clausulaAbandonoSnapshot || '').trim() ||
    resolveLegalClause(effectiveLocal).text ||
    MANDATORY_LEGAL_TEXT;

  const dynamicEntries = Object.entries(order.camposDinamicos || {}).filter(
    ([, v]) => typeof v === 'string' && v.trim().length > 0
  );
  const dynamicBlock =
    dynamicEntries.length > 0
      ? dynamicEntries
          .map(([k, v]) => `• *${k.replace(/_/g, ' ')}:* ${v.trim()}`)
          .join('\n') + '\n'
      : '';

  return (
    `📋 *${(storeName || 'TECNICONTROL 360').toUpperCase()} - ORDEN ${order.code}*\n` +
    (localConfig?.direccion ? `📍 ${localConfig.direccion}\n` : '') +
    (localConfig?.telefono ? `☎️ *Contacto:* ${localConfig.telefono}\n` : '') +
    `📅 *Fecha:* ${order.fecha} · ${order.hora}\n` +
    `👤 *Cliente:* ${order.cliente}\n` +
    (order.clienteTelefono ? `📱 *Celular:* ${order.clienteTelefono}\n` : '') +
    `🛠️ *Equipo / Ítem:* ${order.tipoEquipo} - ${order.equipoModelo}\n` +
    dynamicBlock +
    `🔌 *Accesorios:* ${order.accesorios || 'Sin accesorios'}\n` +
    `🔍 *Diagnóstico / Falla:* ${order.diagnostico}\n` +
    (order.claveObservacion ? `🔑 *Clave / Obs.:* ${order.claveObservacion}\n` : '') +
    `💰 *Presupuesto:* ${costo > 0 ? `${currency} ${costo.toFixed(2)}` : 'Por confirmar'}` +
    (adelanto > 0
      ? ` (Adelanto: ${currency} ${adelanto.toFixed(2)} | Saldo: ${currency} ${saldo.toFixed(2)})`
      : '') +
    `\n👷 *Recibido por:* ${order.tecnicoNombre}\n\n` +
    `⚠️ *${resolvedClause}*`
  );
}

export function buildServiceOrderWhatsAppUrl(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): string {
  const cleanPhone = (order.clienteTelefono || '').replace(/\D/g, '');
  const phoneWithCountry = cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;
  const text = buildServiceOrderWhatsAppText(order, currency, storeName, customOrderText, localConfig);

  return phoneWithCountry
    ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openExternalLinkSafely(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openServiceOrderWhatsApp(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): void {
  const waUrl = buildServiceOrderWhatsAppUrl(order, currency, storeName, customOrderText, localConfig);
  openExternalLinkSafely(waUrl);
}

export async function shareServiceOrderPDF(
  order: ServiceOrder,
  currency = 'S/',
  storeName = 'TecniControl 360',
  customOrderText?: string,
  localConfig?: Partial<StoreLocal>
): Promise<'shared' | 'downloaded_and_whatsapp'> {
  const doc = generateServiceOrderPDFDoc(order, currency, storeName, customOrderText, localConfig);
  const fileName = getOrderPDFFileName(order);

  try {
    const pdfBlob = doc.output('blob');
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `Orden de Ingreso ${order.code} - ${storeName}`,
        text: buildServiceOrderWhatsAppText(order, currency, storeName, customOrderText, localConfig),
        files: [file],
      });
      return 'shared';
    }
  } catch (err: any) {
    if (err && err.name === 'AbortError') {
      return 'shared';
    }
  }

  doc.save(fileName);
  openServiceOrderWhatsApp(order, currency, storeName, customOrderText, localConfig);
  return 'downloaded_and_whatsapp';
}

// ============================================================================
// ACCOUNTING REPORT PDF & WHATSAPP GENERATOR (POR FECHAS Y POR TÉCNICO/ADMIN)
// ============================================================================

export interface AccountingReportOptions {
  dateFrom?: string;
  dateTo?: string;
  techName?: string;
  filterType?: 'all' | 'ingreso' | 'egreso';
  currency?: string;
  storeName?: string;
}

export function buildAccountingReportWhatsAppText(
  transactions: Transaction[],
  options: AccountingReportOptions = {}
): string {
  const currency = options.currency || 'S/';
  const labelStore = (options.storeName || 'MI NEGOCIO').toUpperCase();
  let totalIngresos = 0;
  let totalEgresos = 0;
  const byTech: Record<string, { ingresos: number; egresos: number; count: number }> = {};

  for (const tx of transactions) {
    const tName = tx.tecnicoNombre || 'Personal';
    if (!byTech[tName]) {
      byTech[tName] = { ingresos: 0, egresos: 0, count: 0 };
    }
    byTech[tName].count += 1;
    if (tx.tipo === 'ingreso') {
      totalIngresos += tx.monto;
      byTech[tName].ingresos += tx.monto;
    } else {
      totalEgresos += tx.monto;
      byTech[tName].egresos += tx.monto;
    }
  }
  const saldoNeto = totalIngresos - totalEgresos;

  const periodLabel =
    options.dateFrom || options.dateTo
      ? `${options.dateFrom || 'Inicio'} al ${options.dateTo || 'Hoy'}`
      : 'Historial Completo';

  let text =
    `📊 *REPORTE DE CUENTAS - ${labelStore}*\n` +
    `📅 *Periodo:* ${periodLabel}\n` +
    `👤 *Personal:* ${options.techName || 'Todos'}\n` +
    `🔢 *Movimientos:* ${transactions.length}\n\n` +
    `✅ *TOTAL INGRESOS (+):* ${currency} ${totalIngresos.toFixed(2)}\n` +
    `❌ *TOTAL EGRESOS (-):* ${currency} ${totalEgresos.toFixed(2)}\n` +
    `💰 *SALDO NETO / CAJA:* ${currency} ${saldoNeto.toFixed(2)}\n`;

  const techNames = Object.keys(byTech);
  if (techNames.length > 0) {
    text += `\n👷 *CUENTAS POR TÉCNICO / ADMIN:*\n`;
    for (const name of techNames) {
      const s = byTech[name];
      const net = s.ingresos - s.egresos;
      text += `• *${name}* (${s.count} mov.): +${currency}${s.ingresos.toFixed(2)} | -${currency}${s.egresos.toFixed(2)} | *Neto: ${currency}${net.toFixed(2)}*\n`;
    }
  }

  const recentSlice = transactions.slice(0, 25);
  if (recentSlice.length > 0) {
    text += `\n📋 *DETALLE DE MOVIMIENTOS:*\n`;
    for (const tx of recentSlice) {
      const sign = tx.tipo === 'ingreso' ? '+' : '-';
      text += `• [${tx.fecha}] ${tx.code} (${tx.tecnicoNombre}): ${tx.concepto} -> *${sign}${currency}${tx.monto.toFixed(2)}* (${tx.metodoPago})\n`;
    }
    if (transactions.length > 25) {
      text += `...y ${transactions.length - 25} movimiento(s) más.\n`;
    }
  }

  return text;
}

export function generateTransactionsReportPDFDoc(
  transactions: Transaction[],
  options: AccountingReportOptions = {}
): { doc: jsPDF; fileName: string } {
  const currency = options.currency || 'S/';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 12;

  // Calculate Totals & Per-Technician Breakdown
  let totalIngresos = 0;
  let totalEgresos = 0;
  const byMethod: Record<string, { ingresos: number; egresos: number }> = {};
  const byTech: Record<string, { ingresos: number; egresos: number; count: number }> = {};

  for (const tx of transactions) {
    const method = tx.metodoPago || 'Efectivo';
    if (!byMethod[method]) {
      byMethod[method] = { ingresos: 0, egresos: 0 };
    }
    const tName = tx.tecnicoNombre || 'Personal';
    if (!byTech[tName]) {
      byTech[tName] = { ingresos: 0, egresos: 0, count: 0 };
    }
    byTech[tName].count += 1;

    if (tx.tipo === 'ingreso') {
      totalIngresos += tx.monto;
      byMethod[method].ingresos += tx.monto;
      byTech[tName].ingresos += tx.monto;
    } else {
      totalEgresos += tx.monto;
      byMethod[method].egresos += tx.monto;
      byTech[tName].egresos += tx.monto;
    }
  }
  const saldoNeto = totalIngresos - totalEgresos;

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'F');

  doc.setTextColor(56, 189, 248); // Sky 400
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text((options.storeName || 'MI NEGOCIO').toUpperCase().slice(0, 28), margin + 6, y + 9);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text('REPORTE CONTABLE DE INGRESOS Y EGRESOS', margin + 6, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const periodLabel =
    options.dateFrom || options.dateTo
      ? `Periodo: ${options.dateFrom || 'Inicio'} al ${options.dateTo || 'Hoy'}`
      : 'Periodo: Historial Completo';
  doc.text(periodLabel, margin + 6, y + 21.5);

  const nowStr = new Date().toLocaleString('es-PE');
  doc.text(`Emitido: ${nowStr}`, pageWidth - margin - 6, y + 9, { align: 'right' });
  doc.text(
    `Personal: ${options.techName || 'Todos'}`,
    pageWidth - margin - 6,
    y + 15.5,
    { align: 'right' }
  );
  doc.text(
    `Movimientos: ${transactions.length}`,
    pageWidth - margin - 6,
    y + 21.5,
    { align: 'right' }
  );

  y += 28;

  // 3 Summary Cards (Ingresos, Egresos, Saldo Neto)
  const boxWidth = (contentWidth - 6) / 3;

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(margin, y, boxWidth, 17, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL INGRESOS (+)', margin + 4, y + 6);
  doc.setFontSize(12);
  doc.text(`${currency} ${totalIngresos.toFixed(2)}`, margin + 4, y + 13.5);

  const box2X = margin + boxWidth + 3;
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(244, 63, 94);
  doc.roundedRect(box2X, y, boxWidth, 17, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(159, 18, 57);
  doc.text('TOTAL EGRESOS / GASTOS (-)', box2X + 4, y + 6);
  doc.setFontSize(12);
  doc.text(`${currency} ${totalEgresos.toFixed(2)}`, box2X + 4, y + 13.5);

  const box3X = margin + (boxWidth + 3) * 2;
  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(2, 132, 199);
  doc.roundedRect(box3X, y, boxWidth, 17, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(7, 89, 133);
  doc.text('GANANCIA / SALDO NETO', box3X + 4, y + 6);
  doc.setFontSize(12);
  doc.text(
    `${saldoNeto >= 0 ? '' : '-'}${currency} ${Math.abs(saldoNeto).toFixed(2)}`,
    box3X + 4,
    y + 13.5
  );

  y += 21;

  // Per-Technician / Admin Breakdown Box
  const techKeys = Object.keys(byTech);
  if (techKeys.length > 0) {
    const techBoxHeight = techKeys.length * 4.5 + 8;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, techBoxHeight, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('RESUMEN DE CUENTAS POR TECNICO / ADMIN:', margin + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    techKeys.forEach((tName, idx) => {
      const rowY = y + 9 + idx * 4.2;
      const st = byTech[tName];
      const net = st.ingresos - st.egresos;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text(`• ${tName} (${st.count} mov.):`, margin + 4, rowY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(5, 150, 105);
      doc.text(`Ingresos: +${currency} ${st.ingresos.toFixed(2)}`, margin + 55, rowY);
      doc.setTextColor(225, 29, 72);
      doc.text(`Egresos: -${currency} ${st.egresos.toFixed(2)}`, margin + 102, rowY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(2, 132, 199);
      doc.text(`Neto: ${currency} ${net.toFixed(2)}`, margin + 148, rowY);
    });
    y += techBoxHeight + 3;
  }

  // Payment methods summary line
  const methodKeys = Object.keys(byMethod);
  if (methodKeys.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 9, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);

    const methodSummaries = methodKeys.map((m) => {
      const net = byMethod[m].ingresos - byMethod[m].egresos;
      return `${m}: +${currency}${byMethod[m].ingresos.toFixed(2)} / -${currency}${byMethod[m].egresos.toFixed(2)} (Neto: ${currency}${net.toFixed(2)})`;
    });
    const summaryLine = doc.splitTextToSize(
      `Medios de Pago:  ${methodSummaries.join('   |   ')}`,
      contentWidth - 6
    );
    doc.text(summaryLine[0], margin + 3, y + 5.8);
    y += 12;
  }

  // Table Header helper
  const drawTableHeader = (topY: number) => {
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, topY, contentWidth, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);

    doc.text('CODIGO', margin + 2, topY + 5.3);
    doc.text('FECHA / HORA', margin + 20, topY + 5.3);
    doc.text('CONCEPTO / CLIENTE / EQUIPO', margin + 45, topY + 5.3);
    doc.text('METODO', margin + 122, topY + 5.3);
    doc.text('PERSONAL', margin + 144, topY + 5.3);
    doc.text('MONTO', pageWidth - margin - 2, topY + 5.3, { align: 'right' });

    return topY + 8;
  };

  y = drawTableHeader(y);

  // Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  transactions.forEach((tx, index) => {
    const clientExtra = [
      tx.cliente ? `Cliente: ${tx.cliente}` : '',
      tx.clienteTelefono ? `(${tx.clienteTelefono})` : '',
      tx.equipoDetalle ? `[${tx.equipoDetalle}]` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const fullConcept = clientExtra ? `${tx.concepto} — ${clientExtra}` : tx.concepto;
    const conceptLines = doc.splitTextToSize(fullConcept, 74);
    const rowHeight = Math.max(7.5, conceptLines.length * 3.8 + 3);

    if (y + rowHeight > pageHeight - 18) {
      doc.addPage();
      y = 14;
      y = drawTableHeader(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    }

    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.text(tx.code, margin + 2, y + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.text(`${tx.fecha} ${tx.hora}`, margin + 20, y + 4.8);
    doc.text(conceptLines, margin + 45, y + 4.8);
    doc.text(tx.metodoPago, margin + 122, y + 4.8);
    doc.text((tx.tecnicoNombre || '').slice(0, 14), margin + 144, y + 4.8);

    doc.setFont('helvetica', 'bold');
    if (tx.tipo === 'ingreso') {
      doc.setTextColor(5, 150, 105);
      doc.text(`+${currency} ${tx.monto.toFixed(2)}`, pageWidth - margin - 2, y + 4.8, {
        align: 'right',
      });
    } else {
      doc.setTextColor(225, 29, 72);
      doc.text(`-${currency} ${tx.monto.toFixed(2)}`, pageWidth - margin - 2, y + 4.8, {
        align: 'right',
      });
    }

    y += rowHeight;
  });

  if (y + 14 > pageHeight - 15) {
    doc.addPage();
    y = 15;
  }

  y += 3;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `RESUMEN FINAL (${transactions.length} mov.):   INGRESOS: +${currency} ${totalIngresos.toFixed(2)}   |   EGRESOS: -${currency} ${totalEgresos.toFixed(2)}`,
    margin + 4,
    y + 6.3
  );
  doc.setTextColor(56, 189, 248);
  doc.text(`NETO: ${currency} ${saldoNeto.toFixed(2)}`, pageWidth - margin - 4, y + 6.3, {
    align: 'right',
  });

  const cleanTech = (options.techName || 'Todos').replace(/[^a-zA-Z0-9]/g, '_');
  const fileTag =
    options.dateFrom || options.dateTo
      ? `${options.dateFrom || 'inicio'}_a_${options.dateTo || 'hoy'}_${cleanTech}`
      : `${new Date().toISOString().split('T')[0]}_${cleanTech}`;

  const safeFileStore = (options.storeName || 'Negocio').replace(/[^a-zA-Z0-9]/g, '_');
  return {
    doc,
    fileName: `Reporte_Cuentas_${safeFileStore}_${fileTag}.pdf`,
  };
}

export async function downloadTransactionsReportPDF(
  transactions: Transaction[],
  options: AccountingReportOptions = {}
): Promise<'shared' | 'downloaded'> {
  const { doc, fileName } = generateTransactionsReportPDFDoc(transactions, options);
  const summaryText = buildAccountingReportWhatsAppText(transactions, options);
  return saveOrSharePDFDocument(
    doc,
    fileName,
    `Reporte Contable ${options.storeName || 'Negocio'}`,
    summaryText
  );
}
