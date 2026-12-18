import { extractText, getDocumentProxy } from "unpdf";

const path = process.argv[2];
if (!path) {
  console.error("uso: bun scripts/pdf-first-page.ts <archivo.pdf>");
  process.exit(1);
}

const buf = await Bun.file(path).arrayBuffer();
const pdf = await getDocumentProxy(new Uint8Array(buf));
const { text } = await extractText(pdf, { mergePages: false });
console.log(`pages: ${text.length}`);
console.log(text[0]?.slice(0, 600));
