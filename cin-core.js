/*
 * cin-core.js — CIN & LLPIN format checker (no dependencies)
 *
 * CIN  (companies): 21 characters
 *   [L|U] [5-digit NIC] [2-letter state] [4-digit year] [3-letter type] [6-digit reg. no.]
 *   e.g. L17110MH1973PLC019786
 * LLPIN (LLPs): 3 letters, hyphen, 4 digits — e.g. AAA-1234
 *   An LLPIN is a serial number: it encodes no state, year or type.
 *
 * Important limit: a format-valid number is not proof that the company/LLP
 * exists, is active, or matches a name. Only MCA/FileSure records confirm that.
 */
(function (global) {
  "use strict";

  var STATES = {
    AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh",
    AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CH: "Chandigarh",
    CT: "Chhattisgarh", CG: "Chhattisgarh", DL: "Delhi", GA: "Goa",
    GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh",
    JK: "Jammu and Kashmir", JH: "Jharkhand", KA: "Karnataka",
    KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MP: "Madhya Pradesh",
    MH: "Maharashtra", MN: "Manipur", ML: "Meghalaya", MZ: "Mizoram",
    NL: "Nagaland", OR: "Odisha", OD: "Odisha", PY: "Puducherry",
    PB: "Punjab", RJ: "Rajasthan", SK: "Sikkim", TN: "Tamil Nadu",
    TG: "Telangana", TS: "Telangana", TR: "Tripura",
    UP: "Uttar Pradesh", UK: "Uttarakhand", UA: "Uttarakhand",
    WB: "West Bengal",
    // ROC (Registrar of Companies) codes: some offices issue their own
    // two letters instead of the state code. PN is Pune, TZ Coimbatore,
    // and MR/ME/DC/WR/UW came with the newer ROC offices.
    PN: "Maharashtra (Pune)", TZ: "Tamil Nadu (Coimbatore)",
    MR: "Maharashtra (Navi Mumbai)", ME: "Maharashtra (Nagpur)",
    DC: "Delhi", WR: "West Bengal (Kolkata)",
    UW: "Uttar Pradesh (Noida)", UR: "Uttarakhand", UT: "Uttarakhand",
    // Legacy / merged codes still seen on older CINs
    DN: "Dadra and Nagar Haveli and Daman and Diu",
    DD: "Daman and Diu (now part of Dadra and Nagar Haveli and Daman and Diu)"
  };

  var TYPES = {
    PTC: "Private limited company",
    PLC: "Public limited company",
    OPC: "One Person Company",
    NPL: "Not-for-profit company (Section 8)",
    GOI: "Government of India company",
    SGC: "State Government company",
    FTC: "Private company — subsidiary of a foreign company",
    FLC: "Financial leasing company (public)",
    GAP: "General Association (public)",
    GAT: "General Association (private)",
    ULL: "Public company with unlimited liability",
    ULT: "Private company with unlimited liability"
  };

  var MAX_ITEMS = 1000;

  function clean(raw) {
    var s = String(raw == null ? "" : raw);
    // Unicode-proofing: full-width letters/digits (common from some
    // keyboards/PDFs), non-breaking spaces, zero-width characters and BOM.
    if (s.normalize) s = s.normalize("NFKC");
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, "")
         .replace(/[\u00A0\u202F]/g, " ");
    // Devanagari / Arabic-Indic digits -> ASCII digits.
    s = s.replace(/[\u0966-\u096F\u0660-\u0669\u06F0-\u06F9]/g, function (ch) {
      var c = ch.charCodeAt(0);
      var base = c >= 0x966 ? 0x966 : c >= 0x6F0 ? 0x6F0 : 0x660;
      return String(c - base);
    });
    s = s.trim();
    // Strip surrounding quotes from spreadsheet/CSV paste.
    if (/^".*"$/.test(s) || /^'.*'$/.test(s)) s = s.slice(1, -1).trim();
    return s;
  }

  function lookalikeHint(segment, numeric) {
    if (numeric && /[OI]/.test(segment)) {
      return " Check O vs 0 and I vs 1 — this part must be digits.";
    }
    if (!numeric && /[01]/.test(segment)) {
      return " Check 0 vs O and 1 vs I — this part must be letters.";
    }
    return "";
  }

  /* ---------------- CIN ---------------- */

  function checkCIN(raw, nowYear) {
    nowYear = nowYear || new Date().getFullYear();
    var original = clean(raw);
    var warnings = [];
    // Normalise: uppercase, drop spaces and hyphens people paste in.
    var cin = original.toUpperCase().replace(/[\s\-.]/g, "");
    if (original && original !== cin) {
      warnings.push("Normalised to " + cin + " (uppercase; spaces, hyphens and dots removed).");
    }
    var errors = [];

    if (!cin) {
      return result("company", original, cin, false,
        ["Nothing entered. A CIN has 21 characters."], warnings, null);
    }
    if (/[^A-Z0-9]/.test(cin)) {
      errors.push("Contains characters other than letters and digits: \"" +
        cin.replace(/[A-Z0-9]/g, "") + "\". A CIN is letters and digits only.");
    }
    if (cin.length !== 21) {
      errors.push("Expected 21 characters, got " + cin.length +
        (cin.length < 21 ? " — " + (21 - cin.length) + " short."
                         : " — " + (cin.length - 21) + " too many."));
    }

    // Segment checks run whenever the characters exist, so the user gets
    // every problem in one pass instead of fixing one error at a time.
    var seg = {
      listing: cin.slice(0, 1), nic: cin.slice(1, 6), state: cin.slice(6, 8),
      year: cin.slice(8, 12), type: cin.slice(12, 15), reg: cin.slice(15, 21)
    };

    if (seg.listing && seg.listing !== "L" && seg.listing !== "U") {
      errors.push("Character 1 must be L (listed) or U (unlisted), got \"" +
        seg.listing + "\".");
    }
    if (seg.nic && !/^\d{5}$/.test(seg.nic)) {
      errors.push("Characters 2–6 must be the 5-digit NIC industry code, got \"" +
        seg.nic + "\"." + lookalikeHint(seg.nic, true));
    }
    if (seg.state && !/^[A-Z]{2}$/.test(seg.state)) {
      errors.push("Characters 7–8 must be the 2-letter state code, got \"" +
        seg.state + "\"." + lookalikeHint(seg.state, false));
    } else if (seg.state && !STATES[seg.state]) {
      errors.push("Unknown state code \"" + seg.state +
        "\" (characters 7–8). Check for a typo — e.g. MH Maharashtra, PN Pune, DL Delhi, KA Karnataka.");
    }
    var year = /^\d{4}$/.test(seg.year) ? parseInt(seg.year, 10) : null;
    if (seg.year && year === null) {
      errors.push("Characters 9–12 must be the 4-digit incorporation year, got \"" +
        seg.year + "\"." + lookalikeHint(seg.year, true));
    } else if (year !== null && year > nowYear) {
      errors.push("Incorporation year " + year + " is in the future.");
    } else if (year !== null && year < 1850) {
      errors.push("Incorporation year " + year +
        " looks wrong — no Indian company registration predates 1850. Check the digits.");
    }
    if (seg.type && !/^[A-Z]{3}$/.test(seg.type)) {
      errors.push("Characters 13–15 must be the 3-letter company-type code, got \"" +
        seg.type + "\"." + lookalikeHint(seg.type, false));
    } else if (seg.type && !TYPES[seg.type]) {
      errors.push("Unknown company-type code \"" + seg.type +
        "\" (characters 13–15). Common codes: PTC private, PLC public, OPC one-person, NPL Section 8.");
    }
    if (seg.reg && !/^\d{6}$/.test(seg.reg)) {
      errors.push("Characters 16–21 must be the 6-digit registration number, got \"" +
        seg.reg + "\"." + lookalikeHint(seg.reg, true));
    }

    // Cross-field sanity warnings (suspicious, not automatically invalid).
    if (seg.listing === "L" && (seg.type === "PTC" || seg.type === "OPC")) {
      warnings.push("Marked L (listed) but type " + seg.type +
        " is a private form — listed companies are normally PLC. Double-check both parts.");
    }
    if (seg.type === "OPC" && year !== null && year < 2014) {
      warnings.push("One Person Companies exist only since the Companies Act, 2013 " +
        "(from 2014) — a " + year + " OPC year is suspicious.");
    }
    if (seg.nic === "00000") warnings.push("NIC code 00000 looks like a placeholder.");
    if (seg.reg === "000000") warnings.push("Registration number 000000 looks like a placeholder.");

    var parts = null;
    if (cin.length === 21) {
      parts = {
        entity: "Company",
        listing: seg.listing === "L" ? "Listed" :
                 seg.listing === "U" ? "Unlisted" : "Unknown",
        nicCode: seg.nic,
        stateCode: seg.state,
        state: STATES[seg.state] || "Unknown",
        incorporationYear: year,
        companyTypeCode: seg.type,
        companyType: TYPES[seg.type] || "Unknown",
        registrationNumber: seg.reg,
        segments: seg
      };
    }
    return result("company", original, cin, errors.length === 0,
      errors, warnings, parts);
  }

  /* ---------------- LLPIN ---------------- */

  function checkLLPIN(raw) {
    var original = clean(raw);
    var warnings = [];
    var upper = original.toUpperCase().replace(/\s/g, "");
    var errors = [];

    if (!upper) {
      return result("llp", original, upper, false,
        ["Nothing entered. An LLPIN looks like AAA-1234."], warnings, null);
    }

    var m = upper.match(/^([A-Z]{3})-(\d{4})$/);
    var noHyphen = upper.match(/^([A-Z]{3})(\d{4})$/);
    if (!m && noHyphen) {
      m = noHyphen;
      warnings.push("Hyphen missing — written in full as " +
        noHyphen[1] + "-" + noHyphen[2] + ".");
    }
    if (!m) {
      // Explain exactly which part is wrong.
      var letters = upper.replace(/[^A-Z]/g, "");
      var digits = upper.replace(/[^0-9]/g, "");
      if (/[^A-Z0-9-]/.test(upper)) {
        errors.push("Contains characters other than letters, digits and one hyphen.");
      }
      if (letters.length !== 3) {
        errors.push("Expected 3 letters at the start, got " + letters.length +
          (letters ? " (\"" + letters + "\")" : "") + ".");
      }
      if (digits.length !== 4) {
        errors.push("Expected 4 digits at the end, got " + digits.length +
          (digits ? " (\"" + digits + "\")" : "") + ".");
      }
      if (!errors.length) {
        errors.push("Format should be 3 letters, a hyphen, then 4 digits — e.g. AAA-1234.");
      }
      // A common paste mistake: letter O for zero, I for one.
      if (/[OI]/.test(upper.slice(3))) {
        warnings.push("Check O vs 0 and I vs 1 — the last four characters must be digits.");
      }
      return result("llp", original, upper, false, errors, warnings, null);
    }

    var llpin = m[1] + "-" + m[2];
    if (original !== llpin && !warnings.length) {
      warnings.push("Normalised to " + llpin + ".");
    }
    if (m[2] === "0000") warnings.push("Serial 0000 looks like a placeholder.");
    var parts = {
      entity: "LLP",
      listing: "Not applicable — LLPs are not listed",
      state: "Not encoded in an LLPIN",
      incorporationYear: "Not encoded in an LLPIN",
      companyType: "Limited Liability Partnership",
      series: m[1], serialNumber: m[2]
    };
    return result("llp", original, llpin, true, [], warnings, parts);
  }

  function result(kind, input, normalized, valid, errors, warnings, parts) {
    return {
      kind: kind, input: input, normalized: normalized, valid: valid,
      errors: errors, warnings: warnings, parts: parts
    };
  }

  /* ---------------- Auto-detect + list parsing ---------------- */

  function checkIdentifier(raw, nowYear) {
    var s = clean(raw);
    var compact = s.toUpperCase().replace(/[\s]/g, "");
    // LLPIN-shaped: contains a hyphen in a short string, or is 7 chars
    // of 3 letters + 4 digits. Everything else is treated as a CIN attempt,
    // because a mistyped CIN is far more common than a mistyped LLPIN.
    var looksLLP = (/^[A-Z]{3}-?\d{0,4}$/.test(compact) ||
      /^[A-Z]{1,4}-\d{1,5}$/.test(compact)) && compact.length <= 9;
    return looksLLP ? checkLLPIN(s) : checkCIN(s, nowYear);
  }

  function parseList(text, nowYear) {
    var lines = String(text == null ? "" : text).split(/\r\n|\r|\n/);
    var items = [];
    var seen = {};
    var blankLines = 0;
    lines.forEach(function (line, idx) {
      // Also accept comma / semicolon / tab separated values on one line,
      // which is how lists arrive from spreadsheets.
      var pieces = line.split(/[,;\t]/);
      pieces.forEach(function (piece) {
        var value = piece.trim();
        if (!value) { blankLines++; return; }
        var r = checkIdentifier(value, nowYear);
        r.line = idx + 1;
        r.duplicate = !!seen[r.normalized];
        if (r.duplicate) {
          r.warnings = r.warnings.concat(
            ["Duplicate — this number already appears above in the list."]);
        }
        seen[r.normalized] = true;
        items.push(r);
      });
    });

    var truncated = 0;
    if (items.length > MAX_ITEMS) {
      truncated = items.length - MAX_ITEMS;
      items = items.slice(0, MAX_ITEMS);
    }
    var summary = {
      total: items.length,
      valid: items.filter(function (r) { return r.valid; }).length,
      invalid: items.filter(function (r) { return !r.valid; }).length,
      companies: items.filter(function (r) { return r.kind === "company"; }).length,
      llps: items.filter(function (r) { return r.kind === "llp"; }).length,
      duplicates: items.filter(function (r) { return r.duplicate; }).length,
      blankLines: blankLines,
      truncated: truncated
    };
    return { items: items, summary: summary };
  }

  /* ---------------- Export helpers ---------------- */

  function csvCell(v) {
    var s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(items) {
    var head = ["Input", "Normalised", "Valid", "Entity", "Listed/Unlisted",
      "State", "Incorporation year", "Company type", "NIC code",
      "Registration/Serial number", "Errors", "Warnings"];
    var rows = items.map(function (r) {
      var p = r.parts || {};
      return [r.input, r.normalized, r.valid ? "Valid" : "Invalid",
        r.kind === "llp" ? "LLP" : "Company",
        p.listing || "", p.state || "", p.incorporationYear || "",
        p.companyType || "", p.nicCode || "",
        p.registrationNumber || p.serialNumber || "",
        r.errors.join(" "), r.warnings.join(" ")].map(csvCell).join(",");
    });
    return [head.join(",")].concat(rows).join("\n");
  }

  function toText(items) {
    return items.map(function (r) {
      var p = r.parts || {};
      if (!r.valid) return r.normalized + " — INVALID: " + r.errors.join(" ");
      if (r.kind === "llp") {
        return r.normalized + " — Valid LLPIN (Limited Liability Partnership; " +
          "state/year are not encoded in an LLPIN)";
      }
      return r.normalized + " — Valid CIN: " + p.listing + ", " + p.companyType +
        ", " + p.state + " (" + p.stateCode + "), incorporated " +
        p.incorporationYear + ", NIC " + p.nicCode +
        ", registration no. " + p.registrationNumber;
    }).join("\n");
  }

  var api = {
    STATES: STATES, TYPES: TYPES, MAX_ITEMS: MAX_ITEMS,
    checkCIN: checkCIN, checkLLPIN: checkLLPIN,
    checkIdentifier: checkIdentifier, parseList: parseList,
    toCSV: toCSV, toText: toText
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.CinCore = api;
})(typeof window !== "undefined" ? window : globalThis);
