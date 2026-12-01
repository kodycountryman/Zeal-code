const path = require('path');
const fs = require('fs');
const Module = require('module');
const ROOT = path.resolve(__dirname, '../..');
global.__DEV__ = false;
const ts = require(ROOT + '/node_modules/typescript');
require.extensions['.ts'] = function (module, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX }, fileName: filename }).outputText;
  module._compile(out, filename);
};
require.extensions['.tsx'] = require.extensions['.ts'];
const orig = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith('@/')) request = path.join(ROOT, request.slice(2));
  return orig.call(this, request, parent, ...rest);
};
module.exports = { ROOT, require: (p) => require(path.join(ROOT, p)) };
if (require.main === module) {
  const eng = require(ROOT + '/services/workoutEngine.ts');
  console.log(Object.keys(eng).slice(0, 12));
}
