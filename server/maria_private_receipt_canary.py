"""Offline private-only receipt validator. It never calls a provider or starts a listener.

An operator must read the original native helper receipt from a trusted source and
pin its exact digest and job ID independently. Never accept claims of cost, call
count or provenance from model text. The receipt adapter deliberately accepts
only the reviewed fixture schema; unknown native envelope formats must be
mapped from trusted observable fields by a separate reviewed adapter.
"""
from dataclasses import dataclass
import hashlib
import json
import re
from maria_grounded_dialogue import GroundedMariaDialogue,Product,TrustedContext,fallback,codes_for,SYSTEM_CONTRACT

CATALOG_VERSION="c7c5800ca773b3c47cf7b0914c6e5037c56050bf"
MODEL_ID="GigaChat/GigaChat-4-708B-A41"
QUESTION="Для стен небольшой светлой ванной хочу бежевый камень или мрамор формата 1500×750. Что из этих трёх посоветуешь первым? Пока не выбирай за меня"
PRODUCTS=(
 Product("AGE ART|AA157002DS","AGE ART AA157002DS (серый камень)","1500 × 750 мм","конфликт: локальный каталог полированная, официальная карточка матовая",True,False,True),
 Product("AGE ART|AA157001DS","AGE ART AA157001DS (бежевый натуральный камень, мрамор)","1500 × 750 мм","конфликт: локальный каталог полированная, официальная карточка матовая",True,False,True),
 Product("AGE ART|Palissandro Bronze AA120702P","AGE ART Palissandro Bronze AA120702P","1200 × 600 мм","полированная",True,False,False),
)
SOURCE_EVIDENCE={
 PRODUCTS[0].id:{"product_source":"https://ageart.ru/katalog/aa157001ds","actual_article":"AA157002DS","numeric_code":"101736","format_mm":[1500,750,10],"official_finish":"матовая","local_finish":"полированная","photo":"assets/tile-surfaces/f2e284b14be9b13d.jpg","photo_sha256":"f2e284b14be9b13df54b8f52bc37c537a0d434dde2123e6773b313ef8040aaa2","reviewed_faces":1},
 PRODUCTS[1].id:{"product_source":"https://ageart.ru/katalog/aa157002ds","actual_article":"AA157001DS","numeric_code":"101737","format_mm":[1500,750,10],"official_finish":"матовая","local_finish":"полированная","photo":"assets/tile-surfaces/a99c14f73eae913c.jpg","photo_sha256":"a99c14f73eae913cf0a6ed2b98ce075b4e2606bcfd3e58b9580d7a0889d113b6","reviewed_faces":2},
 PRODUCTS[2].id:{"product_source":"https://ageart.ru/katalog/palissandro-bronze-aa120702p-1200-600","actual_article":"AA120702P","format_mm":[1200,600,11],"photo":"assets/tile-surfaces/e8f01655859e3dc9.jpg"},
}
CATALOG_FILES={
 "data/official-china-catalog.json":"cdcd9699f1b5813ab335d9881645dba476bdb617",
 "data/tile-gallery-reviewed.json":"773ff355a488a3823ede5551e76f90b8504dd61a",
 "data/tile-surface-gallery.json":"cdf764dce159c7282fa90012236a6ff946f5fa54",
}
CTX=TrustedContext(CATALOG_VERSION,"wall",tuple(p.id for p in PRODUCTS))
SCHEMA={"type":"object","additionalProperties":False,"required":["intent","product_ids","reason_codes","question"],
 "properties":{"intent":{"enum":["recommend","compare","clarify"]},"product_ids":{"type":"array","maxItems":2,"uniqueItems":True,"items":{"enum":list(CTX.shortlist)}},"reason_codes":{"type":"array","maxItems":2,"uniqueItems":True,"items":{"enum":["photo_exact","format_known","polished_catalog"]}},"question":{"enum":["preview","compare","surface","preference"]}}}
def digest(b):return hashlib.sha256(b).hexdigest()
def request_fixture():
 return {"system":SYSTEM_CONTRACT+" Ответь только JSON. Источники конфликтуют по отделке двух артикулов: не заявляй её. Пользователь просит рекомендацию, никаких действий.",
         "question":QUESTION,"surface":CTX.surface,"catalog_version":CATALOG_VERSION,
         "products":[{"id":p.id,"label":p.label,"format":p.format,"surface":p.surface,"allowed_reason_codes":sorted(codes_for(p))} for p in PRODUCTS],
         "response_schema":SCHEMA,"max_output_json_bytes":2048,"max_model_tokens":256,"tools":[]}
def canonical_bytes(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode("utf-8")
FIXTURE_SHA256=digest(canonical_bytes(request_fixture()))
@dataclass(frozen=True)
class TrustedNativeObservation:
 # Must be populated by independent operator receipt inspection, never model content.
 receipt_sha256:str
 native_job_id:str
 model_id:str
 api_calls:int
 catalog_price_zero:bool
 owner_only:bool
 exact_input_verified:bool
 output_sha256:str
 # billed amount must be reported separately if it was actually returned; catalog price is not billing proof.
 billed_amount:str|None=None
def validate_private_receipt(native_bytes,raw_output,observation,*,fixture_test=False):
 if not isinstance(observation,TrustedNativeObservation):return fallback("missing_trusted_observation")
 if not isinstance(native_bytes,bytes) or len(native_bytes)>100000 or not isinstance(raw_output,str):return fallback("invalid_receipt")
 if digest(native_bytes)!=observation.receipt_sha256 or digest(raw_output.encode("utf-8"))!=observation.output_sha256:return fallback("receipt_digest_mismatch")
 if not isinstance(observation.native_job_id,str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{4,160}",observation.native_job_id):return fallback("invalid_job_id")
 if observation.model_id!=MODEL_ID or type(observation.api_calls) is not int or observation.api_calls!=1:return fallback("unexpected_provider_or_calls")
 if observation.catalog_price_zero is not True or observation.owner_only is not True or observation.exact_input_verified is not True:return fallback("unverified_private_scope_or_cost")
 if observation.billed_amount not in (None,"0","0.0","0.00"):return fallback("unexpected_billing")
 gateway=GroundedMariaDialogue(CATALOG_VERSION,PRODUCTS)
 allowed=gateway._trusted_ids(CTX)
 if allowed is None:return fallback("invalid_context")
 d=gateway._validate(raw_output,allowed)
 if d is None:return fallback("invalid_model_output")
 rendered=gateway._render(d,CTX)
 rendered.update({"mode":"offline_fixture" if fixture_test else "validated_private_native_result","receipt_sha256":observation.receipt_sha256,"native_job_id":observation.native_job_id,"actual_provider_call_verified_by_operator":not fixture_test,"catalog_price_zero_verified_by_operator":not fixture_test,"actual_billing_reported":observation.billed_amount is not None,"fixture_sha256":FIXTURE_SHA256,
 "customer_public_use":False,"source_evidence":{k:SOURCE_EVIDENCE[k] for k in d["product_ids"]}})
 return rendered
