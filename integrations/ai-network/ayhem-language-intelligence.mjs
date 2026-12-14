/**
 * AYHEM language and dialect intelligence.
 * Conservative, deterministic heuristics: confidence is a signal, not a claim
 * of universal language coverage. No message is stored or transmitted here.
 */
const DIALECT_RULES = [
  { dialect:"ar-TN", label:"Tunisian Arabic", words:/(?<![\p{L}])(?:برشا|باهي|شنوة|شنوّة|علاش|توا|نحب|نحبو|قداش|ويناش|يعيشك|يعطيك الصحة|موش|مانيش|هكة|هكا)(?![\p{L}])/u },
  { dialect:"ar-DZ", label:"Algerian Arabic", words:/(?<![\p{L}])(?:واش|بزاف|راني|ماشي|صحا|درك|علاه|كيفاش)(?![\p{L}])/u },
  { dialect:"ar-MA", label:"Moroccan Arabic", words:/(?<![\p{L}])(?:بزاف|واخا|ديال|شنو|دابا|بغيت|مزيان|علاش)(?![\p{L}])/u },
  { dialect:"ar-EG", label:"Egyptian Arabic", words:/(?<![\p{L}])(?:عايز|عاوز|إزاي|ازاي|ليه|كده|دلوقتي|مش|أوي|اوي)(?![\p{L}])/u },
  { dialect:"ar-LEV", label:"Levantine Arabic", words:/(?<![\p{L}])(?:شو|ليش|هيك|هلق|هلأ|بدي|بدّي|كتير|منيح)(?![\p{L}])/u },
  { dialect:"ar-GULF", label:"Gulf Arabic", words:/(?<![\p{L}])(?:شلون|وش|أبي|ابي|وايد|زين|الحين|مب|يا هلا)(?![\p{L}])/u },
];
const LANGUAGE_RULES = [
  { language:"zh", pattern:/[\u3400-\u9fff]/u, weight:0.96 },
  { language:"ja", pattern:/[\u3040-\u30ff]/u, weight:0.98 },
  { language:"ko", pattern:/[\uac00-\ud7af]/u, weight:0.98 },
  { language:"ru", pattern:/[\u0400-\u04ff]/u, weight:0.96 },
  { language:"hi", pattern:/[\u0900-\u097f]/u, weight:0.96 },
  { language:"ar", pattern:/[\u0600-\u06ff]/u, weight:0.78 },
  { language:"el", pattern:/[\u0370-\u03ff]/u, weight:0.96 },
  { language:"he", pattern:/[\u0590-\u05ff]/u, weight:0.96 },
];
const LATIN_HINTS = [
  ["fr",/\b(?:bonjour|merci|pourquoi|comment|avec|je suis|est-ce|vous|nous|ça|c'est)\b/iu],
  ["es",/\b(?:hola|gracias|cómo|porque|quiero|estoy|para|buenos|buenas)\b/iu],
  ["de",/\b(?:hallo|danke|warum|bitte|ich|nicht|und|ist|wie)\b/iu],
  ["it",/\b(?:ciao|grazie|perché|come|voglio|sono|buongiorno)\b/iu],
  ["pt",/\b(?:olá|obrigado|obrigada|como|você|porque|quero|não)\b/iu],
  ["tr",/\b(?:merhaba|teşekkür|nasıl|neden|istiyorum|değil|lütfen)\b/iu],
  ["en",/\b(?:the|and|you|what|how|why|please|hello|thanks|with|for)\b/iu],
];
export function detectAyhemExplicitLanguagePreference(input){
  const value=typeof input==="string"?normalize(input).replace(/\\s+/gu,""):"";
  if(!value)return null;
  const rules=[
    ["ar",/^(?:كلمنيبالعربية|تحدثبالعربية|باللغةالعربية|بالعربية|عربي|العربية|speakarabic)$/u],
    ["en",/^(?:كلمنيبالانجليزية|تحدثبالانجليزية|باللغةالانجليزية|بالانجليزية|انجليزي|الانجليزية|speakenglish|inenglish)$/u],
    ["fr",/^(?:كلمنيبالفرنسية|تحدثبالفرنسية|باللغةالفرنسية|بالفرنسية|فرنسي|الفرنسية|speakfrench|infrench)$/u],
    ["it",/^(?:كلمنيبالايطالية|تحدثبالايطالية|باللغةالايطالية|بالايطالية|ايطالي|ايطالية|الايطالية|speakitalian|initalian)$/u],
    ["ru",/^(?:كلمنيبالروسية|تحدثبالروسية|باللغةالروسية|بالروسية|روسي|روسية|الروسية|speakrussian|inrussian)$/u],
    ["es",/^(?:كلمنيبالاسبانية|تحدثبالاسبانية|باللغةالاسبانية|بالاسبانية|اسباني|اسبانية|الاسبانية|speakspanish|inspanish)$/u],
    ["de",/^(?:كلمنيبالالمانية|تحدثبالالمانية|باللغةالالمانية|بالالمانية|الماني|المانية|الالمانية|speakgerman|ingerman)$/u],
    ["pt",/^(?:كلمنيبالبرتغالية|تحدثبالبرتغالية|باللغةالبرتغالية|بالبرتغالية|برتغالي|برتغالية|البرتغالية|speakportuguese|inportuguese)$/u],
    ["tr",/^(?:كلمنيبالتركية|تحدثبالتركية|باللغةالتركية|بالتركية|تركي|تركية|التركية|speak turkish|inturkish)$/u],
    ["ja",/^(?:كلمنيباليابانية|تحدثباليابانية|باليابانية|ياباني|يابانية|اليابانية|speakjapanese|injapanese)$/u],
    ["zh",/^(?:كلمنيبالصينية|تحدثبالصينية|بالصينية|صيني|صينية|الصينية|speakchinese|inchinese)$/u],
    ["ko",/^(?:كلمنيبالكورية|تحدثبالكورية|بالكورية|كوري|كورية|الكورية|speakkorean|inkorean)$/u],
    ["hi",/^(?:كلمنيبالهندية|تحدثبالهندية|باللغةالهندية|بالهندية|هندي|هندية|الهندية|speakhindi|inhindi)$/u],
    ["fa",/^(?:كلمنيبالفارسية|تحدثبالفارسية|باللغةالفارسية|بالفارسية|فارسي|فارسية|الفارسية|speakpersian|inpersian)$/u],
  ];
  const found=rules.find(([,pattern])=>pattern.test(value));
  return found?Object.freeze({language:found[0],dialect:found[0],confidence:0.99,method:"explicit-language-request"}):null;
}
function normalize(value){return value.normalize("NFKC").toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/gu,"").replace(/[أإآ]/gu,"ا").replace(/\s+/gu," ").trim();}
export function detectAyhemLanguage(input, previousProfile = null){
  const text=typeof input==="string"?input.trim():"";
  if(!text) return Object.freeze({language:"und",dialect:"und",confidence:0,method:"empty"});
  const explicit=detectAyhemExplicitLanguagePreference(text);
  if(explicit) return explicit;
  if(previousProfile?.method==="explicit-language-request" && previousProfile.language && previousProfile.language!=="und") {
    return Object.freeze({...previousProfile,method:"conversation-language-preference"});
  }
  const normalized=normalize(text);
  const arabicDialect=DIALECT_RULES.map(rule=>({rule,hits:(normalized.match(new RegExp(rule.words.source,"gu"))||[]).length})).sort((x,y)=>y.hits-x.hits)[0];
  if(arabicDialect?.hits>0) return Object.freeze({language:"ar",dialect:arabicDialect.rule.dialect,confidence:Math.min(0.97,0.76+arabicDialect.hits*0.07),method:"lexical-heuristic"});
  if(/[\u0600-\u06ff]/u.test(text)) return Object.freeze({language:"ar",dialect:"ar-und",confidence:0.92,method:"arabic-script-default"});
  const script=LANGUAGE_RULES.find(rule=>rule.pattern.test(text));
  if(script) return Object.freeze({language:script.language,dialect:script.language,confidence:script.weight,method:"script-heuristic"});
  const latin=LATIN_HINTS.map(([language,pattern])=>({language,hits:(normalized.match(new RegExp(pattern.source,"giu"))||[]).length})).sort((x,y)=>y.hits-x.hits)[0];
  if(latin?.hits>0) return Object.freeze({language:latin.language,dialect:latin.language,confidence:Math.min(0.88,0.58+latin.hits*0.08),method:"lexical-heuristic"});
  if(previousProfile?.language && previousProfile.language!=="und") return Object.freeze({language:previousProfile.language,dialect:previousProfile.dialect||previousProfile.language,confidence:Math.min(0.78,Number(previousProfile.confidence)||0.65),method:"conversation-context"});
  return Object.freeze({language:"und",dialect:"und",confidence:0.2,method:"insufficient-signal"});
}
export function buildAyhemLanguageContext(profile){
  const p=profile&&typeof profile==="object"?profile:{language:"und",dialect:"und",confidence:0};
  const certain=Number(p.confidence)>=0.72&&p.language!=="und";
  return [
    "[AYHEM LANGUAGE PROFILE]",
    "Detected language: "+(p.language||"und"),
    "Detected dialect: "+(p.dialect||"und"),
    "Detection confidence: "+(Number(p.confidence)||0).toFixed(2),
    "Instruction: "+(certain?"Reply naturally in the detected language and dialect when appropriate.":"Language is uncertain; use a clear, neutral language matching the strongest available cues, and ask one concise clarification only if needed."),
    "Urdu is not supported by AYHEM; never choose Urdu as a response language. Treat Arabic-script input as Arabic unless the user explicitly requests another supported language.",
    "Do not claim perfect dialect identification. Preserve the user's meaning and do not imitate stereotypes.",
  ].join("\n");
}
export function buildAyhemUniversalInstructionPrompt({task,language="und",dialect="und",context="",constraints=[],output="text"}={}){
  return ["[AYHEM UNIVERSAL INSTRUCTION]","Task: "+String(task||"").slice(0,2000),"Language: "+language,"Dialect: "+dialect,"Context: "+String(context||"").slice(0,4000),"Constraints: "+(Array.isArray(constraints)?constraints.slice(0,20).join("; "):""),"Output: "+output].join("\n");
}
