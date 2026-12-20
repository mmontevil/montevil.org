// normalizeTags.js (ESM)

const memoizedTags = {};

const substitution = {
  "acinar morphogenesis": ["mammary glands", "morphogenesis"],
  "ductal morphogenesis": ["mammary glands", "morphogenesis"],
  "anti-entropie": "anti-entropy",
  entropie: "entropy",
  thermodynamics: "entropy",
  "biological evolution and ontogenesis": ["evolution", "ontogenesis"],
  "time scale": ["scale", "time scale"],
  "temps biologique": "time",
  "biological evolution": "evolution",
  "evolution biology": "evolution",
  "biological organisation": "organization",
  "biological organization": "organization",
  "biological randomness": "randomness",
  "biological time": "time",
  "carcinogenesis process": "cancer",
  "biological rhythms": "rhythms",
  "organizational closure": "closure",
  organisation: "organization",
  organism: "organisms",
  "organism biology": "organisms",
  reversibilite: "reversibility",
  symmetry: "symmetries",
  "mathematical symmetries": "symmetries",
  "philosophical position": "philosophy",
  "theory of organisms": "theory",
  "theoretical symmetries": "symmetries",
  "cell division": "proliferation",
  "theoretical principle": "theoretical principles",
  principles: "theoretical principles",
  "first principles": "theoretical principles",
  "physical theories": "theoretical physics",
  morphogenese: "morphogenesis",
  models: "mathematical models",
  "mathematical modeling": "mathematical models",
  mesure: "measurement",
  criticite: "criticality",
  "mammary gland development": "mammary glands",
  "mammary gland morphogenesis": "mammary glands",
  historicite: "historicity",
  epistemologie: "epistemology",
  "combinatory theory": "combinatorics",
  "combinatorial complexity": "combinatorics",
  variabilite: "variability",
  // tag review 2026-12: merges of near-duplicate / too-specific topics
  "image analysis": "morphometry",
  acinus: "mammary glands",
  ducts: "mammary glands",
  "mathematical model": "mathematical models",
  "mathematical structures": "mathematical models",
  fractals: "scales",
  allometry: "scales",
  plant: "ecology",
  pollinator: "ecology",
  vaccine: "immunology",
  novelty: "possibility space",
  development: "ontogenesis",
  screens: "digital media",
  simulation: "computational model",
  "open source software": "software",
  theory: "theory (reflexive)",
  // dropped tags: map to nothing
  philosophy: [],
  deconstruction: [],
  "theoretical biology": [],
  "free energy": [],
  rats: [],
  "covid-19": [],
};

// apply substitutions to a fixpoint so multi-word tags that expand into other
// mapped tags (e.g. "acinar morphogenesis" -> "acinus") are fully normalized
function resolve(st) {
  let cur = [st];
  for (let i = 0; i < 5; i++) {
    const next = cur.map((x) => (x in substitution ? substitution[x] : x)).flat();
    if (next.join("|") === cur.join("|")) return next;
    cur = next;
  }
  return cur;
}

export default function tagFilter(keyword) {
  let tags = Array.from(keyword);

  tags = tags.map((st) => st.toLowerCase().trim().replace(/[éèê]/g, "e"));

  tags = tags.map(resolve).flat();

  return [...new Set(tags)];
}
