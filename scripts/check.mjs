import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const htmlFiles = [];

function collect(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry !== 'scripts') collect(path);
    } else if (entry.endsWith('.html')) {
      htmlFiles.push(path);
    }
  }
}

collect(root);
htmlFiles.sort();

const failures = [];
const checkedLinks = new Set();

function checkTarget(source, target) {
  if (/^(https?:|mailto:|tel:|data:|\/\/)/.test(target)) return;
  const [pathPart] = target.split('#');
  if (!pathPart) return;
  const key = `${source}|${target}`;
  if (checkedLinks.has(key)) return;
  checkedLinks.add(key);
  const resolved = resolve(dirname(source), decodeURIComponent(pathPart));
  if (!existsSync(resolved)) {
    failures.push(`${relative(root, source)}: missing ${target}`);
  }
}

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const name = relative(root, file);

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    checkTarget(file, match[1]);
  }

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) {
    failures.push(`${name}: duplicate id ${[...new Set(duplicates)].join(', ')}`);
  }

  for (const match of html.matchAll(/href="#([^"]+)"/g)) {
    if (!ids.includes(match[1])) {
      failures.push(`${name}: missing anchor #${match[1]}`);
    }
  }

  const required = [
    /<!doctype html>/i,
    /<title>[^<]+<\/title>/,
    /<meta name="description" content="[^"]+">/,
    /<meta name="theme-color" content="#0B0B0C">/,
    /<a class="skip-link"/,
    /<header class="site-header">/,
    /<footer class="site-footer">/,
    /<main id="main">/,
    /aria-label="Mobile navigation"/,
    /data-current-year/,
  ];

  for (const pattern of required) {
    if (!pattern.test(html)) {
      failures.push(`${name}: missing required structure ${pattern}`);
    }
  }

  const activeCount = (html.match(/aria-current="page"/g) || []).length;
  if (activeCount !== 2) {
    failures.push(`${name}: expected 2 active navigation links, found ${activeCount}`);
  }

  const primaryNav = html.match(/<nav class="primary-nav"[\s\S]*?<\/nav>/)?.[0] || '';
  const footerNav = html.match(/<nav class="footer-nav"[\s\S]*?<\/nav>/)?.[0] || '';
  for (const label of ['Home', 'About', 'Projects', 'Notes', 'Thought Archive', 'Experiments', 'Contact']) {
    if (!primaryNav.includes(`>${label}</a>`)) failures.push(`${name}: primary navigation missing ${label}`);
    if (!footerNav.includes(`>${label}</a>`)) failures.push(`${name}: footer navigation missing ${label}`);
  }

  if (/href="tel:/.test(html)) {
    failures.push(`${name}: primary phone contact must use WhatsApp, not tel:`);
  }

  for (const anchor of html.matchAll(/<a\b([^>]*)>/g)) {
    const attrs = anchor[1];
    if (/href="https:\/\//.test(attrs)) {
      if (!/target="_blank"/.test(attrs)) failures.push(`${name}: external link missing target="_blank"`);
      if (!/rel="[^"]*noopener[^"]*noreferrer[^"]*"/.test(attrs)) failures.push(`${name}: external link missing safe rel`);
    }
  }
}

