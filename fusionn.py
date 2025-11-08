import network
import urequests
import time
import json
import ntptime
from machine import Pin
import onewire, ds18x20

# ---------------- WiFi Credentials ----------------
WIFI_SSID = ""
WIFI_PASS = ""

# ---------------- Firebase URL ----------------
FIREBASE_URL = "https://sensor-fusion-5-default-rtdb.firebaseio.com/sensors.json"

# ---------------- Connect WiFi ----------------
print("Connecting to WiFi...")
wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(WIFI_SSID, WIFI_PASS)

while not wlan.isconnected():
    print(".", end="")
    time.sleep(0.5)
print("\n✅ Connected to WiFi:", wlan.ifconfig())

# ---------------- Sync Time (NTP) ----------------
print("Syncing time from NTP...")
try:
    ntptime.settime()
    print("✅ Time synced!")
except:
    print("❌ Failed to sync time")

TIMEZONE_OFFSET = 19800  

# ---------------- DS18B20 Setup ----------------
ds_pin = Pin(5)
ds_bus = onewire.OneWire(ds_pin)
ds_sensor = ds18x20.DS18X20(ds_bus)
roms = ds_sensor.scan()[:4]
print("Sensors found:", [rom.hex() for rom in roms])

# ---------------- Parameters ----------------
TEMP_MIN = 25.0
TEMP_MAX = 30.5
JUMP_THRESHOLD = 2.0
ERROR_MARGIN = 0.5

previous_readings = {bytes(rom): None for rom in roms}

# ---------------- Main Loop ----------------
while True:
    ds_sensor.convert_temp()
    time.sleep_ms(750)

    readings = {}
    for rom in roms:
        temp = ds_sensor.read_temp(rom)
        readings[bytes(rom)] = temp

    print("\n----- TEMPERATURE READINGS -----")
    for rom, temp in readings.items():
        print(f"Sensor {rom.hex()}: {temp:.2f} °C")

    # Fault Detection
    valid_readings = {rom: t for rom, t in readings.items() if TEMP_MIN <= t <= TEMP_MAX}
    fault_sensors = [rom.hex() for rom, t in readings.items() if not (TEMP_MIN <= t <= TEMP_MAX)]

    # Brooks–Iyengar Fusion
    fused_value = None
    if len(valid_readings) >= 2:
        intervals = [(t - ERROR_MARGIN, t + ERROR_MARGIN) for t in valid_readings.values()]
        intervals.sort(key=lambda x: x[0])
        left = max([low for (low, high) in intervals])
        right = min([high for (low, high) in intervals])
        if left <= right:
            fused_value = (left + right) / 2
        else:
            sorted_temps = sorted(valid_readings.values())
            trimmed_temps = sorted_temps[1:-1] if len(sorted_temps) > 2 else sorted_temps
            fused_value = sum(trimmed_temps) / len(trimmed_temps)
    elif valid_readings:
        fused_value = sum(valid_readings.values()) / len(valid_readings)

    # Sudden Jump Detection
    jump_alerts = []
    for rom, temp in readings.items():
        prev = previous_readings[rom]
        if prev is not None and abs(temp - prev) > JUMP_THRESHOLD:
            jump_alerts.append(f"{rom.hex()} jump: {prev:.2f} → {temp:.2f}")
        previous_readings[rom] = temp

    # Timestamp (local IST)
    current_time = time.time() + TIMEZONE_OFFSET
    tm = time.localtime(current_time)
    timestamp = "{:02d}-{:02d}-{:04d} {:02d}:{:02d}:{:02d}".format(
        tm[2], tm[1], tm[0], tm[3], tm[4], tm[5]
    )

    # Display locally
    if fused_value is not None:
        print(f"\nFused Temperature (Brooks–Iyengar): {fused_value:.2f} °C")
    else:
        print("\n⚠️ No valid readings available for fusion")

    if fault_sensors:
        print("⚠️ Faulty Sensors:", ", ".join(fault_sensors))
    if jump_alerts:
        print("⚠️ Sudden Jumps:")
        for alert in jump_alerts:
            print("  ", alert)

    # ---------------- Send to Firebase ----------------
    try:
        payload = {
            "timestamp": timestamp,
            "average": round(fused_value, 2) if fused_value else None,
            "fault_sensors": fault_sensors,
            "jump_alerts": jump_alerts
        }

        # Add individual sensor readings
        for i, rom in enumerate(roms, start=1):
            payload[f"sensor{i}"] = round(readings[bytes(rom)], 2)

        json_data = json.dumps(payload)
        response = urequests.post(FIREBASE_URL, data=json_data)
        response.close()
        print("✅ Data sent to Firebase:", json_data)
    except Exception as e:
        print("❌ Firebase Error:", e)

    print("--------------------------------\n")
    time.sleep(3)
