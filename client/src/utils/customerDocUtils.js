import api from '../services/api';
import { getCurrentFinancialYear } from './financialYear';

export const CUSTOMER_DOC_SLOTS = [
  { doc_type: 'GST', doc_label: 'GST Certificate' },
  { doc_type: 'PAN', doc_label: 'PAN Card' },
  { doc_type: 'TDS', doc_label: 'TDS Certificate' },
  { doc_type: 'KYC', doc_label: 'KYC Form' },
];

export const buildInitialCustomerDocuments = (existingDocs = []) => {
  const list = Array.isArray(existingDocs) ? existingDocs : [];
  const defaultFY = getCurrentFinancialYear();
  return CUSTOMER_DOC_SLOTS.map((slot) => {
    const found = list.find((d) => String(d.doc_type || '').toUpperCase() === slot.doc_type);
    return {
      doc_year: found?.doc_year || defaultFY,
      doc_type: slot.doc_type,
      doc_label: found?.doc_label || slot.doc_label,
      file_url: found?.file_url || '',
      file_name: found?.file_name || '',
      mime_type: found?.mime_type || '',
      issue_date: found?.issue_date ? new Date(found.issue_date).toISOString().split('T')[0] : '',
      expiry_date: found?.expiry_date ? new Date(found.expiry_date).toISOString().split('T')[0] : '',
      uploaded_at: found?.uploaded_at || null,
      remarks: found?.remarks || '',
    };
  });
};

export const getDocExpiryStatus = (expiryDate) => {
  if (!expiryDate) return { label: '', tone: '' };
  const exp = new Date(expiryDate);
  if (isNaN(exp.getTime())) return { label: '', tone: '' };
  const now = new Date();
  const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: 'Expired', tone: 'red' };
  if (diffDays <= 30) return { label: `Expiring (${diffDays}d)`, tone: 'amber' };
  return { label: 'Valid', tone: 'green' };
};

export const resolveUploadedFileUrl = (fileUrl) => {
  if (!fileUrl) return '#';
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  const origin = String(api.defaults.baseURL || 'http://localhost:5000/api/v1').replace(/\/api\/v\d+\/?$/i, '');
  return `${origin}${fileUrl.startsWith('/') ? fileUrl : `/${fileUrl}`}`;
};

export const triggerBlobPdfDownload = (blobData, filename = 'KYC_FORM.pdf') => {
  const blob = blobData instanceof Blob ? blobData : new Blob([blobData], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

