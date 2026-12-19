// scripts/db-version.mjs
import fs from "node:fs";
import crypto from "node:crypto";

// ADD MORE DATABASES HERE: key = name used in loadDb("<key>")
const DATABASES = {
  questions: "questions.db",
  lessons: "lessons.db",       // <-- second database
  dictionary: "dictionary.db",
};

const out = {};

for (const [name, file] of Object.entries(DATABASES)) {
  const path = `public/db/${file}`;
  if (!fs.existsSync(path)) continue;

  const buf = fs.readFileSync(path);
  out[name] = {
    file,
    size: buf.length,
    // version changes only when the file content changes
    version: crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12),
  };
}

fs.writeFileSync("public/db/db-version.json", JSON.stringify(out, null, 2));
console.log("db-version.json", out);