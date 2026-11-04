import QRCode from 'qrcode';

/**
 * Format LR details into a standardized, concise payload for QR code encoding
 * @param {object} lrData LR document or data object
 * @returns {string} Stringified payload
 */
export const createLRPayload = (lrData = {}) => {
  const containerNumbers = Array.isArray(lrData.containers)
    ? lrData.containers.map((c) => (typeof c === 'string' ? c : c.container_no || '')).filter(Boolean)
    : [];

  const payloadObj = {
    lrNo: lrData.lr_no || '',
    bookingNo: lrData.booking_no || '',
    vehicleNo: lrData.vehicle_no || '',
    truckSize: lrData.truck_size || '',
    driver: lrData.driver?.name || lrData.driver_name || '',
    from: lrData.from || '',
    to: lrData.to || '',
    containers: containerNumbers,
  };

  return JSON.stringify(payloadObj);
};

/**
 * Generate high-resolution PNG Buffer of QR code (used for PDFKit document embedding)
 * @param {object|string} lrDataOrPayload Data object or pre-stringified payload
 * @param {object} options Custom QRCode options
 * @returns {Promise<Buffer>}
 */
export const generateLRQRCodeBuffer = async (lrDataOrPayload, options = {}) => {
  const textPayload =
    typeof lrDataOrPayload === 'string' ? lrDataOrPayload : createLRPayload(lrDataOrPayload);

  const defaultOptions = {
    errorCorrectionLevel: 'M',
    type: 'png',
    margin: 2,
    width: 250,
    color: {
      dark: '#1e293b', // Professional slate color
      light: '#ffffff',
    },
    ...options,
  };

  return await QRCode.toBuffer(textPayload, defaultOptions);
};

/**
 * Generate Base64 Data URL of QR code (used for UI previews and HTML embedding)
 * @param {object|string} lrDataOrPayload Data object or pre-stringified payload
 * @param {object} options Custom QRCode options
 * @returns {Promise<string>}
 */
export const generateLRQRCodeDataUrl = async (lrDataOrPayload, options = {}) => {
  const textPayload =
    typeof lrDataOrPayload === 'string' ? lrDataOrPayload : createLRPayload(lrDataOrPayload);

  const defaultOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 250,
    color: {
      dark: '#1e293b',
      light: '#ffffff',
    },
    ...options,
  };

  return await QRCode.toDataURL(textPayload, defaultOptions);
};

export default {
  createLRPayload,
  generateLRQRCodeBuffer,
  generateLRQRCodeDataUrl,
};
