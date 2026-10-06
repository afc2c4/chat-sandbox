export type EditBehavior = 'preserve' | 'truncate';

export interface Attachment {
  id: string;
  name: string;
  type: string; // MIME type
  size: number;
  dataUrl?: string; // Preview URL or base64 dataUrl
  base64Data?: string; // Raw base64 string without data prefix
  fileUri?: string; // Files API URI if uploaded to Gemini Files API
  uploading?: boolean;
  uploadProgress?: number;
  error?: string;
  category: 'image' | 'pdf' | 'csv' | 'text' | 'document';
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  versions: string[];
  activeVersionIndex: number;
  isEditing: boolean;
  tempContent: string;
  isStreaming?: boolean;
  streamingStatus?: string;
  isError?: boolean;
  attachments?: Attachment[];
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  prompt: string;
  iconName: string; // Nós podemos mapear para botões baseados em componentes lucide específicos de forma limpa
}

export interface Folder {
  id: string;
  name: string;
  color?: string; // Cor temática da pasta (ex: 'indigo', 'emerald', 'amber', 'rose', 'cyan', 'purple')
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  folderId?: string | null; // ID da pasta em que a conversa está armazenada (null/undefined = sem pasta)
  messages: Message[];
  systemInstruction?: string;
  activePresetId?: string;
  usedModel?: string;
  editBehavior?: EditBehavior;
  createdAt: number;
  updatedAt: number;
}

