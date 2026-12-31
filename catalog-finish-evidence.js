/* Product-specific finish evidence. The original 20 Dec scrape accidentally
 * read the shared navigation filter as the product field. Never trust raw
 * surface values or infer a finish from article suffixes. Entries below are
 * individually checked against product-specific source characteristics. */
(function(){
 "use strict";
 const facts=Object.freeze([
  Object.freeze(["AXIMA","Barcelona кофейная","600 × 600 мм","https://ageart.ru/katalog/barcelona-kofeynaya","матовая"]),
  Object.freeze(["AGE ART Slim","Pure Baby Cream matt C2","1200 × 600 мм","https://ageart.ru/katalog/pure-baby-craem-matt-c2","матовая"]),
  Object.freeze(["AGE ART","Carrara AA60902P","600 × 600 мм","https://ageart.ru/katalog/carrara-aa60902p","полированная"]),
  Object.freeze(["AXIMA","Brisbane серый","1200 × 600 мм","https://ageart.ru/katalog/brisbane-seryy","матовая"])
 ]);
 function verified(product){
  if(!product||typeof product!=="object")return null;
  const row=facts.find(r=>r[0]===product.brand&&r[1]===product.name&&r[2]===product.format&&r[3]===product.source);
  return row?row[4]:null;
 }
 window.MariaFinishEvidence=Object.freeze({verified});
})();
