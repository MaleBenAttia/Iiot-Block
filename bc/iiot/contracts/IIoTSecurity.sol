// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract IIoTSecurity {

    // --- Structures ---
    struct Device {
        string device_id;
        bool   authorized;
    }

    struct DataLog {
        string  device_id;
        bytes32 data_hash;
        uint256 timestamp;
    }

    struct AttackLog {
        string  attack_type;
        string  device_id;
        uint256 timestamp;
        string  details;
    }

    // --- Stockage ---
    mapping(string => Device) public devices;
    DataLog[]   public dataLogs;
    AttackLog[] public attackLogs;

    // --- Événements ---
    event DeviceRegistered(string device_id, uint256 timestamp);
    event DataAccepted(string device_id, bytes32 hash, uint256 timestamp);
    event AttackDetected(string attack_type, string device_id, uint256 timestamp);

    // --- Enregistrer un device ---
    function registerDevice(string memory _device_id) public {
        devices[_device_id] = Device({
            device_id  : _device_id,
            authorized : true
        });
        emit DeviceRegistered(_device_id, block.timestamp);
    }

    // --- Soumettre une donnée ---
    function submitData(
        string memory _device_id,
        bytes32       _data_hash,
        uint256       _timestamp
    ) public returns (bool) {

        // Vérification 1 : Device autorisé ?
        if (!devices[_device_id].authorized) {
            attackLogs.push(AttackLog({
                attack_type : "FAKE_DEVICE",
                device_id   : _device_id,
                timestamp   : block.timestamp,
                details     : "Device non enregistre"
            }));
            emit AttackDetected("FAKE_DEVICE", _device_id, block.timestamp);
            return false;
        }

        // Vérification 2 : Hash déjà vu ? (Replay Attack)
        for (uint i = 0; i < dataLogs.length; i++) {
            if (dataLogs[i].data_hash == _data_hash) {
                attackLogs.push(AttackLog({
                    attack_type : "REPLAY_ATTACK",
                    device_id   : _device_id,
                    timestamp   : block.timestamp,
                    details     : "Hash deja present sur la blockchain"
                }));
                emit AttackDetected("REPLAY_ATTACK", _device_id, block.timestamp);
                return false;
            }
        }

        // Tout OK — enregistrer
        dataLogs.push(DataLog({
            device_id : _device_id,
            data_hash : _data_hash,
            timestamp : _timestamp
        }));
        emit DataAccepted(_device_id, _data_hash, block.timestamp);
        return true;
    }

    // --- Statistiques ---
    function getAttackCount() public view returns (uint256) {
        return attackLogs.length;
    }

    function getDataCount() public view returns (uint256) {
        return dataLogs.length;
    }
}
