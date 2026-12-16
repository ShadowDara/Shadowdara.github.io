import { unzipSync, strFromU8 } from "fflate";

export type Message = { role: "user" | "assistant"; text: string };
export type Chat = { id: string; title: string; date: number; messages: Message[] };

function fromConversation(c: any): Chat | null {
  const messages: Message[] = [];
  const seen = new Set<string>();
  // Vom aktuellen Knoten rückwärts: so landet nur der sichtbare Zweig im Archiv.
  let id: string | undefined = c.current_node ?? Object.keys(c.mapping ?? {}).at(-1);
  while (id && !seen.has(id)) {
    seen.add(id);
    const node = c.mapping?.[id];
    const m = node?.message;
    const role = m?.author?.role;
    if ((role === "user" || role === "assistant") && !m.metadata?.is_visually_hidden_from_conversation
        && ["text", "multimodal_text"].includes(m.content?.content_type)) {
      const text = (m.content.parts ?? [])
        .filter((p: unknown) => typeof p === "string")
        .join("\n")
        .replace(/\uE200[^\uE201]*\uE201/g, "") // interne Quellen-Marker
        .trim();
      if (text) messages.unshift({ role, text });
    }
    id = node?.parent;
  }
  if (!messages.length) return null;
  return {
    id: c.conversation_id ?? c.id ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
    title: c.title || "Ohne Titel",
    date: (c.create_time ?? 0) * 1000,
    messages,
  };
}

// Prüft Einträge aus einem Backup, damit eine kaputte Datei das Archiv nicht lahmlegt.
const isChat = (c: any): c is Chat =>
  typeof c?.id === "string" && typeof c.title === "string" && typeof c.date === "number" &&
  Array.isArray(c.messages) &&
  c.messages.every((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m.text === "string");

function fromJson(raw: string): Chat[] {
  const data = JSON.parse(raw);
  if (data?.app === "chat-archiv") {
    if (!Array.isArray(data.chats) || !data.chats.every(isChat)) throw new Error("Das Backup ist beschädigt");
    return data.chats;
  }
  const list = Array.isArray(data) ? data : [data];
  if (!list.some((c) => c?.mapping)) throw new Error("Keine ChatGPT-Konversationen gefunden");
  return list.map(fromConversation).filter((c): c is Chat => c !== null);
}

// Zeilen wie "Du:", "ChatGPT:" oder "You said:" trennen die Nachrichten.
const SPEAKER = /^(?:#+ )?(?:\*\*)?(Du|Ich|You|User|ChatGPT|Assistant)(?: said| hast gesagt| sagte)?(?::\*\*|\*\*:|:)[ \t]*/im;

export function parsePaste(raw: string, title: string): Chat[] {
  if (/^\s*[[{]/.test(raw)) {
    try { return fromJson(raw); } catch { /* kein Export, also normaler Text */ }
  }
  const [intro, ...parts] = raw.split(new RegExp(SPEAKER.source, "gim"));
  const messages: Message[] = [];
  if (intro.trim()) messages.push({ role: "assistant", text: intro.trim() });
  for (let i = 0; i < parts.length; i += 2) {
    const text = parts[i + 1].trim();
    if (text) messages.push({ role: /chatgpt|assistant/i.test(parts[i]) ? "assistant" : "user", text });
  }
  if (!messages.length) return [];
  const first = messages[0].text.split("\n")[0].replace(/^#+ /, "").slice(0, 60);
  return [{ id: "paste:" + Date.now().toString(36) + Math.random().toString(36).slice(2), title: title.trim() || first, date: Date.now(), messages }];
}

export async function parseFile(file: File): Promise<Chat[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".zip")) {
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => /(^|\/)conversations(-\d+)?\.json$/.test(f.name),
    });
    const contents = Object.values(files);
    if (!contents.length) throw new Error("Im ZIP fehlt conversations.json");
    return contents.flatMap((bytes) => fromJson(strFromU8(bytes)));
  }
  const raw = await file.text();
  if (name.endsWith(".json")) return fromJson(raw);
  return [{
    // Gleicher Dateiname ersetzt den früheren Import.
    id: "file:" + file.name,
    title: file.name.replace(/\.(md|txt)$/i, ""),
    date: file.lastModified,
    messages: [{ role: "assistant", text: raw }],
  }];
}
