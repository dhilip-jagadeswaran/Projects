const https = require('https');

function fetchUrl(url, headers = {}) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers }, (res) => {
            let data = '';
            const setCookie = res.headers['set-cookie'];
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ data, setCookie }));
        }).on('error', reject);
    });
}

async function test() {
    try {
        const { setCookie } = await fetchUrl('https://www.nseindia.com', { 'User-Agent': 'Mozilla/5.0' });
        const cookieStr = setCookie ? setCookie.map(c => c.split(';')[0]).join('; ') : '';
        const { data } = await fetchUrl('https://www.nseindia.com/api/quote-equity?symbol=NIFTYBEES', { 
            'User-Agent': 'Mozilla/5.0', 'Cookie': cookieStr 
        });
        console.log(data.substring(0, 500));
    } catch(e) { console.error(e); }
}
test();
