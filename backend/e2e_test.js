(async () => {
  const fetch = global.fetch || (await import('node-fetch')).default;
  const base = 'http://localhost:5000';

  function log(title, obj){ console.log('---', title); console.log(obj); }

  try {
    // 1) Login as existing admin (admin@gmail.com / admin)
    let res = await fetch(base + '/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: 'admin@gmail.com', password: 'admin' }) });
    const adminLogin = await res.json(); log('admin login', adminLogin);
    const adminToken = adminLogin.token;

    // 2) Create new admin ad@gmail.com / 12345678
    res = await fetch(base + '/admin/create-user', { method: 'POST', headers: {'Content-Type':'application/json', 'Authorization': 'Bearer ' + adminToken}, body: JSON.stringify({ email: 'ad@gmail.com', password: '12345678', role: 'admin' }) });
    const newAdmin = await res.json(); log('create admin', newAdmin);

    // 3) Create provider via new admin: login as ad@gmail.com
    res = await fetch(base + '/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: 'ad@gmail.com', password: '12345678' }) });
    const adLogin = await res.json(); log('ad login', adLogin);
    const adToken = adLogin.token;

    // 4) Create a provider user via ad
    res = await fetch(base + '/admin/create-user', { method: 'POST', headers: {'Content-Type':'application/json', 'Authorization': 'Bearer ' + adToken}, body: JSON.stringify({ email: 'provider2@example.com', password: 'ProvPass1', role: 'provider' }) });
    const provCreate = await res.json(); log('provider created', provCreate);

    // 5) Login as provider and create tours
    res = await fetch(base + '/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: 'provider2@example.com', password: 'ProvPass1' }) });
    const provLogin = await res.json(); log('prov login', provLogin);
    const provToken = provLogin.token;

    res = await fetch(base + '/tours', { method: 'POST', headers: {'Content-Type':'application/json', 'Authorization': 'Bearer ' + provToken}, body: JSON.stringify({ title: 'Beach Trip', description: 'Relaxing beach day', price: 20, location: 'Mogadishu', seatsAvailable: 10, image: 'http://example.com/beach.jpg' }) });
    log('create tour 1', await res.json());

    res = await fetch(base + '/tours', { method: 'POST', headers: {'Content-Type':'application/json', 'Authorization': 'Bearer ' + provToken}, body: JSON.stringify({ title: 'City Tour', description: 'Historic landmarks', price: 15, location: 'Hargeisa', seatsAvailable: 8, image: 'http://example.com/city.jpg' }) });
    log('create tour 2', await res.json());

    // 6) Register a tourist
    const touristEmail = `tourist${Date.now()}@example.com`;
    res = await fetch(base + '/register', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: touristEmail, password: 'Tourist1' }) });
    const tourReg = await res.json(); log('tourist registered', tourReg);
    const touristToken = tourReg.token;

    // 7) Get tours (public)
    res = await fetch(base + '/tours'); const tours = await res.json(); log('tours list', tours.map(t=> ({id:t._id, title:t.title, location:t.location, price:t.price})) );

    // 8) Tourist books first tour
    const tourId = tours[0]._id;
    res = await fetch(base + '/bookings', { method: 'POST', headers: {'Content-Type':'application/json', 'Authorization': 'Bearer ' + touristToken}, body: JSON.stringify({ tour: tourId, touristName: 'Test Tourist', touristPhone: '252600000000', touristNationalId: '111222333', amount: tours[0].price }) });
    log('booking create', await res.json());

    console.log('\nE2E test completed');
  } catch (err) {
    console.error('E2E error', err);
  }
})();
