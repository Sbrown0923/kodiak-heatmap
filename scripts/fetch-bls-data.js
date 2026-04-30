const https = require('https');
const fs = require('fs');
const path = require('path');

// BLS Public API -- no key required for basic OES data
// Series IDs:
//  EE = Electrical Engineers (SOC 17-2071): OEUN000000017207100000001
//  PF = Plumbers/Pipefitters/Steamfitters (SOC 47-2152): OEUN000000047215200000001
//  SM = Sheet Metal Workers (SOC 47-2211): OEUN000000047221100000001

const SERIES = {
  EE: { employment: 'OEUN000000017207100000001', wage: 'OEUN000000017207100000004' },
  PF: { employment: 'OEUN000000047215200000001', wage: 'OEUN000000047215200000004' },
  PL: { employment: 'OEUN000000047205200000001', wage: 'OEUN000000047205200000004' },
  SM: { employment: 'OEUN000000047221100000001', wage: 'OEUN000000047221100000004' }
};

function blsGet(seriesId) {
  return new Promise((resolve, reject) => {
    const seriesIds = JSON.stringify({ seriesid: [seriesId], lastn: 1 });
    const options = {
      hostname: 'api.bls.gov',
      path: '/publicapi/v1/timeseries/data/',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(seriesIds) }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const series = json.Results?.series?.[0];
          const val = parseFloat(series?.data?.[0]?.value);
          resolve(isNaN(val) ? null : val);
        } catch { resolve(null); }
      });
    });
    req.on('error', ()=>resolve(null));
    req.write(seriesIds);
    req.end();
  });
}

async function main() {
  console.log('Fetching BLS OES data...');
  const result = {
    generated: new Date().toISOString(),
    source: 'BLS OES (auto-refreshed via GitHub Actions)',
    occupations: {}
  };
  for (const [key, ids] of Object.entries(SERIES)) {
    const [emp, wage] = await Promise.all([blsGet(ids.employment), blsGet(ids.wage)]);
    result.occupations[key] = {
      national_employment: emp ?? (key==='EE'?291600:key==='PF'?406700:key==='PL'?480600:144000),
      mean_annual_wage: wage ?? (key==='EE'?108120:key==='PF'?67840:key==='PL'?65210:66110)
    };
    console.log(`${key}: emp=${result.occupations[key].national_employment}, wage=${result.occupations[key].mean_annual_wage}`);
  }
  const outPath = path.join(__dirname, '..', 'data', 'bls-live.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log('Written to', outPath);
}

main().catch(e => { console.error(e); process.exit(1); });
