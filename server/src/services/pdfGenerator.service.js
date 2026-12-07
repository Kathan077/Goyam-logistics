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
      const revSuffix = lr.is_revised || (Number(lr.revision_count) || 0) > 0 ? ` RE-${lr.revision_count || 1}` : '';
      doc.fontSize(11).font('Helvetica-Bold').fillColor(accentColor).text(`${lr.lr_no}${revSuffix}`, metaX, y + 21);
      if (lr.lr_entry_no) {
        doc.fontSize(7).font('Helvetica-Bold').fillColor('#065F46').text(`Entry: ${lr.lr_entry_no}`, metaX, y + 34);
      }

      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('LR DATE', metaX, y + 46);
      doc.fontSize(9).font('Helvetica').fillColor(primaryColor).text(formatISTDate(lr.lr_date || lr.createdAt), metaX, y + 58);

      // Col 2
      metaX += colW;
      doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor).text('BOOKING / LR CATEGORY', metaX, y + 10);
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.booking_no}${lr.job_no ? ` [Job: ${lr.job_no}]` : ''} (${(lr.lr_category || 'Standard').toUpperCase()}${lr.lr_stage && lr.lr_stage !== 'Full Round Trip' ? ` | ${lr.lr_stage.toUpperCase()}` : ''})`,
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
      doc.rect(startX, y, halfW, 72).stroke(borderColor);
      doc.rect(startX, y, halfW, 18).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('CONSIGNOR (DISPATCH FROM)', startX + 8, y + 5);

      doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text(lr.consignor || 'N/A', startX + 8, y + 23, { width: halfW - 16, ellipsis: true });
      const consignorMeta = lr.consignor_address
        ? `${lr.consignor_address}${lr.consignor_gstin ? ` | GST: ${lr.consignor_gstin}` : ''}`
        : `Customer: ${lr.customer_name || 'N/A'}${lr.factory_unit_number ? ` | ${lr.factory_unit_number}${lr.factory_area_code ? ` (${lr.factory_area_code})` : ''}` : ''}`;
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text(consignorMeta, startX + 8, y + 36, { width: halfW - 16, height: 18, ellipsis: true });
      if (lr.billing_party_name) {
        doc.fontSize(6.9).font('Helvetica-Bold').fillColor('#1e40af').text(
          `Bill To: ${lr.billing_party_name}${lr.billing_party_gstin ? ` (GST: ${lr.billing_party_gstin})` : ''}`,
          startX + 8,
          y + 57,
          { width: halfW - 16, ellipsis: true }
        );
      }

      // Consignee Box
      const consX = startX + halfW + 8;
      doc.rect(consX, y, halfW, 72).stroke(borderColor);
      doc.rect(consX, y, halfW, 18).fill(tableHeaderBg).stroke(borderColor);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text('CONSIGNEE (DELIVER TO)', consX + 8, y + 5);

      doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text(lr.consignee || 'N/A', consX + 8, y + 23, { width: halfW - 16, ellipsis: true });
      const consigneeAddrLine = lr.consignee_address
        ? `${lr.consignee_address}${lr.consignee_gstin ? ` | GST: ${lr.consignee_gstin}` : ''}`
        : `Destination: ${lr.to_location || '—'}`;
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text(consigneeAddrLine, consX + 8, y + 36, { width: halfW - 16, height: 18, ellipsis: true });
      if (lr.factory_unit_address || lr.to_location) {
        doc.fontSize(6.8).font('Helvetica').fillColor(secondaryColor).text(
          lr.factory_unit_address ? `Plant: ${lr.factory_unit_address}` : `Drop: ${lr.to_location}`,
          consX + 8,
          y + 57,
          { width: halfW - 16, ellipsis: true }
        );
      }

      y += 80;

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
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('DRIVER & PILOT DETAILS', startX + vCol * 2 + 8, y + 20);
      doc.fontSize(7.5).font('Helvetica-Bold').fillColor(primaryColor).text(
        `${lr.driver_name || 'N/A'} (${lr.driver_mobile || '—'})${lr.driver_pilot_name ? ` | Pilot: ${lr.driver_pilot_name}` : ''}`,
        startX + vCol * 2 + 8,
        y + 32,
        { width: vCol - 12, ellipsis: true }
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

        const contLabel = item.container_size === 'Loose'
          ? 'LOOSE / LCL'
          : (item.container_no ? item.container_no : 'PENDING ALLOC.');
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
      const emptyChain = [
        lr.empty_start_location,
        lr.empty_container_pickup_location && lr.empty_container_pickup_location !== lr.empty_start_location
          ? lr.empty_container_pickup_location
          : null,
        ...(Array.isArray(lr.pickup_locations) ? lr.pickup_locations.slice(2).map((p) => p.location) : []),
      ].filter(Boolean);
      const loadedChain = [
        lr.loaded_pickup_location,
        lr.loaded_container_drop_location && lr.loaded_container_drop_location !== lr.loaded_pickup_location
          ? lr.loaded_container_drop_location
          : null,
        ...(Array.isArray(lr.drop_locations) ? lr.drop_locations.slice(2).map((d) => d.location) : []),
      ].filter(Boolean);

      const pickupsStr = emptyChain.length > 0
        ? emptyChain.join(' -> ')
        : (Array.isArray(lr.pickup_locations) && lr.pickup_locations.length > 0
            ? lr.pickup_locations.map((p) => p.location).join(' -> ')
            : lr.from_location);
      const dropsStr = loadedChain.length > 0
        ? loadedChain.join(' -> ')
        : (Array.isArray(lr.drop_locations) && lr.drop_locations.length > 0
            ? lr.drop_locations.map((d) => d.location).join(' -> ')
            : lr.to_location);

      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('EMPTY LOCATION (START -> BOX PICKUP)', startX + 8, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(primaryColor).text(pickupsStr, startX + 8, y + 32, { width: rCol * 1.4 - 12 });

      const stopsStr = Array.isArray(lr.via_stops) && lr.via_stops.length > 0
        ? lr.via_stops.map((s) => s.location).join(' -> ')
        : 'Direct Transit';
      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('VIA / INTERMEDIATE STOPS', startX + rCol * 1.4 + 6, y + 20);
      doc.fontSize(8).font('Helvetica').fillColor(primaryColor).text(stopsStr, startX + rCol * 1.4 + 6, y + 32, { width: rCol * 1.2 - 12 });

      doc.fontSize(7).font('Helvetica').fillColor(secondaryColor).text('LOADED DROP (LOAD -> FINAL DROP)', startX + rCol * 2.6 + 6, y + 20);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(accentColor).text(
        `${dropsStr} (${lr.total_distance_km || 0} KM)`,
        startX + rCol * 2.6 + 6,
        y + 32,
        { width: rCol * 1.4 - 12 }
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

/**
 * Generate a standardized, pre-filled A4 Customer KYC & Account Onboarding Form PDF
 * Includes Company Profile, Referral Info, Statutory Tax IDs, Person 1-4 Contacts,
 * Bank RTGS placeholder table, GST/PAN/TDS/KYC document checklist with Issue & Expiry dates,
 * and Authorized Signatory + Stamp section.
 *
 * @param {object} customer Customer data (DB record or draft preview object)
 * @param {object|null} [companyDoc] Active Operating Carrier Company
 * @returns {Promise<Buffer>} Generated PDF Buffer
 */
export const generateCustomerKycPdf = async (customer = {}, companyDoc = null) => {
  return new Promise((resolve, reject) => {
    try {
      const company = companyDoc || customer.company || {};
      const companyName = (company.name || 'Goyam Logistics Private Limited').trim();
      const companyAddress =
        company.address || 'Regd. Office: Sector 19, Vashi, Navi Mumbai, Maharashtra - 400703';
      const gstinText =
        company.type === 'NON_GST' || company.isGst === false
          ? 'Non-GST Entity (GTA Exempt)'
          : `GSTIN: ${company.gstin || '24AAACW1234F1Z5'}`;
      const contactText = `Phone: ${company.phone || '+91 98250 12345'} | Email: ${
        company.email || 'dispatch@goyamlogistics.com'
      }`;

      const doc = new PDFDocument({
        size: 'A4',
        margin: 34,
        info: {
          Title: `Customer KYC Form - ${customer.name || 'Client'}`,
          Author: companyName,
          Subject: 'Customer KYC & Onboarding Compliance Form',
          Keywords: 'KYC, Customer Onboarding, GST, PAN, TDS, Goyam Logistics',
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const startX = 34;
      const pageWidth = doc.page.width - 68; // ~527pt
      let y = 34;

      const navy = '#0f172a';
      const accent = '#ea580c'; // Goyam executive orange
      const slate = '#475569';
      const muted = '#64748b';
      const border = '#cbd5e1';
      const headerBg = '#f8fafc';
      const barBg = '#f1f5f9';

      const drawSectionBar = (title) => {
        doc.rect(startX, y, pageWidth, 18).fill(barBg);
        doc.rect(startX, y, pageWidth, 18).stroke(border);
        doc.fontSize(8).font('Helvetica-Bold').fillColor(navy);
        doc.text(title, startX + 8, y + 5, { width: pageWidth - 16 });
        y += 18;
      };

      const drawCell = (x, cy, w, h, label, val, opts = {}) => {
        doc.rect(x, cy, w, h).stroke(border);
        doc.fontSize(6.5).font('Helvetica-Bold').fillColor(muted);
        doc.text(label.toUpperCase(), x + 6, cy + 4, { width: w - 12, lineBreak: false });
        doc.fontSize(opts.fontSize || 8.5)
          .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor(opts.color || navy);
        doc.text(val || '________________________________', x + 6, cy + 13, {
          width: w - 12,
          height: h - 15,
          ellipsis: true,
        });
      };

      // ==========================================
      // HEADER: COMPANY LETTERHEAD + KYC BADGE
      // ==========================================
      doc.rect(startX, y, pageWidth, 56).fill(headerBg);
      doc.rect(startX, y, pageWidth, 56).stroke(border);

      doc.fontSize(13.5).font('Helvetica-Bold').fillColor(navy);
      doc.text(companyName.toUpperCase(), startX + 10, y + 8, { width: pageWidth - 190 });
      doc.fontSize(7.5).font('Helvetica').fillColor(slate);
      doc.text(`${companyAddress} | ${gstinText}`, startX + 10, y + 25, { width: pageWidth - 190 });
      doc.text(contactText, startX + 10, y + 40, { width: pageWidth - 190 });

      const badgeW = 175;
      doc.rect(startX + pageWidth - badgeW + 6, y + 6, badgeW - 12, 44).fill(accent);
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#ffffff');
      doc.text('CUSTOMER KYC FORM', startX + pageWidth - badgeW + 10, y + 12, {
        width: badgeW - 20,
        align: 'center',
      });
      doc.fontSize(7.2).font('Helvetica').fillColor('#fff7ed');
      doc.text(
        `Code: ${customer.code || 'NEW'} | Date: ${formatISTDate(new Date())}`,
        startX + pageWidth - badgeW + 10,
        y + 30,
        { width: badgeW - 20, align: 'center' }
      );
      y += 64;

      // ==========================================
      // 1. CLIENT PROFILE & REFERRAL DETAILS
      // ==========================================
      drawSectionBar('1. CLIENT / COMPANY PROFILE & REFERENCE DETAILS');
      const colW70 = Math.round(pageWidth * 0.7);
      const colW30 = pageWidth - colW70;
      const legalNameStr = `${customer.name || ''}${customer.common_name && customer.common_name !== customer.name ? ` (Common: ${customer.common_name})` : ''}${customer.customer_category ? ` [${customer.customer_category}]` : ''}`;
      drawCell(startX, y, colW70, 26, 'Legal Company Name, Common Name & Exim Category', legalNameStr, { bold: true });
      drawCell(startX + colW70, y, colW30, 26, 'Code / Area Code', `${customer.code || 'AUTO'}${customer.area_code ? ` | Area: ${customer.area_code}` : ''}`, { bold: true });
      y += 26;

      drawCell(startX, y, colW70, 26, 'GST / Registered Billing Address', customer.address || '');
      const locSummary = [customer.area_name, customer.city, customer.state, customer.state_code ? `(${customer.state_code})` : '', customer.ledger_group ? `[${customer.ledger_group}]` : '']
        .filter(Boolean)
        .join(', ');
      drawCell(startX + colW70, y, colW30, 26, 'Area / City / State / Ledger', locSummary || '');
      y += 26;

      if (customer.courier_address || customer.courier_same_as_gst) {
        const courierLine = customer.courier_same_as_gst
          ? `Same as GST: ${[customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(', ')}`
          : [customer.courier_address, customer.courier_city, customer.courier_state, customer.courier_pincode].filter(Boolean).join(', ');
        drawCell(startX, y, pageWidth, 24, 'Courier / Postal Dispatch Address (POD & Docs)', courierLine || '');
        y += 24;
      }

      if (Array.isArray(customer.factory_addresses) && customer.factory_addresses.length > 0) {
        const faSummary = customer.factory_addresses
          .map((fa, idx) => {
            const label = `${fa.unit_number || `Unit ${idx + 1}`}${fa.unit_name ? ` (${fa.unit_name})` : ''}${fa.area_code ? ` [${fa.area_code}]` : ''}`;
            const loc = [fa.address, fa.area_name, fa.city, fa.state, fa.pincode].filter(Boolean).join(', ');
            return `${label}: ${loc}`;
          })
          .join('  |  ');
        drawCell(startX, y, pageWidth, 26, `Factory / Plant Units (${customer.factory_addresses.length})`, faSummary);
        y += 26;
      }

      if (customer.billing_party_name) {
        const bpStr = `[${customer.billing_mode || 'DIRECT'}] ${customer.billing_party_name}${customer.billing_party_gstin ? ` | GSTIN: ${customer.billing_party_gstin}` : ''}${customer.billing_party_pan ? ` | PAN: ${customer.billing_party_pan}` : ''}${customer.billing_party_address ? ` | Addr: ${customer.billing_party_address}` : ''}`;
        drawCell(startX, y, pageWidth, 24, 'Billing Party Configuration (Invoice To)', bpStr);
        y += 24;
      }

      const refParts = [];
      if (customer.ref_company_name || customer.referred_by?.name || customer.referred_by_name) {
        refParts.push(`Company: ${customer.ref_company_name || customer.referred_by?.name || customer.referred_by_name}`);
      }
      if (customer.ref_type) refParts.push(`Type: ${customer.ref_type}`);
      if (customer.ref_person_name) refParts.push(`Person: ${customer.ref_person_name}`);
      if (customer.ref_person_designation) refParts.push(`Designation: ${customer.ref_person_designation}`);
      drawCell(
        startX,
        y,
        pageWidth,
        24,
        'Referred By (Company -> CHA / Forwarder -> Person -> Designation)',
        refParts.length > 0 ? refParts.join('  |  ') : 'Direct Account / Self Reference'
      );
      y += 30;

      // ==========================================
      // 2. STATUTORY TAX, TDS & BILLING
      // ==========================================
      drawSectionBar('2. STATUTORY TAX, TDS & BILLING CREDENTIALS');
      const taxW1 = 145;
      const taxW2 = 115;
      const taxW3 = 90;
      const taxW4 = pageWidth - taxW1 - taxW2 - taxW3;
      drawCell(startX, y, taxW1, 28, 'GSTIN Number (15 Digits)', customer.gstin || 'Unregistered / Applied', { bold: true });
      drawCell(startX + taxW1, y, taxW2, 28, 'Company PAN Number', customer.pan_no || '', { bold: true });
      drawCell(startX + taxW1 + taxW2, y, taxW3, 28, 'TDS Rate / Section', customer.tds || 'Standard');
      drawCell(startX + taxW1 + taxW2 + taxW3, y, taxW4, 28, 'Accounts / Billing Email', customer.email || '');
      y += 34;

      // ==========================================
      // 3. KEY COMPANY CONTACTS DIRECTORY
      // ==========================================
      drawSectionBar('3. AUTHORIZED PERSONNEL & KEY COMPANY CONTACTS (DIRECTOR / SALES / ACCOUNTANT)');
      const cCols = [56, 108, 128, 105, pageWidth - 56 - 108 - 128 - 105];
      const cHeaders = ['Slot', 'Designation', 'Contact Person Name', 'Mobile / Direct No.', 'Official Email'];
      doc.rect(startX, y, pageWidth, 16).fill('#f8fafc').stroke(border);
      let cx = startX;
      cHeaders.forEach((hText, idx) => {
        doc.fontSize(7).font('Helvetica-Bold').fillColor(slate);
        doc.text(hText, cx + 5, y + 4, { width: cCols[idx] - 10 });
        cx += cCols[idx];
      });
      y += 16;

      const defaultSlots = ['Director', 'Sales Person', 'Accountant', 'Operations / Dispatch'];
      const rawContacts = Array.isArray(customer.contact_persons) ? customer.contact_persons : [];
      const contactRows = Array.from({ length: Math.max(4, rawContacts.length) }, (_, idx) => {
        const c = rawContacts[idx] || {};
        return {
          slot: c.slot_label || `Person ${idx + 1}`,
          designation: c.designation || defaultSlots[idx] || 'Contact',
          name: c.name || (idx === 0 ? customer.contact_person || '' : ''),
          mobile: c.mobile || (idx === 0 ? customer.contact_no || customer.phone || '' : ''),
          email: c.email || '',
        };
      }).slice(0, 5);

      contactRows.forEach((row) => {
        doc.rect(startX, y, pageWidth, 18).stroke(border);
        let rx = startX;
        const vals = [row.slot, row.designation, row.name || '________________', row.mobile || '______________', row.email || ''];
        vals.forEach((val, idx) => {
          doc.fontSize(7.6).font(idx <= 1 ? 'Helvetica-Bold' : 'Helvetica').fillColor(navy);
          doc.text(val, rx + 5, y + 5, { width: cCols[idx] - 8, ellipsis: true, lineBreak: false });
          rx += cCols[idx];
        });
        y += 18;
      });
      y += 8;

      // ==========================================
      // 4. BANK & RTGS / NEFT PARTICULARS
      // ==========================================
      drawSectionBar('4. CLIENT BANK & RTGS / NEFT DETAILS (TO BE FILLED / VERIFIED FOR REMITTANCES)');
      const bankW1 = Math.round(pageWidth * 0.5);
      const bankW2 = pageWidth - bankW1;
      drawCell(startX, y, bankW1, 24, 'Bank Name & Branch Address', '');
      drawCell(startX + bankW1, y, bankW2, 24, 'Account Holder / Beneficiary Name', customer.name || '');
      y += 24;
      const bw3 = Math.round(pageWidth * 0.36);
      const bw4 = Math.round(pageWidth * 0.28);
      const bw5 = pageWidth - bw3 - bw4;
      drawCell(startX, y, bw3, 24, 'Current / CC Bank Account Number', '');
      drawCell(startX + bw3, y, bw4, 24, 'IFSC / RTGS Code', '');
      drawCell(startX + bw3 + bw4, y, bw5, 24, 'Account Type / Cancelled Cheque', 'Current / Enclosed [  ]');
      y += 30;

      // ==========================================
      // 5. STATUTORY DOCUMENT ENCLOSURES & DATES
      // ==========================================
      drawSectionBar('5. MANDATORY KYC DOCUMENT CHECKLIST & VALIDITY DATES');
      const dCols = [168, 72, 90, 90, pageWidth - 168 - 72 - 90 - 90];
      const dHeaders = ['Document Name', 'Status', 'Issue / Doc Date', 'Expiry / Valid Till', 'Filename / Remarks'];
      doc.rect(startX, y, pageWidth, 16).fill('#f8fafc').stroke(border);
      let dx = startX;
      dHeaders.forEach((hText, idx) => {
        doc.fontSize(7).font('Helvetica-Bold').fillColor(slate);
        doc.text(hText, dx + 5, y + 4, { width: dCols[idx] - 10 });
        dx += dCols[idx];
      });
      y += 16;

      const docCatalog = [
        { type: 'GST', label: '1. GST Registration Certificate' },
        { type: 'PAN', label: '2. Company PAN Card Copy' },
        { type: 'TDS', label: '3. TDS Certificate / Declaration' },
        { type: 'KYC', label: '4. Signed KYC Form & Cheque' },
      ];
      const existingDocs = Array.isArray(customer.documents) ? customer.documents : [];

      docCatalog.forEach((item) => {
        const found = existingDocs.find((d) => String(d.doc_type || '').toUpperCase() === item.type);
        const statusText = found?.file_url ? 'Attached' : '[  ] Enclosed';
        const issueText = found?.issue_date ? formatISTDate(found.issue_date) : '____/____/20__';
        const expiryText = found?.expiry_date ? formatISTDate(found.expiry_date) : '____/____/20__';
        const fileText = found?.file_name || found?.remarks || 'Copy required';

        doc.rect(startX, y, pageWidth, 17).stroke(border);
        let rdx = startX;
        [item.label, statusText, issueText, expiryText, fileText].forEach((val, idx) => {
          doc.fontSize(7.5).font(idx === 0 ? 'Helvetica-Bold' : 'Helvetica').fillColor(found?.file_url && idx === 1 ? '#047857' : navy);
          doc.text(val, rdx + 5, y + 4.5, { width: dCols[idx] - 8, ellipsis: true, lineBreak: false });
          rdx += dCols[idx];
        });
        y += 17;
      });
      y += 8;

      // ==========================================
      // 6. DECLARATION & AUTHORIZED SIGNATORY
      // ==========================================
      drawSectionBar('6. DECLARATION & AUTHORIZED SIGNATORY ACCEPTANCE');
      const declHeight = 52;
      doc.rect(startX, y, pageWidth, declHeight).stroke(border);
      doc.fontSize(7.2).font('Helvetica').fillColor(slate);
      doc.text(
        `We hereby declare that all KYC details, GSTIN/PAN/TDS certificates, and contact coordinates furnished above are true and accurate as on date. ` +
          `We agree to abide by ${companyName}'s standard credit, detention, toll reimbursement, and e-Way/commercial documentation terms, and undertake ` +
          `to promptly notify in writing of any amendments to GST registration, authorized signatories, or billing constitution.`,
        startX + 8,
        y + 7,
        { width: pageWidth - 16, lineGap: 2 }
      );
      y += declHeight + 6;

      const sigW = (pageWidth - 10) / 2;
      const sigH = 66;
      // Left: Customer Signatory + Stamp
      doc.rect(startX, y, sigW, sigH).stroke(border);
      doc.fontSize(7.3).font('Helvetica-Bold').fillColor(navy);
      doc.text('FOR CLIENT / AUTHORIZED SIGNATORY', startX + 8, y + 6, { width: sigW - 16 });
      doc.fontSize(7).font('Helvetica').fillColor(muted);
      doc.text('Name & Designation: ___________________________', startX + 8, y + 20);
      doc.text('Date & Place: _________________________________', startX + 8, y + 32);
      doc.fontSize(6.8).font('Helvetica-Bold').fillColor(slate);
      doc.text('(Authorized Signature & Company Rubber Stamp)', startX + 8, y + 51, {
        width: sigW - 16,
        align: 'center',
      });

      // Right: Verified by Operating Company
      const rightSigX = startX + sigW + 10;
      doc.rect(rightSigX, y, sigW, sigH).stroke(border);
      doc.fontSize(7.3).font('Helvetica-Bold').fillColor(navy);
      doc.text(`VERIFIED BY ${companyName.toUpperCase()}`, rightSigX + 8, y + 6, {
        width: sigW - 16,
        ellipsis: true,
      });
      doc.fontSize(7).font('Helvetica').fillColor(muted);
      doc.text('Verified By (Accounts/Ops): ____________________', rightSigX + 8, y + 20);
      doc.text('KYC Docs Checked: [  ] GST  [  ] PAN  [  ] TDS  [  ] Bank', rightSigX + 8, y + 32);
      doc.fontSize(6.8).font('Helvetica-Bold').fillColor(slate);
      doc.text('(Carrier Approval Signatory & Date)', rightSigX + 8, y + 51, {
        width: sigW - 16,
        align: 'center',
      });

      y += sigH + 8;
      doc.fontSize(6.8).font('Helvetica').fillColor('#94a3b8');
      doc.text(
        `Generated via ${companyName} ERP | ${formatISTDateTime(new Date())} | Official Client KYC Onboarding Record`,
        startX,
        y,
        { width: pageWidth, align: 'center' }
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Generate a complete, printable A4 Driver Profile, KYC & Vehicle History Dossier PDF ("पूरा चिठ्ठा")
 * Includes Personal/Joining Info, Home Address, Aadhaar/PAN, Driving Licence, Bank Details,
 * Past & Current Vehicle History (From Date -> To Date), and Core + Extra Documents Checklist.
 */
export const generateDriverDossierPdf = async (driver = {}, companyDoc = null) => {
  return new Promise((resolve, reject) => {
    try {
      const company = companyDoc || driver.owner_company || {};
      const companyName = (company.name || 'Goyam Logistics Private Limited').trim();
      const companyAddress =
        company.address || 'Regd. Office: Sector 19, Vashi, Navi Mumbai, Maharashtra - 400703';
      const gstinText =
        company.type === 'NON_GST' || company.isGst === false
          ? 'Non-GST Entity (GTA Exempt)'
          : `GSTIN: ${company.gstin || '24AAACW1234F1Z5'}`;
      const contactText = `Phone: ${company.phone || '+91 98250 12345'} | Email: ${
        company.email || 'dispatch@goyamlogistics.com'
      }`;

      const doc = new PDFDocument({
        size: 'A4',
        margin: 34,
        info: {
          Title: `Driver Complete Dossier - ${driver.name || 'Pilot'}`,
          Author: companyName,
          Subject: 'Driver Complete KYC & Fleet Tenure Dossier',
          Keywords: 'Driver Dossier, KYC, Aadhaar, PAN, Licence, History, Goyam Logistics',
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const startX = 34;
      const pageWidth = doc.page.width - 68;
      let y = 34;

      const navy = '#0f172a';
      const accent = '#ea580c';
      const slate = '#475569';
      const muted = '#64748b';
      const border = '#cbd5e1';
      const headerBg = '#f8fafc';
      const barBg = '#f1f5f9';

      const ensurePageSpace = (neededH = 60) => {
        if (y + neededH > doc.page.height - 46) {
          doc.addPage();
          y = 34;
        }
      };

      const drawSectionBar = (title) => {
        ensurePageSpace(36);
        doc.rect(startX, y, pageWidth, 18).fill(barBg);
        doc.rect(startX, y, pageWidth, 18).stroke(border);
        doc.fontSize(8).font('Helvetica-Bold').fillColor(navy);
        doc.text(title, startX + 8, y + 5, { width: pageWidth - 16 });
        y += 18;
      };

      const drawCell = (x, cy, w, h, label, val, opts = {}) => {
        doc.rect(x, cy, w, h).stroke(border);
        doc.fontSize(6.4).font('Helvetica-Bold').fillColor(muted);
        doc.text(label.toUpperCase(), x + 6, cy + 4, { width: w - 12, lineBreak: false });
        doc.fontSize(opts.fontSize || 8.4)
          .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor(opts.color || navy);
        doc.text(val || 'N/A', x + 6, cy + 13, {
          width: w - 12,
          height: h - 15,
          ellipsis: true,
        });
      };

      // ==========================================
      // HEADER: COMPANY LETTERHEAD + DOSSIER BADGE
      // ==========================================
      doc.rect(startX, y, pageWidth, 56).fill(headerBg);
      doc.rect(startX, y, pageWidth, 56).stroke(border);

      doc.fontSize(13).font('Helvetica-Bold').fillColor(navy);
      doc.text(companyName.toUpperCase(), startX + 10, y + 8, { width: pageWidth - 195 });
      doc.fontSize(7.4).font('Helvetica').fillColor(slate);
      doc.text(`${companyAddress} | ${gstinText}`, startX + 10, y + 25, { width: pageWidth - 195 });
      doc.text(contactText, startX + 10, y + 40, { width: pageWidth - 195 });

      const badgeW = 180;
      doc.rect(startX + pageWidth - badgeW + 6, y + 6, badgeW - 12, 44).fill(accent);
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#ffffff');
      doc.text('DRIVER COMPLETE DOSSIER', startX + pageWidth - badgeW + 10, y + 12, {
        width: badgeW - 20,
        align: 'center',
      });
      doc.fontSize(7).font('Helvetica').fillColor('#fff7ed');
      const joinedLabel = driver.joining_date ? formatISTDate(driver.joining_date) : 'Not Set';
      doc.text(
        `ID: ${driver.driver_id || 'AUTO'} | Joined: ${joinedLabel}`,
        startX + pageWidth - badgeW + 10,
        y + 30,
        { width: badgeW - 20, align: 'center' }
      );
      y += 64;

      // ==========================================
      // 1. PERSONAL, JOINING/LEAVING & HOME ADDRESS
      // ==========================================
      drawSectionBar('1. PILOT IDENTITY, JOINING / LEAVING DATES & HOME ADDRESS');

      const w4Top = pageWidth / 4;
      const allNumbersStr =
        Array.isArray(driver.mobile_numbers) && driver.mobile_numbers.length > 0
          ? driver.mobile_numbers
              .filter((m) => m?.number)
              .map((m) => `${m.number}${m.label ? ` (${m.label})` : ''}`)
              .join(', ')
          : driver.mobile;
      drawCell(startX, y, w4Top * 0.72, 28, 'Driver ID #', driver.driver_id || 'N/A', { bold: true, color: accent });
      drawCell(startX + w4Top * 0.72, y, w4Top * 1.28, 28, 'Driver Full Name', driver.name, { bold: true });
      drawCell(startX + w4Top * 2.0, y, w4Top * 1.1, 28, 'Contact Numbers', allNumbersStr || driver.mobile, { bold: true });
      drawCell(startX + w4Top * 3.1, y, pageWidth - w4Top * 3.1, 28, 'Emergency Contact', driver.emergency_contact || '—');
      y += 28;

      const w5 = pageWidth / 5;
      drawCell(startX, y, w5 * 1.05, 28, 'Joining Date', driver.joining_date ? formatISTDate(driver.joining_date) : '—', { bold: true });
      drawCell(
        startX + w5 * 1.05,
        y,
        w5 * 1.05,
        28,
        'Leaving Date',
        driver.leaving_date ? formatISTDate(driver.leaving_date) : 'Active / Present',
        { bold: Boolean(driver.leaving_date), color: driver.leaving_date ? '#b91c1c' : '#15803d' }
      );
      drawCell(startX + w5 * 2.1, y, w5 * 0.75, 28, 'Blood Group', driver.blood_group || '—');
      drawCell(startX + w5 * 2.85, y, w5 * 0.8, 28, 'Experience', `${driver.experience_years || 0} Yrs`);
      drawCell(
        startX + w5 * 3.65,
        y,
        pageWidth - w5 * 3.65,
        28,
        'Operating Company',
        driver.owner_company?.name || driver.owner_company_name || companyName
      );
      y += 28;

      const wHalf = pageWidth / 2;
      drawCell(
        startX,
        y,
        wHalf * 1.35,
        30,
        'Permanent Home / Residential Address',
        driver.address || 'Address not recorded'
      );
      drawCell(
        startX + wHalf * 1.35,
        y,
        pageWidth - wHalf * 1.35,
        30,
        'Current Assigned Vehicle',
        driver.assigned_vehicle_id?.vehicle_number || driver.assigned_vehicle || 'Unassigned',
        { bold: true }
      );
      y += 34;

      // ==========================================
      // 2. LICENCE & IDENTITY KYC (DL / AADHAAR / PAN)
      // ==========================================
      drawSectionBar('2. DRIVING LICENCE & STATUTORY KYC NUMBERS');
      const w4 = pageWidth / 4;
      drawCell(startX, y, w4, 28, 'Driving Licence No', driver.licence_number, { bold: true });
      drawCell(startX + w4, y, w4 * 0.65, 28, 'Licence Type', driver.licence_type || 'HMV');
      drawCell(startX + w4 * 1.65, y, w4 * 1.35, 28, 'RTO Issuing Authority', driver.rto_issue_authority || '—');
      drawCell(
        startX + w4 * 3,
        y,
        w4,
        28,
        'DL Valid Until (Expiry)',
        driver.licence_expiry ? formatISTDate(driver.licence_expiry) : '—',
        { bold: true, color: '#b91c1c' }
      );
      y += 28;

      drawCell(startX, y, wHalf, 28, 'Aadhaar Card Number', driver.aadhaar_number || 'Not Provided', { bold: true });
      drawCell(startX + wHalf, y, wHalf, 28, 'PAN Card Number', driver.pan_number || 'Not Provided', { bold: true });
      y += 32;

      // ==========================================
      // 3. BANK ACCOUNTS & ADVANCE REMITTANCE
      // ==========================================
      drawSectionBar('3. BANK ACCOUNTS & SETTLEMENT DETAILS');
      const bankList =
        Array.isArray(driver.bank_accounts) && driver.bank_accounts.length > 0
          ? driver.bank_accounts
          : driver.bank_name || driver.bank_account_no || driver.upi_id
          ? [
              {
                bank_name: driver.bank_name,
                account_holder_name: driver.name,
                bank_account_no: driver.bank_account_no,
                bank_ifsc: driver.bank_ifsc,
                upi_id: driver.upi_id,
                is_primary: true,
              },
            ]
          : [];

      if (bankList.length === 0) {
        drawCell(startX, y, w4 * 1.2, 28, 'Bank Name', 'Not Configured');
        drawCell(startX + w4 * 1.2, y, w4 * 1.1, 28, 'Account Number', '—');
        drawCell(startX + w4 * 2.3, y, w4 * 0.7, 28, 'IFSC Code', '—');
        drawCell(startX + w4 * 3, y, w4, 28, 'UPI ID (Fast Pay)', '—');
        y += 32;
      } else {
        const bCols = [110, 95, 70, 95, pageWidth - 370];
        const bHeaders = ['Bank & Holder', 'Account Number', 'IFSC Code', 'UPI ID', 'Type / Remarks'];
        doc.rect(startX, y, pageWidth, 16).fill(headerBg);
        doc.rect(startX, y, pageWidth, 16).stroke(border);
        let bx = startX;
        bHeaders.forEach((h, i) => {
          doc.fontSize(6.6).font('Helvetica-Bold').fillColor(slate).text(h, bx + 5, y + 5, { width: bCols[i] - 8 });
          bx += bCols[i];
        });
        y += 16;

        for (const acc of bankList) {
          ensurePageSpace(20);
          doc.rect(startX, y, pageWidth, 18).stroke(border);
          const bankLabel = acc.account_holder_name && acc.account_holder_name !== driver.name
            ? `${acc.bank_name || 'Bank'} (${acc.account_holder_name})`
            : acc.bank_name || 'Bank';
          const tagLabel = `${acc.is_primary ? 'PRIMARY' : 'ALT'}${acc.remarks ? ` • ${acc.remarks}` : ''}`;
          const cells = [
            bankLabel,
            acc.bank_account_no || '—',
            acc.bank_ifsc || '—',
            acc.upi_id || '—',
            tagLabel,
          ];
          bx = startX;
          cells.forEach((val, i) => {
            doc
              .fontSize(7.2)
              .font(i <= 2 ? 'Helvetica-Bold' : 'Helvetica')
              .fillColor(acc.is_primary && i === 4 ? '#15803d' : navy)
              .text(val, bx + 5, y + 5, { width: bCols[i] - 8, ellipsis: true });
            bx += bCols[i];
          });
          y += 18;
        }
        y += 6;
      }

      // ==========================================
      // 4. VEHICLE ASSIGNMENT HISTORY (FROM -> TO)
      // ==========================================
      drawSectionBar('4. VEHICLE ASSIGNMENT TIMELINE (CURRENT & PAST TRUCKS)');
      const vHist = Array.isArray(driver.vehicle_history) ? [...driver.vehicle_history].reverse() : [];
      if (vHist.length === 0) {
        doc.rect(startX, y, pageWidth, 22).stroke(border);
        doc.fontSize(7.5).font('Helvetica-Oblique').fillColor(muted);
        doc.text(
          driver.assigned_vehicle
            ? `Currently assigned to ${driver.assigned_vehicle} (historical timeline starts from next update).`
            : 'No historical vehicle assignment logs recorded yet.',
          startX + 8,
          y + 7
        );
        y += 26;
      } else {
        const colWidths = [110, 105, 105, 70, pageWidth - 390];
        const headers = ['Vehicle Plate', 'Assigned From', 'Worked Until', 'Duration', 'Status / Remarks'];
        doc.rect(startX, y, pageWidth, 16).fill(headerBg);
        doc.rect(startX, y, pageWidth, 16).stroke(border);
        let cx = startX;
        headers.forEach((h, i) => {
          doc.fontSize(6.8).font('Helvetica-Bold').fillColor(slate).text(h, cx + 5, y + 5, { width: colWidths[i] - 8 });
          cx += colWidths[i];
        });
        y += 16;

        for (const row of vHist) {
          ensurePageSpace(20);
          doc.rect(startX, y, pageWidth, 18).stroke(border);
          const fromDt = row.from_date ? new Date(row.from_date) : null;
          const endDt = row.to_date ? new Date(row.to_date) : new Date();
          const daysCount = fromDt ? Math.max(1, Math.ceil((endDt - fromDt) / (1000 * 60 * 60 * 24))) : '—';
          const cells = [
            row.vehicle_number || '—',
            fromDt ? formatISTDate(fromDt) : '—',
            row.is_current ? 'Present (Active)' : row.to_date ? formatISTDate(row.to_date) : '—',
            daysCount !== '—' ? `${daysCount}d` : '—',
            row.is_current ? 'CURRENT DRIVER' : row.notes || 'Past Tenure',
          ];
          cx = startX;
          cells.forEach((val, i) => {
            doc
              .fontSize(7.4)
              .font(i === 0 ? 'Helvetica-Bold' : 'Helvetica')
              .fillColor(row.is_current && i === 2 ? '#15803d' : navy)
              .text(val, cx + 5, y + 5, { width: colWidths[i] - 8, ellipsis: true });
            cx += colWidths[i];
          });
          y += 18;
        }
        y += 6;
      }

      // ==========================================
      // 5. KYC & EXTRA DOCUMENTS CHECKLIST
      // ==========================================
      drawSectionBar('5. KYC & YEAR-WISE COMPLIANCE DOCUMENTS');
      const dDocs = Array.isArray(driver.documents) ? driver.documents : [];
      if (dDocs.length === 0) {
        doc.rect(startX, y, pageWidth, 22).stroke(border);
        doc.fontSize(7.5).font('Helvetica-Oblique').fillColor(muted);
        doc.text('No uploaded documents attached yet in Driver Master.', startX + 8, y + 7);
        y += 26;
      } else {
        const dCols = [68, 130, 82, 72, 85, pageWidth - 437];
        const dHeaders = ['Scope / FY', 'Document Name', 'File Status', 'Start Date', 'Expiry / Validity', 'Remarks'];
        doc.rect(startX, y, pageWidth, 16).fill(headerBg);
        doc.rect(startX, y, pageWidth, 16).stroke(border);
        let dx = startX;
        dHeaders.forEach((h, i) => {
          doc.fontSize(6.6).font('Helvetica-Bold').fillColor(slate).text(h, dx + 5, y + 5, { width: dCols[i] - 8 });
          dx += dCols[i];
        });
        y += 16;

        for (const item of dDocs) {
          ensurePageSpace(20);
          doc.rect(startX, y, pageWidth, 18).stroke(border);
          const scopeLabel =
            item.doc_scope === 'COMMON'
              ? 'Core KYC'
              : item.doc_year && item.doc_year !== 'DRIVER' && item.doc_year !== 'COMMON'
              ? item.doc_year
              : item.is_extra
              ? 'Extra'
              : 'Driver KYC';
          const validityLabel = item.is_lifetime
            ? 'Lifetime'
            : item.expiry_date
            ? formatISTDate(item.expiry_date)
            : 'No Expiry';
          const cells = [
            scopeLabel,
            item.doc_label || item.doc_type,
            item.file_url ? 'Attached' : 'Pending Upload',
            item.issue_date ? formatISTDate(item.issue_date) : '—',
            validityLabel,
            item.remarks || (item.is_extra ? 'Extra Doc' : 'Mandatory'),
          ];
          dx = startX;
          cells.forEach((val, i) => {
            doc
              .fontSize(7.2)
              .font(i === 1 ? 'Helvetica-Bold' : 'Helvetica')
              .fillColor(i === 2 && item.file_url ? '#15803d' : navy)
              .text(val, dx + 5, y + 5, { width: dCols[i] - 8, ellipsis: true });
            dx += dCols[i];
          });
          y += 18;
        }
        y += 8;
      }

      // Signature strip
      ensurePageSpace(72);
      const sigH = 58;
      const sigW = (pageWidth - 10) / 2;
      doc.rect(startX, y, sigW, sigH).stroke(border);
      doc.fontSize(7.2).font('Helvetica-Bold').fillColor(navy).text('DRIVER / PILOT ACKNOWLEDGEMENT', startX + 8, y + 6);
      doc.fontSize(6.8).font('Helvetica').fillColor(muted).text(`Name: ${driver.name || '______________________'}`, startX + 8, y + 20);
      doc.text('Thumb / Signature: _______________________', startX + 8, y + 36);

      const rightX = startX + sigW + 10;
      doc.rect(rightX, y, sigW, sigH).stroke(border);
      doc.fontSize(7.2).font('Helvetica-Bold').fillColor(navy).text(`VERIFIED BY ${companyName.toUpperCase()}`, rightX + 8, y + 6, { width: sigW - 16, ellipsis: true });
      doc.fontSize(6.8).font('Helvetica').fillColor(muted).text('Fleet Manager / Operations: ______________', rightX + 8, y + 20);
      doc.text('Docs Checked: [ ] DL  [ ] Aadhaar  [ ] PAN  [ ] Bank', rightX + 8, y + 36);

      y += sigH + 8;
      doc.fontSize(6.8).font('Helvetica').fillColor('#94a3b8');
      doc.text(
        `Generated via ${companyName} ERP | ${formatISTDateTime(new Date())} | Official Driver KYC & History Dossier`,
        startX,
        y,
        { width: pageWidth, align: 'center' }
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Generate a Commercial Quotation / Trade Enquiry PDF
 */
export const generateQuotationPdf = async (inquiry = {}, companyObj = null) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 28, bottom: 28, left: 32, right: 32 },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const company = companyObj || (typeof inquiry.company === 'object' ? inquiry.company : {}) || {};
      const companyName = (company.name || 'Goyam Logistics Private Limited').trim();
      const companyAddress = company.address || 'Logistics Head Office, India';
      const companyGstin = company.gstin ? `GSTIN: ${company.gstin}` : '';
      const companyContact = [company.phone, company.email].filter(Boolean).join(' | ');

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const startX = doc.page.margins.left;
      let y = doc.page.margins.top;

      const navy = '#0f172a';
      const slate = '#475569';
      const muted = '#64748b';
      const border = '#cbd5e1';
      const brand = '#1d4ed8';

      const ensureSpace = (needed = 80) => {
        if (y + needed > doc.page.height - doc.page.margins.bottom - 18) {
          doc.addPage();
          y = doc.page.margins.top;
        }
      };

      const drawSectionBar = (title) => {
        ensureSpace(40);
        doc.rect(startX, y, pageWidth, 18).fill('#eff6ff').stroke('#bfdbfe');
        doc.fontSize(8.2).font('Helvetica-Bold').fillColor('#1e3a8a');
        doc.text(title, startX + 8, y + 5, { width: pageWidth - 16 });
        y += 20;
      };

      // Header Banner
      doc.rect(startX, y, pageWidth, 64).fill('#f8fafc').stroke(border);
      doc.fontSize(14).font('Helvetica-Bold').fillColor(navy).text(companyName.toUpperCase(), startX + 10, y + 8, { width: pageWidth * 0.62 });
      doc.fontSize(7.6).font('Helvetica').fillColor(slate).text(companyAddress, startX + 10, y + 27, { width: pageWidth * 0.62 });
      doc.fontSize(7.4).fillColor(muted).text([companyGstin, companyContact].filter(Boolean).join('  |  '), startX + 10, y + 44, { width: pageWidth * 0.62 });

      doc.rect(startX + pageWidth - 175, y + 8, 165, 48).fill(brand);
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#dbeafe').text('QUOTATION / ENQUIRY', startX + pageWidth - 168, y + 14, { width: 151, align: 'right' });
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#ffffff').text(inquiry.quotation_no || inquiry.inquiry_no || 'QT-DRAFT', startX + pageWidth - 168, y + 27, { width: 151, align: 'right' });
      doc.fontSize(7.2).font('Helvetica').fillColor('#eff6ff').text(
        `Date: ${inquiry.inquiry_date ? formatISTDate(inquiry.inquiry_date) : formatISTDate(new Date())}`,
        startX + pageWidth - 168,
        y + 42,
        { width: 151, align: 'right' }
      );
      y += 72;

      // Meta & Party Box
      const halfW = (pageWidth - 8) / 2;
      doc.rect(startX, y, halfW, 74).stroke(border);
      doc.fontSize(7.4).font('Helvetica-Bold').fillColor(brand).text('TO / CUSTOMER & PARTY DETAILS', startX + 8, y + 6);
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor(navy).text(inquiry.customer_name || 'Client', startX + 8, y + 19, { width: halfW - 16, ellipsis: true });
      doc.fontSize(7.6).font('Helvetica').fillColor(slate);
      doc.text(`Mobile: ${inquiry.customer_mobile || inquiry.source_mobile || inquiry.source_contact || '—'}`, startX + 8, y + 34, { width: halfW - 16 });
      doc.text(`Source: ${inquiry.inquiry_source || 'CHA'}${inquiry.source_entity_type ? ` (${inquiry.source_entity_type})` : ''} - ${inquiry.source_name || 'Direct'}`, startX + 8, y + 46, { width: halfW - 16, ellipsis: true });
      doc.text(`Location / State: ${[inquiry.customer_city || inquiry.source_city, inquiry.customer_state || inquiry.source_state].filter(Boolean).join(', ') || '—'}`, startX + 8, y + 58, { width: halfW - 16, ellipsis: true });

      const rx = startX + halfW + 8;
      doc.rect(rx, y, halfW, 74).stroke(border);
      doc.fontSize(7.4).font('Helvetica-Bold').fillColor(brand).text('SHIPMENT CLASSIFICATION', rx + 8, y + 6);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(navy).text(
        `Operation: ${inquiry.operation_type || 'Export'}   |   Gauge: ${inquiry.gauge_type || 'In-Gauge'}`,
        rx + 8,
        y + 20,
        { width: halfW - 16 }
      );
      doc.fontSize(7.6).font('Helvetica').fillColor(slate);
      doc.text(`Commodity: ${inquiry.commodity || 'General Cargo'}`, rx + 8, y + 34, { width: halfW - 16, ellipsis: true });
      doc.text(`Financial Year: ${inquiry.financial_year || 'Current'}   |   Status: ${inquiry.status || 'Open'}`, rx + 8, y + 46, { width: halfW - 16 });
      const overallDim =
        (Number(inquiry.cargo_length) || 0) > 0 || (Number(inquiry.cargo_width) || 0) > 0 || (Number(inquiry.cargo_height) || 0) > 0
          ? `${inquiry.cargo_length || 0} x ${inquiry.cargo_width || 0} x ${inquiry.cargo_height || 0} ${inquiry.dimension_unit || 'ft'}`
          : 'Standard Container Envelope';
      doc.text(`Dimensions: ${overallDim}`, rx + 8, y + 58, { width: halfW - 16, ellipsis: true });
      y += 82;

      // 4-Stage Pickup & Drop Corridor
      drawSectionBar('1. 4-STAGE PICKUP & DROP MOVEMENT CORRIDOR');
      const stW = (pageWidth - 12) / 4;
      const stages = [
        { lbl: '1. Empty Start', val: inquiry.empty_start_location || '—' },
        { lbl: '2. Empty Pickup', val: inquiry.empty_container_pickup_location || '—' },
        { lbl: '3. Loaded Pickup', val: inquiry.loaded_pickup_location || inquiry.pickup_location || '—' },
        { lbl: '4. Loaded Drop', val: inquiry.loaded_container_drop_location || inquiry.drop_location || '—' },
      ];
      stages.forEach((st, idx) => {
        const sx = startX + idx * (stW + 4);
        doc.rect(sx, y, stW, 34).stroke(border);
        doc.fontSize(6.6).font('Helvetica-Bold').fillColor(muted).text(st.lbl, sx + 5, y + 5, { width: stW - 10 });
        doc.fontSize(7.6).font('Helvetica-Bold').fillColor(navy).text(st.val, sx + 5, y + 15, { width: stW - 10, height: 16, ellipsis: true });
      });
      y += 42;

      // Container / Loose Lines
      drawSectionBar('2. CONTAINER / LOOSE CARGO REQUIREMENTS & DIMENSIONS');
      const lineItems =
        Array.isArray(inquiry.container_lines) && inquiry.container_lines.length > 0
          ? inquiry.container_lines
          : [
              {
                container_size: inquiry.container_size || '20 ft',
                container_type: inquiry.container_type || 'Dry',
                container_category: inquiry.container_category || 'IMP',
                quantity: inquiry.container_quantity || 1,
                is_loose: inquiry.is_loose,
                length: inquiry.cargo_length || 0,
                width: inquiry.cargo_width || 0,
                height: inquiry.cargo_height || 0,
                dimension_unit: inquiry.dimension_unit || 'ft',
                weight_mt: inquiry.cargo_weight_mt || 0,
              },
            ];

      const colW = [32, 95, 78, 42, 165, pageWidth - 32 - 95 - 78 - 42 - 165];
      const headers = ['#', 'Size / Mode', 'Type / Cat', 'Qty', 'Cargo Dimensions (L x W x H)', 'Weight (MT)'];
      doc.rect(startX, y, pageWidth, 16).fill('#f1f5f9').stroke(border);
      let hx = startX;
      headers.forEach((h, i) => {
        doc.fontSize(7).font('Helvetica-Bold').fillColor(slate).text(h, hx + 5, y + 4, { width: colW[i] - 10 });
        hx += colW[i];
      });
      y += 16;

      lineItems.forEach((item, idx) => {
        ensureSpace(24);
        doc.rect(startX, y, pageWidth, 18).stroke(border);
        const sizeLabel =
          item.container_size === 'Other' && item.custom_size
            ? item.custom_size
            : `${item.container_size || '20 ft'}${item.is_loose ? ' (Loose)' : ''}`;
        const dimLabel =
          (Number(item.length) || 0) > 0 || (Number(item.width) || 0) > 0 || (Number(item.height) || 0) > 0
            ? `${item.length || 0} x ${item.width || 0} x ${item.height || 0} ${item.dimension_unit || 'ft'}`
            : 'Standard / In-Gauge';
        const vals = [
          String(idx + 1),
          sizeLabel,
          `${item.container_type || 'Dry'} (${item.container_category || 'IMP'})`,
          String(item.quantity || 1),
          dimLabel,
          item.weight_mt ? `${item.weight_mt} MT` : '—',
        ];
        let cx = startX;
        vals.forEach((v, i) => {
          doc.fontSize(7.4).font(i === 1 ? 'Helvetica-Bold' : 'Helvetica').fillColor(navy).text(v, cx + 5, y + 5, { width: colW[i] - 8, ellipsis: true });
          cx += colW[i];
        });
        y += 18;
      });
      y += 8;

      // Itemized Charges
      drawSectionBar('3. ITEMIZED QUOTATION CHARGES');
      const chargeRows =
        Array.isArray(inquiry.charges) && inquiry.charges.length > 0
          ? inquiry.charges
          : [
              {
                charge_type: 'Freight / Quoted Lump-Sum Rate',
                charge_basis: 'Per Trip',
                amount: Number(inquiry.rate_quoted) || 0,
                remarks: '',
              },
            ];
      const qCols = [30, 190, 80, pageWidth - 30 - 190 - 80 - 95, 95];
      const qHeads = ['#', 'Charge Description', 'Basis', 'Remarks', 'Amount (INR)'];
      doc.rect(startX, y, pageWidth, 16).fill('#f1f5f9').stroke(border);
      let qx = startX;
      qHeads.forEach((h, i) => {
        doc.fontSize(7).font('Helvetica-Bold').fillColor(slate).text(h, qx + 5, y + 4, {
          width: qCols[i] - 10,
          align: i === 4 ? 'right' : 'left',
        });
        qx += qCols[i];
      });
      y += 16;

      chargeRows.forEach((ch, idx) => {
        ensureSpace(24);
        doc.rect(startX, y, pageWidth, 18).stroke(border);
        const label = ch.charge_type === 'Other' && ch.custom_charge_label ? ch.custom_charge_label : ch.charge_type || 'Charge';
        const vals = [
          String(idx + 1),
          label,
          ch.charge_basis || 'Per Trip',
          ch.remarks || '—',
          `Rs. ${(Number(ch.amount) || 0).toLocaleString('en-IN')}`,
        ];
        let cx = startX;
        vals.forEach((v, i) => {
          doc.fontSize(7.4).font(i === 1 || i === 4 ? 'Helvetica-Bold' : 'Helvetica').fillColor(navy).text(v, cx + 5, y + 5, {
            width: qCols[i] - 10,
            align: i === 4 ? 'right' : 'left',
            ellipsis: true,
          });
          cx += qCols[i];
        });
        y += 18;
      });

      // Total Row
      const totalQuoted = Number(inquiry.total_charges) || Number(inquiry.rate_quoted) || 0;
      doc.rect(startX, y, pageWidth, 22).fill('#ecfdf5').stroke('#a7f3d0');
      doc.fontSize(8.8).font('Helvetica-Bold').fillColor('#065f46').text('TOTAL QUOTED AMOUNT (INR)', startX + 8, y + 6, { width: pageWidth - 130 });
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#047857').text(`Rs. ${totalQuoted.toLocaleString('en-IN')}`, startX + pageWidth - 125, y + 5, {
        width: 115,
        align: 'right',
      });
      y += 30;

      if (inquiry.remarks) {
        ensureSpace(36);
        doc.fontSize(7.4).font('Helvetica-Bold').fillColor(slate).text('Remarks / Terms:', startX, y);
        doc.fontSize(7.4).font('Helvetica').fillColor(navy).text(inquiry.remarks, startX, y + 11, { width: pageWidth });
        y += 28;
      }

      ensureSpace(45);
      doc.fontSize(7).font('Helvetica').fillColor('#94a3b8').text(
        `Generated by ${companyName} | ${formatISTDateTime(new Date())} | Subject to standard transport terms & conditions.`,
        startX,
        y + 10,
        { width: pageWidth, align: 'center' }
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

export default {
  generateLRPdf,
  generateCustomerKycPdf,
  generateDriverDossierPdf,
  generateQuotationPdf,
};
