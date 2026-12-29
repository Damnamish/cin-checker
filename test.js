/* Run: node test.js   (exit code 1 if anything fails) */
"use strict";
const { checkCIN, checkLLPIN, checkIdentifier, parseList, toCSV, toText } =
  require("./cin-core.js");

const YEAR = 2026; // fixed "now" so future-year tests never rot
let pass = 0, fail = 0;
function t(name, cond, extra) {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra ? "— " + extra : ""); }
}
function hasError(r, fragment) {
  return r.errors.some((e) => e.toLowerCase().includes(fragment.toLowerCase()));
}

/* ---- Valid CINs, fully decoded ---- */
let r = checkCIN("L17110MH1973PLC019786", YEAR); // example from the brief
t("brief example is valid", r.valid, r.errors.join(" "));
t("brief example: listed", r.parts.listing === "Listed");
t("brief example: Maharashtra", r.parts.state === "Maharashtra" && r.parts.stateCode === "MH");
t("brief example: 1973", r.parts.incorporationYear === 1973);
t("brief example: public limited", r.parts.companyType === "Public limited company");
t("brief example: NIC + reg", r.parts.nicCode === "17110" && r.parts.registrationNumber === "019786");

r = checkCIN("U62013MH2023PTC411571", YEAR); // FileSure's own CIN
t("FileSure CIN is valid", r.valid, r.errors.join(" "));
t("FileSure CIN: unlisted private, MH, 2023",
  r.parts.listing === "Unlisted" && r.parts.companyTypeCode === "PTC" &&
  r.parts.state === "Maharashtra" && r.parts.incorporationYear === 2023);

for (const [cin, type] of [
  ["U72900KA2015OPC123456", "One Person Company"],
  ["U85300DL2010NPL123456", "Not-for-profit company (Section 8)"],
  ["U40100DL2000GOI123456", "Government of India company"],
  ["U40100UP2000SGC123456", "State Government company"],
  ["U72900HR2018FTC123456", "Private company — subsidiary of a foreign company"],
  ["U65910TN1995FLC123456", "Financial leasing company (public)"],
  ["U74999GJ2005ULL123456", "Public company with unlimited liability"],
  ["U74999RJ2005ULT123456", "Private company with unlimited liability"],
  ["L65990WB1980PLC123456", "Public limited company"],
  ["U74999TG2020PTC123456", "Private limited company"],   // Telangana new code
  ["U74999TS2016PTC123456", "Private limited company"],   // Telangana old code
  ["U74999OR2001PTC123456", "Private limited company"],   // Odisha old code
  ["U74999OD2021PTC123456", "Private limited company"],   // Odisha new code
  ["U74999LA2022PTC123456", "Private limited company"],   // Ladakh
  ["U74999AN2022PTC123456", "Private limited company"],   // Andaman & Nicobar
]) {
  const x = checkCIN(cin, YEAR);
  t("valid type " + cin.slice(12, 15) + " / state " + cin.slice(6, 8),
    x.valid && x.parts.companyType === type, x.errors.join(" "));
}
/* ---- ROC codes (Registrar offices with their own letters) ---- */
r = checkCIN("U35105PN2026PTC253927", YEAR); // real-format Pune ROC CIN
t("PN (Pune ROC) CIN is valid", r.valid, r.errors.join(" "));
t("PN decodes to Maharashtra (Pune), 2026, private",
  r.parts.state === "Maharashtra (Pune)" && r.parts.stateCode === "PN" &&
  r.parts.incorporationYear === 2026 && r.parts.companyTypeCode === "PTC" &&
  r.parts.listing === "Unlisted");
for (const [code, state] of [
  ["TZ", "Tamil Nadu (Coimbatore)"], ["MR", "Maharashtra (Navi Mumbai)"],
  ["ME", "Maharashtra (Nagpur)"], ["DC", "Delhi"],
  ["WR", "West Bengal (Kolkata)"], ["UW", "Uttar Pradesh (Noida)"],
  ["UR", "Uttarakhand"], ["UT", "Uttarakhand"],
]) {
  const x = checkCIN("U62013" + code + "2023PTC411571", YEAR);
  t("ROC code " + code + " valid -> " + state,
    x.valid && x.parts.state === state, x.errors.join(" "));
}
t("ROC code in list parsing", parseList("U35105PN2026PTC253927", YEAR).summary.valid === 1);

