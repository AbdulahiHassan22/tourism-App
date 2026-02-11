(async()=>{
  try{
    const fetch = (await import('node-fetch')).default;
    const res = await fetch('http://10.20.202.214:5000/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: 'admin@gmail.com', password: 'admin' }) });
    console.log('status', res.status);
    const text = await res.text();
    console.log('body', text);
  }catch(e){ console.error('err', e); }
})();
