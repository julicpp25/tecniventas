import { jsPDF } from 'jspdf';
import { ServiceOrder, Transaction } from '../types';

export const MANDATORY_LEGAL_TEXT =
  'IMPORTANTE: Una vez notificado el diagnóstico o la reparación vía teléfono/WhatsApp, el cliente tiene un plazo máximo de 30 días calendario para recoger su equipo. Pasado este tiempo, el taller no se responsabiliza por el equipo dejado, ni por daños, extravíos o almacenaje. No nos responsabilizamos por pérdida de información (realice su backup previamente). Indispensable presentar esta orden para el recojo.';

export function generateServiceOrderPDFDoc(order: ServiceOrder, currency = 'S/'): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5', // Clean receipt / half-page format ideal for mobile & WhatsApp viewing
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  let y = 12;

  // Header Banner
  doc.setFillColor(2, 132, 199); // Sky 600
  doc.roundedRect(margin, y, contentWidth, 20, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('COMPUFAST', margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Servicio Tecnico y Venta de Computo', margin + 5, y + 14);

  // Order Code Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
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

  // SECTION 2: EQUIPMENT DETAILS
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'F');

  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('EQUIPO RECIBIDO EN TALLER', margin + 4, y + 5.5);

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(9.5);
  doc.text(`Tipo de Equipo: ${order.tipoEquipo}`, margin + 4, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const modelLines = doc.splitTextToSize(
    `Marca / Modelo / Serie: ${order.equipoModelo || order.tipoEquipo}`,
    contentWidth - 8
  );
  doc.text(modelLines[0], margin + 4, y + 16.5);

  const accLines = doc.splitTextToSize(
    `Accesorios que deja: ${order.accesorios || 'Sin accesorios'}`,
    contentWidth - 8
  );
  doc.text(accLines[0], margin + 4, y + 21.5);

  y += 29;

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

  // MANDATORY LEGAL TERMS BOX AT THE BOTTOM
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const legalLines = doc.splitTextToSize(MANDATORY_LEGAL_TEXT, contentWidth - 8);
  const legalBoxHeight = legalLines.length * 3.4 + 6;

  doc.setFillColor(254, 242, 242); // Soft warning red/amber tint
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

export function downloadServiceOrderPDF(order: ServiceOrder, currency = 'S/'): void {
  const doc = generateServiceOrderPDFDoc(order, currency);
  doc.save(getOrderPDFFileName(order));
}

export function buildServiceOrderWhatsAppText(
  order: ServiceOrder,
  currency = 'S/'
): string {
  const costo = Number(order.costoEstimado) || 0;
  const adelanto = Number(order.adelanto) || 0;
  const saldo = Math.max(0, costo - adelanto);

  return (
    `📋 *COMPUFAST - ORDEN DE INGRESO ${order.code}*\n` +
    `📅 *Fecha:* ${order.fecha} · ${order.hora}\n` +
    `👤 *Cliente:* ${order.cliente}\n` +
    (order.clienteTelefono ? `📱 *Celular:* ${order.clienteTelefono}\n` : '') +
    `💻 *Equipo Recibido:* ${order.tipoEquipo} - ${order.equipoModelo}\n` +
    `🔌 *Accesorios:* ${order.accesorios || 'Sin accesorios'}\n` +
    `🔍 *Falla / Diagnóstico:* ${order.diagnostico}\n` +
    `💰 *Presupuesto:* ${costo > 0 ? `${currency} ${costo.toFixed(2)}` : 'Por confirmar'}` +
    (adelanto > 0 ? ` (Adelanto: ${currency} ${adelanto.toFixed(2)} | Saldo: ${currency} ${saldo.toFixed(2)})` : '') +
    `\n👷 *Recibido por:* ${order.tecnicoNombre}\n\n` +
    `⚠️ *${MANDATORY_LEGAL_TEXT}*`
  );
}

export function buildServiceOrderWhatsAppUrl(
  order: ServiceOrder,
  currency = 'S/'
): string {
  const cleanPhone = (order.clienteTelefono || '').replace(/\D/g, '');
  const phoneWithCountry = cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;
  const text = buildServiceOrderWhatsAppText(order, currency);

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

export function openServiceOrderWhatsApp(order: ServiceOrder, currency = 'S/'): void {
  const waUrl = buildServiceOrderWhatsAppUrl(order, currency);
  openExternalLinkSafely(waUrl);
}

/**
 * Unblocked Send PDF to Client:
 * 1. Tries native Web Share API with PDF file if available on Android/iOS browser.
 * 2. If blocked by iframe/WebView or on PC, automatically downloads the PDF file AND opens the customer's WhatsApp chat with the order details ready to send.
 */
export async function shareServiceOrderPDF(
  order: ServiceOrder,
  currency = 'S/'
): Promise<'shared' | 'downloaded_and_whatsapp'> {
  const doc = generateServiceOrderPDFDoc(order, currency);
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
        title: `Orden de Ingreso ${order.code} - Compufast`,
        text: buildServiceOrderWhatsAppText(order, currency),
        files: [file],
      });
      return 'shared';
    }
  } catch (err: any) {
    // If user explicitly cancelled the share sheet, don't force redirect
    if (err && err.name === 'AbortError') {
      return 'shared';
    }
  }

  // Fallback for iframe / WebView / Desktop:
  // 1. Save PDF immediately so user has the file downloaded
  doc.save(fileName);
  // 2. Open WhatsApp chat directly with the pre-filled order summary & legal notice
  openServiceOrderWhatsApp(order, currency);
  return 'downloaded_and_whatsapp';
}

