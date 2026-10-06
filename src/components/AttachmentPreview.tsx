import React, { useState } from 'react';
import { 
  FileText, 
  FileSpreadsheet, 
  FileCode, 
  File, 
  X, 
  Loader2, 
  AlertCircle, 
  Image as ImageIcon,
  Maximize2
} from 'lucide-react';
import { Attachment } from '../types';
import { ImageModal } from './ImageModal';

interface AttachmentPreviewProps {
  attachments: Attachment[];
  onRemove?: (id: string) => void;
  readOnly?: boolean;
}

export const getFileIcon = (category: Attachment['category'], className = "w-5 h-5") => {
  switch (category) {
    case 'image':
      return <ImageIcon className={`${className} text-emerald-500`} />;
    case 'pdf':
      return <FileText className={`${className} text-rose-500`} />;
    case 'csv':
      return <FileSpreadsheet className={`${className} text-emerald-600`} />;
    case 'text':
    case 'document':
      return <FileCode className={`${className} text-indigo-500`} />;
    default:
      return <File className={`${className} text-slate-500`} />;
  }
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

export const AttachmentPreview: React.FC<AttachmentPreviewProps> = ({
  attachments,
  onRemove,
  readOnly = false
}) => {
  const [selectedImage, setSelectedImage] = useState<Attachment | null>(null);

  if (!attachments || attachments.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2.5 py-1.5 animate-fade-in">
        {attachments.map((file) => {
          // Resolve a URL da imagem (dataUrl ou constrói a partir do base64Data)
          const isImage = file.category === 'image';
          const imageUrl = file.dataUrl || (file.base64Data ? `data:${file.type || 'image/png'};base64,${file.base64Data}` : undefined);

          return (
            <div
              key={file.id}
              className={`group relative flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                file.error
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : file.uploading
                  ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-750 shadow-sm'
              } ${readOnly ? 'max-w-xs' : 'max-w-sm'}`}
            >
              {/* Visual Preview / Thumbnail com suporte a clique para abrir Modal */}
              {isImage && imageUrl ? (
                <button
                  type="button"
                  onClick={() => setSelectedImage({ ...file, dataUrl: imageUrl })}
                  className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100 relative group/thumb cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  title="Clique para visualizar imagem em tamanho expandido"
                >
                  <img
                    src={imageUrl}
                    alt={file.name}
                    className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-200"
                    referrerPolicy="no-referrer"
                  />
                  {file.uploading ? (
                    <div className="absolute inset-0 bg-indigo-950/40 backdrop-blur-[1px] flex items-center justify-center">
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    </div>
                  ) : (
                    <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center transition-opacity">
                      <Maximize2 className="w-3.5 h-3.5 text-white drop-shadow-md" />
                    </div>
                  )}
                </button>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0">
                  {file.uploading ? (
                    <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" />
                  ) : file.error ? (
                    <AlertCircle className="w-5 h-5 text-rose-500" />
                  ) : (
                    getFileIcon(file.category)
                  )}
                </div>
              )}

              {/* Informações do Arquivo */}
              <div 
                className={`min-w-0 flex-1 pr-1 ${isImage && imageUrl ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (isImage && imageUrl) {
                    setSelectedImage({ ...file, dataUrl: imageUrl });
                  }
                }}
              >
                <p 
                  className={`text-xs font-semibold text-slate-800 truncate ${isImage && imageUrl ? 'hover:text-indigo-600 transition-colors' : ''}`} 
                  title={file.name}
                >
                  {file.name}
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span>{formatFileSize(file.size)}</span>
                  <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                  <span className="uppercase font-mono font-medium tracking-wider text-[9px] px-1 bg-slate-100 rounded text-slate-500">
                    {file.category}
                  </span>
                  {file.uploading && (
                    <span className="text-indigo-600 font-medium ml-1 flex items-center gap-1">
                      Enviando...
                    </span>
                  )}
                  {file.error && (
                    <span className="text-rose-600 font-medium ml-1" title={file.error}>
                      Erro
                    </span>
                  )}
                </div>
              </div>

              {/* Botão de Remover Anexo */}
              {!readOnly && onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(file.id);
                  }}
                  className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Remover anexo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal de Visualização de Imagem em Alta Resolução */}
      <ImageModal
        isOpen={Boolean(selectedImage)}
        onClose={() => setSelectedImage(null)}
        imageUrl={selectedImage?.dataUrl}
        imageName={selectedImage?.name}
        imageSize={selectedImage?.size}
      />
    </>
  );
};
