/**
 * Finance Tracker — Express Backend Server
 *
 * Handles:
 *  - PDF bank statement parsing via pdf-parse
 *  - CSV bank statement parsing via papaparse
 *  - AI-powered transaction categorization via GitHub Copilot SDK
 *  - Statement history storage (local JSON file)
 */

import express from 'express';
import cors from 'cors';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import * as XLSX from 'xlsx';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Papa from 'papaparse';
import { copilotChat, isCopilotAvailable, stopCopilot } from './copilotClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = parseInt(process.env.PORT || '3005', 10);

// Data directory for storing statement history
const DATA_DIR = path.join(__dirname, '../data');
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

const STATEMENTS_FILE = path.join(DATA_DIR, 'statements.json');

function loadStatements() {
  try {
    if (!existsSync(STATEMENTS_FILE)) return [];
    return JSON.parse(readFileSync(STATEMENTS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveStatements(statements) {
  writeFileSync(STATEMENTS_FILE, JSON.stringify(statements, null, 2), 'utf-8');
}

const app = express();
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'DELETE'] }));
app.use(express.json({ limit: '50mb' }));

// Serve the frontend HTML app
const PUBLIC_DIR = path.join(__dirname, '../public');
app.use(express.static(PUBLIC_DIR));

// PWA manifest
app.get('/manifest.json', (req, res) => {
  res.json({
    name: 'FinTrack — Smart Financial Tracker',
    short_name: 'FinTrack',
    description: 'AI-powered personal finance tracker with bank statement analysis',
    start_url: '/',
    display: 'standalone',
    background_color: '#10131a',
    theme_color: '#adc6ff',
    orientation: 'portrait-primary',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  });
});

// Multer — store uploaded files in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const name = file.originalname.toLowerCase();
    const mime = file.mimetype;
    const ok = mime === 'application/pdf' ||
      mime === 'text/csv' ||
      mime === 'application/vnd.ms-excel' ||
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      name.endsWith('.pdf') || name.endsWith('.csv') ||
      name.endsWith('.xls') || name.endsWith('.xlsx');
    ok ? cb(null, true) : cb(new Error('Only PDF, CSV, XLS and XLSX files are supported'));
  },
});

// ─── COPILOT SYSTEM PROMPT ────────────────────────────────────────────────────
const CATEGORIZE_SYSTEM_PROMPT = `You are a financial transaction categorizer for Indian bank statements.

Your task is to analyze bank transaction descriptions and assign them to ONE of these categories:

CATEGORIES:
- Food & Dining (Swiggy, Zomato, restaurants, cafes, food orders)
- Investment (Zerodha, Groww, Kuvera, Coin, MF, SIP, mutual fund, stocks, Demat)
- Shopping (Amazon, Flipkart, Myntra, Nykaa, Meesho, retail stores, online shopping)
- Housing (rent, maintenance, society, housing, flat, apartment)
- Health (gym, fitness centre, yoga, wellness, spa)
- Medical (Apollo, Medplus, hospital, pharmacy, clinic, doctor, lab, diagnostic, medical, medicine, surgery, dental)
- Education (school, fees, tuition, course, Udemy, college, university)
- Family (transfers to family members, relatives, personal transfers)
- Transport (Ola, Uber, Rapido, petrol, fuel, metro, bus, train, toll)
- Utilities (electricity, BESCOM, TNEB, water, gas, broadband, internet, phone recharge, DTH)
- Entertainment (Netflix, Amazon Prime, Hotstar, Spotify, movies, games)
- Travel (flights, hotels, booking, MakeMyTrip, Yatra, Cleartrip, IRCTC)
- EMI & Loans (EMI, loan repayment, credit card payment)
- Insurance (LIC, policy, premium, insurance)
- Income (salary credited, freelance, dividend, interest credited)
- ATM & Cash (ATM withdrawal, cash)
- Bank Charges (bank fees, charges, GST on charges)
- Credit Card Payment (CRED, credit card bill payment, CC payment, OneCard, SBI Card, HDFC Card, Amex, credit card outstanding)
- Debt (debt repayment, borrowed money returned, personal loan repayment to individuals)
- Recharge (mobile recharge, prepaid top-up, DTH recharge, data pack, talktime)
- Personal Charges (personal account maintenance, self-transfer to own account, wallet top-up like Paytm/PhonePe self-load)
- Other (anything else that doesn't fit)

Rules:
1. Return ONLY a JSON array matching the input transactions, nothing else
2. Each item must have: { "id": <same id from input>, "category": "<category name>", "confidence": <0.0-1.0>, "reason": "<brief 1-line reason>" }
3. Use context clues in description (merchant name, UPI ID, NEFT/IMPS remarks)
4. For UPI transfers to individuals, use "Family" only if context suggests it; otherwise "Other"
5. Credit transactions starting with "salary", "sal " are always "Income"
6. Be accurate — this is real financial data`;

