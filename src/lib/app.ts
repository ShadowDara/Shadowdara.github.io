import { set, del, values, createStore } from "idb-keyval";
import { parseFile, parsePaste, type Chat } from "./parse";
import { render } from "./markdown";

const store = createStore("chat-archiv", "chats");
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const list = $("#list"), view = $("#view"), status = $("#status");
const search = $<HTMLInputElement>("#search"), input = $<HTMLInputElement>("#file");
const emptyView = view.innerHTML;

let chats: Chat[] = [];
let current = "";
const haystack = new Map<string, string>();

function el(tag: string, text = "", cls = "") {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}

// Alle Wörter müssen vorkommen; "in Anführungszeichen" sucht die exakte Phrase.
const terms = () =>
  [...search.value.toLowerCase().matchAll(/"([^"]+)"|([^\s"]+)/g)].map((m) => m[1] ?? m[2]);

function highlight(root: HTMLElement, words: string[]) {
  if (!words.length) return;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (!n.parentElement?.closest(".katex")) nodes.push(n);
  }
  for (const node of nodes) {
    const parts = node.data.split(re);
    if (parts.length > 1) node.replaceWith(...parts.map((p, i) => (i % 2 ? el("mark", p) : p)));
  }
}

function renderList() {
  const words = terms();
  const hits = chats.filter((c) => words.every((w) => haystack.get(c.id)!.includes(w)));
  list.replaceChildren(...hits.map((c) => {
    const button = el("button", "", c.id === current ? "active" : "");
    button.append(el("strong", c.title));
    if (c.date) button.append(el("time", new Date(c.date).toLocaleDateString("de-DE")));
    const text = c.messages.map((m) => m.text).join(" ");
    const at = words.length ? text.toLowerCase().indexOf(words[0]) : -1;
    if (at >= 0) button.append(el("span", "…" + text.slice(Math.max(0, at - 40), at + 80) + "…"));
    highlight(button, words);
    button.onclick = () => show(c);
    const li = el("li");
    li.append(button);
    return li;
  }));
  status.textContent = `${hits.length} von ${chats.length} Chats`;
}

const mobile = matchMedia("(max-width: 700px)");

// Auf dem Handy wechselt die Ansicht; die Zurück-Geste führt wieder zur Liste.
function show(chat: Chat) {
  if (mobile.matches && !document.body.classList.contains("reading")) {
    history.pushState({ reading: true }, "");
    document.body.classList.add("reading");
  }
  open(chat);
}
window.onpopstate = () => document.body.classList.toggle("reading", !!history.state?.reading);

function open(chat: Chat) {
  current = chat.id;
  const remove = el("button", "Chat löschen", "delete");
  remove.onclick = async () => {
    if (!confirm(`„${chat.title}“ aus dem Archiv löschen?`)) return;
    await del(chat.id, store);
    current = "";
    if (history.state?.reading) history.back();
    view.innerHTML = emptyView;
    await load();
  };
  const messages = chat.messages.map((m) => {
    const section = el("section", "", m.role);
    section.setAttribute("aria-label", m.role === "user" ? "Du" : "ChatGPT");
    section.innerHTML = render(m.text);
    return section;
  });
  const back = el("button", "Zurück zur Liste", "back");
  back.onclick = () => history.back();
  view.replaceChildren(back, el("h2", chat.title), remove, ...messages);
  highlight(view, terms());
  view.scrollTop = 0;
  view.querySelector("mark")?.scrollIntoView({ block: "center" });
  renderList();
}

async function load() {
  chats = (await values<Chat>(store)).sort((a, b) => b.date - a.date);
  haystack.clear();
  for (const c of chats)
    haystack.set(c.id, [c.title, ...c.messages.map((m) => m.text)].join("\n").toLowerCase());
  renderList();
}

async function importFiles(files: FileList) {
  const errors: string[] = [];
  for (const file of files) {
    status.textContent = `Importiere ${file.name} …`;
    try {
      for (const chat of await parseFile(file)) await set(chat.id, chat, store);
    } catch (e) {
      errors.push(`${file.name}: ${(e as Error).message}`);
    }
  }
  await load();
  if (errors.length) status.textContent = "Nicht importiert: " + errors.join("; ");
}

const paste = $<HTMLTextAreaElement>("#paste"), pasteTitle = $<HTMLInputElement>("#paste-title");
$("#paste-save").onclick = async () => {
  const found = parsePaste(paste.value, pasteTitle.value);
  if (!found.length) {
    status.textContent = "Füge zuerst Text in das Feld ein.";
    return;
  }
  try {
    for (const chat of found) await set(chat.id, chat, store);
  } catch {
    status.textContent = "Speichern fehlgeschlagen. Dein Text steht noch im Feld.";
    return;
  }
  paste.value = pasteTitle.value = "";
  $<HTMLDetailsElement>("#pastebox").open = false;
  search.value = "";
  await load();
  show(found[0]);
};

input.onchange = async () => {
  await importFiles(input.files!);
  input.value = "";
};
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  if (e.dataTransfer?.files.length) importFiles(e.dataTransfer.files);
};
let timer: number;
search.oninput = () => {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    renderList();
    const chat = chats.find((c) => c.id === current);
    if (chat) open(chat);
  }, 200);
};

load().catch(() => (status.textContent = "Der Browserspeicher ist nicht verfügbar."));
navigator.storage?.persist?.();
