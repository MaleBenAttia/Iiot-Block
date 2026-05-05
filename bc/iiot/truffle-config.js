module.exports = {
    networks: {
        development: {
            host    : "192.168.100.97",
            port    : 8545,
            network_id: "*"
        }
    },
    compilers: {
        solc: {
            version: "0.8.0"
        }
    }
};