// ─── PDF PARSER ────────────────────────────────────────────────────────────────
function parseAmt(s) {
  return parseFloat(String(s || '').replace(/,/g, '').replace(/[^\d.]/g, '')) || 0;
}

function parseIndianDate(s) {
  if (!s) return null;
  const months = {jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};
  s = s.trim();
  // DD.MM.YYYY (ICICI)
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) { const d = new Date(`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`); if (!isNaN(d)) return d; }
  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) { const yr = m[3].length===2?'20'+m[3]:m[3]; const d = new Date(`${yr}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`); if (!isNaN(d)) return d; }
  // DD MMM YYYY
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (m) { const mon = months[m[2].slice(0,3).toLowerCase()]; if (mon) { const d = new Date(`${m[3]}-${mon}-${m[1].padStart(2,'0')}`); if (!isNaN(d)) return d; } }
  return null;
}

function parseTransactionsFromText(text, filename = '') {
  const transactions = [];
  let idCounter = 1;

  // ── Strategy A: ICICI format ─────────────────────────────────────────────
  // Lines: "{SNo}{DD.MM.YYYY}" e.g. "106.05.2026"
  // Followed by: merchant name, UPI details, then "{WithdrawalAmt}{BalanceAmt}"
  const ICICI_DATE_LINE = /^(\d+)(\d{2}\.\d{2}\.\d{4})$/;
  const iciciLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const hasICICI = iciciLines.some(l => ICICI_DATE_LINE.test(l));

  if (hasICICI) {
    let i = 0;
    while (i < iciciLines.length) {
      const rowM = iciciLines[i].match(ICICI_DATE_LINE);
      if (!rowM) { i++; continue; }

      const date = parseIndianDate(rowM[2]);
      if (!date) { i++; continue; }

      const descLines = [];
      i++;
      let amount = 0, type = 'debit', balance = null;
      let found = false;

      while (i < iciciLines.length && !ICICI_DATE_LINE.test(iciciLines[i]) && !/^S No\./i.test(iciciLines[i])) {
        const ln = iciciLines[i];
        // Look for line ending with two amounts: "42.00146457.65" or "42.00 146457.65"
        const twoAmts = ln.match(/([\d,]+\.\d{2})\s*([\d,]+\.\d{2})$/);
        if (twoAmts) {
          const a1 = parseAmt(twoAmts[1]);
          const a2 = parseAmt(twoAmts[2]);
          const prefix = ln.slice(0, ln.length - twoAmts[0].length).trim();
          if (prefix) descLines.push(prefix);
          // Determine credit vs debit by comparing with previous balance
          const prevBal = transactions.length > 0 ? (transactions[transactions.length-1].balance || 0) : 0;
          type = (prevBal > 0 && a2 > prevBal) ? 'credit' : 'debit';
          amount = a1; balance = a2; found = true; i++; break;
        } else {
          descLines.push(ln);
        }
        i++;
      }

      if (!found || amount <= 0) continue;

      // Extract merchant from UPI string
      const fullDesc = descLines.join(' ').replace(/\s+/g, ' ').trim();
      const upiM = fullDesc.match(/UPI\/([^\/]+)/i);
      const merchant = upiM ? upiM[1].trim() : fullDesc.slice(0, 80);

      transactions.push({
        id: `txn_${idCounter++}`,
        date: date.toISOString().split('T')[0],
        description: merchant || fullDesc || 'Transaction',
        fullDescription: fullDesc,
        amount, type, balance,
        category: null, confidence: null, source: 'pdf-icici',
      });
    }
  }

  // ── Strategy B: Generic line-by-line (HDFC, SBI, Axis) ───────────────────
  if (transactions.length === 0) {
    const DATE_RE = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i;
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const dm = line.match(DATE_RE);
      if (!dm) continue;
      const date = parseIndianDate(dm[0]);
      if (!date) continue;
      const allNums = [...line.matchAll(/([\d,]+\.?\d*)/g)].map(m => parseAmt(m[0])).filter(a => a > 0);
      if (allNums.length === 0) continue;
      let desc = line.replace(DATE_RE,'').replace(/[\d,]+\.?\d*/g,'').replace(/\b(Dr|Cr|INR|Rs\.?)\b/gi,'').replace(/\s+/g,' ').trim();
      if (desc.length < 3 && i+1 < lines.length && !lines[i+1].match(DATE_RE)) {
        desc = lines[i+1].replace(/[\d,]+\.?\d*/g,'').replace(/\s+/g,' ').trim() || desc;
      }
      const hasCr = /\bCr\b/i.test(line) || /credit/i.test(line);
      const drM = line.match(/([\d,]+\.?\d*)\s*Dr/i);
      const crM = line.match(/([\d,]+\.?\d*)\s*Cr/i);
      let amount, type;
      if (drM) { amount=parseAmt(drM[1]); type='debit'; }
      else if (crM) { amount=parseAmt(crM[1]); type='credit'; }
      else if (allNums.length>=2) { amount=allNums[allNums.length-2]; type=hasCr?'credit':'debit'; }
      else { amount=allNums[0]; type=hasCr?'credit':'debit'; }
      if (!amount||amount<=0) continue;
      if (/^(date|narration|particulars|description|withdrawal|deposit|balance)$/i.test(desc)) continue;
      transactions.push({ id:`txn_${idCounter++}`, date:date.toISOString().split('T')[0], description:desc||'Transaction', amount, type, balance:allNums[allNums.length-1]||null, category:null, confidence:null, source:'pdf' });
    }
  }

  // ── Strategy C: DD.MM.YYYY joined fallback ────────────────────────────────
  if (transactions.length === 0) {
    const flat = text.replace(/\n/g,' ');
    const matches = [...flat.matchAll(/(\d{2}\.\d{2}\.\d{4}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/g)];
    for (let i=0; i<matches.length; i++) {
      const date = parseIndianDate(matches[i][1]);
      if (!date) continue;
      const start=matches[i].index, end=matches[i+1]?.index??Math.min(start+300,flat.length);
      const chunk=flat.slice(start,end);
      const nums=[...chunk.matchAll(/([\d,]+\.\d{2})/g)].map(m=>parseAmt(m[0])).filter(a=>a>0);
      if (nums.length<1) continue;
      const desc=chunk.replace(/[\d,]+\.\d{2}/g,'').replace(/\s+/g,' ').trim().slice(0,100);
      const amount=nums.length>=2?nums[nums.length-2]:nums[0];
      if (!amount||amount<=0) continue;
      transactions.push({ id:`txn_${idCounter++}`, date:date.toISOString().split('T')[0], description:desc||'Transaction', amount, type:/\bCr\b/i.test(chunk)?'credit':'debit', balance:nums[nums.length-1]||null, category:null, confidence:null, source:'pdf-fallback' });
    }
  }

  return transactions;
}


