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
  Object.freeze(["AXIMA","Brisbane серый","1200 × 600 мм","https://ageart.ru/katalog/brisbane-seryy","матовая"]),
  Object.freeze(["AXIMA","Amsterdam коричневый","1200 × 600 мм","https://ageart.ru/katalog/amsterdam-korichnevyy","матовая"]),
  Object.freeze(["AXIMA","Bergen светло-кофейный","200 × 1200 мм","https://ageart.ru/katalog/bergen-svetlo-kofeynyy","матовая"]),
  Object.freeze(["AXIMA","Bergen светло-бежевый","200 × 1200 мм","https://ageart.ru/katalog/amsterdam-svetlo-bezhevyy-1710921538-1710921538","матовая"]),
  Object.freeze(["AXIMA","Geneva бежевая","200 × 1200 мм","https://ageart.ru/katalog/geneva-bezhevaya","матовая"]),
  Object.freeze(["AXIMA","Geneva светло-серая","200 × 1200 мм","https://ageart.ru/katalog/geneva-svetlo-seraya","матовая"]),
  Object.freeze(["AGE ART","Azul Fantastico АА120913Р","1200 × 600 мм","https://ageart.ru/katalog/azul-fantastico","полированная"]),
  Object.freeze(["AGE ART","Travertino Ivory AA120102T","1200 × 600 мм","https://ageart.ru/katalog/travertino-ivory-aa120102t","матовая"]),
  Object.freeze(["AGE ART","Statuario Plus AA120903P","1200 × 600 мм","https://ageart.ru/katalog/statuario-aa120903p","полированная"])
 ]);
 function verified(product){
  if(!product||typeof product!=="object")return null;
  const row=facts.find(r=>r[0]===product.brand&&r[1]===product.name&&r[2]===product.format&&r[3]===product.source);
  return row?row[4]:null;
 }
 window.MariaFinishEvidence=Object.freeze({verified});
})();
