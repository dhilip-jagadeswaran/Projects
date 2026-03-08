const https = require('https');

function fetchUrl(url, headers = {}) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers }, (res) => {
            let data = '';
            const setCookie = res.headers['set-cookie'];
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ data, setCookie, status: res.statusCode }));
        }).on('error', reject);
    });
}

async function test() {
    try {
        const { setCookie } = await fetchUrl('https://www.nseindia.com', { 
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
        });
        const cookieStr = setCookie ? setCookie.map(c => c.split(';')[0]).join('; ') : '';
        console.log('Got cookie:', cookieStr.substring(0, 30) + '...');
        
        const { data, status } = await fetchUrl('https://www.nseindia.com/api/quote-equity?symbol=NIFTYBEES', { 
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 
            'Cookie': cookieStr,
            'Accept': 'application/json' 
        });
        console.log('Status:', status);
        console.log(data.substring(0, 200));
    } catch(e) { console.error(e); }
}
test();
