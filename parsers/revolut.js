/* ════════════════════════════════════════════════════
   REVOLUT STATEMENT PARSER
   Handles the Revolut PDF format where each transaction
   appears as: "Jan 3, 2026Merchant€12.34€99.56"
   followed by annotation lines (To:, From:, Reference:)
   ════════════════════════════════════════════════════ */

const MONTHS = { Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12 };
const DATE_RE  = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),\s+(\d{4})/;
const AMOUNT_RE = /€([\d,]+\.?\d*)/g;

/* ── Category keyword map ── */
function categorize(desc, isCredit) {
  if (isCredit) {
    const d = desc.toLowerCase();
    if (/salary|stipendija|stipend|payroll|wage/i.test(d)) return 'SALARY';
    if (/university|universit|univer/i.test(d))           return 'SALARY'; // scholarship
    return 'TRANSFERS';
  }

  const d = desc.toLowerCase();
  if (/rimi|maxima|lidl|iki|prisma|spar|top!\s|barbora|biedronka/i.test(d))                     return 'GROCERIES';
  if (/wolt|bolt food|foodora|glovo|uber eats/i.test(d))                                                        return 'FOOD_DELIVERY';
  if (/hesburger|mcdonalds|mcdonald|kfc|burger king|burger|subway|five guys|taco bell/i.test(d))               return 'FAST_FOOD';
  if (/starbucks|costa coffee|coffee inn|caffeine/i.test(d))                                                   return 'COFFEE_SHOPS';
  if (/narvesen|r-kiosk|r kiosk|7-eleven|711/i.test(d))                                                       return 'CONVENIENCE';
  if (/pizza|sushi|cafe|restaurant|coffee|lido|vapiano|itsu|pret/i.test(d))                                   return 'RESTAURANTS';
  if (/netflix|spotify|apple|google play|amazon prime|subscri|adobe|youtube|hbo/i.test(d))        return 'SUBSCRIPTIONS';
  if (/bolt\b|uber\b|lyft|taxi|parking|fuel|petrol|circle k/i.test(d))                           return 'TRANSPORT';
  if (/temu|zara|h&m|new yorker|reserved|vero moda|primark|shop|store|mall/i.test(d))            return 'SHOPPING';
  if (/lmt|tele2|bite|elisa|elektrum|tet\b|internet|phone|mobile|telefons/i.test(d))             return 'UTILITIES';
  if (/rent|īre|noma|housing/i.test(d))                                                           return 'RENT';
  if (/gym|sport|fitness|swimming|swim|isic/i.test(d))                                           return 'ENTERTAINMENT';
  if (/aptieka|pharmacy|doctor|ars\b|medicīnas|medical|health|clinic|dentist/i.test(d))          return 'HEALTHCARE';
  if (/transfer to|transfer from|payment to|payment from|revolut/i.test(d))                      return 'TRANSFERS';
  return 'OTHER';
}

/* ── Convert "Jan 3, 2026" → "2026-01-03" ── */
function toISO(mon, day, year) {
  const m = String(MONTHS[mon] || 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

/* ── Strip repetitive Revolut page headers from text ── */
function cleanText(raw) {
  return raw
    .replace(/EUR Statement[\s\S]*?www\.iidraudimas\.lt\n?/g, '\n')
    .replace(/Page\s+of\s+\d+\d+[^\n]*\n?/g, '\n')
    .replace(/©\s*\d{4}.*?\n/g, '\n')
    .replace(/Report lost or stolen card[\s\S]*?Scan the QR code\n?/g, '\n')
    .replace(/\+370.*?\n/g, '\n');
}

/* ── Main parse function ── */
function parseRevolut(rawText) {
  const text  = cleanText(rawText);
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Extract account holder name (all-caps line near top)
  let accountHolder = 'Unknown';
  for (const line of lines.slice(0, 30)) {
    if (/^[A-Z][A-Z\s]{5,}$/.test(line) && !/REVOLUT|BANK|EUR|STATEMENT|BALANCE|ACCOUNT|PENDING|DATE/.test(line)) {
      accountHolder = line.trim();
      break;
    }
  }

  // Extract period from "Account transactions from ... to ..."
  let periodStart = '', periodEnd = '';
  const periodMatch = text.match(/from\s+(\w+ \d+, \d{4})\s+to\s+(\w+ \d+, \d{4})/i);
  if (periodMatch) {
    const parseDate = s => {
      const m = s.match(/(\w+)\s+(\d+),\s+(\d+)/);
      return m ? toISO(m[1].substring(0,3), m[2], m[3]) : '';
    };
    periodStart = parseDate(periodMatch[1]);
    periodEnd   = parseDate(periodMatch[2]);
  }

  const transactions = [];
  let prevBalance = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const dm   = line.match(DATE_RE);
    if (!dm) continue;

    const rest = line.slice(dm[0].length).trim();

    // Skip header rows
    if (/^Description/.test(rest)) continue;

    // Extract all euro amounts on this line
    const amounts = [];
    let m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(rest)) !== null) {
      amounts.push(parseFloat(m[1].replace(/,/g, '')));
    }
    if (amounts.length < 2) continue; // need at least amount + balance

    const balance     = amounts[amounts.length - 1];
    const mainAmount  = amounts[0];

    // Description = text before first €
    const euroIdx = rest.indexOf('€');
    let description = euroIdx > 0 ? rest.slice(0, euroIdx).trim() : rest.trim();
    if (!description) continue;

    // Peek at next annotation lines to determine direction
    let isCredit = null;
    for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
      const nl = lines[j];
      if (DATE_RE.test(nl)) break;
      if (/^From:/i.test(nl)) { isCredit = true;  break; }
      if (/^To:/i.test(nl))   { isCredit = false; break; }
    }

    // Keyword fallback
    if (isCredit === null) {
      if (/^(Transfer from|Payment from|Received from|Top-up|Cashback)/i.test(description)) {
        isCredit = true;
      } else if (/^(Transfer to|Payment to|To )/i.test(description)) {
        isCredit = false;
      } else if (prevBalance !== null) {
        // Balance went up → credit, down → debit
        isCredit = (balance - prevBalance) > 0;
      } else {
        isCredit = false;
      }
    }

    prevBalance = balance;

    transactions.push({
      date:        toISO(dm[1], dm[2], dm[3]),
      description: description,
      amount:      mainAmount,
      isCredit:    isCredit,
      category:    categorize(description, isCredit)
    });
  }

  return {
    bankName:      'Revolut',
    accountHolder,
    periodStart,
    periodEnd,
    currency: 'EUR',
    transactions
  };
}

/* ── Quick confidence check: does this look like a Revolut PDF? ── */
function isRevolutStatement(text) {
  return /Revolut Bank UAB/i.test(text) || /revolut\.com/i.test(text);
}

module.exports = { parseRevolut, isRevolutStatement };