t("current year is allowed", checkCIN("U62013MH2026PTC411571", YEAR).valid);
t("very old company allowed", checkCIN("U17110MH1860PTC000001", YEAR).valid);

/* ---- Normalisation ---- */
r = checkCIN("u62013mh2023ptc411571", YEAR);
t("lowercase CIN normalised + valid", r.valid && r.normalized === "U62013MH2023PTC411571");
t("lowercase CIN warns about normalisation", r.warnings.length === 1);
r = checkCIN("  U62013 MH2023 PTC411571  ", YEAR);
t("spaces inside CIN tolerated", r.valid && r.normalized === "U62013MH2023PTC411571");
r = checkCIN("U62013-MH2023-PTC411571", YEAR);
t("hyphens inside CIN tolerated", r.valid);

/* ---- Invalid CINs: exact reasons ---- */
const invalid = [
  ["", "Nothing entered"],
  ["U62013MH2023PTC41157", "Expected 21 characters, got 20"],       // one short
  ["U62013MH2023PTC4115711", "Expected 21 characters, got 22"],     // one long
  ["X62013MH2023PTC411571", "must be L (listed) or U (unlisted)"],
  ["162013MH2023PTC411571", "must be L (listed) or U (unlisted)"],
  ["U6201AMH2023PTC411571", "5-digit NIC"],
  ["U62013112023PTC411571", "2-letter state code"],
  ["U62013ZZ2023PTC411571", "Unknown state code \"ZZ\""],
  ["U62013MH20A3PTC411571", "4-digit incorporation year"],
  ["U62013MH2099PTC411571", "is in the future"],
  ["U62013MH2027PTC411571", "is in the future"],                    // next year
  ["U62013MH1700PTC411571", "looks wrong"],
  ["U62013MH2023XXX411571", "Unknown company-type code \"XXX\""],
  ["U62013MH2023PT1411571", "3-letter company-type code"],
  ["U62013MH2023PTC41157A", "6-digit registration number"],
  ["U62013MH2023PTC41157!", "letters and digits only"],
  ["not-a-cin-at-all", "Expected 21 characters"],
];
for (const [input, fragment] of invalid) {
  const x = checkCIN(input, YEAR);
  t("invalid CIN " + JSON.stringify(input), !x.valid && hasError(x, fragment),
    x.errors.join(" | "));
}
r = checkCIN("X6201AZZ2099XXX41157A", YEAR);
t("all segment errors reported in one pass", r.errors.length >= 5, r.errors.join(" | "));

/* ---- Warnings, not invalid ---- */
r = checkCIN("L62013MH2023PTC411571", YEAR);
t("listed + private = warning, still valid", r.valid && r.warnings.some((w) => w.includes("listed")));
r = checkCIN("U72900KA2010OPC123456", YEAR);
t("OPC before 2014 = warning", r.valid && r.warnings.some((w) => w.includes("One Person")));
r = checkCIN("U00000MH2023PTC000000", YEAR);
t("placeholder NIC/reg = warnings", r.valid && r.warnings.length >= 2);

/* ---- LLPIN ---- */
r = checkLLPIN("AAA-1234");
t("LLPIN AAA-1234 valid", r.valid && r.kind === "llp");
t("LLPIN: state/year honestly not encoded",
  /Not encoded/.test(r.parts.state) && /Not encoded/.test(r.parts.incorporationYear));
t("LLPIN: listing not applicable", /Not applicable/.test(r.parts.listing));
r = checkLLPIN("aaa-1234");
t("lowercase LLPIN normalised", r.valid && r.normalized === "AAA-1234");
r = checkLLPIN("AAA1234");
t("LLPIN without hyphen accepted + noted",
  r.valid && r.normalized === "AAA-1234" && r.warnings.some((w) => w.includes("Hyphen missing")));
