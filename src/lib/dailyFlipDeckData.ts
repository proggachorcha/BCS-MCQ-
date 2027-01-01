import type { Question } from '../types';

export type FlipCardCategory = 'vocab' | 'bagdhara' | 'banan' | 'ek_kotha' | 'lang_bank';

export interface DailyFlipCard {
  id: string;
  category: FlipCardCategory;
  front: string;
  subtitle?: string;
  answer: string;
  extra?: string;
  speechWord?: string;
  source?: 'curated' | 'bank';
}

export const FLIP_CATEGORY_META: Record<
  FlipCardCategory,
  { label: string; short: string; badgeCls: string }
> = {
  vocab: {
    label: 'Vocabulary (Syn/Ant)',
    short: 'ইংরেজি',
    badgeCls:
      'bg-emerald-tint text-emerald-deep border-emerald-brand/30 dark:bg-emerald-deep/40 dark:text-[#f0d07a]',
  },
  bagdhara: {
    label: 'বাগধারা',
    short: 'বাগধারা',
    badgeCls:
      'bg-brass-tint/70 text-[#6b4d12] border-brass-line dark:bg-brass-tint/20 dark:text-[#f0d07a]',
  },
  banan: {
    label: 'বানান শুদ্ধি',
    short: 'বানান',
    badgeCls:
      'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800/50',
  },
  ek_kotha: {
    label: 'এককথায় প্রকাশ',
    short: 'এককথায়',
    badgeCls:
      'bg-purple-50 text-purple-900 border-purple-200 dark:bg-purple-950/50 dark:text-purple-200 dark:border-purple-800/50',
  },
  lang_bank: {
    label: 'বাংলা ও ইংরেজি (প্রশ্নব্যাংক)',
    short: 'প্রশ্নব্যাংক',
    badgeCls:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/50',
  },
};

