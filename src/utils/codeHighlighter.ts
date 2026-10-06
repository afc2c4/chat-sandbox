import hljs from 'highlight.js';

/**
 * Função de realce de sintaxe automática utilizando highlight.js
 * Suporta detecção automática e realce em dezenas de linguagens (JS/TS, Python, HTML/CSS, Rust, Go, SQL, JSON, etc.)
 */
export function highlightCode(code: string, language?: string): { highlightedHtml: string; detectedLanguage: string } {
  if (!code) {
    return { highlightedHtml: '', detectedLanguage: 'plaintext' };
  }

  const cleanLang = (language || '').trim().toLowerCase();

  // Mapeamento e normalização de nomes de linguagens comuns
  const languageAliases: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    rb: 'ruby',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    yml: 'yaml',
    md: 'markdown',
    golang: 'go',
    cs: 'csharp',
    'c++': 'cpp',
    docker: 'dockerfile',
    htm: 'html',
  };

  const targetLang = languageAliases[cleanLang] || cleanLang;

  try {
    // Se a linguagem foi especificada e está registrada no highlight.js
    if (targetLang && hljs.getLanguage(targetLang)) {
      const result = hljs.highlight(code, {
        language: targetLang,
        ignoreIllegals: true,
      });
      return {
        highlightedHtml: result.value,
        detectedLanguage: targetLang,
      };
    }

    // Se nenhuma linguagem foi passada ou não foi encontrada, usa detecção automática inteligente
    const autoResult = hljs.highlightAuto(code);
    return {
      highlightedHtml: autoResult.value,
      detectedLanguage: autoResult.language || (targetLang || 'plaintext'),
    };
  } catch (err) {
    console.warn('[highlightCode] Erro ao realçar código:', err);
    // Fallback seguro com escape de HTML
    const escaped = code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return {
      highlightedHtml: escaped,
      detectedLanguage: targetLang || 'plaintext',
    };
  }
}