r = checkLLPIN(" AAB - 1234 ");
t("LLPIN with spaces around hyphen", !r.valid || r.normalized === "AAB-1234");
for (const [input, fragment] of [
  ["", "Nothing entered"],
  ["AA-1234", "Expected 3 letters"],
  ["AAAA-1234", "Expected 3 letters"],
  ["AAA-123", "Expected 4 digits"],
  ["AAA-12345", "Expected 4 digits"],
  ["123-ABCD", "Expected 3 letters"],
  ["AAA-12O4", "Expected 4 digits"],   // letter O instead of zero
  ["AAA_1234", "other than letters"],
]) {
  const x = checkLLPIN(input);
  t("invalid LLPIN " + JSON.stringify(input), !x.valid && hasError(x, fragment),
    x.errors.join(" | "));
}
r = checkLLPIN("AAA-12O4");
t("O-vs-0 hint shown", r.warnings.some((w) => w.includes("O vs 0")));

/* ---- Auto-detect ---- */
t("detect CIN", checkIdentifier("L17110MH1973PLC019786", YEAR).kind === "company");
t("detect LLPIN", checkIdentifier("AAA-1234", YEAR).kind === "llp");
t("detect LLPIN no hyphen", checkIdentifier("AAA1234", YEAR).kind === "llp");
t("detect broken LLPIN as LLP", checkIdentifier("AA-123", YEAR).kind === "llp");
t("detect nonsense as CIN attempt", checkIdentifier("hello world this is long", YEAR).kind === "company");

/* ---- List parsing ---- */
let list = parseList(
  "L17110MH1973PLC019786\n\nU62013MH2023PTC411571\r\nAAA-1234\n" +
  "L17110MH1973PLC019786\nU62013ZZ2023PTC411571\n", YEAR);
t("list: blank lines skipped", list.summary.total === 5, JSON.stringify(list.summary));
t("list: 3 valid / 2 invalid (dup still valid format)",
  list.summary.valid === 4 && list.summary.invalid === 1, JSON.stringify(list.summary));
t("list: duplicate flagged", list.summary.duplicates === 1 &&
  list.items[3].duplicate === true &&
  list.items[3].warnings.some((w) => w.includes("Duplicate")));
t("list: line numbers kept", list.items[1].line === 3 && list.items[4].line === 6);
t("list: company/LLP counts", list.summary.companies === 4 && list.summary.llps === 1);

list = parseList("L17110MH1973PLC019786, AAA-1234; U62013MH2023PTC411571", YEAR);
t("list: comma/semicolon separated (spreadsheet paste)",
  list.summary.total === 3 && list.summary.valid === 3, JSON.stringify(list.summary));

list = parseList("", YEAR);
t("list: empty input", list.summary.total === 0 && list.items.length === 0);
list = parseList("\n\n   \n", YEAR);
t("list: only blank lines", list.summary.total === 0);

const many = Array.from({ length: 1500 }, (_, i) =>
  "U62013MH2023PTC" + String(100000 + i)).join("\n");
list = parseList(many, YEAR);
t("list: very long input capped at 1000, truncation reported",
  list.summary.total === 1000 && list.summary.truncated === 500,
  JSON.stringify(list.summary));

/* ---- Export ---- */
list = parseList("L17110MH1973PLC019786\nAAA-1234\nU62013ZZ2023PTC411571", YEAR);
const csv = toCSV(list.items);
t("CSV has header + 3 rows", csv.split("\n").length === 4);
t("CSV contains decoded facts", csv.includes("Maharashtra") && csv.includes("Public limited"));
t("CSV marks invalid row", csv.includes("Invalid") && csv.includes("Unknown state code"));
const txt = toText(list.items);
t("text export readable", txt.includes("Valid CIN") && txt.includes("Valid LLPIN") &&
  txt.includes("INVALID"));


