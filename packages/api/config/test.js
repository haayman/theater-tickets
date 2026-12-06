// Testconfig: wijst naar de wegwerp-containers uit docker-compose.test.yml (zie scripts/test.sh)
module.exports = {
  name: "tickets",
  database: {
    connection: {
      host: "127.0.0.1",
      port: 33307,
      database: "tickets_test",
      user: "root",
      password: "test",
    },
  },
  redis: { host: "127.0.0.1", port: 36380 },
  payment: { mollie_key: "test_dummykeyfortestsonlyxxxxxxxxxxxx" },
  jwtPrivateKey: "test-private-key",
  // snelle hashes in de tests (het minimum is 4: zo is "te weinig rondes" nog te testen)
  bcryptRounds: 5,
  server: { url: "http://localhost:3000" },
};
