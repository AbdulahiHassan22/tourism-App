(async () => {
  // Node 18+ has fetch; fallback to node-fetch if needed
  const fetch = global.fetch || (await import("node-fetch")).default;
  const BASE = process.env.BASE_URL || "http://localhost:5000";
  try {
    console.log("Base URL:", BASE);

    // 1) Login as admin
    const loginResp = await fetch(BASE + "/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "A@gmail.com", password: "123" }),
    });
    const login = await loginResp.json();
    console.log("Login response:", loginResp.status, login);
    if (!login.token) {
      console.error("Login failed, cannot run create-user tests.");
      process.exit(1);
    }
    const token = login.token;

    // 2) Create test users
    const users = [
      { name: "Test Provider", email: "prov_test@example.com", password: "pass1234", role: "provider", phone: "000", location: "TestCity" },
      { name: "Test Tourist", email: "tour_test@example.com", password: "pass1234", role: "tourist", phone: "111", location: "TestTown" }
    ];

    for (const u of users) {
      const res = await fetch(BASE + "/admin/create-user", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify(u),
      });
      const body = await res.json();
      console.log("Create user:", u.email, "Status:", res.status, "Body:", body);
    }

    console.log("Done.");
    process.exit(0);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
})();