const contact = readFileSync(join(root, 'contact.html'), 'utf8');
const contactChecks = [
  [/Get in Touch/, 'Get in Touch heading'],
  [/Let's start a conversation/, 'short invitation'],
  [/Chat on WhatsApp/, 'WhatsApp button text'],
  [/href="https:\/\/wa\.me\/260777507770"/, 'WhatsApp href'],
  [/href="mailto:clancyckatongo@gmail\.com"/, 'email href'],
  [/clancyckatongo@gmail\.com<\/a>/, 'email link label'],
  [/<svg class="contact-icon"/, 'envelope icon'],
];
for (const [pattern, label] of contactChecks) {
  if (!pattern.test(contact)) failures.push(`contact.html: missing ${label}`);
}
if ((contact.match(/href="https:\/\/wa\.me\/260777507770"/g) || []).length !== 1) {
  failures.push('contact.html: expected exactly one WhatsApp link');
}
if ((contact.match(/href="mailto:clancyckatongo@gmail\.com"/g) || []).length !== 1) {
  failures.push('contact.html: expected exactly one email link');
}
if (/\+260\s?777\s?507\s?770/.test(contact)) {
  failures.push('contact.html: phone number displayed separately from WhatsApp button');
}
if (/Contact Me|Send an email|More contact details/.test(contact)) {
  failures.push('contact.html: duplicate contact action text present');
}

const projects = readFileSync(join(root, 'projects.html'), 'utf8');
for (const [pattern, label] of [
  [/CLANCY OS/, 'CLANCY OS'],
  [/In development/, 'CLANCY OS status'],
  [/Hospital Information System/, 'Hospital Information System'],
  [/Near completion/, 'Hospital Information System status'],
  [/Twane's Atelier Website/, "Twane's Atelier Website"],
  [/href="https:\/\/twanes\.github\.io\/"/, "Twane's Atelier URL"],
  [/Published/, "Twane's Atelier status"],
  [/CK16 Personal Website/, 'CK16 Personal Website'],
]) {
  if (!pattern.test(projects)) failures.push(`projects.html: missing ${label}`);
}

const ck16Detail = readFileSync(join(root, 'projects/ck16-personal-website.html'), 'utf8');
if (!/<dt class="mono">Status<\/dt><dd><span class="status status--published">Published<\/span><\/dd>/.test(ck16Detail)) {
  failures.push('projects/ck16-personal-website.html: CK16 status must be Published');
}
if (/status--active">In development/.test(ck16Detail)) {
  failures.push('projects/ck16-personal-website.html: old CK16 status still present');
}
const publicationLines = [
  'CK16 · LIVE ON THE INTERNET',
  "The website is live. I checked. You're welcome.",
  "Unless you're reading this from a very convincing screenshot."
];
for (const line of publicationLines) {
  if (!ck16Detail.includes(line)) failures.push(`projects/ck16-personal-website.html: missing publication note "${line}"`);
}
const publicationPages = htmlFiles.filter((file) => readFileSync(file, 'utf8').includes(publicationLines[0]));
if (publicationPages.length !== 1 || relative(root, publicationPages[0]) !== 'projects/ck16-personal-website.html') {
  failures.push('publication note must appear once, in projects/ck16-personal-website.html');
}
for (const [pattern, label] of [
  [/<h2 class="project-name">CLANCY OS<\/h2>[\s\S]*?<span class="status status--active">In development<\/span>/, 'CLANCY OS status'],
  [/<h2 class="project-name">Hospital Information System<\/h2>[\s\S]*?<span class="status status--near">Near completion<\/span>/, 'Hospital Information System status'],
  [/Twane's Atelier Website[\s\S]*?<span class="status status--published">Published<\/span>/, "Twane's Atelier status"],
  [/<h2 class="project-name">CK16 Personal Website<\/h2>[\s\S]*?<span class="status status--published">Published<\/span>/, 'CK16 status'],
]) {
  if (!pattern.test(projects)) failures.push(`projects.html: incorrect ${label}`);
}

const experiments = readFileSync(join(root, 'experiments.html'), 'utf8');
const experimentPath = join(root, 'experiments/understanding-wifi-deauthentication-and-wpa2-security.html');
const caseStudy = readFileSync(experimentPath, 'utf8');
const signature = "Your technical curiosity should be visible. Your network's fingerprints don't need to be.";

for (const [pattern, label] of [
  [/Understanding Wi-Fi Deauthentication and WPA2 Security/, 'case-study title'],
  [/href="experiments\/understanding-wifi-deauthentication-and-wpa2-security\.html"/, 'case-study link'],
  [/Aircrack-ng, Hashcat and hcxtools/, 'case-study tools'],
  [/Completed documentation/, 'case-study status'],
  [/Read More/, 'case-study Read More button'],
  [new RegExp(signature.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'signature statement'],
]) {
  if (!pattern.test(experiments)) failures.push(`experiments.html: missing ${label}`);
}

if (/No experiments have been published yet/.test(experiments)) {
  failures.push('experiments.html: empty-workbench text still present');
}

for (const [pattern, label] of [
  [/<title>Understanding Wi-Fi Deauthentication and WPA2 Security — CK16 Experiments<\/title>/, 'page title'],
  [/<h1 class="page-title">Understanding Wi-Fi Deauthentication and WPA2 Security<\/h1>/, 'heading'],
  [/<dt class="mono">Category<\/dt><dd>Wireless Security<\/dd>/, 'category'],
  [/<dt class="mono">Platform<\/dt><dd>Kali Linux<\/dd>/, 'platform'],
  [/<dt class="mono">Tools<\/dt><dd>Aircrack-ng, Hashcat and hcxtools<\/dd>/, 'tools'],
  [/<dt class="mono">Status<\/dt><dd><span class="status status--complete">Completed lab documentation<\/span><\/dd>/, 'status'],
  [/authorised, isolated wireless setup/, 'authorised isolated lab boundary'],
  [/What stayed private/, 'privacy section'],
  [/Outcome/, 'outcome section'],
  [/href="\.\.\/experiments\.html"/, 'back link'],
]) {
  if (!pattern.test(caseStudy)) failures.push(`case study: missing ${label}`);
}

const forbiddenDetail = [
  [/\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b/i, 'hardware address pattern'],
  [/\b(?:[0-9a-f]{2}-){5}[0-9a-f]{2}\b/i, 'hardware address pattern'],
  [/\b(?:BSSID|ESSID|SSID|MAC address)\b/i, 'network identifier label'],
  [/\b(?:sudo|airmon-ng|aireplay-ng|airodump-ng|iwconfig|ifconfig)\b/i, 'operational command'],
  [/--(?:deauth|bssid|essid|write|bssid)\b/i, 'command flag'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/, 'IP address pattern'],
  [/\.(?:pcap|cap|hccapx)\b/i, 'traffic log filename'],
  [/Wireless[_-]?Security[_-]?Lab/i, 'private document name'],
  [/\.pdf\b/i, 'PDF reference'],
];

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8').replace(/<svg\b[\s\S]*?<\/svg>/g, '');
  const name = relative(root, file);
  for (const [pattern, label] of forbiddenDetail) {
    if (pattern.test(html)) failures.push(`${name}: contains ${label}`);
  }
}

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const name = relative(root, file);
  const expectedContactLinks = name === 'contact.html' ? 1 : 0;
  const waLinks = (html.match(/href="https:\/\/wa\.me\/260777507770"/g) || []).length;
  const emailLinks = (html.match(/href="mailto:clancyckatongo@gmail\.com"/g) || []).length;
  if (waLinks !== expectedContactLinks) failures.push(`${name}: expected ${expectedContactLinks} WhatsApp link(s), found ${waLinks}`);
  if (emailLinks !== expectedContactLinks) failures.push(`${name}: expected ${expectedContactLinks} email link(s), found ${emailLinks}`);
  if (/\+260\s?777\s?507\s?770/.test(html)) failures.push(`${name}: phone number displayed outside WhatsApp button`);

  const footer = html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0] || '';
  for (const [pattern, label] of [
    [/class="footer-brand">CK16</, 'footer branding'],
    [/class="footer-description"/, 'footer description'],
    [/class="footer-nav"/, 'footer navigation'],
    [/Chipata, Zambia\./, 'footer location'],
    [/© <span data-current-year>2026<\/span> CK16\. All rights reserved\./, 'footer copyright'],
  ]) {
    if (!pattern.test(footer)) failures.push(`${name}: missing ${label}`);
  }
  if (/wa\.me|mailto:|class="button|Contact Me|Send an email|\+260/.test(footer)) {
    failures.push(`${name}: footer contains repeated contact details or actions`);
  }
}

const index = readFileSync(join(root, 'index.html'), 'utf8');
const ck16HomeCard = index.match(/<a class="project-row" href="projects\/ck16-personal-website\.html">[\s\S]*?<\/a>/)?.[0] || '';
if (!/<span>Personal platform<\/span><span>Published<\/span>/.test(ck16HomeCard)) {
  failures.push('index.html: CK16 status must be Published');
}
if (/In development/.test(ck16HomeCard)) {
  failures.push('index.html: old CK16 status still present');
}
for (const [pattern, label] of [
  [/class="button button--primary"/, 'primary button'],
  [/class="button button--secondary"/, 'secondary button'],
  [/class="button__arrow"/, 'directional button icon'],
]) {
  if (!pattern.test(index)) failures.push(`index.html: missing ${label}`);
}
if (/id="contact"/.test(index)) {
  failures.push('index.html: duplicate contact section still present');
}

const heroMatch = index.match(/<section class="hero">[\s\S]*?<\/section>/);
const heroHtml = heroMatch ? heroMatch[0] : '';
if (!heroHtml) {
  failures.push('index.html: missing hero section');
}
for (const [needle, label] of [
  ['01 / PERSONAL WEBSITE', 'editorial hero label'],
  ['Clancy Katongo', 'primary hero name'],
  ['class="gold-text"', 'gold name punctuation'],
  ['Curious by nature. Always exploring.', 'hero tagline'],
  ['Science, technology, martial arts, markets, PUBG and everything interesting in between.', 'hero description'],
]) {
  if (!heroHtml.includes(needle)) failures.push(`index.html hero: missing ${label}`);
}
if (/CK16/.test(heroHtml)) failures.push('index.html hero: repeated CK16 branding');
if (/Personal Digital Headquarters/.test(heroHtml)) failures.push('index.html hero: repeated headquarters label');
if (/hero-aside|Chipata, Zambia|>Focus</.test(heroHtml)) {
  failures.push('index.html hero: redundant location or focus metadata still present');
}
if ((heroHtml.match(/<h1/g) || []).length !== 1) failures.push('index.html hero: expected one heading');
if (!/<a class="brand" href="index.html" aria-label="CK16 home">CK16<\/a>/.test(index)) {
  failures.push('index.html: missing CK16 navigation brand');
}

const motto = 'The mind explores. The body endures. The work continues.';
const mottoHtml = index.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
if (!mottoHtml.includes(motto)) failures.push('index.html: missing personal motto');
const mottoPages = htmlFiles.filter((file) => {
  const html = readFileSync(file, 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  return html.includes(motto);
});
if (mottoPages.length !== 1) failures.push('motto duplicated or missing across pages');
if (!/class="motto-section"/.test(index) || !/class="motto-statement"/.test(index)) {
  failures.push('index.html: missing editorial motto section');
}

const identityCategories = [
  ['Science &amp; Discovery', 'Science & Discovery'],
  ['Technology &amp; Building', 'Technology & Building'],
  ['Martial Arts &amp; Discipline', 'Martial Arts & Discipline'],
  ['Markets &amp; Money', 'Markets & Money'],
  ['Gaming &amp; Entertainment', 'Gaming & Entertainment'],
];
for (const file of ['index.html', 'about.html', 'notes.html', 'experiments.html']) {
  const html = readFileSync(join(root, file), 'utf8');
  for (const [needle, label] of identityCategories) {
    if (!html.includes(needle)) failures.push(`${file}: missing ${label}`);
  }
  if (!/PUBG/.test(html)) failures.push(`${file}: missing PUBG representation`);
}
for (const file of ['index.html', 'about.html', 'notes.html', 'experiments.html']) {
  const html = readFileSync(join(root, file), 'utf8');
  if (!/chess/i.test(html)) failures.push(`${file}: missing chess representation`);
}
if (!/Chess/.test(index) || !/PUBG/.test(index)) {
  failures.push('index.html: chess and PUBG must remain separate gaming interests');
}

if ((index.match(/class="area area--/g) || []).length !== 5) {
  failures.push('index.html: expected five identity areas');
}

const about = readFileSync(join(root, 'about.html'), 'utf8');
const aboutQuote = "I'm among the most boring people you will meet. One minute I'm researching software, the next I'm analysing stocks, into martial arts or getting way too invested in PUBG. but sometimes i want to work on something all day. Small talk and I have an interesting relationship.";
const challengeIntro = 'One workout. Multiple sets. A target of 500 push-ups. Log each set and watch the total climb.';
if (!about.includes(challengeIntro)) failures.push('about.html: missing daily challenge introduction');
if (/500 push-ups in one continuous workout/.test(about)) failures.push('about.html: old daily challenge wording still present');
if (!about.includes(aboutQuote)) failures.push('about.html: missing personal bio passage');
if (!/more than ten years of martial arts training/.test(about)) failures.push('about.html: missing martial arts training history');
if (!/Shotokan karate/.test(about) || !/boxing/.test(about)) failures.push('about.html: missing martial arts background');
if ((about.match(/class="interest-item"/g) || []).length !== 5) {
  failures.push('about.html: expected five interest categories');
}

for (const [needle, label] of [
  ['data-daily-challenge', 'daily challenge root'],
  ['data-challenge-target', 'target display'],
  ['data-challenge-completed', 'completed display'],
  ['data-challenge-remaining', 'remaining display'],
  ['data-challenge-percent', 'percentage display'],
  ['data-challenge-set-count', 'set count display'],
  ['data-challenge-list', 'set list'],
  ['data-challenge-form', 'set form'],
  ['data-challenge-input', 'repetition input'],
  ['data-challenge-reset', 'reset control'],
  ['data-challenge-status', 'status message'],
  ['Add Set', 'add set label'],
  ['Reset Workout', 'reset label'],
  ['500', 'daily target'],
]) {
  if (!about.includes(needle)) failures.push(`about.html: missing ${label}`);
}
if ((about.match(/role="progressbar"/g) || []).length !== 1) {
  failures.push('about.html: expected one daily challenge progress bar');
}
if (/activity history|weekly statistic|monthly statistic|leaderboard|separate workout/i.test(about)) {
  failures.push('about.html: daily challenge contains excluded tracking language');
}

const mainJs = readFileSync(join(root, 'assets/js/main.js'), 'utf8');
for (const [pattern, label] of [
  [/ck16\.dailyChallenge\.v1/, 'daily challenge storage key'],
  [/const TARGET = 500/, 'daily challenge target constant'],
  [/window\.localStorage\.getItem/, 'local storage load'],
  [/window\.localStorage\.setItem/, 'local storage save'],
  [/Confirm Reset/, 'reset confirmation step'],
  [/aria-valuetext/, 'progress accessibility text'],
]) {
  if (!pattern.test(mainJs)) failures.push(`main.js: missing ${label}`);
}

const whatsappButton = contact.match(/<a class="button button--whatsapp"[^>]*>[\s\S]*?<\/a>/);
if (!whatsappButton) {
  failures.push('contact.html: missing WhatsApp button');
} else {
  const button = whatsappButton[0];
  for (const [needle, label] of [
    ['href="https://wa.me/260777507770"', 'WhatsApp destination'],
    ['target="_blank"', 'new tab target'],
    ['rel="noopener noreferrer"', 'safe new tab relationship'],
    ['class="button-icon"', 'recognizable WhatsApp icon'],
    ['Chat on WhatsApp', 'WhatsApp label'],
  ]) {
    if (!button.includes(needle)) failures.push(`contact.html WhatsApp button: missing ${label}`);
  }
}
const email = 'clancyckatongo@gmail.com';
const emailMatches = htmlFiles.filter((file) => readFileSync(file, 'utf8').includes(email));
if (emailMatches.length !== 1 || (emailMatches.length === 1 && relative(root, emailMatches[0]) !== 'contact.html')) {
  failures.push('email address must appear once, in contact.html');
}
if (!contact.includes(`href="mailto:${email}"`)) failures.push('contact.html: missing mailto email link');

const notes = readFileSync(join(root, 'notes.html'), 'utf8');
if (!/No entries have been published yet/.test(notes)) failures.push('notes.html: invented published entries');
if ((notes.match(/class="category-item category-item--/g) || []).length !== 5) {
  failures.push('notes.html: expected five note shelves');
}
if (!/not financial advice/.test(notes)) failures.push('notes.html: missing financial-advice boundary');

if ((readFileSync(join(root, 'experiments.html'), 'utf8').match(/class="category-item category-item--/g) || []).length !== 5) {
  failures.push('experiments.html: expected five experiment formats');
}

const unsupportedClaims = [
  [/\bprofessional fighter\b/i, 'professional fighter claim'],
  [/\bcompetitive champion\b/i, 'competitive champion claim'],
  [/\bworld champion\b/i, 'world champion claim'],
  [/\binstructor\b/i, 'instructor claim'],
  [/\bblack belt\b/i, 'rank claim'],
  [/\bundefeated\b/i, 'undefeated claim'],
  [/\brank(?:ed|ing)?\s*#?\d/i, 'ranked position claim'],
  [/\bwin rate\b/i, 'win-rate claim'],
  [/\bK\/?D(?:A)?\b/i, 'gaming statistic claim'],
  [/\btop 10\b/i, 'ranking claim'],
  [/\bchess rating\b/i, 'chess rating claim'],
  [/\bgrandmaster\b/i, 'chess title claim'],
  [/\binternational master\b/i, 'chess title claim'],
  [/\bchess champion\b/i, 'chess achievement claim'],
  [/\btournament (?:win|result|victory)\b/i, 'chess tournament claim'],
];
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const name = relative(root, file);
  for (const [pattern, label] of unsupportedClaims) {
    if (pattern.test(html)) failures.push(`${name}: contains ${label}`);
  }
}

const awkwardDashes = [
  [/place to think over time —/, 'about em dash'],
  [/durable, honest archive —/, 'about archive em dash'],
  [/simple hello —/, 'contact em dash'],
  [/personal projects —/, 'homepage technology em dash'],
  [/entrepreneurship —/, 'homepage markets em dash'],
  [/right now —/, 'homepage exploring em dash'],
  [/learning only —/, 'experiments em dash'],
];
for (const [pattern, label] of awkwardDashes) {
  const file = htmlFiles.find((path) => pattern.test(readFileSync(path, 'utf8')));
  if (file) failures.push(`${relative(root, file)}: contains ${label}`);
}

const css = readFileSync(join(root, 'assets/css/styles.css'), 'utf8');
const cssTokens = [
  'color-scheme: dark',
  '--bg: #0B0B0C',
  '--bg-secondary: #121212',
  '--card: #191919',
  '--surface: #202020',
  '--text: #F5F5F2',
  '--muted: #A5A5A5',
  '--border: #303030',
  '--gold: #D4AF6A',
  '--gold-rich: #C49A45',
  '--gold-bright: #F0D28A',
  '--gold-deep: #8F6B32',
  '--radius-sm: 8px',
  '--radius-control: 10px',
  '--radius-button: 12px',
  '--radius-card: 16px',
  '--radius-panel: 20px',
  'border-radius: var(--radius-sm)',
  'border-radius: var(--radius-control)',
  'border-radius: var(--radius-button)',
  'border-radius: var(--radius-card)',
  'border-radius: var(--radius-panel)',
  '.button--primary {',
  '.button--whatsapp {',
  '.button--secondary:hover {',
  '.button__arrow {',
  'font-size: clamp(2.75rem, 8vw, 7rem)',
  'line-height: 1.12',
  '.motto-section {',
  '.motto-statement {',
  '.section-label + .section-title {',
  'background: var(--metal)',
  '@keyframes ck16-button-sparkle',
  '.contact-actions .contact-link {',
  '.experiment-card {',
  '.area--science,',
  '.area--martial,',
  '.area-tags {',
  '.category-item--science {',
  '.signature-quote {',
  '.stage-list {',
  '.observation-grid {',
  '@media (max-width: 960px)',
  '@media (max-width: 720px)',
  '@media (prefers-reduced-motion: reduce)',
];
for (const token of cssTokens) {
  if (!css.includes(token)) failures.push(`styles.css: missing token ${token}`);
}
for (const token of [
  '.sr-only {',
  '.challenge-grid {',
  '.challenge-panel {',
  '.challenge-stats {',
  '.challenge-progress {',
  '.challenge-progress-fill {',
  '.challenge-set {',
]) {
  if (!css.includes(token)) failures.push(`styles.css: missing token ${token}`);
}
if (/border-radius:\s*1px/.test(css)) {
  failures.push('styles.css: sharp 1px radius still present');
}
if (/line-height:\s*0\.82/.test(css)) {
  failures.push('styles.css: clipped hero line-height still present');
}
if (/^\s*--whatsapp(?:-hover)?\s*:/im.test(css) || /#25D366|#1EBE57/i.test(css)) {
  failures.push('styles.css: conventional WhatsApp green still present');
}

if (failures.length) {
  console.error(`CK16 check failed (${failures.length} issue${failures.length === 1 ? '' : 's'}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`CK16 check passed: ${htmlFiles.length} pages, ${checkedLinks.size} local references verified.`);