export const DAILY_FLIP_CARDS: DailyFlipCard[] = [
  // ---------- 1. English Vocabulary (Synonyms & Antonyms) — 30 High-Yield BCS Words ----------
  {
    id: 'v01',
    category: 'vocab',
    front: 'Ephemeral',
    subtitle: 'Adjective · 35th/41st BCS',
    answer: 'ক্ষণস্থায়ী / স্বল্পায়ু',
    extra: 'Syn: Transient, Fleeting, Short-lived · Ant: Eternal, Permanent',
  },
  {
    id: 'v02',
    category: 'vocab',
    front: 'Ubiquitous',
    subtitle: 'Adjective · High-Yield',
    answer: 'সর্বব্যাপী / সর্বত্র বিরাজমান',
    extra: 'Syn: Omnipresent, Pervasive · Ant: Rare, Scarce',
  },
  {
    id: 'v03',
    category: 'vocab',
    front: 'Pragmatic',
    subtitle: 'Adjective · BCS Common',
    answer: 'বাস্তবধর্মী / ব্যবহারিক',
    extra: 'Syn: Practical, Realistic · Ant: Idealistic, Impractical',
  },
  {
    id: 'v04',
    category: 'vocab',
    front: 'Mitigate',
    subtitle: 'Verb · 37th/44th BCS',
    answer: 'প্রশমিত করা / লাঘব করা',
    extra: 'Syn: Alleviate, Assuage, Lessen · Ant: Aggravate, Intensify',
  },
  {
    id: 'v05',
    category: 'vocab',
    front: 'Candor',
    subtitle: 'Noun',
    answer: 'অকপটতা / সরলতা',
    extra: 'Syn: Frankness, Honesty, Sincerity · Ant: Deceit, Duplicity',
  },
  {
    id: 'v06',
    category: 'vocab',
    front: 'Sagacious',
    subtitle: 'Adjective',
    answer: 'বিচক্ষণ / দূরদর্শী',
    extra: 'Syn: Wise, Astute, Shrewd · Ant: Foolish, Naive',
  },
  {
    id: 'v07',
    category: 'vocab',
    front: 'Magnanimous',
    subtitle: 'Adjective · BCS Common',
    answer: 'উদারচেতা / মহৎপ্রাণ',
    extra: 'Syn: Generous, Benevolent, Noble · Ant: Petty, Vindictive',
  },
  {
    id: 'v08',
    category: 'vocab',
    front: 'Laconic',
    subtitle: 'Adjective',
    answer: 'স্বল্পভাষী / সংক্ষিপ্ত',
    extra: 'Syn: Concise, Terse, Succinct · Ant: Verbose, Loquacious',
  },
  {
    id: 'v09',
    category: 'vocab',
    front: 'Alacrity',
    subtitle: 'Noun',
    answer: 'উৎসাহ / সাদর তৎপরতা',
    extra: 'Syn: Eagerness, Readiness, Promptness · Ant: Apathy, Reluctance',
  },
  {
    id: 'v10',
    category: 'vocab',
    front: 'Ostentatious',
    subtitle: 'Adjective',
    answer: 'জাঁকজমকপূর্ণ / লোকদেখানো',
    extra: 'Syn: Showy, Flamboyant, Pretentious · Ant: Modest, Unassuming',
  },
  {
    id: 'v11',
    category: 'vocab',
    front: 'Equivocal',
    subtitle: 'Adjective · 38th BCS',
    answer: 'দ্ব্যর্থবোধক / অস্পষ্ট',
    extra: 'Syn: Ambiguous, Vague, Cryptic · Ant: Clear, Explicit',
  },
  {
    id: 'v12',
    category: 'vocab',
    front: 'Venerate',
    subtitle: 'Verb · 36th BCS',
    answer: 'গভীর শ্রদ্ধা করা',
    extra: 'Syn: Revere, Respect, Esteem · Ant: Despise, Scorn',
  },
  {
    id: 'v13',
    category: 'vocab',
    front: 'Resilient',
    subtitle: 'Adjective',
    answer: 'স্থিতিস্থাপক / ঘুরে দাঁড়াতে সক্ষম',
    extra: 'Syn: Adaptable, Hardy, Elastic · Ant: Fragile, Brittle',
  },
  {
    id: 'v14',
    category: 'vocab',
    front: 'Fastidious',
    subtitle: 'Adjective',
    answer: 'খুঁতখুঁতে / অতি সতর্ক',
    extra: 'Syn: Meticulous, Fussy, Scrupulous · Ant: Careless, Sloppy',
  },
  {
    id: 'v15',
    category: 'vocab',
    front: 'Parsimonious',
    subtitle: 'Adjective',
    answer: 'অত্যন্ত কৃপণ / মিতব্যয়ী',
    extra: 'Syn: Frugal, Stingy, Miserly · Ant: Extravagant, Lavish',
  },
  {
    id: 'v16',
    category: 'vocab',
    front: 'Loquacious',
    subtitle: 'Adjective',
    answer: 'বাচাল / অতিভাষী',
    extra: 'Syn: Talkative, Garrulous, Voluble · Ant: Taciturn, Reticent',
  },
  {
    id: 'v17',
    category: 'vocab',
    front: 'Perfunctory',
    subtitle: 'Adjective',
    answer: 'দায়সারা / অমনোযোগী',
    extra: 'Syn: Cursory, Superficial, Mechanical · Ant: Thorough, Diligent',
  },
  {
    id: 'v18',
    category: 'vocab',
    front: 'Superfluous',
    subtitle: 'Adjective · 40th BCS',
    answer: 'অপ্রয়োজনীয় / অতিরিক্ত',
    extra: 'Syn: Redundant, Excessive, Surplus · Ant: Essential, Necessary',
  },
  {
    id: 'v19',
    category: 'vocab',
    front: 'Clandestine',
    subtitle: 'Adjective',
    answer: 'গোপন / গুপ্ত',
    extra: 'Syn: Secret, Covert, Furtive · Ant: Open, Overt',
  },
  {
    id: 'v20',
    category: 'vocab',
    front: 'Recalcitrant',
    subtitle: 'Adjective',
    answer: 'অবাধ্য / একগুঁয়ে',
    extra: 'Syn: Defiant, Obstinate, Unruly · Ant: Compliant, Obedient',
  },
  {
    id: 'v21',
    category: 'vocab',
    front: 'Placate',
    subtitle: 'Verb',
    answer: 'শান্ত করা / সন্তুষ্ট করা',
    extra: 'Syn: Appease, Pacify, Mollify · Ant: Provoke, Enrage',
  },
  {
    id: 'v22',
    category: 'vocab',
    front: 'Disparage',
    subtitle: 'Verb',
    answer: 'তুচ্ছ করা / নিন্দা করা',
    extra: 'Syn: Belittle, Denigrate, Depreciate · Ant: Praise, Extol',
  },
  {
    id: 'v23',
    category: 'vocab',
    front: 'Indolent',
    subtitle: 'Adjective',
    answer: 'অলস / শ্রমবিমুখ',
    extra: 'Syn: Lazy, Lethargic, Slothful · Ant: Industrious, Diligent',
  },
  {
    id: 'v24',
    category: 'vocab',
    front: 'Gregarious',
    subtitle: 'Adjective · BCS Common',
    answer: 'মিশুক / দলপ্রিয়',
    extra: 'Syn: Sociable, Affable, Outgoing · Ant: Reclusive, Solitary',
  },
  {
    id: 'v25',
    category: 'vocab',
    front: 'Tenacious',
    subtitle: 'Adjective',
    answer: 'দৃঢ়প্রতিজ্ঞ / নাছোড়বান্দা',
    extra: 'Syn: Persistent, Resolute, Steadfast · Ant: Yielding, Irresolute',
  },
  {
    id: 'v26',
    category: 'vocab',
    front: 'Proliferate',
    subtitle: 'Verb',
    answer: 'দ্রুত সংখ্যাবৃদ্ধি পাওয়া',
    extra: 'Syn: Multiply, Mushroom, Escalate · Ant: Dwindle, Decrease',
  },
  {
    id: 'v27',
    category: 'vocab',
    front: 'Zenith',
    subtitle: 'Noun · 39th BCS',
    answer: 'সর্বোচ্চ শিখর / চূড়া',
    extra: 'Syn: Apex, Pinnacle, Summit · Ant: Nadir, Bottom',
  },
  {
    id: 'v28',
    category: 'vocab',
    front: 'Obsolete',
    subtitle: 'Adjective',
    answer: 'অপ্রচলিত / সেকেলে',
    extra: 'Syn: Outdated, Archaic, Antiquated · Ant: Modern, Contemporary',
  },
  {
    id: 'v29',
    category: 'vocab',
    front: 'Benevolent',
    subtitle: 'Adjective · 43rd BCS',
    answer: 'দয়ালু / পরোপকারী',
    extra: 'Syn: Kind, Charitable, Altruistic · Ant: Malevolent, Cruel',
  },
  {
    id: 'v30',
    category: 'vocab',
    front: 'Sycophant',
    subtitle: 'Noun',
    answer: 'তোষামোদকারী / চাটুকার',
    extra: 'Syn: Flatterer, Toady, Lackey · Ant: Critic, Detractor',
  },

  // ---------- 2. বাংলা বাগধারা — 26 High-Yield BCS Idioms ----------
  {
    id: 'b01',
    category: 'bagdhara',
    front: 'অমাবস্যার চাঁদ',
    subtitle: 'বাগধারা · বারবার পরীক্ষায় আসে',
    answer: 'অদৃশ্য বস্তু / দুর্লভ দর্শন',
    extra: 'উদাহরণ: চাকরি পাওয়ার পর থেকে তুমি তো একেবারে অমাবস্যার চাঁদ হয়ে গেছ!',
  },
  {
    id: 'b02',
    category: 'bagdhara',
    front: 'আমড়া কাঠের ঢেঁকি',
    subtitle: 'বাগধারা · ৩৮তম বিসিএস',
    answer: 'অপদার্থ ব্যক্তি / অকেজো লোক',
    extra: 'আমড়া কাঠ নরম বলে ঢেঁকি তৈরি করা যায় না — তাই অপদার্থ বোঝায়।',
  },
  {
    id: 'b03',
    category: 'bagdhara',
    front: 'ইঁদুর কপালে',
    subtitle: 'বাগধারা',
    answer: 'নিতান্ত মন্দভাগ্য',
    extra: 'বিপরীত ভাবের বাগধারা: একাদশে বৃহস্পতি (সৌভাগ্যের বিষয়)।',
  },
  {
    id: 'b04',
    category: 'bagdhara',
    front: 'একাদশে বৃহস্পতি',
    subtitle: 'বাগধারা',
    answer: 'সৌভাগ্যের বিষয় / সুসময়',
    extra: 'জ্যোতিষশাস্ত্রে রাশিচক্রের একাদশ ঘরে বৃহস্পতি অবস্থান শুভ ধরা হয়।',
  },
  {
    id: 'b05',
    category: 'bagdhara',
    front: 'কূপমণ্ডূক',
    subtitle: 'বাগধারা',
    answer: 'সীমাবদ্ধ জ্ঞানের মানুষ / ঘরকুনো',
    extra: 'কূপের ব্যাঙ যেমন সমুদ্র বোঝে না, তেমনি সংকীর্ণ দৃষ্টিভঙ্গির ব্যক্তি।',
  },
  {
    id: 'b06',
    category: 'bagdhara',
    front: 'খয়ের খাঁ',
    subtitle: 'বাগধারা',
    answer: 'চাটুকার / তোষামোদকারী',
    extra: 'সমার্থক ইংরেজি শব্দ: Sycophant বা Flatterer।',
  },
  {
    id: 'b07',
    category: 'bagdhara',
    front: 'গড্ডলিকা প্রবাহ',
    subtitle: 'বাগধারা · ৩৫তম বিসিএস',
    answer: 'অন্ধ অনুকরণ',
    extra: 'একটি ভেড়া যেদিকে যায়, সব ভেড়া না ভেবে সেদিকেই ছোটে।',
  },
  {
    id: 'b08',
    category: 'bagdhara',
    front: 'গোবর গণেশ',
    subtitle: 'বাগধারা',
    answer: 'মূর্খ / নিরেট বোকা',
    extra: 'সমার্থক বাগধারা: অকাট মূর্খ, ঘটিরাম।',
  },
  {
    id: 'b09',
    category: 'bagdhara',
    front: 'চাঁদের হাট',
    subtitle: 'বাগধারা',
    answer: 'আনন্দের প্রাচুর্য / প্রিয়জনদের সমাগম',
    extra: 'উৎসবের দিনে আত্মীয়স্বজনের মিলনে বাড়িতে চাঁদের হাট বসেছে।',
  },
  {
    id: 'b10',
    category: 'bagdhara',
    front: 'ডুমুরের ফুল',
    subtitle: 'বাগধারা',
    answer: 'অদৃশ্য বস্তু / বহুদিন অদর্শিত',
    extra: 'ডুমুরের ফুল ভেতরে লুকানো থাকে বলে সহজে দেখা যায় না।',
  },
  {
    id: 'b11',
    category: 'bagdhara',
    front: 'তীর্থের কাক',
    subtitle: 'বাগধারা',
    answer: 'প্রত্যাশী / গভীর আগ্রহে অপেক্ষমাণ',
    extra: 'ফলাফলের জন্য পরীক্ষার্থীরা তীর্থের কাকের মতো অপেক্ষা করছে।',
  },
  {
    id: 'b12',
    category: 'bagdhara',
    front: 'তালকানা',
    subtitle: 'বাগধারা · ৪০তম বিসিএস',
    answer: 'বেতাল হওয়া / কাণ্ডজ্ঞানহীন',
    extra: 'সুর-তালের জ্ঞান না থাকা থেকে ‘কাণ্ডজ্ঞানহীন’ অর্থ এসেছে।',
  },
  {
    id: 'b13',
    category: 'bagdhara',
    front: 'দুধের মাছি',
    subtitle: 'বাগধারা',
    answer: 'সুসময়ের বন্ধু',
    extra: 'ইংরেজিতে: Fair-weather friend। বিপদ এলে এরা সরে পড়ে।',
  },
  {
    id: 'b14',
    category: 'bagdhara',
    front: 'ননীর পুতুল',
    subtitle: 'বাগধারা',
    answer: 'শ্রমবিমুখ / অত্যন্ত কোমল স্বভাবের',
    extra: 'সামান্য পরিশ্রম বা রোদেই যে কাতর হয়ে পড়ে।',
  },
  {
    id: 'b15',
    category: 'bagdhara',
    front: 'বকধার্মিক',
    subtitle: 'বাগধারা',
    answer: 'ভণ্ড সাধু / কপটচারী',
    extra: 'সমার্থক বাগধারা: বিড়াল তপস্বী, ভিজে বিড়াল।',
  },
  {
    id: 'b16',
    category: 'bagdhara',
    front: 'ভস্মে ঘি ঢালা',
    subtitle: 'বাগধারা',
    answer: 'নিষ্ফল কাজ / পণ্ডশ্রম',
    extra: 'আগুনের বদলে ছাইয়ে ঘি ঢাললে কোনো লাভ হয় না।',
  },
  {
    id: 'b17',
    category: 'bagdhara',
    front: 'মগের মুল্লুক',
    subtitle: 'বাগধারা',
    answer: 'অরাজক দেশ / অনিয়মের রাজত্ব',
    extra: 'যেখানে আইন-কানুনের কোনো বালাই নেই।',
  },
  {
    id: 'b18',
    category: 'bagdhara',
    front: 'রাবণের চিতা',
    subtitle: 'বাগধারা · ৪১তম বিসিএস',
    answer: 'চির অশান্তি',
    extra: 'যেই আগুন কখনো নেভে না — চিরস্থায়ী দুঃখ বা অশান্তি।',
  },
  {
    id: 'b19',
    category: 'bagdhara',
    front: 'শাঁখের করাত',
    subtitle: 'বাগধারা',
    answer: 'উভয় সংকট',
    extra: 'শাঁখ কাটার করাত যেতেও কাটে, আসতেও কাটে — দুই দিকেই বিপদ।',
  },
  {
    id: 'b20',
    category: 'bagdhara',
    front: 'হাড়ে দুব্বো গজানো',
    subtitle: 'বাগধারা',
    answer: 'অত্যন্ত অলস হওয়া',
    extra: 'এক জায়গায় বসে থাকতে থাকতে শরীরে ঘাস জন্মানোর কল্পনা।',
  },
  {
    id: 'b21',
    category: 'bagdhara',
    front: 'উনপাঁজুরে',
    subtitle: 'বাগধারা · ৪৩তম বিসিএস',
    answer: 'দুর্বল / হতভাগ্য',
    extra: 'যার পাঁজর সংখ্যায় কম — ক্ষীণকায় বা হতভাগ্য।',
  },
  {
    id: 'b22',
    category: 'bagdhara',
    front: 'কেঁচে গণ্ডূষ',
    subtitle: 'বাগধারা · ৪৪তম বিসিএস',
    answer: 'পুনরায় আরম্ভ করা',
    extra: 'ভুল হলে কাজটি আবার গোড়া থেকে শুরু করা।',
  },
  {
    id: 'b23',
    category: 'bagdhara',
    front: 'ঢাকের কাঠি',
    subtitle: 'বাগধারা',
    answer: 'মোসাহেব / তোষামোদকারী',
    extra: 'ঢাকের ইশারায় যেমন কাঠি নাচে, তেমনি পরের কথায় চলা লোক।',
  },
  {
    id: 'b24',
    category: 'bagdhara',
    front: 'শকুনি মামা',
    subtitle: 'বাগধারা',
    answer: 'কপট ব্যক্তি / কুচক্রী আত্মীয়',
    extra: 'মহাভারতের শকুনির মতো বাইরে ভালো সেজে ভেতরে ক্ষতি করে যে।',
  },
  {
    id: 'b25',
    category: 'bagdhara',
    front: 'তামার বিষ',
    subtitle: 'বাগধারা',
    answer: 'অর্থের কুপ্রভাব',
    extra: 'অতিরিক্ত টাকা-পয়সার অহংকারে চরিত্র নষ্ট হওয়া।',
  },
  {
    id: 'b26',
    category: 'bagdhara',
    front: 'সাক্ষী গোপাল',
    subtitle: 'বাগধারা',
    answer: 'নিষ্ক্রিয় দর্শক',
    extra: 'উপস্থিত থেকেও যে কোনো ভূমিকা রাখে না বা প্রতিবাদ করে না।',
  },

  // ---------- 3. বাংলা বানান শুদ্ধি — 26 Frequent Exam Traps ----------
  {
    id: 's01',
    category: 'banan',
    front: 'মুমূর্ষু বানান কোনটি শুদ্ধ?',
    subtitle: 'বানান শুদ্ধি · ৩৭/৪৪তম বিসিএস',
    answer: 'মুমূর্ষু (ম-ু, ম-ূ, ষ-ু)',
    extra: 'কৌশল: প্রথমে উ-কার, মাঝে দীর্ঘ ঊ-কার, শেষে আবার উ-কার (ু-ূ-ু)।',
  },
  {
    id: 's02',
    category: 'banan',
    front: 'বিভীষিকা নাকি বিভিষীকা?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'বিভীষিকা (ভ-ী, ষ-ি)',
    extra: 'কৌশল: দ্বিতীয় বর্ণে দীর্ঘ ঈ-কার (ভী), তৃতীয় বর্ণে হ্রস্ব ই-কার (ষি)।',
  },
  {
    id: 's03',
    category: 'banan',
    front: 'সমীচীন নাকি সমিচীন?',
    subtitle: 'বানান শুদ্ধি · ৩৬তম বিসিএস',
    answer: 'সমীচীন (ম-ী, চ-ী)',
    extra: 'কৌশল: সমীচীন শব্দে দুটিই দীর্ঘ ঈ-কার হয় (মী ও চী)।',
  },
  {
    id: 's04',
    category: 'banan',
    front: 'শুশ্রূষা নাকি সুশ্রুষা?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'শুশ্রূষা (শ-ু, শ্র-ূ, ষ-া)',
    extra: 'প্রথমে তালব্য ‘শ’ + উ-কার, তারপর ‘শ্র’ + দীর্ঘ ঊ-কার, শেষে ‘ষা’।',
  },
  {
    id: 's05',
    category: 'banan',
    front: 'আকাঙ্ক্ষা বানানে যুক্তবর্ণ কী?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'আকাঙ্ক্ষা (ঙ + ক্ষ)',
    extra: 'সতর্কতা: ‘আকাংখা’ বা ‘আকাঙ্খা’ ভুল — অবশ্যই ঙ+ক্ষ (ঙ্ক্ষ) হবে।',
  },
  {
    id: 's06',
    category: 'banan',
    front: 'সান্ত্বনা নাকি শান্তনা?',
    subtitle: 'বানান শুদ্ধি · ৪০তম বিসিএস',
    answer: 'সান্ত্বনা (দন্ত্য ‘স’ ও ন্ত্ব = ন+ত+ব)',
    extra: '‘ব’-ফলা যুক্ত থাকে: সান্ত্বনা।',
  },
  {
    id: 's07',
    category: 'banan',
    front: 'পিপীলিকা কোনটি শুদ্ধ?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'পিপীলিকা (প-ি, প-ী, ল-ি)',
    extra: 'কৌশল: প-ই, প-ঈ, ল-ই (অর্থাৎ হ্রস্ব, দীর্ঘ, হ্রস্ব)।',
  },
  {
    id: 's08',
    category: 'banan',
    front: 'শারীরিক নাকি শারিরীক?',
    subtitle: 'বানান শুদ্ধি · ৪১তম বিসিএস',
    answer: 'শারীরিক (র-ী, র-ি)',
    extra: 'শরীর + ইক = শারীরিক (র-তে দীর্ঘ ঈ-কার অটুট থাকে, পরেরটি ইক প্রত্যয়ের ই-কার)।',
  },
  {
    id: 's09',
    category: 'banan',
    front: 'ভৌগোলিক নাকি ভৌগলিক?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'ভৌগোলিক (ভ-ৌ, গ-ো, ল-ি)',
    extra: 'ভূগোল + ইক = ভৌগোলিক (‘গো’ ও-কারসহ বসে)।',
  },
  {
    id: 's10',
    category: 'banan',
    front: 'অভ্যন্তরীণ নাকি আভ্যন্তরীণ?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'অভ্যন্তরীণ (অভ্যন্তর + ঈন)',
    extra: '‘আভ্যন্তরীণ’ অশুদ্ধ; সঠিক রূপ ‘অভ্যন্তরীণ’ (শেষে মূর্ধন্য ‘ণ’)।',
  },
  {
    id: 's11',
    category: 'banan',
    front: 'মুহূর্ত নাকি মূহুর্ত?',
    subtitle: 'বানান শুদ্ধি · ৩৮তম বিসিএস',
    answer: 'মুহূর্ত (ম-ু, হ-ূ, র্ত)',
    extra: 'ম-এ হ্রস্ব উ-কার, হ-এ দীর্ঘ ঊ-কার (মু + হূ + র্ত)।',
  },
  {
    id: 's12',
    category: 'banan',
    front: 'দুরবস্থা নাকি দুরাবস্থা?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'দুরবস্থা (দুঃ + অবস্থা)',
    extra: 'সন্ধি: দুঃ + অবস্থা = দুরবস্থা। ‘রাব’ বা আ-কার হবে না।',
  },
  {
    id: 's13',
    category: 'banan',
    front: 'গীতাঞ্জলি নাকি গীতাঞ্জলী?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'গীতাঞ্জলি (শেষে হ্রস্ব ই-কার)',
    extra: '‘অঞ্জলি’ যোগে গঠিত সব শব্দে শেষে হ্রস্ব ই-কার হয়: শ্রদ্ধাঞ্জলি, পুষ্পাঞ্জলি।',
  },
  {
    id: 's14',
    category: 'banan',
    front: 'দারিদ্র্য নাকি দারিদ্রতা?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'দারিদ্র্য অথবা দরিদ্রতা',
    extra: 'য-ফলা ও ‘তা’ প্রত্যয় একসাথে বসে না (দারিদ্র্যতা ভুল; সৌজন্যতা ভুল)।',
  },
  {
    id: 's15',
    category: 'banan',
    front: 'ন্যূনতম নাকি নূন্যতম?',
    subtitle: 'বানান শুদ্ধি · ৪৩তম বিসিএস',
    answer: 'ন্যূনতম (ন + য-ফলা + দীর্ঘ ঊ-কার)',
    extra: 'ঊন শব্দ থেকে ন্যূন (নি + ঊন = ন্যূন) + তম = ন্যূনতম।',
  },
  {
    id: 's16',
    category: 'banan',
    front: 'উজ্জ্বল নাকি উজ্জল?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'উজ্জ্বল (উৎ + জ্বল = উ-জ-জ-ব-ল)',
    extra: 'জ্বল ধাতুর ব-ফলা লোপ পায় না — প্রোজ্জ্বল, সমুজ্জ্বল।',
  },
  {
    id: 's17',
    category: 'banan',
    front: 'স্বায়ত্তশাসন বানান কোনটি?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'স্বায়ত্তশাসন (ত্ত, তালব্য শ)',
    extra: 'স্ব + আয়ত্ত + শাসন — ‘ত’-এ ব-ফলা নেই, শুধু ত্ত।',
  },
  {
    id: 's18',
    category: 'banan',
    front: 'বুদ্ধিজীবী কোনটি শুদ্ধ?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'বুদ্ধিজীবী (জ-ী, ব-ী)',
    extra: '‘জীবী’ যুক্ত সব শব্দে জ ও ব দুটোতেই দীর্ঘ ঈ-কার (শ্রমজীবী, কৃষিজীবী)।',
  },
  {
    id: 's19',
    category: 'banan',
    front: 'অহোরাত্র নাকি অহোরাত্রি?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'অহোরাত্র (অহঃ + রাত্র)',
    extra: 'সমাসবদ্ধ পদে ‘রাত্রি’ পরিবর্তিত হয়ে ‘রাত্র’ হয় (দিবারাত্র, পূর্বরাত্র)।',
  },
  {
    id: 's20',
    category: 'banan',
    front: 'অপরাহ্ণ নাকি অপরাহ্ন?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'অপরাহ্ণ (হ + মূর্ধন্য ণ)',
    extra: 'পূর্বাহ্ন-তে দন্ত্য ‘ন’ নিচে, অপরাহ্ণ ও মধ্যাহ্ণ-তে মূর্ধন্য ‘ণ’ নিচে বসে।',
  },
  {
    id: 's21',
    category: 'banan',
    front: 'নিশীথিনী কোনটি শুদ্ধ?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'নিশীথিনী (ন-ি, শ-ী, থ-ি, ন-ী)',
    extra: 'কৌশল: ১ম ও ৩য় ই-কার (হ্রস্ব), ২য় ও ৪র্থ ঈ-কার (দীর্ঘ)।',
  },
  {
    id: 's22',
    category: 'banan',
    front: 'মনঃকষ্ট নাকি মনকষ্ট?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'মনঃকষ্ট (বিসর্গসহ)',
    extra: 'ক/খ/প/ফ পরে থাকলে বিসর্গ বজায় থাকে — মনঃকষ্ট, প্রাতঃকাল, শিরঃপীড়া।',
  },
  {
    id: 's23',
    category: 'banan',
    front: 'প্রতিযোগিতা নাকি প্রতিযোগীতা?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'প্রতিযোগিতা (হ্রস্ব ই-কার)',
    extra: 'মূল শব্দ ‘প্রতিযোগী’ (ঈ-কার), তবে ‘তা’ যুক্ত হলে গ-এ হ্রস্ব ই-কার হয়।',
  },
  {
    id: 's24',
    category: 'banan',
    front: 'ইতোমধ্যে নাকি ইতিমধ্যে?',
    subtitle: 'বানান শুদ্ধি · বাংলা একাডেমি',
    answer: 'ইতোমধ্যে (ইতঃ + মধ্যে)',
    extra: 'প্রমিত বাংলা বানান নিয়ম অনুযায়ী বিসর্গ সন্ধিতে ‘ইতোমধ্যে’ শুদ্ধ।',
  },
  {
    id: 's25',
    category: 'banan',
    front: 'শিরশ্ছেদ নাকি শিরচ্ছেদ?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'শিরশ্ছেদ (শিরঃ + ছেদ)',
    extra: 'চ/ছ পরে থাকলে বিসর্গের স্থানে ‘শ’ হয় (নিশ্চয়, শিরশ্ছেদ)।',
  },
  {
    id: 's26',
    category: 'banan',
    front: 'ভুবন নাকি ভূবন?',
    subtitle: 'বানান শুদ্ধি',
    answer: 'ভুবন (ভ-ু, হ্রস্ব উ-কার)',
    extra: 'ভূমি, ভূগোল-এ দীর্ঘ ঊ-কার; কিন্তু ভুবন ও ত্রিভুবন-এ হ্রস্ব উ-কার।',
  },

  // ---------- 4. এককথায় প্রকাশ — 26 Classic BCS Items ----------
  {
    id: 'e01',
    category: 'ek_kotha',
    front: 'যা দমন করা যায় না',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অদম্য',
    extra: 'আর ‘যা দমন করা কষ্টকর’ হলে উত্তর হবে: দুর্দমনীয়।',
  },
  {
    id: 'e02',
    category: 'ek_kotha',
    front: 'যে ভবিষ্যৎ না ভেবেই কাজ করে',
    subtitle: 'এককথায় প্রকাশ · ৩৫/৪২তম বিসিএস',
    answer: 'অবিমৃষ্যকারী',
    extra: 'বিপরীতে যে সব ভেবেচিন্তে কাজ করে: দূরদর্শী বা পরিণামদর্শী।',
  },
  {
    id: 'e03',
    category: 'ek_kotha',
    front: 'যে নারী জীবনে একটিমাত্র সন্তান প্রসব করেছে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'কাকবন্ধ্যা',
    extra: 'আর যে নারীর কখনো সন্তান হয় না: বন্ধ্যা।',
  },
  {
    id: 'e04',
    category: 'ek_kotha',
    front: 'উপকারীর অপকার করে যে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'কৃতঘ্ন',
    extra: 'উপকারীর উপকার স্বীকার করে: কৃতজ্ঞ; অস্বীকার করে: অকৃতজ্ঞ।',
  },
  {
    id: 'e05',
    category: 'ek_kotha',
    front: 'জয় করার ইচ্ছা',
    subtitle: 'এককথায় প্রকাশ · ৩৮তম বিসিএস',
    answer: 'জিগীষা',
    extra: 'জানার ইচ্ছা: জিজ্ঞাসা · দেখার ইচ্ছা: দিদৃক্ষা · বেঁচে থাকার ইচ্ছা: জিজীবিষা।',
  },
  {
    id: 'e06',
    category: 'ek_kotha',
    front: 'হনন করার ইচ্ছা',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'জিঘাংসা',
    extra: 'ইহা থেকে ‘জিঘাংসু’ (হত্যাকামী) বিশেষণটি এসেছে।',
  },
  {
    id: 'e07',
    category: 'ek_kotha',
    front: 'ক্ষমা পাওয়ার যোগ্য',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'ক্ষমার্হ',
    extra: '‘পূজার যোগ্য’ = পূজার্হ; ‘প্রশংসার যোগ্য’ = প্রশংসার্হ।',
  },
  {
    id: 'e08',
    category: 'ek_kotha',
    front: 'গমন করতে পারে না যে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'নগ (পর্বত বা বৃক্ষ)',
    extra: 'ন = নয়, গ = গমন করে যে — অর্থাৎ স্থির বা পর্বত।',
  },
  {
    id: 'e09',
    category: 'ek_kotha',
    front: 'হাতির ডাক',
    subtitle: 'এককথায় প্রকাশ · ৪০তম বিসিএস',
    answer: 'বৃংহণ',
    extra: 'সিংহের গর্জন: হুংকার · ঘোড়ার ডাক: হ্রেষা · ময়ূরের ডাক: কেকা।',
  },
  {
    id: 'e10',
    category: 'ek_kotha',
    front: 'বাঘের চর্ম / চামড়া',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'কৃত্তি',
    extra: 'হরিণের চামড়া: অজিন।',
  },
  {
    id: 'e11',
    category: 'ek_kotha',
    front: 'যা পূর্বে দেখা যায়নি',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অদৃষ্টপূর্ব',
    extra: 'যা পূর্বে শোনা যায়নি: অশ্রুতপূর্ব; যা পূর্বে ছিল এখন নেই: ভূতপূর্ব।',
  },
  {
    id: 'e12',
    category: 'ek_kotha',
    front: 'যা বিনা যত্নে উৎপন্ন হয়',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অযত্নসম্ভূত',
    extra: 'বাংলার জনপ্রিয় বিসিএস প্রশ্ন।',
  },
  {
    id: 'e13',
    category: 'ek_kotha',
    front: 'যা কষ্টে জয় করা যায়',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'দুর্জয়',
    extra: 'যা কষ্টে লাভ করা যায়: দুর্লভ; যা সহজে জয় করা যায়: সুজয়।',
  },
  {
    id: 'e14',
    category: 'ek_kotha',
    front: 'অনেকের মধ্যে একজন',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অন্যতম',
    extra: 'অন্যদের সাথে তুলনায় অন্যতম বিশেষ পদ।',
  },
  {
    id: 'e15',
    category: 'ek_kotha',
    front: 'মৃতের মতো অবস্থা যার',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'মুমূর্ষু',
    extra: 'মরতে বসেছে এমন অবস্থা বোঝাতে মুমূর্ষু ব্যবহৃত হয়।',
  },
  {
    id: 'e16',
    category: 'ek_kotha',
    front: 'দুই তীরের মধ্যবর্তী স্থান',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অন্তরীপ',
    extra: 'স্থলভাগের যে অংশ সমুদ্রের দিকে প্রসারিত থাকে।',
  },
  {
    id: 'e17',
    category: 'ek_kotha',
    front: 'যে নারীর স্বামী ও পুত্র নেই',
    subtitle: 'এককথায় প্রকাশ · ৩৯/৪৩তম বিসিএস',
    answer: 'অবীরা',
    extra: 'স্বামী বিদেশে থাকলে: প্রোষিতভর্তৃকা; স্বামী জীবিত থাকলে: সধবা।',
  },
  {
    id: 'e18',
    category: 'ek_kotha',
    front: 'একই মাতার উদরে জাত যে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'সহোদর',
    extra: 'একই পিতার সন্তান: বৈমাত্রেয় (যদি মাতা ভিন্ন হয়)।',
  },
  {
    id: 'e19',
    category: 'ek_kotha',
    front: 'রাত্রির মধ্যভাগ',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'মহানিশা',
    extra: 'রাত্রির প্রথম ভাগ: পূর্বরাত্র · শেষ ভাগ: পররাত্র বা ব্রাহ্মমুহূর্ত।',
  },
  {
    id: 'e20',
    category: 'ek_kotha',
    front: 'আকাশ ও পৃথিবীর অন্তরাল',
    subtitle: 'এককথায় প্রকাশ · ৩৬তম বিসিএস',
    answer: 'রোদসী / ক্রন্দসী',
    extra: 'বিভিন্ন বিসিএস ও নিয়োগ পরীক্ষায় বহুবার এসেছে।',
  },
  {
    id: 'e21',
    category: 'ek_kotha',
    front: 'চৈত্র মাসের ফসল',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'চৈতালি',
    extra: 'হেমন্তের ফসল: হৈমন্তিক; অগ্রহায়ণের গানে/উৎসব: নবান্ন।',
  },
  {
    id: 'e22',
    category: 'ek_kotha',
    front: 'যে মেয়ের বিয়ে হয়নি',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'অনূঢ়া',
    extra: 'বানানে দীর্ঘ ঊ-কার: অনূঢ়া। বিবাহিত হলে: ঊঢ়া বা পরোঢ়া।',
  },
  {
    id: 'e23',
    category: 'ek_kotha',
    front: 'নৌকা দ্বারা জীবিকা নির্বাহ করে যে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'নাবিক',
    extra: 'নৌকা চালনার যোগ্য স্থান: নাব্য।',
  },
  {
    id: 'e24',
    category: 'ek_kotha',
    front: 'সবকিছু সহ্য করে যে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'সর্বংসহা',
    extra: 'বসুন্ধরা বা পৃথিবীর এককথায় রূপ হিসেবে ব্যবহৃত হয়।',
  },
  {
    id: 'e25',
    category: 'ek_kotha',
    front: 'কপালে আঁকা তিলক / অলংকার',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'রসকলি',
    extra: 'কপালের সৌন্দর্যমণ্ডিত চিহ্ন।',
  },
  {
    id: 'e26',
    category: 'ek_kotha',
    front: 'নিজেকে যে পণ্ডিত মনে করে',
    subtitle: 'এককথায় প্রকাশ',
    answer: 'পণ্ডিতম্মন্য',
    extra: 'বানান সতর্কতা: পণ্ডিত + ম্মন্য (দুটি ম একসাথে)।',
  },
];

