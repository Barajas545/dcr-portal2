/* The pictures of a paste or a drop, for every place that takes one (a contact's picture, a project's): its files, or
   its items that are image files; text is never taken. Nothing is opened or sent here. */

const PICTURE_EXT = /\.(jpe?g|png|webp|gif|hei[cf])$/i;
export const isPicture = (f) => !!f && (/^image\//i.test(String(f.type || "")) || PICTURE_EXT.test(String(f.name || "")));

/** The picture files of a DataTransfer (a paste's clipboardData, a drop's dataTransfer). */
export function pictureFiles(dt) {
  if (!dt) return [];
  const out = [];
  Array.prototype.forEach.call(dt.files || [], (f) => { if (isPicture(f)) out.push(f); });
  if (!out.length) {
    Array.prototype.forEach.call(dt.items || [], (it) => {
      if (it && it.kind === "file" && /^image\//i.test(String(it.type || ""))) {
        const f = typeof it.getAsFile === "function" ? it.getAsFile() : null;
        if (f) out.push(f);
      }
    });
  }
  return out;
}

/** May this browser be asked for the clipboard's picture by a button (Ctrl/Cmd+V works everywhere)? */
export function asksClipboard() {
  return typeof navigator !== "undefined" && !!navigator.clipboard && typeof navigator.clipboard.read === "function";
}
/** The clipboard's picture as a file, null when there is none; throws when it cannot be read here. */
export async function clipboardPicture() {
  for (const item of await navigator.clipboard.read()) {
    const type = Array.from(item.types || []).find((t) => /^image\//i.test(t));
    if (type) return new File([await item.getType(type)], "pasted." + (type.split("/")[1].replace(/[^a-z0-9]/gi, "").slice(0, 5) || "png"), { type });
  }
  return null;
}
