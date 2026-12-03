import { jsPDF } from 'jspdf';
import { ServiceOrder } from '../types';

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

export function downloadServiceOrderPDF(order: ServiceOrder, currency = 'S/'): void {
  const doc = generateServiceOrderPDFDoc(order, currency);
  const cleanClient = (order.cliente || 'Cliente').replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Orden_${order.code}_${cleanClient}.pdf`);
}

export async function shareServiceOrderPDF(
  order: ServiceOrder,
  currency = 'S/'
): Promise<boolean> {
  const doc = generateServiceOrderPDFDoc(order, currency);
  const cleanClient = (order.cliente || 'Cliente').replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `Orden_${order.code}_${cleanClient}.pdf`;
  const pdfBlob = doc.output('blob');
  const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

  // If running on mobile browser / Android WebView supporting Web Share API with files
  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `Orden de Ingreso ${order.code} - Compufast`,
        text: buildServiceOrderWhatsAppText(order, currency),
        files: [file],
      });
      return true;
    } catch {
      // Fallback to download + WhatsApp link
    }
  }

  // Fallback: Download the PDF automatically so user has it ready, and open WhatsApp chat
  doc.save(fileName);
  return false;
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
    `💻 *Equipo Recibido:* ${order.tipoEquipo} - ${order.equipoModelo}\n` +
    `🔌 *Accesorios:* ${order.accesorios || 'Sin accesorios'}\n` +
    `🔍 *Falla / Diagnóstico:* ${order.diagnostico}\n` +
    `💰 *Presupuesto:* ${costo > 0 ? `${currency} ${costo.toFixed(2)}` : 'Por confirmar'}` +
    (adelanto > 0 ? ` (Adelanto: ${currency} ${adelanto.toFixed(2)} | Saldo: ${currency} ${saldo.toFixed(2)})` : '') +
    `\n👷 *Recibido por:* ${order.tecnicoNombre}\n\n` +
    `⚠️ *${MANDATORY_LEGAL_TEXT}*`
  );
}

export function openServiceOrderWhatsApp(order: ServiceOrder, currency = 'S/'): void {
  const cleanPhone = (order.clienteTelefono || '').replace(/\D/g, '');
  const phoneWithCountry = cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;
  const text = buildServiceOrderWhatsAppText(order, currency);

  const waUrl = phoneWithCountry
    ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  window.open(waUrl, '_blank', 'noopener,noreferrer');
}
