import {readFileSync,existsSync} from "node:fs";
import assert from "node:assert/strict";
const html=readFileSync("dist/index.html","utf8"),sw=readFileSync("dist/sw.js","utf8");
for(const p of new Set((html+"\n"+sw).match(/\.\/assets\/[^"'\s]+/g)||[]))assert.ok(existsSync("dist/"+p.slice(2)),p+" missing");
const script=html.match(/src="\.\/(assets\/[^"]+\.js)"/)?.[1];assert.ok(script);const code=readFileSync("dist/"+script,"utf8");for(const label of ["Andamento carico massimo","Mostra altri","Progressi per esercizio"])assert.ok(code.includes(label),label);
console.log("Build references and progress markers OK");