// ─── CSV PARSER ────────────────────────────────────────────────────────────────
function parseTransactionsFromCSV(csvText) {
  const result = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  if (!result.data || result.data.length === 0) return [];

  const transactions = [];
  let idCounter = 1;

  // Try to detect column names (case-insensitive)
  const headers = Object.keys(result.data[0] || {}).map(h => h.trim().toLowerCase());

  const findCol = (patterns) => {
    for (const pattern of patterns) {
      const found = headers.find(h => h.includes(pattern));
      if (found) return Object.keys(result.data[0]).find(k => k.trim().toLowerCase() === found);
    }
    return null;
  };

  const dateCol = findCol(['date', 'txn date', 'transaction date', 'value date', 'posting date']);
  const descCol = findCol(['narration', 'description', 'particulars', 'remarks', 'detail', 'reference']);
  const debitCol = findCol(['withdrawal', 'debit', 'dr amount', 'amount (dr)']);
  const creditCol = findCol(['deposit', 'credit', 'cr amount', 'amount (cr)']);
  const amountCol = findCol(['amount', 'transaction amount']);
  const balanceCol = findCol(['balance', 'closing balance', 'available balance']);

  for (const row of result.data) {
    const dateStr = dateCol ? row[dateCol]?.trim() : null;
    if (!dateStr) continue;

    let date;
    try {
      // Normalize common Indian bank date formats
      const normalized = dateStr
        .replace(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/, (_, d, m, y) => {
          const year = y.length === 2 ? '20' + y : y;
          return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        })
        .replace(/(\d{1,2})\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s*(\d{4})/i, (_, d, m, y) => {
          const months = { jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12' };
          return `${y}-${months[m.toLowerCase()]}-${d.padStart(2, '0')}`;
        });
      date = new Date(normalized);
      if (isNaN(date.getTime())) continue;
    } catch {
      continue;
    }

    const description = descCol ? row[descCol]?.trim() : 'Transaction';

    let amount = 0;
    let type = 'debit';

    if (debitCol && creditCol) {
      const debit = parseFloat((row[debitCol] || '').replace(/,/g, '')) || 0;
      const credit = parseFloat((row[creditCol] || '').replace(/,/g, '')) || 0;
      if (debit > 0) { amount = debit; type = 'debit'; }
      else if (credit > 0) { amount = credit; type = 'credit'; }
      else continue;
    } else if (amountCol) {
      const raw = (row[amountCol] || '').trim();
      amount = parseFloat(raw.replace(/,/g, '')) || 0;
      // Check Dr/Cr suffix
      type = /Cr$/i.test(raw) ? 'credit' : 'debit';
    } else continue;

    if (amount <= 0) continue;

    const balance = balanceCol ? parseFloat((row[balanceCol] || '').replace(/,/g, '')) || null : null;

    transactions.push({
      id: `txn_${idCounter++}`,
      date: date.toISOString().split('T')[0],
      description: description || 'Transaction',
      amount,
      type,
      balance,
      category: null,
      confidence: null,
      source: 'csv',
    });
  }

  return transactions;
}

// ─── XLS / XLSX PARSER ───────────────────────────────────────────────────────
function parseTransactionsFromXLS(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (!rows || rows.length < 2) return [];

  // Detect header row (first row with 'date' in it)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    if (rows[i].some(c => /date/i.test(String(c)))) { headerIdx = i; break; }
  }
  const headers = rows[headerIdx].map(h => String(h).trim().toLowerCase());

  const findCol = (...patterns) => {
    for (const p of patterns) {
      const idx = headers.findIndex(h => h.includes(p));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const dateIdx   = findCol('date', 'txn date', 'transaction date', 'value date');
  const descIdx   = findCol('narration', 'description', 'particulars', 'remarks', 'detail');
  const debitIdx  = findCol('withdrawal', 'debit', 'dr');
  const creditIdx = findCol('deposit', 'credit', 'cr');
  const amtIdx    = findCol('amount');
  const balIdx    = findCol('balance');

  const transactions = [];
  let idCounter = 1;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every(c => !c)) continue;

    const rawDate = dateIdx >= 0 ? row[dateIdx] : null;
    if (!rawDate) continue;

    let date;
    if (rawDate instanceof Date) {
      date = rawDate;
    } else {
      date = parseIndianDate(String(rawDate));
      if (!date) continue;
    }

    const desc = descIdx >= 0 ? String(row[descIdx] || '').trim() : 'Transaction';

    let amount = 0, type = 'debit';
    if (debitIdx >= 0 && creditIdx >= 0) {
      const dr = parseAmt(String(row[debitIdx] || ''));
      const cr = parseAmt(String(row[creditIdx] || ''));
      if (dr > 0)      { amount = dr; type = 'debit'; }
      else if (cr > 0) { amount = cr; type = 'credit'; }
      else continue;
    } else if (amtIdx >= 0) {
      const raw = String(row[amtIdx] || '');
      amount = parseAmt(raw);
      type = /cr$/i.test(raw.trim()) ? 'credit' : 'debit';
    } else continue;

    if (amount <= 0) continue;

    transactions.push({
      id: `txn_${idCounter++}`,
      date: date.toISOString().split('T')[0],
      description: desc || 'Transaction',
      amount,
      type,
      balance: balIdx >= 0 ? parseAmt(String(row[balIdx] || '')) : null,
      category: null,
      confidence: null,
      source: 'xls',
    });
  }

  return transactions;
}

