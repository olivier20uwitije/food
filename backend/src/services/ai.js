const { pool } = require('../config/db');

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'can', 'how', 'what', 'when', 'where', 'who', 'why', 'with',
  'you', 'your', 'our', 'does', 'did', 'was', 'were', 'will', 'would', 'should', 'could',
  'about', 'from', 'this', 'that', 'there', 'their', 'have', 'has', 'had', 'into', 'get',
  'please', 'tell', 'give', 'need', 'want', 'know', 'does', 'ni', 'na', 'ku', 'mu', 'cya',
  'kuki', 'gute', 'iki', 'iki', 'nde', 'rya', 'bya', 'kwa', 'niba', 'kandi', 'cyangwa',
  'is', 'am', 'be', 'been', 'being', 'do', 'of', 'on', 'in', 'at', 'to', 'it', 'its', 'my',
  'me', 'we', 'us', 'they', 'them', 'he', 'she', 'his', 'her', 'him', 'an', 'as', 'or', 'so',
  'if', 'no', 'not', 'but', 'all', 'any', 'some', 'just', 'also', 'very', 'more', 'most',
  'than', 'then', 'now', 'out', 'up', 'down', 'over', 'off', 'own', 'same', 'too', 'only',
  'these', 'those', 'here', 'been', 'say', 'said', 'one', 'two', 'use', 'make', 'made',
]);

const FALLBACK = {
  en: {
    answer:
      "I don't have verified university information to answer that question yet. To avoid giving you incorrect information, please contact the Registrar's Office (registrar@ku.ac.rw) or Student Affairs (students@ku.ac.rw). I can help with registration, tuition fees, timetables, examinations, campus services, meal cards, university policies, and official announcements.",
    officeName: "Registrar's Office / Student Affairs",
    officeContact: 'registrar@ku.ac.rw | students@ku.ac.rw',
  },
  rw: {
    answer:
      'Nta makuru yemewe ya kaminuza mfite kuri icyo kibazo. Kugira ngo ntagutange amakuru atari ukuri, vugana n’Ibiro by’Ibaruwa ry’Amasomo (registrar@ku.ac.rw) cyangwa Ibiro by’Abanyeshuri (students@ku.ac.rw). Nshobora kugufasha ku bijyanye n’iyandikishwa, amafaranga y’ishuri, gahunda y’amasomo, ibizamini, serivisi z’ikigo, ikarita y’amafunguro, amabwiriza ya kaminuza, n’amatangazo yemewe.',
    officeName: "Ibiro by'Ibaruwa ry'Amasomo / Ibiro by'Abanyeshuri",
    officeContact: 'registrar@ku.ac.rw | students@ku.ac.rw',
  },
};

const GREETING = {
  en:
    'Hello! I am the UniMeal University Assistant. I can answer questions using approved university information about registration, fees, examinations, timetables, campus services, policies, announcements, and meal cards. How can I help you today?',
  rw:
    'Muraho! Ndi umufasha wa UniMeal wa Kaminuza. Nshobora gusubiza ibibazo ukoresheje amakuru yemewe ya kaminuza ku bijyanye n’iyandikishwa, amafaranga, ibizamini, gahunda y’amasomo, serivisi z’ikigo, amabwiriza, amatangazo, n’ikarita y’amafunguro. Nakugira nte uyu munsi?',
};

const THANKS = {
  en:
    'You are welcome! If you have another question about registration, fees, examinations, campus services, meal cards, or any university service, just ask.',
  rw:
    'Murakaza neza! Niba ufite ikindi kibazo ku bijyanye n’iyandikishwa, amafaranga, ibizamini, serivisi z’ikigo, ikarita y’amafunguro, cyangwa serivisi iyo ari yo yose ya kaminuza, baza gusa.',
};

const CLOSING = {
  en: 'Goodbye! Feel free to come back any time you need university information. Have a great day.',
  rw: 'Murabeho! Ushobora kugaruka igihe cyose ukeneye amakuru ya kaminuza. Ugire umunsi mwiza.',
};

const CATEGORY_HINTS = {
  Registration: 'register sign up enroll enrolment admission course selection module semester iyandikishe iyandikisha niyandikisha kwiyandikisha kwandikisha guhitamo amasomo',
  Fees: 'payment pay tuition cost price invoice receipt balance scholarship bursary refund fees amafaranga kwishyura fagitire',
  Examinations: 'exam test results marks grades gpa transcript resit supplementary clash ikizamini ibizamini amanota ibisubizo',
  Timetables: 'schedule class times lectures timetable calendar gahunda amasaha amasomo',
  Academics: 'gpa grading probation advisor credits curriculum course programme amasomo amanota',
  'Campus Services': 'library hostel accommodation clinic health hospital id card password portal wifi internet transport bus sports isomero ivuriro ubuzima ikarita',
  'Meal Card': 'meal food eat lunch dinner qr code scan subscription plan restaurant menu cafeteria amafunguro ifunguro resitora',
  Policies: 'rules regulation attendance plagiarism integrity conduct discipline amabwiriza itegeko',
  Announcements: 'news notice announcement updates matangazo amakuru itangazo',
  FAQ: 'support contact ubufasha ikibazo',
};

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC = new Set([
  'university', 'universities', 'student', 'students', 'campus', 'school', 'college', 'programme',
  'program', 'kaminuza', 'umunyeshuri', 'abanyeshuri', 'ikigo', 'amakuru', 'icyo', 'kibazo',
]);

