import { getAyhemCoreReply } from "../ayhem-openai-chat/index.ts";

Deno.test("AYHEM identity core: fixed Arabic identity and developer spelling", () => {
  if (getAyhemCoreReply("من أنت؟") !== "أنا أيهم AYHEM، المساعد الرقمي العربي.") {
    throw new Error("identity reply must use the exact official description");
  }
  if (getAyhemCoreReply("من هو مطورك؟") !== "مؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") {
    throw new Error("developer reply must preserve the canonical name");
  }
  if (getAyhemCoreReply("من أسسك؟") !== "مؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") throw new Error("Arabic founder wording must resolve deterministically");
  if (getAyhemCoreReply("من أنت ومن مطورك؟") !== "أنا أيهم AYHEM، المساعد الرقمي العربي، ومؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") throw new Error("combined identity question must resolve in Arabic");
  if (getAyhemCoreReply("من أسسك؟") !== "مؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") {
    throw new Error("founder intent must be deterministic for common Arabic wording");
  }
  if (getAyhemCoreReply("من أنت ومن مطورك؟") !== "أنا أيهم AYHEM، المساعد الرقمي العربي، ومؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") {
    throw new Error("combined identity and developer questions must answer both parts in Arabic");
  }
  if (getAyhemCoreReply("من هوا المؤسس؟") !== "مؤسس ومطوّر مشروع AYHEM هو أيمن سامي - Aymen Sami.") {
    throw new Error("founder variants must resolve to the same canonical answer");
  }
  if (getAyhemCoreReply("مطورك من أي بلد؟") !== "مطور AYHEM، أيمن سامي، من تونس.") {
    throw new Error("developer country must be answered deterministically");
  }
});

Deno.test("AYHEM identity core: canonical product meaning and provider/company distinction", () => {
  const meaning = getAyhemCoreReply("لماذا اسمك أيهم؟") ?? "";
  if (!meaning.includes("الأسد الشجاع") || !meaning.includes("الجبل الشامخ") || meaning.includes("أيّ منهما")) {
    throw new Error("AYHEM name meaning must follow the product identity");
  }
  const groq = getAyhemCoreReply("شركة Groq أين تقع؟") ?? "";
  if (!groq.includes("Mountain View") || !groq.includes("كاليفورنيا")) {
    throw new Error("Groq headquarters must be stated accurately");
  }
  const crocs = getAyhemCoreReply("شركة Crocs أين تقع؟") ?? "";
  if (!crocs.includes("Broomfield") || !crocs.includes("Groq")) {
    throw new Error("Crocs must be distinguished from Groq");
  }
  const location = getAyhemCoreReply("أين أنت؟") ?? "";
  if (location.includes("خوادم AYHEM في Mountain View")) {
    throw new Error("provider headquarters must not be misrepresented as server location");
  }
});

Deno.test("AYHEM language core: greetings and explicit language requests use the requested language", () => {
  if (!(getAyhemCoreReply("hi") ?? "").startsWith("Hi!")) {
    throw new Error("English greeting must not receive an Arabic canned reply");
  }
  if (!(getAyhemCoreReply("bonjour") ?? "").startsWith("Bonjour")) {
    throw new Error("French greeting must be answered in French");
  }
  if (!(getAyhemCoreReply("كلمني بالفرنسية") ?? "").startsWith("Bien sûr")) {
    throw new Error("French language request must receive a French reply");
  }
  if (!(getAyhemCoreReply("كلمني بالهندية") ?? "").includes("हिंदी")) {
    throw new Error("Hindi language request must receive a Hindi reply");
  }
  if (!(getAyhemCoreReply("كلمني بالفارسية") ?? "").includes("فارسی")) {
    throw new Error("Persian language request must receive a Persian reply");
  }
});
