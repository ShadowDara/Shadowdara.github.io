import { marked } from "marked";
import DOMPurify from "dompurify";
import katex from "katex";

// Code zuerst matchen, damit Formelzeichen darin unangetastet bleiben.
const TOKEN = /(```[\s\S]*?```|`[^`\n]*`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;

export function render(text: string): string {
  const math: string[] = [];
  const safe = text.replace(TOKEN, (match, code, dollars, block, inline) => {
    if (code) return match;
    const html = katex.renderToString(dollars ?? block ?? inline, {
      displayMode: inline === undefined,
      throwOnError: false,
    });
    return `@@MATH${math.push(html) - 1}@@`;
  });
  // Keine Bilder: importierte Chats sollen nichts aus dem Netz nachladen.
  const html = DOMPurify.sanitize(marked.parse(safe, { async: false }), {
    FORBID_TAGS: ["img", "style", "form", "video", "audio", "source"],
    FORBID_ATTR: ["style"],
  });
  return html.replace(/@@MATH(\d+)@@/g, (m, i) => math[+i] ?? m);
}
