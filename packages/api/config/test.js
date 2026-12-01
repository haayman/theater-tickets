// Testconfig: wijst naar de wegwerp-containers uit docker-compose.test.yml (zie scripts/test.sh)
module.exports = {
  name: "tickets",
  database: {
    connection: {
      host: "127.0.0.1",
      port: 33306,
      database: "tickets_test",
      user: "root",
      password: "test",
    },
  },
  redis: { host: "127.0.0.1", port: 36379 },
  payment: { mollie_key: "test_dummykeyfortestsonlyxxxxxxxxxxxx" },
  jwtPrivateKey: "test-private-key",
  server: { url: "http://localhost:3000" },
};
