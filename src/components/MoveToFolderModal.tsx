import React, { useState } from 'react';
import { Folder, X, Check, FolderPlus, ArrowRight, FolderX } from 'lucide-react';
import { Folder as FolderType } from '../types';
import { getFolderColorConfig } from '../utils/storageHelpers';

interface MoveToFolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  folders: FolderType[];
  currentFolderId?: string | null;
  conversationTitle: string;
  onSelectFolder: (folderId: string | null) => void;
  onCreateNewFolder: () => void;
}

export const MoveToFolderModal: React.FC<MoveToFolderModalProps> = ({
  isOpen,
  onClose,
  folders,
  currentFolderId,
  conversationTitle,
  onSelectFolder,
  onCreateNewFolder,
}) => {
  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/10 rounded-xl border border-indigo-500/20 text-indigo-400">
              <Folder className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">Mover Conversa</h3>
              <p className="text-xs text-slate-400 truncate max-w-[280px]">"{conversationTitle}"</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-300 p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Selecione a pasta de destino para armazenar e organizar esta conversa:
        </p>

        <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 py-1">
          {/* Opção: Sem Pasta / Raiz */}
          <button
            type="button"
            onClick={() => {
              onSelectFolder(null);
              onClose();
            }}
            className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
              !currentFolderId
                ? 'bg-indigo-600/15 border-indigo-500/40 text-indigo-300 font-semibold'
                : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <FolderX className="w-4 h-4 text-slate-400" />
              <div className="text-xs">
                <span className="font-semibold block">Sem Pasta (Raiz)</span>
                <span className="text-[10px] text-slate-500">Exibida na listagem geral sem agrupamento</span>
              </div>
            </div>
            {!currentFolderId && (
              <span className="text-xs font-bold text-indigo-400 flex items-center gap-1">
                <Check className="w-4 h-4" /> Atual
              </span>
            )}
          </button>

          {/* Lista de Pastas Criadas */}
          {folders.map((f) => {
            const isSelected = currentFolderId === f.id;
            const colorConfig = getFolderColorConfig(f.color);

            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onSelectFolder(f.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? `${colorConfig.bg} ${colorConfig.border} ${colorConfig.text} font-semibold`
                    : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <span className={`w-3 h-3 rounded-full shrink-0 ${colorConfig.dot}`} />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold block truncate">{f.name}</span>
                  </div>
                </div>
                {isSelected ? (
                  <span className="text-xs font-bold flex items-center gap-1 shrink-0">
                    <Check className="w-4 h-4" /> Atual
                  </span>
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                )}
              </button>
            );
          })}

          {folders.length === 0 && (
            <div className="text-center py-4 text-xs text-slate-500">
              Nenhuma pasta criada ainda.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateNewFolder();
            }}
            className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            Criar Nova Pasta
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