// ─── FAST KEYWORD CATEGORIZER (instant, no API call) ────────────────────────
const KEYWORD_RULES = [
  { cat: 'Income',       type: 'credit', terms: ['salary','sal ','payroll','stipend','freelance','dividend','interest cr','neft cr'] },
  { cat: 'Investment',   type: 'any',    terms: ['zerodha','groww','kuvera','coin by','mutual fund','mf','sip','demat','nse','bse','icicidirect','hdfc sec','paytm money'] },
  { cat: 'Food & Dining',type: 'any',    terms: ['swiggy','zomato','blinkit','dunzo','restaurant','cafe','food','suvai','biryani','hotel','dominos','pizza','burger','kfc','mcdonalds'] },
  { cat: 'Transport',    type: 'any',    terms: ['ola','uber','rapido','petrol','fuel','indian oil','hp gas','indane','metro','irctc','redbus','toll','fasttag','namma','auto'] },
  { cat: 'Shopping',     type: 'any',    terms: ['amazon','flipkart','myntra','nykaa','meesho','ajio','tatacliq','snapdeal','shop','store','mall','retail'] },
  { cat: 'Utilities',    type: 'any',    terms: ['electricity','bescom','tneb','tnedcl','water','gas','broadband','airtel','jio','bsnl','vi ','vodafone','dth','tatasky','recharge','bill pay','bbps'] },
  { cat: 'Entertainment',type: 'any',    terms: ['netflix','amazon prime','hotstar','spotify','youtube','bookmyshow','pvr','inox','game','steam'] },
  { cat: 'Health',       type: 'any',    terms: ['gym','fitness','yoga','wellness','spa','zumba','cult.fit','healthifyme'] },
  { cat: 'Medical',      type: 'any',    terms: ['apollo','medplus','hospital','clinic','pharma','doctor','lab','diagnostic','health','medical','medicine','dental','surgeon','pathology','thyrocare','lal path','dr '] },
  { cat: 'EMI & Loans',  type: 'debit',  terms: ['emi','loan','nach','mandate','repay','credit card'] },
  { cat: 'Insurance',    type: 'any',    terms: ['lic','insurance','policy','premium','hdfc life','sbi life','max life','bajaj allianz'] },
  { cat: 'Housing',      type: 'any',    terms: ['rent','maintenance','society','housing','flat','apartment','pg ','hostel'] },
  { cat: 'Education',    type: 'any',    terms: ['school','college','university','fees','tuition','udemy','coursera','byju','unacademy','course'] },
  { cat: 'Travel',       type: 'any',    terms: ['flight','hotel','makemytrip','yatra','cleartrip','booking.com','oyo','goibibo','agoda'] },
  { cat: 'ATM & Cash',   type: 'any',    terms: ['atm','cash withdrawal','cash dep'] },
  { cat: 'Bank Charges', type: 'any',    terms: ['charge','fee','gst','penalty','fine','surcharge','service tax'] },
  { cat: 'Credit Card Payment', type: 'debit', terms: ['cred ','cred-','creditcard','credit card','cc bill','cc payment','sbi card','hdfc card','icici card','onecard','amex','citibank card','axis card','kotak card','indusind card','hsbc card'] },
  { cat: 'Recharge',     type: 'any',    terms: ['recharge','prepaid','talktime','data pack','dth recharge','dish tv','sun direct','tata sky recharge','airtel recharge','jio recharge','vi recharge'] },
  { cat: 'Debt',         type: 'any',    terms: ['debt','borrowed','lent','loan repay','personal loan to','repaying'] },
  { cat: 'Personal Charges', type: 'any', terms: ['self transfer','own account','paytm wallet add','phonepe wallet','gpay wallet','wallet load','wallet top'] },
  { cat: 'Family',       type: 'debit',  terms: ['upi/'] },  // catch-all UPI P2P last
];