export interface DailyFlipDeckProgress {
  masteredIds: string[];
  reviewIds: string[];
  streakDays: number;
  lastCompletedDate: string;
  todayDateKey: string;
  todayReviewedIds: string[];
  xpAwardedDateKey?: string;
}

const STORAGE_KEY = 'prg_daily_flip_deck_v1';

export function getDhakaDateKey(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function loadDailyFlipProgress(): DailyFlipDeckProgress {
  const todayKey = getDhakaDateKey();
  const empty: DailyFlipDeckProgress = {
    masteredIds: [],
    reviewIds: [],
    streakDays: 0,
    lastCompletedDate: '',
    todayDateKey: todayKey,
    todayReviewedIds: [],
    xpAwardedDateKey: '',
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DailyFlipDeckProgress>;
    const sameDay = parsed.todayDateKey === todayKey;
    return {
      masteredIds: Array.isArray(parsed.masteredIds)
        ? parsed.masteredIds.filter((x): x is string => typeof x === 'string')
        : [],
      reviewIds: Array.isArray(parsed.reviewIds)
        ? parsed.reviewIds.filter((x): x is string => typeof x === 'string')
        : [],
      streakDays: typeof parsed.streakDays === 'number' && parsed.streakDays >= 0 ? parsed.streakDays : 0,
      lastCompletedDate: typeof parsed.lastCompletedDate === 'string' ? parsed.lastCompletedDate : '',
      todayDateKey: todayKey,
      todayReviewedIds:
        sameDay && Array.isArray(parsed.todayReviewedIds)
          ? parsed.todayReviewedIds.filter((x): x is string => typeof x === 'string')
          : [],
      xpAwardedDateKey:
        typeof parsed.xpAwardedDateKey === 'string' ? parsed.xpAwardedDateKey : '',
    };
  } catch {
    return empty;
  }
}

export function saveDailyFlipProgress(progress: DailyFlipDeckProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normalizeCardKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/['"`“”‘’.,?!:;।()\[\]\s]+/g, ' ')
    .trim();
}

function extractSpeechTarget(questionText: string, answerText: string): string | undefined {
  const quoted = questionText.match(/['"‘“]([A-Za-z][A-Za-z\s'-]{1,36})['"’”]/);
  if (quoted?.[1]) return quoted[1].trim();
  const afterOf = questionText.match(/(?:synonym|antonym|meaning|opposite)\s+(?:of|for)\s+(?:the\s+word\s+)?([A-Za-z][A-Za-z'-]{1,30})/i);
  if (afterOf?.[1]) return afterOf[1].trim();
  const ansEn = answerText.match(/\b([A-Za-z][A-Za-z'-]{2,30})\b/);
  if (ansEn?.[1] && !/^(the|and|for|with|from|that|this)$/i.test(ansEn[1])) {
    return ansEn[1].trim();
  }
  const anyEn = questionText.match(/\b([A-Za-z]{4,28})\b/g);
  if (anyEn?.length) {
    const skip = new Set([
      'what', 'which', 'choose', 'correct', 'synonym', 'antonym', 'meaning',
      'word', 'following', 'select', 'below', 'spelling', 'spelled', 'phrase',
      'idiom', 'sentence', 'blank', 'fill', 'appropriate', 'preposition',
    ]);
    const match = anyEn.find((w) => !skip.has(w.toLowerCase()));
    if (match) return match;
  }
  return undefined;
}

export function buildDynamicFlipCardsFromBank(questions: Question[]): DailyFlipCard[] {
  if (!Array.isArray(questions) || !questions.length) return [];

  const seenFronts = new Set<string>(
    DAILY_FLIP_CARDS.map((c) => normalizeCardKey(c.front)).filter(Boolean),
  );
  const dynamicCards: DailyFlipCard[] = [];

  for (const q of questions) {
    if (!q || !q.q || !Array.isArray(q.opts) || typeof q.ans !== 'number') continue;
    const answerText = String(q.opts[q.ans] ?? '').trim();
    if (!answerText) continue;

    const qText = q.q.replace(/\s+/g, ' ').trim();
    if (qText.length < 4 || qText.length > 220) continue;

    const catLower = (q.cat || '').toLowerCase();
    const combined = `${qText} ${q.cat || ''}`.toLowerCase();

    const isEnglishCat =
      catLower.includes('english') ||
      catLower.includes('ইংরেজি') ||
      catLower.includes('ইংলিশ') ||
      catLower.includes('vocab');
    const isBanglaCat =
      catLower.includes('bangla') ||
      catLower.includes('bengali') ||
      catLower.includes('বাংলা');

    const isVocabKeyword =
      /(synonym|antonym|meaning of|opposite of|idiom|phrase|one word|correctly spelt|spelling|ভোকাবুলারি|প্রতিশব্দ ইংরেজি)/i.test(
        combined,
      );
    const isBagdhara = /(বাগধারা|প্রবাদ|প্রবচন)/i.test(combined);
    const isBanan = /(বানান|শুদ্ধ|অশুদ্ধ|সন্ধি|ণ-ত্ব|ষ-ত্ব)/i.test(combined) && !isEnglishCat;
    const isEkKotha =
      /(এক কথায়|এককথায়|বাক্য সংকোচন|সমার্থক|প্রতিশব্দ|বিপরীতার্থক|বিপরীত শব্দ)/i.test(
        combined,
      );

    let category: FlipCardCategory | null = null;
    if (isVocabKeyword || (isEnglishCat && /(word|means|stands for|refers to)/i.test(combined))) {
      category = 'vocab';
    } else if (isBagdhara) {
      category = 'bagdhara';
    } else if (isBanan) {
      category = 'banan';
    } else if (isEkKotha) {
      category = 'ek_kotha';
    } else if (isEnglishCat || isBanglaCat) {
      category = 'lang_bank';
    }

    if (!category) continue;

    const key = normalizeCardKey(qText);
    if (!key || seenFronts.has(key)) continue;
    seenFronts.add(key);

    const speechWord =
      category === 'vocab' || isEnglishCat
        ? extractSpeechTarget(qText, answerText)
        : undefined;

    const expClean = (q.exp || '').replace(/\s+/g, ' ').trim();
    const altHints = q.opts
      .filter((_, idx) => idx !== q.ans)
      .map((o) => String(o || '').trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' · ');

    dynamicCards.push({
      id: `qb_${q.id}`,
      category,
      front: qText,
      subtitle: `প্রশ্নব্যাংক · ${q.cat || 'সাধারণ'}`,
      answer: answerText,
      extra: expClean || (altHints ? `অন্য অপশন: ${altHints}` : undefined),
      speechWord,
      source: 'bank',
    });
  }

  return dynamicCards;
}

export function getMergedFlipCards(questions: Question[] = []): DailyFlipCard[] {
  const curated = DAILY_FLIP_CARDS.map((c) => ({ ...c, source: 'curated' as const }));
  if (!questions.length) return curated;
  return [...curated, ...buildDynamicFlipCardsFromBank(questions)];
}

export function getDailyMixCards(
  dateKey: string,
  masteredIds: string[],
  reviewIds: string[],
  count = 15,
  pool: DailyFlipCard[] = DAILY_FLIP_CARDS,
): DailyFlipCard[] {
  const masteredSet = new Set(masteredIds);
  const reviewSet = new Set(reviewIds);

  const rankCard = (a: DailyFlipCard, b: DailyFlipCard) => {
    const scoreA = reviewSet.has(a.id) ? 0 : masteredSet.has(a.id) ? 2 : 1;
    const scoreB = reviewSet.has(b.id) ? 0 : masteredSet.has(b.id) ? 2 : 1;
    if (scoreA !== scoreB) return scoreA - scoreB;
    return hashSeed(`${dateKey}:${a.id}`) - hashSeed(`${dateKey}:${b.id}`);
  };

  const pickFromCat = (cat: FlipCardCategory, n: number, excludeIds: Set<string>) => {
    const catPool = pool.filter((c) => c.category === cat && !excludeIds.has(c.id));
    const chosen = [...catPool].sort(rankCard).slice(0, n);
    chosen.forEach((c) => excludeIds.add(c.id));
    return chosen;
  };

  const usedIds = new Set<string>();
  // Balanced daily mix: 4 vocab + 3 bagdhara + 3 banan + 3 ek_kotha + 2 lang_bank (plus backfill if any cat is small)
  const mix: DailyFlipCard[] = [
    ...pickFromCat('vocab', 4, usedIds),
    ...pickFromCat('bagdhara', 3, usedIds),
    ...pickFromCat('banan', 3, usedIds),
    ...pickFromCat('ek_kotha', 3, usedIds),
    ...pickFromCat('lang_bank', 2, usedIds),
  ];

  if (mix.length < count) {
    const extra = pool
      .filter((c) => !usedIds.has(c.id))
      .sort(rankCard)
      .slice(0, count - mix.length);
    mix.push(...extra);
  }

  return mix
    .sort((a, b) => hashSeed(`${dateKey}:mix:${a.id}`) - hashSeed(`${dateKey}:mix:${b.id}`))
    .slice(0, count);
}
