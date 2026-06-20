/**
 * Função de realce de sintaxe leve para simular um editor profissional (VS Code Style)
 */
export function highlightCode(code: string, language: string): string {
  if (!code) return '';
  const lang = (language || 'javascript').toLowerCase();

  // Escapa caracteres HTML básicos para evitar quebras no renderizador e vulnerabilidades de injeção
  let escaped = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Expressões regulares para colorização de sintaxe
  const tokens = {
    comment: /(\/\/.*|\/\*[\s\S]*?\*\/|#.*)/g,
    string: /(["'`])(\\?.)*?\1/g,
    number: /\b\d+(\.\d+)?\b/g,
    keyword: /\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|import|export|from|default|class|extends|new|this|typeof|instanceof|try|catch|finally|throw|async|await|yield|def|import|as|from|print|with|lambda|True|False|None)\b/g,
    builtin: /\b(console|log|window|document|process|require|Array|Object|String|Number|Boolean|Function|Promise|Map|Set|dict|list|set|tuple|len|range|str|int|float|print)\b/g,
    tag: /(&lt;\/?[a-zA-Z0-9:-]+(\s+[a-zA-Z0-9:-]+(=(?:"[^"]*"|'[^']*'|[^>\s]+))?)*\s*\/?[&gt;])/g
  };

  let highlighted = escaped;
  interface Placeholder {
    id: string;
    html: string;
  }
  const placeholders: Placeholder[] = [];
  
  // 1. Strings
  highlighted = highlighted.replace(tokens.string, (match) => {
    const id = `___STR_${placeholders.length}___`;
    placeholders.push({ id, html: `<span class="text-amber-300 font-medium">${match}</span>` });
    return id;
  });

  // 2. Comentários
  highlighted = highlighted.replace(tokens.comment, (match) => {
    const id = `___COM_${placeholders.length}___`;
    placeholders.push({ id, html: `<span class="text-slate-500 italic">${match}</span>` });
    return id;
  });

  // 3. Tags HTML/JSX (se for html ou jsx/tsx)
  if (lang === 'html' || lang === 'xml' || lang === 'jsx' || lang === 'tsx') {
    highlighted = highlighted.replace(tokens.tag, (match) => {
      const id = `___TAG_${placeholders.length}___`;
      placeholders.push({ id, html: `<span class="text-rose-400 font-semibold">${match}</span>` });
      return id;
    });
  }

  // 4. Palavras-chave
  highlighted = highlighted.replace(tokens.keyword, (match) => {
    const id = `___KW_${placeholders.length}___`;
    placeholders.push({ id, html: `<span class="text-fuchsia-400 font-bold">${match}</span>` });
    return id;
  });

  // 5. Funções embutidas
  highlighted = highlighted.replace(tokens.builtin, (match) => {
    const id = `___BI_${placeholders.length}___`;
    placeholders.push({ id, html: `<span class="text-cyan-400 font-semibold">${match}</span>` });
    return id;
  });

  // 6. Números
  highlighted = highlighted.replace(tokens.number, (match) => {
    const id = `___NUM_${placeholders.length}___`;
    placeholders.push({ id, html: `<span class="text-emerald-300">${match}</span>` });
    return id;
  });

  // Restaura tudo na ordem reversa, caso um placeholder tenha entrado dentro de outro?
  // Não, não haverá sobreposição por causa das regex, mas para restaurar com segurança
  placeholders.forEach(({ id, html }) => {
    highlighted = highlighted.replace(id, () => html);
  });

  return highlighted;
}
