const mqtt    = require('mqtt');
const EC      = require('elliptic').ec;
const crypto  = require('crypto');
const { Web3 } = require('web3');
const { InfluxDB, Point } = require('@influxdata/influxdb-client');
const ec      = new EC('secp256k1');

// --- InfluxDB ---
const INFLUX_URL   = 'http://192.168.100.88:8086';
const INFLUX_TOKEN = 'nIMTYBGmR99Vn30CXbJq58IUkODwppPLmIvJQ7VhyQV-vkKtezNfeX8YnwjOOR6TNhN5RFYiz85QOwHSqLbjqQ==';
const INFLUX_ORG   = 'iiot';

const influx       = new InfluxDB({ url: INFLUX_URL, token: INFLUX_TOKEN });
const writeData    = influx.getWriteApi(INFLUX_ORG, 'sensor_data', 'ns');
const writeAttack  = influx.getWriteApi(INFLUX_ORG, 'attack_logs', 'ns');

// --- Blockchain ---
const web3 = new Web3('http://192.168.100.97:8545');
const CONTRACT_ADDRESS = "0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab";
const ACCOUNT          = "0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1";

const ABI = [
    {
        "inputs": [{"name": "_device_id","type": "string"}],
        "name": "registerDevice",
        "outputs": [],
        "type": "function"
    },
    {
        "inputs": [
            {"name": "_device_id","type": "string"},
            {"name": "_data_hash","type": "bytes32"},
            {"name": "_timestamp","type": "uint256"}
        ],
        "name": "submitData",
        "outputs": [{"name": "","type": "bool"}],
        "type": "function"
    },
    {
        "inputs": [],
        "name": "getAttackCount",
        "outputs": [{"name": "","type": "uint256"}],
        "type": "function"
    },
    {
        "inputs": [],
        "name": "getDataCount",
        "outputs": [{"name": "","type": "uint256"}],
        "type": "function"
    }
];

const contract = new web3.eth.Contract(ABI, CONTRACT_ADDRESS);

// --- Clé publique ESP32 ---
const PUBLIC_KEY = "04692085eef9d8316081013c36f467f601c12c5277bbc0c6cf6450bd7c80bb789e4b551745f2b0634ffe37227d65e03ef5db4a4f7d8adf44c8402296a8bc404713";

// --- Devices autorisés ---
const DEVICES_AUTORISES = ["ESP32_SENSOR_A1B2"];

// --- Hashs déjà vus ---
const hashsVus = new Set();

// --- MQTT ---
const mqttClient = mqtt.connect('mqtt://192.168.100.82:1883');

// ============================================
// ENREGISTRER ESP32 SUR LA BLOCKCHAIN
// ============================================
async function enregistrerDevice() {
    try {
        await contract.methods
            .registerDevice("ESP32_SENSOR_A1B2")
            .send({ from: ACCOUNT, gas: 200000 });
        console.log('✅ ESP32 enregistré sur la blockchain !');
    } catch(e) {
        console.log('Device déjà enregistré.');
    }
}

// ============================================
// CONNEXION MQTT
// ============================================
mqttClient.on('connect', async () => {
    console.log('Bridge connecté au MQTT !');
    mqttClient.subscribe('iiot/sensors/data');
    await enregistrerDevice();
    console.log('Écoute sur : iiot/sensors/data');
});

// ============================================
// TRAITEMENT DES MESSAGES
// ============================================
mqttClient.on('message', async (topic, payload) => {
    let msg;
    try {
        msg = JSON.parse(payload.toString());
    } catch(e) {
        return;
    }

    console.log('\n--- Message reçu ---');
    console.log('Device :', msg.device_id);
    console.log('Temp   :', msg.temp);

    // VÉRIFICATION 1 : Device autorisé ?
    if (!DEVICES_AUTORISES.includes(msg.device_id)) {
        await logAttaque({
            type      : 'FAKE_DEVICE',
            device_id : msg.device_id,
            details   : 'Device non enregistré : ' + msg.device_id
        });
        return;
    }

    // VÉRIFICATION 2 : Hash SHA256 correct ?
    const dataString = msg.device_id +
                       parseFloat(msg.temp).toFixed(1) +
                       parseFloat(msg.humidity).toFixed(1) +
                       msg.timestamp;

    const hashCalcule = crypto
        .createHash('sha256')
        .update(dataString)
        .digest('hex');

    if (hashCalcule !== msg.hash) {
        await logAttaque({
            type      : 'DATA_TAMPERING',
            device_id : msg.device_id,
            details   : 'Hash invalide !'
        });
        return;
    }

    console.log('✅ Hash SHA256 valide !');

    // VÉRIFICATION 3 : Signature ECDSA ?
    try {
        const key   = ec.keyFromPublic(PUBLIC_KEY, 'hex');
        const sigR  = msg.signature.substring(0, 64);
        const sigS  = msg.signature.substring(64, 128);
        const valid = key.verify(msg.hash, { r: sigR, s: sigS });

        if (!valid) {
            await logAttaque({
                type      : 'FAKE_DEVICE',
                device_id : msg.device_id,
                details   : 'Signature ECDSA invalide !'
            });
            return;
        }
    } catch(e) {
        await logAttaque({
            type      : 'FAKE_DEVICE',
            device_id : msg.device_id,
            details   : 'Erreur signature : ' + e.message
        });
        return;
    }

    console.log('✅ Signature ECDSA valide !');

    // VÉRIFICATION 4 : Replay Attack ?
    if (hashsVus.has(msg.hash)) {
        await logAttaque({
            type      : 'REPLAY_ATTACK',
            device_id : msg.device_id,
            details   : 'Hash déjà vu !'
        });
        return;
    }
    hashsVus.add(msg.hash);

    // SOUMETTRE À LA BLOCKCHAIN
    try {
        const hashBytes = '0x' + msg.hash;
        const result = await contract.methods
            .submitData(msg.device_id, hashBytes, msg.timestamp)
            .send({ from: ACCOUNT, gas: 1000000 });

        console.log('✅ Blockchain Block #' + result.blockNumber.toString());

        // ENREGISTRER DANS INFLUXDB
        const point = new Point('sensor_data')
            .tag('device_id', msg.device_id)
            .tag('valid', 'true')
            .floatField('temperature', msg.temp)
            .floatField('humidity', msg.humidity)
            .intField('block_number', Number(result.blockNumber));

        writeData.writePoint(point);
        await writeData.flush();
        console.log('✅ Données enregistrées dans InfluxDB !');

    } catch(e) {
        console.log('❌ Erreur blockchain :', e.message);
    }
});

// ============================================
// PUBLIER UNE ATTAQUE
// ============================================
async function logAttaque(attaque) {
    console.log('❌ ATTAQUE :', attaque.type);
    console.log('   Détails :', attaque.details);

    // Publier sur MQTT
    mqttClient.publish('iiot/attacks/log', JSON.stringify(attaque));

    // Enregistrer dans InfluxDB
    const point = new Point('attack_logs')
        .tag('attack_type', attaque.type)
        .tag('device_id', attaque.device_id)
        .stringField('details', attaque.details);

    writeAttack.writePoint(point);
    await writeAttack.flush();
    console.log('✅ Attaque enregistrée dans InfluxDB !');
}
