const EC = require('elliptic').ec;
const ec = new EC('secp256k1');

// Générer la paire de clés
const keyPair = ec.genKeyPair();

const privateKey = keyPair.getPrivate('hex');
const publicKey  = keyPair.getPublic('hex');

console.log("=== CLÉ PRIVÉE (pour ESP32) ===");
console.log(privateKey);
console.log("\n=== CLÉ PUBLIQUE (pour Bridge) ===");
console.log(publicKey);
