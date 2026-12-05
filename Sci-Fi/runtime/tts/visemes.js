// Letter-group -> 22-viseme mapper (port of Get-PhonemeVisemesForWord in tts-viseme.ps1).
// Viseme ids match the page's solver: 0 rest, 2 'a', 4 'e', 6 'ee/i', 7 'oo/w', 8 'o',
// 12 neutral, 13 r, 14 l, 15 s/z, 16 sh/ch, 17 th, 18 f/v, 19 t/d/n, 20 k/g, 21 p/b/m.

export function phonemesForWord(word) {
  const letters = String(word).toLowerCase().replace(/[^a-z]/g, "");
  const out = [];
  let k = 0;
  while (k < letters.length) {
    const two = letters.substr(k, 2);
    const ch = letters[k];
    if (two === "sh" || two === "ch" || two === "zh") { out.push(16); k += 2; continue; }
    if (two === "th") { out.push(17); k += 2; continue; }
    if (two === "oo" || two === "ou") { out.push(7); k += 2; continue; }
    if (two === "ee" || two === "ea") { out.push(6); k += 2; continue; }
    if (two === "oa" || two === "ow") { out.push(8); k += 2; continue; }
    if ("pbm".includes(ch)) out.push(21);
    else if ("fv".includes(ch)) out.push(18);
    else if ("szc".includes(ch)) out.push(15);
    else if ("tdn".includes(ch)) out.push(19);
    else if ("kgq".includes(ch)) out.push(20);
    else if (ch === "w" || ch === "u") out.push(7);
    else if (ch === "r") out.push(13);
    else if (ch === "l") out.push(14);
    else if (ch === "o") out.push(8);
    else if (ch === "a") out.push(2);
    else if (ch === "e") out.push(4);
    else if (ch === "i" || ch === "y") out.push(6);
    else out.push(12);
    k++;
  }
  return out;
}

/** Viseme events {ms,d,v} for one word spanning startMs..startMs+spanMs. */
export function visemesForWord(word, startMs, wordDurMs, nextWordMs) {
  const spanMs = Math.max(55, Math.round(wordDurMs));
  const phones = phonemesForWord(word);
  const out = [];
  if (phones.length === 0) {
    out.push({ ms: Math.round(startMs), d: spanMs, v: 0 });
    return out;
  }
  const seg = spanMs / phones.length;
  phones.forEach((v, p) => {
    out.push({ ms: Math.round(startMs + p * seg), d: Math.max(26, Math.round(seg)), v });
  });
  const endMs = Math.round(startMs + spanMs);
  if (nextWordMs > endMs + 35) out.push({ ms: endMs, d: nextWordMs - endMs, v: 0 });
  return out;
}
