import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const source=fs.readFileSync("maria.js","utf8"),start=source.indexOf("function russianTileNumber"),end=source.indexOf("// End speech-only normalization.");
assert(start>=0&&end>start);
const ctx={};vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
const n=ctx.normalizeTileSpeech;
const tests=[
["600×600","шестьсот на шестьсот миллиметров"],
["1200 × 600 мм","тысяча двести на шестьсот миллиметров"],
["1200х200","тысяча двести на двести миллиметров"],
["1200 X 200 MM","тысяча двести на двести миллиметров"],
["1 200 х 600 мм","тысяча двести на шестьсот миллиметров"],
["1\u00a0200х600","тысяча двести на шестьсот миллиметров"],
["1200×600×11 мм","тысяча двести на шестьсот миллиметров, толщиной одиннадцать миллиметров"],
["600 x 600 x 8","шестьсот на шестьсот миллиметров, толщиной восемь миллиметров"],
["600×600 миллиметров","шестьсот на шестьсот миллиметров"],
["Цена 1200 рублей, количество 600 шт., площадь 12 м².","Цена 1200 рублей, количество 600 шт., площадь 12 м²."],
["600×600 руб.","600×600 руб."],
["1200 × 600 м²","1200 × 600 м²"],
["1200x600шт","1200x600шт"],
["1200x600×1100 мм","1200x600×1100 мм"],
["AA1200X600P и AA120101T","AA1200X600P и AA120101T"],
["Размер комнаты 3 × 4 м","Размер комнаты 3 × 4 м"],
["1.200×600; 1200×600,5","1.200×600; 1200×600,5"],
["7000x600","7000x600"],
["Габариты 600 × 600 см","Габариты 600 × 600 см"],
["600×600, 1200×600 и 1200х200.","шестьсот на шестьсот миллиметров, тысяча двести на шестьсот миллиметров и тысяча двести на двести миллиметров."]
];
for(const [input,expected] of tests){assert.equal(n(input),expected,input);assert.equal(n(expected),expected,"idempotent "+input)}
assert.equal(ctx.spokenProductName({name:"Travertino White AA120101T"}),"Travertino White");
assert.equal(ctx.spokenProductName({name:"AA120101T"}),"AA120101T");
assert.equal(ctx.prepareTileSpeech("Bari Белый 1200×600 мм"),"Bari Белый тысяча двести на шестьсот миллиметров");
console.log("DIMENSION_SPEECH_UNIT_PASS",tests.length+3);
