import { Attachment } from '../types';

export const detectFileCategory = (file: File): Attachment['category'] => {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();

  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mime === 'text/csv' || name.endsWith('.csv')) return 'csv';
  if (
    mime.startsWith('text/') ||
    name.endsWith('.txt') ||
    name.endsWith('.md') ||
    name.endsWith('.json') ||
    name.endsWith('.js') ||
    name.endsWith('.ts') ||
    name.endsWith('.tsx') ||
    name.endsWith('.jsx') ||
    name.endsWith('.py') ||
    name.endsWith('.html') ||
    name.endsWith('.css') ||
    name.endsWith('.sql')
  ) {
    return 'text';
  }
  return 'document';
};

export const readFileAsBase64 = (file: File): Promise<{ base64Data: string; dataUrl: string }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      // Separa o prefixo 'data:...;base64,' do payload puro
      const base64Data = dataUrl.split(',')[1] || '';
      resolve({ base64Data, dataUrl });
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
};

export const uploadFileToGemini = async (
  name: string,
  mimeType: string,
  base64Data: string
): Promise<{ fileUri: string }> => {
  const res = await fetch('/api/files/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType,
      base64Data,
    }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error?.message || `Falha no upload (${res.status})`);
  }

  const data = await res.json();
  return { fileUri: data.fileUri };
};