function quickCategorize(txn) {
  const d = (txn.description + ' ' + (txn.fullDescription || '')).toLowerCase();
  if (txn.type === 'credit') {
    // Strong income signals
    if (/salary|sal |payroll|stipend|neft cr|imps cr/.test(d)) return { category: 'Income', confidence: 0.95 };
  }
  for (const rule of KEYWORD_RULES) {
    if (rule.type !== 'any' && rule.type !== txn.type) continue;
    if (rule.terms.some(t => d.includes(t))) return { category: rule.cat, confidence: 0.85 };
  }
  return { category: txn.type === 'credit' ? 'Income' : 'Other', confidence: 0.5 };
}

// ─── AI CATEGORIZATION (background refinement) ────────────────────────────────
async function categorizeTransactions(transactions) {
  if (!transactions || transactions.length === 0) return transactions;

  // Batch into groups of 50 to avoid token limits
  const BATCH_SIZE = 50;
  const categorized = [...transactions];

  for (let i = 0; i < transactions.length; i += BATCH_SIZE) {
    const batch = transactions.slice(i, i + BATCH_SIZE);
    const batchInput = batch.map(t => ({
      id: t.id,
      description: t.description,
      amount: t.amount,
      type: t.type,
    }));

    const userMessage = `Categorize these ${batch.length} bank transactions. Return ONLY a valid JSON array:

${JSON.stringify(batchInput, null, 2)}`;

    try {
      console.log(`[Copilot] Batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(transactions.length / BATCH_SIZE)} (${batch.length} txns)...`);
      const { reply } = await copilotChat(CATEGORIZE_SYSTEM_PROMPT, userMessage, { timeoutMs: 120_000 });
      const jsonMatch = reply.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, reply];
      const results = JSON.parse((jsonMatch[1] || reply).trim());
      for (const result of results) {
        const idx = categorized.findIndex(t => t.id === result.id);
        if (idx !== -1) {
          categorized[idx] = { ...categorized[idx], category: result.category, confidence: result.confidence, aiReason: result.reason, aiRefined: true };
        }
      }
    } catch (err) {
      console.error(`[Copilot] Batch failed: ${err.message}`);
    }
  }

  return categorized;
}

