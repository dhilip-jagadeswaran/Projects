import fetch from 'node-fetch';

async function test() {
    // 1. Get cookie
    const r1 = await fetch('https://www.nseindia.com', { headers: { 'User-Agent': 'Mozilla/5.0' }});
    const cookie = r1.headers.raw()['set-cookie']?.map(c => c.split(';')[0]).join('; ');

    // 2. Get Quote
    const r2 = await fetch('https://www.nseindia.com/api/quote-equity?symbol=NIFTYBEES', {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Cookie': cookie }
    });
    console.log(await r2.json());
}
test();