/* ---- Tricky-input audit (v3) ---- */
// Unicode / paste artefacts
t("full-width CIN normalised", checkCIN("Ｕ６２０１３ＭＨ２０２３ＰＴＣ４１１５７１", YEAR).valid);
t("full-width LLPIN normalised", checkIdentifier("ＡＡＡ-１２３４", YEAR).valid);
t("non-breaking spaces inside CIN", checkCIN("U62013\u00A0MH2023\u00A0PTC411571", YEAR).valid);
t("zero-width chars stripped", checkCIN("U62013\u200BMH2023PTC411571", YEAR).valid);
t("BOM stripped", checkCIN("\uFEFFU62013MH2023PTC411571", YEAR).valid);
t("Devanagari digits converted", checkCIN("U६२०१३MH२०२३PTC४११५७१", YEAR).valid);
t("quoted spreadsheet value", checkCIN('"U62013MH2023PTC411571"', YEAR).valid);
t("dots inside CIN tolerated", checkCIN("U62013.MH2023.PTC411571", YEAR).valid);
t("trailing/leading spaces", checkCIN("   U62013MH2023PTC411571   ", YEAR).valid);
t("tab-separated list (spreadsheet column paste)",
  parseList("L17110MH1973PLC019786\tAAA-1234\tU62013MH2023PTC411571", YEAR).summary.valid === 3);
t("mixed separators + blank pieces",
  parseList("AAA-1234,,\n;U62013MH2023PTC411571;\n\n", YEAR).summary.total === 2);
t("duplicate across case flagged",
  parseList("U62013MH2023PTC411571\nu62013mh2023ptc411571", YEAR).summary.duplicates === 1);
t("duplicate LLPIN hyphen variants flagged",
  parseList("AAA-1234\nAAA1234", YEAR).summary.duplicates === 1);
// Lookalikes O/0, I/1
r = checkCIN("U62013MH2023PTC41157O", YEAR);
t("CIN reg with letter O invalid + hint", !r.valid && hasError(r, "O vs 0"));
r = checkCIN("U62O13MH2023PTC411571", YEAR);
t("CIN NIC with letter O invalid + hint", !r.valid && hasError(r, "O vs 0"));
r = checkCIN("U62013M12023PTC411571", YEAR);
t("CIN state with digit 1 invalid + hint", !r.valid && hasError(r, "1 vs I"));
r = checkCIN("U62013MH2023PTC41157I", YEAR);
t("CIN reg with letter I invalid + hint", !r.valid && hasError(r, "I vs 1"));
t("LLPIN I-vs-1 hint", checkLLPIN("AAA-123I").warnings.some((w) => w.includes("I vs 1")));
// Boundaries
t("year 1850 boundary allowed", checkCIN("U17110MH1850PTC000001", YEAR).valid);
t("year 1849 rejected", !checkCIN("U17110MH1849PTC000001", YEAR).valid);
t("listed OPC mismatch warning", checkCIN("L72900KA2020OPC123456", YEAR).warnings
  .some((w) => w.includes("listed")));
t("OPC 2014 exactly no warning", !checkCIN("U72900KA2014OPC123456", YEAR).warnings
  .some((w) => w.includes("One Person")));
t("LLPIN lowercase no hyphen", checkIdentifier("aaa1234", YEAR).valid);
t("LLPIN spaces around hyphen valid", checkLLPIN(" AAB - 1234 ").valid);
t("empty single check", !checkIdentifier("", YEAR).valid);
t("spaces-only single check", !checkIdentifier("   ", YEAR).valid);
t("very long single input invalid, no crash",
  !checkIdentifier("U".repeat(5000), YEAR).valid);
t("list exactly 1000 not truncated",
  parseList(Array.from({length:1000},(_,i)=>"U62013MH2023PTC"+String(100000+i)).join("\n"), YEAR)
    .summary.truncated === 0);
t("CRLF list", parseList("AAA-1234\r\nU62013MH2023PTC411571\r\n", YEAR).summary.valid === 2);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
