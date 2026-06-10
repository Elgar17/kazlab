// 把 piper 模型 *.onnx.json 中的 phoneme_id_map 转换为 sherpa-onnx 使用的 tokens.txt
// 用法: node gen-tokens.js <model.onnx.json> <tokens.txt>
const fs = require("fs");

const [, , src, dst] = process.argv;
if (!src || !dst) {
  console.error("Usage: node gen-tokens.js <model.onnx.json> <tokens.txt>");
  process.exit(1);
}

const json = JSON.parse(fs.readFileSync(src, "utf8"));
const map = json.phoneme_id_map;
const rows = [];
for (const [sym, ids] of Object.entries(map)) {
  // 取第一个 id (piper 的 phoneme_id_map 每个 symbol 通常对应一个 id)
  rows.push(`${sym} ${ids[0]}`);
}
// sherpa-onnx 期望按 id 排序; 不强制但稳妥
rows.sort((a, b) => {
  const ai = Number(a.slice(a.lastIndexOf(" ") + 1));
  const bi = Number(b.slice(b.lastIndexOf(" ") + 1));
  return ai - bi;
});
fs.writeFileSync(dst, rows.join("\n") + "\n");
console.log(`wrote ${rows.length} tokens -> ${dst}`);
