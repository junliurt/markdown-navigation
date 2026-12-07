# Weather Station Project

A small weather station that measures temperature and humidity, and shows the readings on a web page.

## 1. Goal

Build a station that:

- reads the temperature and humidity every minute,
- stores the last 24 hours of readings,
- shows them as a chart in the browser.

## 2. Hardware

### 2.1 Parts list

| Part | Quantity |
|---|---|
| Microcontroller board | 1 |
| Temperature and humidity sensor | 1 |
| Jumper wires | 4 |

### 2.2 Wiring

Connect the sensor's **VCC** to 3.3 V, **GND** to GND, and **DATA** to pin 4.

## 3. Software

### 3.1 Install the tools

Install the editor and the board support package, then connect the board by USB.

### 3.2 Read the sensor

```python
# Headings inside code blocks are not listed in the panel
import sensor
print(sensor.read())
```

### 3.3 Store the readings

Keep one reading per minute in a ring buffer of 1,440 entries.

### 3.4 Serve the web page

Start a small web server and send the readings as JSON.

## 4. Testing

### 4.1 Check the readings

Compare the readings with a room thermometer for ten minutes.

### 4.2 Run for a day

Leave the station running for 24 hours and check that the chart has no gaps.

## 5. Troubleshooting

### 5.1 No readings

Check the wiring and the pin number in the code.

### 5.2 Readings jump

Add a short delay between readings; some sensors need two seconds.

## 6. Next steps

Add a pressure sensor, and send the readings to a phone.
