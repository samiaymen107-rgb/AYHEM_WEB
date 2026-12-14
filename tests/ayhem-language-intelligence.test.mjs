import test from "node:test";
import assert from "node:assert/strict";
import { detectAyhemLanguage, buildAyhemLanguageContext, buildAyhemUniversalInstructionPrompt } from "../integrations/ai-network/ayhem-language-intelligence.mjs";

test("detects Tunisian Arabic with a dialect signal",()=>{
  const result=detectAyhemLanguage("شنوة تحب نعمل توا؟");
  assert.equal(result.language,"ar");
  assert.equal(result.dialect,"ar-TN");
  assert.ok(result.confidence>=0.72);
});
test("detects English and does not invent a dialect",()=>{
  const result=detectAyhemLanguage("Hello, how are you today?");
  assert.equal(result.language,"en");
  assert.equal(result.dialect,"en");
});
test("detects Japanese from script",()=>{
  assert.equal(detectAyhemLanguage("こんにちは").language,"ja");
});
test("returns unknown for empty or low-signal text",()=>{
  assert.equal(detectAyhemLanguage("").language,"und");
  assert.equal(detectAyhemLanguage("12345").dialect,"und");
});
test("language context gives a cautious instruction for uncertain input",()=>{
  assert.match(buildAyhemLanguageContext({language:"und",dialect:"und",confidence:0.2}),/uncertain/i);
});
test("universal instruction builder bounds task and context",()=>{
  const prompt=buildAyhemUniversalInstructionPrompt({task:"generate",language:"en",dialect:"en-GB",context:"context",constraints:["safe"],output:"code"});
  assert.match(prompt,/en-GB/);
  assert.match(prompt,/Output: code/);
});

test("Arabic script always resolves to Arabic and Urdu is not a supported output",()=>{
  assert.equal(detectAyhemLanguage("أنا اسمي أيمن").language,"ar");
  assert.equal(detectAyhemLanguage("من أنت ومن مطورك؟").language,"ar");
  assert.equal(detectAyhemLanguage("ايمن سامي").language,"ar");
  assert.notEqual(detectAyhemLanguage("آپ کا نام ایمن ہے").language,"ur");
});
test("ambiguous short messages retain the previous conversation language",()=>{
  const previous=detectAyhemLanguage("أنا أتحدث بالعربية");
  assert.equal(detectAyhemLanguage("???",previous).language,"ar");
});

test("language instruction explicitly excludes Urdu",()=>{
  const prompt=buildAyhemLanguageContext({language:"ar",dialect:"ar-und",confidence:0.92});
  assert.match(prompt,/Urdu is not supported/);
});

test("Arabic language-name commands explicitly switch the response language",()=>{
  assert.equal(detectAyhemLanguage("ايطالي").language,"it");
  assert.equal(detectAyhemLanguage("روسي").language,"ru");
  assert.equal(detectAyhemLanguage("كلمني بالفرنسية").language,"fr");
});
test("an explicit language preference persists across Arabic follow-up messages until changed",()=>{
  const italian=detectAyhemLanguage("ايطالي");
  assert.equal(italian.method,"explicit-language-request");
  assert.equal(detectAyhemLanguage("كيف حالك؟",italian).language,"it");
  const russian=detectAyhemLanguage("روسي",italian);
  assert.equal(russian.language,"ru");
  assert.equal(detectAyhemLanguage("كيف حالك؟",russian).language,"ru");
});