// ============================================================================
// ACCOUNTING REPORT PDF GENERATOR (INGRESOS Y EGRESOS ENTRE DOS FECHAS)
// ============================================================================

export interface AccountingReportOptions {
  dateFrom?: string;
  dateTo?: string;
  techName?: string;
  filterType?: 'all' | 'ingreso' | 'egreso';
  currency?: string;
}

export function downloadTransactionsReportPDF(
  transactions: Transaction[],
  options: AccountingReportOptions = {}
): void {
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

  // Calculate Totals
  let totalIngresos = 0;
  let totalEgresos = 0;
  const byMethod: Record<string, { ingresos: number; egresos: number }> = {};

  for (const tx of transactions) {
    const method = tx.metodoPago || 'Efectivo';
    if (!byMethod[method]) {
      byMethod[method] = { ingresos: 0, egresos: 0 };
    }
    if (tx.tipo === 'ingreso') {
      totalIngresos += tx.monto;
      byMethod[method].ingresos += tx.monto;
    } else {
      totalEgresos += tx.monto;
      byMethod[method].egresos += tx.monto;
    }
  }
  const saldoNeto = totalIngresos - totalEgresos;

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'F');

  doc.setTextColor(56, 189, 248); // Sky 400
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('COMPUFAST', margin + 6, y + 9);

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

  y += 29;

  // 3 Summary Cards (Ingresos, Egresos, Saldo Neto)
  const boxWidth = (contentWidth - 6) / 3;

  // Box 1: Ingresos
  doc.setFillColor(236, 253, 245); // Emerald 50
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(margin, y, boxWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL INGRESOS (+)', margin + 4, y + 6);
  doc.setFontSize(12);
  doc.text(`${currency} ${totalIngresos.toFixed(2)}`, margin + 4, y + 14);

  // Box 2: Egresos
  const box2X = margin + boxWidth + 3;
  doc.setFillColor(254, 242, 242); // Rose 50
  doc.setDrawColor(244, 63, 94);
  doc.roundedRect(box2X, y, boxWidth, 18, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(159, 18, 57);
  doc.text('TOTAL EGRESOS / GASTOS (-)', box2X + 4, y + 6);
  doc.setFontSize(12);
  doc.text(`${currency} ${totalEgresos.toFixed(2)}`, box2X + 4, y + 14);

  // Box 3: Saldo Neto
  const box3X = margin + (boxWidth + 3) * 2;
  doc.setFillColor(240, 249, 255); // Sky 50
  doc.setDrawColor(2, 132, 199);
  doc.roundedRect(box3X, y, boxWidth, 18, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(7, 89, 133);
  doc.text('GANANCIA / SALDO NETO', box3X + 4, y + 6);
  doc.setFontSize(12);
  doc.text(
    `${saldoNeto >= 0 ? '' : '-'}${currency} ${Math.abs(saldoNeto).toFixed(2)}`,
    box3X + 4,
    y + 14
  );

  y += 23;

  // Payment methods summary line
  const methodKeys = Object.keys(byMethod);
  if (methodKeys.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);

    const methodSummaries = methodKeys.map((m) => {
      const net = byMethod[m].ingresos - byMethod[m].egresos;
      return `${m}: +${currency}${byMethod[m].ingresos.toFixed(2)} / -${currency}${byMethod[m].egresos.toFixed(2)} (Neto: ${currency}${net.toFixed(2)})`;
    });
    const summaryLine = doc.splitTextToSize(
      `Desglose por Medio de Pago:  ${methodSummaries.join('   |   ')}`,
      contentWidth - 6
    );
    doc.text(summaryLine[0], margin + 3, y + 6.3);
    y += 14;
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

    // Page break check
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

  // Final Totals Footer Row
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
  doc.text(
    `NETO: ${currency} ${saldoNeto.toFixed(2)}`,
    pageWidth - margin - 4,
    y + 6.3,
    { align: 'right' }
  );

  const fileTag =
    options.dateFrom || options.dateTo
      ? `${options.dateFrom || 'inicio'}_a_${options.dateTo || 'hoy'}`
      : new Date().toISOString().split('T')[0];

  doc.save(`Reporte_Cuentas_Compufast_${fileTag}.pdf`);
}