// ─── ROUTES ────────────────────────────────────────────────────────────────────

// Health check
app.get('/api/health', async (req, res) => {
  const copilotOk = await isCopilotAvailable().catch(() => false);
  res.json({
    status: 'ok',
    copilot: copilotOk,
    timestamp: new Date().toISOString(),
  });
});

// Upload and parse bank statement
app.post('/api/parse', upload.single('statement'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const { originalname, mimetype, buffer } = req.file;
    const monthLabel = req.body.month || new Date().toISOString().slice(0, 7);
    const bankName = req.body.bank || 'Unknown Bank';
    console.log(`[Parser] Processing: ${originalname} (${(buffer.length / 1024).toFixed(1)} KB)`);

    let rawTransactions = [];
    const name = originalname.toLowerCase();
    if (mimetype === 'application/pdf' || name.endsWith('.pdf')) {
      const pdfData = await pdfParse(buffer);
      console.log(`[Parser] PDF extracted: ${pdfData.text.length} chars`);
      rawTransactions = parseTransactionsFromText(pdfData.text, originalname);
    } else if (name.endsWith('.xls') || name.endsWith('.xlsx') || mimetype.includes('spreadsheetml') || mimetype === 'application/vnd.ms-excel') {
      rawTransactions = parseTransactionsFromXLS(buffer);
    } else {
      rawTransactions = parseTransactionsFromCSV(buffer.toString('utf-8'));
    }

    console.log(`[Parser] Found ${rawTransactions.length} raw transactions`);
    if (rawTransactions.length === 0) {
      return res.status(422).json({ success: false, error: 'Could not extract transactions. Please upload a valid ICICI/HDFC/SBI/Axis bank statement PDF or CSV.' });
    }

    // ── Phase 1: instant keyword categorization → respond immediately ──────
    const quickCategorized = rawTransactions.map(t => {
      const { category, confidence } = quickCategorize(t);
      return { ...t, category, confidence, aiRefined: false };
    });

    const summary = buildSummary(quickCategorized, monthLabel, bankName, originalname);
    const statementId = `stmt_${Date.now()}`;
    const statements = loadStatements();
    statements.push({ id: statementId, ...summary, transactions: quickCategorized });
    saveStatements(statements);

    // Respond instantly — frontend gets data in <1s
    res.json({ success: true, statementId, transactions: quickCategorized, summary, aiRefined: false });

    // ── Phase 2: Copilot refines in background (no user wait) ──────────────
    console.log(`[AI] Background refinement starting for ${rawTransactions.length} transactions...`);
    categorizeTransactions(quickCategorized).then(refined => {
      const allStmts = loadStatements();
      const idx = allStmts.findIndex(s => s.id === statementId);
      if (idx !== -1) {
        allStmts[idx].transactions = refined;
        allStmts[idx].categoryBreakdown = buildCategoryBreakdown(refined);
        allStmts[idx].aiRefined = true;
        const newSummary = buildSummary(refined, monthLabel, bankName, originalname);
        allStmts[idx] = { ...allStmts[idx], ...newSummary, id: statementId, transactions: refined };
        saveStatements(allStmts);
        console.log(`[AI] Background refinement complete for ${statementId}`);
      }
    }).catch(err => console.error('[AI] Background refinement failed:', err.message));

  } catch (err) {
    console.error(`[Parse] Error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});




// Re-categorize a single transaction (manual override + AI suggestion)
app.post('/api/recategorize', async (req, res) => {
  try {
    const { statementId, transactionId, category } = req.body;

    const statements = loadStatements();
    const stmt = statements.find(s => s.id === statementId);
    if (!stmt) return res.status(404).json({ success: false, error: 'Statement not found' });

    const txnIdx = stmt.transactions.findIndex(t => t.id === transactionId);
    if (txnIdx === -1) return res.status(404).json({ success: false, error: 'Transaction not found' });

    stmt.transactions[txnIdx].category = category;
    stmt.transactions[txnIdx].manuallyOverridden = true;

    // Rebuild summary
    stmt.categoryBreakdown = buildCategoryBreakdown(stmt.transactions);

    saveStatements(statements);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Export all data as JSON download
app.get('/api/export', (req, res) => {
  const statements = loadStatements();
  const exportData = {
    exportedAt: new Date().toISOString(),
    totalStatements: statements.length,
    statements: statements.map(s => ({
      ...s,
      transactions: s.transactions || []
    }))
  };
  const filename = `fintrack-export-${new Date().toISOString().slice(0,10)}.json`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/json');
  res.json(exportData);
});

// Get all statement history
app.get('/api/statements', (req, res) => {
  const statements = loadStatements();
  // Return without full transaction list for performance
  const summaries = statements.map(({ transactions, ...summary }) => ({
    ...summary,
    transactionCount: transactions?.length || 0,
  }));
  res.json({ success: true, statements: summaries });
});

// Get a specific statement with transactions
app.get('/api/statements/:id', (req, res) => {
  const statements = loadStatements();
  const stmt = statements.find(s => s.id === req.params.id);
  if (!stmt) return res.status(404).json({ success: false, error: 'Statement not found' });
  res.json({ success: true, statement: stmt });
});

// Delete a statement
app.delete('/api/statements/:id', (req, res) => {
  let statements = loadStatements();
  const before = statements.length;
  statements = statements.filter(s => s.id !== req.params.id);
  if (statements.length === before) return res.status(404).json({ success: false, error: 'Not found' });
  saveStatements(statements);
  res.json({ success: true });
});

// AI financial insights
app.post('/api/insights', async (req, res) => {
  try {
    const { transactions, month, totalSpent, totalIncome } = req.body;

    const categoryTotals = {};
    for (const t of transactions) {
      if (t.type === 'debit' && t.category) {
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
      }
    }

    const systemPrompt = `You are a personal finance advisor for Indian users. 
Analyze spending patterns and provide actionable, friendly insights.
Keep response concise — 3-5 bullet points.
Format as JSON: { "insights": ["insight1", "insight2", ...], "savingsTip": "tip", "rating": "Good/Average/Needs Improvement" }`;

    const userMessage = `Month: ${month}
Total Income: ₹${totalIncome?.toLocaleString('en-IN') || 'N/A'}
Total Spent: ₹${totalSpent?.toLocaleString('en-IN') || 'N/A'}
Savings Rate: ${totalIncome ? Math.round(((totalIncome - totalSpent) / totalIncome) * 100) : 0}%

Category Breakdown:
${Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => `- ${cat}: ₹${amt.toLocaleString('en-IN')}`).join('\n')}

Provide financial insights and tips.`;

    const { reply } = await copilotChat(systemPrompt, userMessage);
    const jsonMatch = reply.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, reply];
    const parsed = JSON.parse((jsonMatch[1] || reply).trim());

    res.json({ success: true, ...parsed });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function buildCategoryBreakdown(transactions) {
  const breakdown = {};
  for (const t of transactions) {
    if (t.type === 'debit' && t.category) {
      breakdown[t.category] = (breakdown[t.category] || 0) + t.amount;
    }
  }
  return breakdown;
}

function buildSummary(transactions, monthLabel, bankName, filename) {
  const debits  = transactions.filter(t => t.type === 'debit');
  const credits = transactions.filter(t => t.type === 'credit');
  const totalSpent  = debits.reduce((s, t) => s + t.amount, 0);
  const totalIncome = credits.reduce((s, t) => s + t.amount, 0);

  // ── Salary cycle detection ────────────────────────────────────────────────
  // Find the largest credit that looks like a salary
  const salaryKeywords = /salary|sal |payroll|stipend|ctc|in salary|credited.*salary/i;
  let salaryTxn = credits
    .filter(t => salaryKeywords.test(t.description) || salaryKeywords.test(t.fullDescription || ''))
    .sort((a, b) => b.amount - a.amount)[0];

  // Fallback: largest single credit if nothing keyword-matched
  if (!salaryTxn && credits.length > 0) {
    salaryTxn = credits.reduce((max, t) => t.amount > max.amount ? t : max, credits[0]);
  }

  let salaryDate = null, salaryAmount = 0, spentSinceSalary = 0, daysIntoCycle = 0, dailyBurnRate = 0;
  if (salaryTxn) {
    salaryDate   = salaryTxn.date;
    salaryAmount = salaryTxn.amount;
    const salaryMs = new Date(salaryDate).getTime();
    const today    = Date.now();
    daysIntoCycle  = Math.max(1, Math.round((today - salaryMs) / 86400000));
    // All debits AFTER the salary date
    spentSinceSalary = debits
      .filter(t => new Date(t.date).getTime() >= salaryMs)
      .reduce((s, t) => s + t.amount, 0);
    dailyBurnRate = Math.round(spentSinceSalary / daysIntoCycle);
  }

  return {
    month: monthLabel,
    bankName,
    filename,
    uploadedAt: new Date().toISOString(),
    totalSpent:   Math.round(totalSpent  * 100) / 100,
    totalIncome:  Math.round(totalIncome * 100) / 100,
    savings:      Math.round((totalIncome - totalSpent) * 100) / 100,
    savingsRate:  totalIncome > 0 ? Math.round(((totalIncome - totalSpent) / totalIncome) * 100) : 0,
    transactionCount: transactions.length,
    categoryBreakdown: buildCategoryBreakdown(transactions),
    // Salary-cycle analytics
    salaryDate,
    salaryAmount: Math.round(salaryAmount * 100) / 100,
    spentSinceSalary: Math.round(spentSinceSalary * 100) / 100,
    daysIntoCycle,
    dailyBurnRate,
    remainingAfterSpend: Math.round((salaryAmount - spentSinceSalary) * 100) / 100,
  };
}

// ─── START ────────────────────────────────────────────────────────────────────

let _server = null;

function gracefulShutdown(signal) {
  console.log(`\n${signal} — shutting down...`);
  stopCopilot().catch(() => {});
  if (_server) {
    _server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000);
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

_server = app.listen(PORT, () => {
  console.log(`\n💰 Finance Tracker API`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`   AI: GitHub Copilot SDK\n`);

  isCopilotAvailable().then(ok => {
    if (ok) console.log('  ✅ Copilot SDK validated');
    else console.warn('  ⚠️  Copilot SDK not available. Run: copilot login');
  });
});
