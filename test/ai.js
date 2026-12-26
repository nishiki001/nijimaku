// Runs the word-matching model in Node, using the extension's own tokenizer. MODEL_DIR holds the two files from lib/model.js.
const fs = require("fs"), path = require("path"), M = require("../extension/lib/model.js");
module.exports = async dir => {
  const ort = require("onnxruntime-node"), wp = M.wordPiece(JSON.parse(fs.readFileSync(path.join(dir, "tokenizer.json"), "utf8")).model.vocab);
  const net = await ort.InferenceSession.create(path.join(dir, "onnx/model_quantized.onnx"));
  const run = async ids => {
    const t = f => new ort.Tensor("int64", BigInt64Array.from(ids, f), [1, ids.length]);
    const h = (await net.run({ input_ids: t(x => BigInt(x)), attention_mask: t(() => 1n) })).last_hidden_state; return [h.data, h.dims[2]];
  };
  return tokens => M.embed(tokens, wp.encode, wp.special, run);
};
