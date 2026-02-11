// ...existing code...
  const createUser = async () => {
    if (!email || !password) { Alert.alert("Validation", "Email and password required"); return; }
    setCreating(true);
    try {
      const payload = { name, email, password, role }; // server accepts name,email,password,role (phone/location optional)
      // use admin endpoint from server.js
      await api.post("/admin/create-user", payload);
      setShowModal(false);
      await load();
      Alert.alert("Success", `${role} account created`);
    } catch (err) {
      console.warn("Create user error", err.response?.data || err.message || err);
      Alert.alert("Error", err.response?.data?.error || "Failed to create user");
    } finally {
      setCreating(false);
    }
  };
 // ...existing code...