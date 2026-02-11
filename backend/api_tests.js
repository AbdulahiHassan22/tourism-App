(async () => {
  try {
    const base = 'http://10.115.141.214:5000';
    console.log('Testing POST /login for admin@gmail.com...');
    let res = await fetch(base + '/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'A@gmail.com', password: '123' })
    });
    console.log('/login status', res.status);
    const j = await res.text();
    try { console.log('body:', JSON.parse(j)); } catch { console.log('body raw:', j); }

    console.log('\nTesting POST /register for new tourist...');
    const email = `testuser_${Date.now()}@example.com`;
    res = await fetch(base + '/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'TestPass123' })
    });
    console.log('/register status', res.status);
    const rj = await res.text();
    try { console.log('body:', JSON.parse(rj)); } catch { console.log('body raw:', rj); }
  } catch (err) {
    console.error('Request error', err);
  }
})();
