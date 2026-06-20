export type EditBehavior = 'preserve' | 'truncate';

export interface Message {
  id: string;
  role: 'user' | 'model';
  versions: string[];
  activeVersionIndex: number;
  isEditing: boolean;
  tempContent: string;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  prompt: string;
  iconName: string; // Nós podemos mapear para botões baseados em componentes lucide específicos de forma limpa
}
