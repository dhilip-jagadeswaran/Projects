const http = require('http');

http.get('http://localhost:3001/api/ltp?symbols=NIFTYBEES,INIFTYBEES-INDP', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => console.log(data));
});