function tokenize(value) {
  return normalize(value)
    .split(' ')
    .filter((token) => token.length > 2 && !STOPWORDS.has(token) && !GENERIC.has(token));
}

function tokensMatch(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  const length = Math.min(a.length, b.length, 6);
  return a.slice(0, length) === b.slice(0, length);
}

function includesToken(tokens, target) {
  return tokens.some((token) => tokensMatch(token, target));
}

function scoreEntry(entry, normalizedQuestion, questionTokens) {
  let score = 0;
  const keywordSource = `${entry.keywords || ''}, ${CATEGORY_HINTS[entry.category] || ''}`;
  const keywords = keywordSource
    .split(',')
    .map((item) => normalize(item))
    .filter(Boolean);

  for (const keyword of keywords) {
    if (keyword.length < 3) continue;
    if (normalizedQuestion.includes(keyword)) {
      score += keyword.includes(' ') ? 6 : 5;
      continue;
    }
    const keywordTokens = keyword.split(' ').filter((token) => token.length > 2 && !STOPWORDS.has(token));
    if (!keywordTokens.length) continue;
    let hits = 0;
    for (const keywordToken of keywordTokens) {
      if (includesToken(questionTokens, keywordToken)) hits += 1;
    }
    if (hits > 0) {
      score += keywordTokens.length === 1 ? 3 : Math.min(6, hits * 2);
    }
  }

  const entryTokens = tokenize(`${entry.question} ${entry.category} ${keywordSource.replace(/,/g, ' ')}`);
  for (const token of questionTokens) {
    if (includesToken(entryTokens, token)) score += 3;
  }

  const category = normalize(entry.category);
  if (category && normalizedQuestion.includes(category)) score += 2;
  return score;
}

async function getSuggestions() {
  const [rows] = await pool.query(
    `SELECT id, category, question FROM ai_knowledge ORDER BY category ASC, id ASC`
  );
  const byCategory = new Map();
  for (const row of rows) {
    if (!byCategory.has(row.category)) byCategory.set(row.category, row);
  }
  return Array.from(byCategory.values()).slice(0, 8);
}

async function ask({ question, language = 'en', studentId = null }) {
  const lang = language === 'rw' ? 'rw' : 'en';
  const normalizedQuestion = normalize(question);
  const questionTokens = tokenize(question);

  function smallTalk(answer, category) {
    return {
      answer,
      language: lang,
      matched: true,
      confidence: 100,
      category,
      officeName: null,
      officeContact: null,
      sourceQuestion: null,
    };
  }

  if (/^(hi|hello|hey|muraho|bite|good (morning|afternoon|evening))\b/.test(normalizedQuestion)) {
    return smallTalk(GREETING[lang], 'Greeting');
  }

  if (/^(thank|thanks|thank you|murakoze|urakoze|asante)\b/.test(normalizedQuestion)) {
    return smallTalk(THANKS[lang], 'Greeting');
  }

  if (/^(bye|goodbye|see you|murabeho|urabeho)\b/.test(normalizedQuestion)) {
    return smallTalk(CLOSING[lang], 'Greeting');
  }

  const [rows] = await pool.query(
    `SELECT id, category, question, answer_en, answer_rw, keywords, office_name, office_contact
     FROM ai_knowledge`
  );

  let best = null;
  let bestScore = 0;
  for (const entry of rows) {
    const score = scoreEntry(entry, normalizedQuestion, questionTokens);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }

  const matched = Boolean(best && bestScore >= 3);
  const answer = matched
    ? lang === 'rw'
      ? best.answer_rw || best.answer_en
      : best.answer_en || best.answer_rw
    : FALLBACK[lang].answer;

  const result = {
    answer,
    language: lang,
    matched,
    confidence: matched ? Math.min(99, 55 + bestScore * 4) : 0,
    category: matched ? best.category : 'Not found',
    officeName: matched ? best.office_name : FALLBACK[lang].officeName,
    officeContact: matched ? best.office_contact : FALLBACK[lang].officeContact,
    sourceQuestion: matched ? best.question : null,
  };

  await pool.query(
    `INSERT INTO ai_queries (student_id, question, answer, matched_knowledge_id, language)
     VALUES (?, ?, ?, ?, ?)`,
    [studentId, question.slice(0, 500), answer, matched ? best.id : null, lang]
  );

  return result;
}

module.exports = { ask, getSuggestions, normalize, tokenize, scoreEntry };
