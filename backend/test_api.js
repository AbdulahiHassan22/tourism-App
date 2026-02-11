(async () => {
  try {
    const email = `node_test_${Date.now()}@example.com`;
    const res = await fetch('http://localhost:5000/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Secret123' })
    });
    console.log('Status:', res.status);
    const text = await res.text();
    try { console.log('Body:', JSON.parse(text)); } catch (e) { console.log('Body (raw):', text); }
  } catch (err) {
    console.error('Request error:', err);
  }
})();
