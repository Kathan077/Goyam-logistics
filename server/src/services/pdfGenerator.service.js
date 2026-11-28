import PDFDocument from 'pdfkit';
import { generateLRQRCodeBuffer } from '../utils/qrCodeGenerator.js';
import { formatISTDate, formatISTDateTime } from '../utils/dateHelper.js';

/**
 * PDF Generation Engine for Goyam Logistics
 * Rule (SRS Section 4.7 & 4.8):
 * - Under 3 seconds generation target
 * - Company Copy: Includes all operational and confidential financial figures (freight, expenses, margins)
 * - Driver Copy: Omits confidential financial information, includes instructions & safety declaration
 * - QR Code: Embedded in both copies for rapid scanning & gate verification
 *
 * @param {object} lr Populated LR Mongoose document or plain JS object
 * @param {'COMPANY'|'DRIVER'} [copyType='COMPANY']
 * @returns {Promise<Buffer>} Generated PDF as in-memory Buffer
 */
export const generateLRPdf = async (lr, copyType = 'COMPANY') => {
  return new Promise(async (resolve, reject) => {
    try {
      const isCompanyCopy = copyType.toUpperCase() === 'COMPANY';

      // 1. Generate QR Code Buffer
      const qrData = {
        lr_no: lr.lr_no,
        booking_no: lr.booking_no,
        vehicle_no: lr.vehicle_number,
        truck_size: lr.truck_size,
        driver_name: lr.driver_name,
        from: lr.from_location,
        to: lr.to_location,
        containers: Array.isArray(lr.containers) ? lr.containers.map((c) => c.container_no) : [],
      };
      const qrBuffer = await generateLRQRCodeBuffer(qrData, { width: 100, margin: 1 });

      // Company Details (Dynamic Multi-Entity Branding)
      const company = lr.company || lr.booking?.company || {};
      const companyName = (company.name || lr.company_account || 'Goyam Logistics Private Limited').trim();
      const companyAddress = company.address || 'Regd. Office: Sector 19, Vashi, Navi Mumbai, Maharashtra - 400703';
      const gstinText = company.gstin
        ? ` | GSTIN: ${company.gstin}`
        : company.type === 'NON_GST' || company.isGst === false
        ? ' | (Non-GST Entity)'
        : ' | GSTIN: 27AABCG1234F1Z5';
      const contactText = `Contact: ${company.phone || '+91 22 2789 0000'} | Email: ${company.email || 'dispatch@goyamlogistics.com'}`;

      // 2. Initialize PDFKit document
      const doc = new PDFDocument({
        size: 'A4',
        margin: 36, // 0.5 inch margins
        info: {
          Title: `Lorry Receipt - ${lr.lr_no}`,
          Author: companyName,
          Subject: `${isCompanyCopy ? 'Company Copy' : 'Driver Copy'} - ${lr.lr_no}`,
          Keywords: 'Logistics, LR, Lorry Receipt, Goyam, Container',
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const pageWidth = doc.page.width - 72; // 595 - 72 = 523
      const startX = 36;
      let y = 36;

      // Primary Brand Colors
      const primaryColor = '#0f172a'; // Deep slate
      const accentColor = '#2563eb'; // Royal blue
      const secondaryColor = '#475569'; // Muted slate
      const tableHeaderBg = '#f1f5f9'; // Soft grey
      const borderColor = '#cbd5e1';

      // ==========================================
      // HEADER SECTION: Brand & Badge
      // ==========================================
      doc.rect(startX, y, pageWidth, 58).fill('#f8fafc');
      doc.rect(startX, y, pageWidth, 58).stroke(borderColor);

      // Left: Company Branding
      doc.fontSize(15).font('Helvetica-Bold').fillColor(primaryColor);
      doc.text(companyName.toUpperCase(), startX + 12, y + 10, { width: pageWidth - 165 });

      doc.fontSize(8).font('Helvetica').fillColor(secondaryColor);
      doc.text(
        `${companyAddress}${gstinText}`,
        startX + 12,
        y + 28,
        { width: pageWidth - 165 }
      );
      doc.text(contactText, startX + 12, y + 42, { width: pageWidth - 165 });

      // Right: Copy Type Badge
      const badgeText = isCompanyCopy ? 'COMPANY COPY' : 'DRIVER / CARRIER COPY';
      const badgeColor = isCompanyCopy ? '#1e3a8a' : '#065f46';
      const badgeBg = isCompanyCopy ? '#dbeafe' : '#d1fae5';

      doc.roundedRect(startX + pageWidth - 145, y + 12, 135, 24, 4).fill(badgeBg);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(badgeColor);
      doc.text(badgeText, startX + pageWidth - 145, y + 19, { width: 135, align: 'center' });

      y += 66;

      // ==========================================
      // DOCUMENT META & QR CODE ROW
      // ==========================================
      const metaBoxWidth = pageWidth - 90;
      doc.rect(startX, y, metaBoxWidth, 80).fill('#ffffff').stroke(borderColor);

      // Meta details in 3 columns
      const colW = (metaBoxWidth - 24) / 3;
      let metaX = startX + 12;

      // Col 1
      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('LR NUMBER', metaX, y + 10);
      doc.fontSize(12).font('Helvetica-Bold').fillColor(accentColor).text(lr.lr_no, metaX, y + 22);

      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('LR DATE', metaX, y + 44);
      doc.fontSize(9).font('Helvetica').fillColor(primaryColor).text(formatISTDate(lr.lr_date || lr.createdAt), metaX, y + 56);

      // Col 2
      metaX += colW;
      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('BOOKING / LR CATEGORY', metaX, y + 10);
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.booking_no} (${(lr.lr_category || 'Standard').toUpperCase()})`,
        metaX,
        y + 22
      );

      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('LIFECYCLE STATUS', metaX, y + 44);
      doc.fontSize(9).font('Helvetica-Bold').fillColor(accentColor).text((lr.status || 'CREATED').toUpperCase(), metaX, y + 56);

      // Col 3
      metaX += colW;
      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('SHIPPING LINE', metaX, y + 10);
      doc.fontSize(9).font('Helvetica').fillColor(primaryColor).text(lr.shipping_line_name || 'N/A', metaX, y + 22);

      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('LOADING DATE', metaX, y + 44);
      doc.fontSize(9).font('Helvetica').fillColor(primaryColor).text(
        formatISTDate(lr.loading_date || lr.planned_date),
        metaX,
        y + 56
      );

      // Embedded QR Code on top right
      doc.rect(startX + pageWidth - 80, y, 80, 80).fill('#ffffff').stroke(borderColor);
      doc.image(qrBuffer, startX + pageWidth - 75, y + 5, { width: 70, height: 70 });

      y += 88;

      // ==========================================
      // SECTION: CONSIGNOR & CONSIGNEE DETAILS
      // ==========================================
      const halfW = (pageWidth - 8) / 2;

      // Consignor Box
      doc.rect(startX, y, halfW, 64).stroke(borderColor);
      doc.rect(startX, y, halfW, 18).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('CONSIGNOR (DISPATCH FROM)', startX + 8, y + 5);

      doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text(lr.consignor || 'N/A', startX + 8, y + 24, { width: halfW - 16 });
      doc.fontSize(8).font('Helvetica').fillColor(secondaryColor).text(`Customer: ${lr.customer_name || 'N/A'}`, startX + 8, y + 42);

      // Consignee Box
      const consX = startX + halfW + 8;
      doc.rect(consX, y, halfW, 64).stroke(borderColor);
      doc.rect(consX, y, halfW, 18).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('CONSIGNEE (DELIVER TO)', consX + 8, y + 5);

      doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text(lr.consignee || 'N/A', consX + 8, y + 24, { width: halfW - 16 });
      doc.fontSize(8).font('Helvetica').fillColor(secondaryColor).text(`Destination: ${lr.to_location}`, consX + 8, y + 42);

      y += 72;

      // ==========================================
      // SECTION: VEHICLE & DRIVER DETAILS
      // ==========================================
      doc.rect(startX, y, pageWidth, 52).stroke(borderColor);
      doc.rect(startX, y, pageWidth, 16).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('VEHICLE, CARRIER & DRIVER DETAILS', startX + 8, y + 4);

      const vCol = pageWidth / 4;
      // Col 1
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('VEHICLE NUMBER / TYPE', startX + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(`${lr.vehicle_number} (${lr.vehicle_type})`, startX + 8, y + 32);

      // Col 2
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('TRUCK SIZE / TRANSPORTER', startX + vCol + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.truck_size} ${lr.transporter_name ? `| ${lr.transporter_name}` : ''}`,
        startX + vCol + 8,
        y + 32
      );

      // Col 3
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('DRIVER NAME & MOBILE', startX + vCol * 2 + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.driver_name} (${lr.driver_mobile})`,
        startX + vCol * 2 + 8,
        y + 32
      );

      // Col 4
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('LICENCE NO & EXPIRY', startX + vCol * 3 + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.driver_licence_number} | ${formatISTDate(lr.driver_licence_expiry)}`,
        startX + vCol * 3 + 8,
        y + 32
      );

      y += 60;

      // ==========================================
      // SECTION: CONTAINER PARTICULARS (TABLE)
      // ==========================================
      doc.rect(startX, y, pageWidth, 20).fill(primaryColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#ffffff');

      const colPos = [startX + 8, startX + 110, startX + 175, startX + 245, startX + 340, startX + 430];
      doc.text('CONTAINER NUMBER', colPos[0], y + 6);
      doc.text('SIZE', colPos[1], y + 6);
      doc.text('TYPE', colPos[2], y + 6);
      doc.text('SEAL NUMBER', colPos[3], y + 6);
      doc.text('WEIGHT (MT)', colPos[4], y + 6);
      doc.text('PACKAGES', colPos[5], y + 6);

      y += 20;

      const containers = Array.isArray(lr.containers) ? lr.containers : [];
      for (const [idx, item] of containers.entries()) {
        const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        doc.rect(startX, y, pageWidth, 22).fill(rowBg).stroke(borderColor);

        const contLabel = item.container_no ? item.container_no : 'PENDING ALLOC.';
        const catTag = item.container_category || lr.container_category || 'IMP';
        const weightSummary = [
          item.cargo_weight ? `${item.cargo_weight}T Cargo` : '',
          item.payload_capacity ? `Cap:${item.payload_capacity}T` : '',
          item.tare_weight ? `Tare:${item.tare_weight}T` : '',
        ].filter(Boolean).join(' ') || 'Not Stated';

        const sealLabel = [
          (item.seal_no || lr.shipping_line_seal_no) ? `SL:${item.seal_no || lr.shipping_line_seal_no}` : '',
          (item.e_seal_no || lr.e_seal_no) ? `E:${item.e_seal_no || lr.e_seal_no}` : '',
        ].filter(Boolean).join(' ') || 'None';

        doc.fontSize(9).font('Helvetica-Bold').fillColor(item.container_no ? accentColor : '#D97706').text(contLabel, colPos[0], y + 6);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(`${item.container_size || 'N/A'} (${catTag})`, colPos[1], y + 6);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(item.container_type || 'Dry', colPos[2], y + 6);
        doc.fontSize(7.5).font('Helvetica-Bold').fillColor(primaryColor).text(sealLabel, colPos[3], y + 6);
        doc.fontSize(7.5).font('Helvetica').fillColor(primaryColor).text(
          weightSummary,
          colPos[4],
          y + 6
        );
        doc.fontSize(8).font('Helvetica').fillColor(secondaryColor).text(item.packages_description || 'General Cargo', colPos[5], y + 6);

        y += 22;
      }

      y += 8;

      // ==========================================
      // SECTION: ROUTE & TRANSIT SCHEDULE
      // ==========================================
      doc.rect(startX, y, pageWidth, 48).stroke(borderColor);
      doc.rect(startX, y, pageWidth, 16).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('ROUTE & TRANSIT TIMELINE', startX + 8, y + 4);

      const rCol = pageWidth / 4;
      const pickupsStr = Array.isArray(lr.pickup_locations) && lr.pickup_locations.length > 0
        ? lr.pickup_locations.map((p) => p.location).join(' + ')
        : lr.from_location;
      const dropsStr = Array.isArray(lr.drop_locations) && lr.drop_locations.length > 0
        ? lr.drop_locations.map((d) => d.location).join(' + ')
        : lr.to_location;

      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('PICKUP LOCATION(S)', startX + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(pickupsStr, startX + 8, y + 32, { width: rCol - 12 });

      const stopsStr = Array.isArray(lr.via_stops) && lr.via_stops.length > 0
        ? lr.via_stops.map((s) => s.location).join(' ➔ ')
        : 'Direct (No intermediate stops)';
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('INTERMEDIATE STOPS', startX + rCol + 8, y + 20);
      doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(stopsStr, startX + rCol + 8, y + 32, { width: rCol * 2 - 16 });

      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('DROP LOCATION(S) & DIST', startX + rCol * 3 + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(accentColor).text(
        `${dropsStr} (${lr.total_distance_km || 0} KM)`,
        startX + rCol * 3 + 8,
        y + 32,
        { width: rCol - 12 }
      );

      y += 56;

      // ==========================================
      // SECTION: FINANCIALS (COMPANY) OR INSTRUCTIONS (DRIVER)
      // ==========================================
      if (isCompanyCopy) {
        // Financials Box
        doc.rect(startX, y, pageWidth, 84).stroke(borderColor);
        doc.rect(startX, y, pageWidth, 18).fill('#eff6ff').stroke(borderColor);
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e40af').text('FINANCIAL STATEMENT & PROFIT / LOSS SUMMARY (CONFIDENTIAL)', startX + 8, y + 5);

        const finW = pageWidth / 5;
        // Row 1
        doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('FREIGHT AMOUNT', startX + 8, y + 24);
        doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text(`INR ${Number(lr.freight_amount || 0).toLocaleString('en-IN')}`, startX + 8, y + 36);

        doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('FUEL EXPENSE', startX + finW + 8, y + 24);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(`INR ${Number(lr.fuel_expense || 0).toLocaleString('en-IN')}`, startX + finW + 8, y + 36);

        doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('TOLL CHARGES', startX + finW * 2 + 8, y + 24);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(`INR ${Number(lr.toll_expense || 0).toLocaleString('en-IN')}`, startX + finW * 2 + 8, y + 36);

        doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('DRIVER ADVANCE / KICK-OFF', startX + finW * 3 + 8, y + 24);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(`INR ${Number(lr.kick_off_money || 0).toLocaleString('en-IN')}`, startX + finW * 3 + 8, y + 36);

        doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('LOADING / UNLOADING', startX + finW * 4 + 8, y + 24);
        doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(`INR ${Number(lr.loading_unloading_expense || 0).toLocaleString('en-IN')}`, startX + finW * 4 + 8, y + 36);

        // Row 2: Totals & Profit
        doc.rect(startX, y + 52, pageWidth, 32).fill('#f8fafc').stroke(borderColor);

        doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('TOTAL EXPENSES:', startX + 12, y + 62);
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#dc2626').text(`INR ${Number(lr.total_expense || 0).toLocaleString('en-IN')}`, startX + 115, y + 62);

        const profitColor = (lr.profit || 0) >= 0 ? '#16a34a' : '#dc2626';
        doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('NET PROFIT / LOSS:', startX + 260, y + 62);
        doc.fontSize(10).font('Helvetica-Bold').fillColor(profitColor).text(`INR ${Number(lr.profit || 0).toLocaleString('en-IN')}`, startX + 375, y + 61);

        y += 92;
      } else {
        // Driver Copy Instructions Box
        doc.rect(startX, y, pageWidth, 84).stroke(borderColor);
        doc.rect(startX, y, pageWidth, 18).fill('#f0fdf4').stroke(borderColor);
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#166534').text('DRIVER & TRANSPORTER INSTRUCTIONS / DECLARATION OF CARRIAGE', startX + 8, y + 5);

        doc.fontSize(7.5).font('Helvetica').fillColor(primaryColor);
        const terms = [
          '1. The driver must ensure container seals are completely intact prior to gate exit and arrival at destination.',
          '2. In case of any en-route breakdown or delay, driver must immediately inform dispatch hotline: +91 98200 12345.',
          '3. Proof of Delivery (POD) must be stamped, signed with receiver date/time, and physically uploaded within 24 hours of delivery.',
          '4. No unauthorized stopovers or container tampering is permitted under Indian Carriage by Road Act, 2007.',
        ];
        let termY = y + 24;
        for (const t of terms) {
          doc.text(t, startX + 8, termY, { width: pageWidth - 16 });
          termY += 13;
        }

        y += 92;
      }

      // ==========================================
      // SECTION: SIGNATURES & STAMPS
      // ==========================================
      const sigColW = pageWidth / 3;
      const sigBoxH = 50;

      // Consignor Signature
      doc.rect(startX, y, sigColW, sigBoxH).stroke(borderColor);
      doc.fontSize(7).font('Helvetica-Bold').fillColor(secondaryColor).text('CONSIGNOR SIGNATURE & STAMP', startX + 8, y + 36, { width: sigColW - 16, align: 'center' });

      // Driver Signature
      doc.rect(startX + sigColW, y, sigColW, sigBoxH).stroke(borderColor);
      doc.fontSize(7).font('Helvetica-Bold').fillColor(secondaryColor).text('DRIVER SIGNATURE / THUMB IMPRESSION', startX + sigColW + 8, y + 36, { width: sigColW - 16, align: 'center' });

      // Authorized Signatory
      doc.rect(startX + sigColW * 2, y, sigColW, sigBoxH).stroke(borderColor);
      doc.fontSize(7).font('Helvetica-Bold').fillColor(secondaryColor).text(`FOR ${companyName.toUpperCase()}`, startX + sigColW * 2 + 8, y + 36, { width: sigColW - 16, align: 'center' });

      y += sigBoxH + 10;

      // ==========================================
      // FOOTER NOTE
      // ==========================================
      doc.fontSize(7).font('Helvetica').fillColor('#94a3b8');
      doc.text(
        `Generated on: ${formatISTDateTime(new Date())} | Verified via ${companyName} Central Platform | Page 1 of 1`,
        startX,
        y,
        { width: pageWidth, align: 'center' }
      );

      // Finalize the PDF stream
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

export default {
  generateLRPdf,
};
