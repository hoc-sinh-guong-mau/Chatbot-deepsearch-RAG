// services/ragService.ts
import { Content } from '@google/genai';
import { Attachment } from '../types';

const API_BASE = 'http://localhost:8000/api/v1';

export interface RagResponse {
  text: string;
  sources: { title: string; uri: string }[];
}

// base64 -> Blob
const base64ToBlob = (base64: string, mimeType: string): Blob => {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
};

// Chỉ lấy những file mà backend RAG chấp nhận
const buildFilesFromAttachments = (attachments: Attachment[]): File[] => {
  const allowedMimes = new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown',
  ]);

  return attachments
    .filter(att => allowedMimes.has(att.mimeType))
    .map(att => {
      const blob = base64ToBlob(att.data, att.mimeType);
      return new File([blob], att.name || 'attachment', { type: att.mimeType });
    });
};

/**
 * Gửi câu hỏi tới RAG backend qua /chat-with-files
 * - Nếu không có file: chỉ gửi message + top_k -> files sẽ là None trên backend
 * - Nếu có file: thêm file vào FormData
 */
export const sendMessageRAG = async (
  _history: Content[],
  message: string,
  attachments: Attachment[],
  topK: number = 5
): Promise<RagResponse> => {
  const files = buildFilesFromAttachments(attachments);

  const form = new FormData();
  form.append('message', message);
  form.append('top_k', String(topK));

  // Nếu không có file phù hợp, FormData vẫn hợp lệ -> backend nhận files=None
  files.forEach(f => form.append('files', f, f.name));

  const res = await fetch(`${API_BASE}/chat-with-files`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    throw new Error(`/chat-with-files error: ${res.status}`);
  }

  const data: { answer: string; contexts: string[] } = await res.json();

  const answer = data.answer ?? '';
  const contexts = data.contexts ?? [];

  const contextSection =
    contexts.length > 0
      ? '\n\n---\n\n## Contexts từ RAG\n' +
        contexts.map((c, i) => `**[${i + 1}]** ${c}`).join('\n\n')
      : '';

  return {
    text: answer,
    sources: [], // RAG chưa trả URL -> để trống, UI vẫn hoạt động
  };
};
