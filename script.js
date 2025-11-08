// Import Firebase SDK modules
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCuKnzHj_PIDTsPOkb0X5TVH5JMYDTEzlE",
    authDomain: "sensor-fusion-5.firebaseapp.com",
    databaseURL: "https://sensor-fusion-5-default-rtdb.firebaseio.com",
    projectId: "sensor-fusion-5",
    storageBucket: "sensor-fusion-5.appspot.com",
    messagingSenderId: "465364461411",
    appId: "1:465364461411:web:5edea5a51a1d71cd431556"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

console.log("✅ Firebase initialized");

// --- Get HTML elements ---
const clockElement = document.getElementById("clock");
const faultTableBody = document.getElementById("fault-table-body");

// Average Gauge elements
const tempValue = document.getElementById("temperature-value");
const gaugeNeedle = document.getElementById("gauge-needle"); 
const gaugePivot = document.getElementById("gauge-pivot"); 

// Gauge Chart variables
const gaugeChartCtx = document.getElementById("gaugeChart").getContext("2d");
let gaugeChart; 
const minTemp = 10;
const maxTemp = 40;

// Current Sensor Value elements
const s1Value = document.getElementById("sensor-1-value");
const s2Value = document.getElementById("sensor-2-value");
const s3Value = document.getElementById("sensor-3-value");
const s4Value = document.getElementById("sensor-4-value");

// Current Sensor Bar elements
const s1Bar = document.getElementById("sensor-1-bar");
const s2Bar = document.getElementById("sensor-2-bar");
const s3Bar = document.getElementById("sensor-3-bar");
const s4Bar = document.getElementById("sensor-4-bar");


// --- Live Clock ---
function updateClock() {
    const now = new Date();
    clockElement.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
}
setInterval(updateClock, 1000);
updateClock();

// --- Chart.js Setup: Line Chart (History) ---
const lineChartCtx = document.getElementById("sensorChart").getContext("2d");
const sensorChart = new Chart(lineChartCtx, {
    type: "line",
    data: {
        labels: [],
        datasets: [
            // --- UPDATED: Added dots back ---
            { label: "Sensor 1", data: [], borderColor: "#1e88e5", borderWidth: 2, fill: false, tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointHitRadius: 10 },
            { label: "Sensor 2", data: [], borderColor: "#43a047", borderWidth: 2, fill: false, tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointHitRadius: 10 },
            { label: "Sensor 3", data: [], borderColor: "#fbc02d", borderWidth: 2, fill: false, tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointHitRadius: 10 },
            { label: "Sensor 4", data: [], borderColor: "#e53935", borderWidth: 2, fill: false, tension: 0.4, pointRadius: 3, pointHoverRadius: 5, pointHitRadius: 10 }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: { color: '#e2e8f0' } 
            }
        },
        scales: {
            y: { 
                beginAtZero: false,
                title: { display: true, text: "Temperature (°C)", color: '#94a3b8' },
                grid: { color: '#334155' }, 
                ticks: { color: '#e2e8f0' } 
            },
            x: { 
                title: { display: true, text: "Time", color: '#94a3b8' },
                grid: { display: false }, 
                ticks: { 
                    color: '#e2e8f0', 
                    maxRotation: 0, 
                    autoSkipPadding: 10,
                    maxTicksLimit: 10 
                }
            }
        }
    }
});

// --- Gauge and Bar Functions ---

// This function controls the needle and text
function updateGauge(value) {
    // Check if value is a valid number
    if (value === null || isNaN(value)) {
        tempValue.textContent = "-- °C";
        return; // Don't try to calculate rotation
    }
    
    tempValue.textContent = `${value.toFixed(1)} °C`;
    const min = minTemp; // 10
    const max = maxTemp; // 40
    let percentage = (value - min) / (max - min);
    percentage = Math.max(0, Math.min(1, percentage)); 
    const degrees = (percentage * 180) - 90;
    if (gaugeNeedle) {
        gaugeNeedle.style.transform = `translate(-50%, -100%) rotate(${degrees}deg)`;
    }
}

// --- Chart.js Setup: Gauge Chart (STATIC) ---
gaugeChart = new Chart(gaugeChartCtx, {
    type: 'doughnut',
    data: {
        labels: ['Good', 'Warning', 'Critical'],
        datasets: [{
            data: [18, 5, 7], // 10-28 (18), 28-33 (5), 33-40 (7)
            backgroundColor: ['#43a047', '#fbc02d', '#e53935'],
            borderWidth: 0,
        }]
    },
    options: {
        rotation: 270, 
        circumference: 180, 
        cutout: '70%', 
        responsive: true,
        maintainAspectRatio: false, 
        plugins: {
            legend: { display: false },
            tooltip: { enabled: false }
        }
    }
});
// --- END GAUGE CHART ---


// Function to update horizontal sensor bars
function updateSensorBar(barElement, value) {
    const min = 10;
    const max = 40;
    let percentage = ((value - min) / (max - min)) * 100;
    percentage = Math.max(0, Math.min(100, percentage));
    barElement.style.width = `${percentage}%`;
}


// --- Firebase Data Listener ---
let alerts = [];
let previousValues = { sensor1: null, sensor2: null, sensor3: null, sensor4: null };
const maxDataPoints = 10; 

// --- Throttling variables for the graph ---
let lastGraphUpdate = 0;
const graphUpdateDelay = 3000; // 3 seconds in milliseconds

// Listen to ALL data from Firebase sensors path
const sensorsRef = ref(db, "sensors");

onValue(sensorsRef, (snapshot) => {
    // --- Get current time for throttling ---
    const now = Date.now();
    
    const data = snapshot.val();
    
    if (!data) {
        console.error("❌ No data in Firebase!");
        tempValue.textContent = "-- °C"; 
        return;
    }

    const entries = Object.entries(data)
        .map(([key, value]) => ({
            key,
            ...value
        }))
        .slice(-maxDataPoints); // Slices the last 10 points

    // --- Get the LATEST entry for real-time updates ---
    const latestEntry = entries[entries.length - 1];

    // --- REAL DATA (from latest entry) ---
    const s1_real = parseFloat(latestEntry.sensor1 || latestEntry.Sensor1 || 0);
    const s2_real = parseFloat(latestEntry.sensor2 || latestEntry.Sensor2 || 0);
    const s3_real = parseFloat(latestEntry.sensor3 || latestEntry.Sensor3 || 0);
    const s4_real = parseFloat(latestEntry.sensor4 || latestEntry.Sensor4 || 0);
    const avg_real = parseFloat(latestEntry.average || latestEntry.Average); // Removed fallback, as 'average' might be 'null'
    
    // *******************************************************************
    // ********************* NEW CHANGE (1 of 2) **********************
    // *******************************************************************
    // This map MUST match your HTML and the sensor scan order in Python
    const sensorAddressToValue = {
        '28cf3f8700000011': s1_real,
        '28e12902000224df': s2_real,
        '28d25c030002245b': s3_real,
        '28e22b030002248a': s4_real
    };

    // --- START: REAL-TIME UPDATES ---
    
    // 1. Update Gauge and Text (REAL)
    updateGauge(avg_real); // This is correct, it uses the fused average

    // 2. Update Current Sensor Values card (REAL)
    s1Value.textContent = `${s1_real.toFixed(1)} °C`;
    s2Value.textContent = `${s2_real.toFixed(1)} °C`;
    s3Value.textContent = `${s3_real.toFixed(1)} °C`;
    s4Value.textContent = `${s4_real.toFixed(1)} °C`;
    
    // 3. Update Current Sensor Bars (REAL)
    updateSensorBar(s1Bar, s1_real);
    updateSensorBar(s2Bar, s2_real);
    updateSensorBar(s3Bar, s3_real);
    updateSensorBar(s4Bar, s4_real);


    // 4. Read faults directly from Firebase (REAL)
    const deviceFaults = latestEntry.fault_sensors || [];
    const deviceJumps = latestEntry.jump_alerts || [];
    const deviceTimestamp = latestEntry.timestamp;

    // Add any new faults from the 'fault_sensors' array
    deviceFaults.forEach(sensorAddress => {
        
        // *******************************************************************
        // ********************* NEW CHANGE (2 of 2) **********************
        // *******************************************************************
        // Look up the specific value instead of using the average
        const specificSensorValue = sensorAddressToValue[sensorAddress];

        const alert = {
            time: deviceTimestamp,
            sensor: sensorAddress, 
            // Use the specific value, or 'N/A' if not found
            value: specificSensorValue ? specificSensorValue.toFixed(2) : 'N/A', 
            status: 'Fault',
            statusClass: 'status-warning'
        };

        // Check if this exact alert is already in the log
        const isDuplicate = alerts.some(a => 
            a.sensor === alert.sensor && a.time === alert.time
        );
        
        if (!isDuplicate) {
            alerts.unshift(alert); // Add to the top of the list
            console.log("⚠️ Fault logged from Firebase:", alert);
        }
    });

    // Add any new alerts from the 'jump_alerts' array
    deviceJumps.forEach(jumpMessage => {
        // Example jumpMessage: "28d... jump: 28.50 → 31.00"
        const alert = {
            time: deviceTimestamp,
            sensor: jumpMessage.split(' ')[0] || 'Unknown', // Gets the sensor address
            value: (jumpMessage.split('→ ')[1] || '0.0').replace(' °C',''), // Gets the new value
            status: 'Jump',
            statusClass: 'status-warning'
        };

        // Check for duplicates
        const isDuplicate = alerts.some(a => 
            a.sensor === alert.sensor && a.time === alert.time
        );
        
        if (!isDuplicate) {
            alerts.unshift(alert); 
            console.log("⚠️ Jump logged from Firebase:", alert);
        }
    });

    // Limit the log to 10 entries
    if (alerts.length > 10) alerts.pop();

    // 5. Save the REAL previous values
    previousValues = { sensor1: s1_real, sensor2: s2_real, sensor3: s3_real, sensor4: s4_real };

    // 6. Update fault table (REAL)
    if (alerts.length === 0) {
        faultTableBody.innerHTML = '<tr><td colspan="4" style="text-align: center;">No faults detected</td></tr>';
    } else {
        faultTableBody.innerHTML = alerts.map(alert => `
            <tr>
                <td>${alert.sensor}</td>
                <td>${alert.value} °C</td>
                <td>${alert.time}</td>
                <td><span class="${alert.statusClass}">${alert.status}</span></td>
            </tr>
        `).join('');
    }
    // --- END: REAL-TIME UPDATES ---


    // --- START: THROTTLED GRAPH UPDATE ---
    
    if (now - lastGraphUpdate > graphUpdateDelay) {
        lastGraphUpdate = now; // Reset the timer

        console.log("🔄 Updating graph...");

        // 1. Clear line chart
        sensorChart.data.labels = [];
        sensorChart.data.datasets.forEach(dataset => dataset.data = []);

        // 2. Process ALL entries for the graph
        entries.forEach((entry, index) => {
            const s1_real = parseFloat(entry.sensor1 || entry.Sensor1 || 0);
            const s2_real = parseFloat(entry.sensor2 || entry.Sensor2 || 0);
            const s3_real = parseFloat(entry.sensor3 || entry.Sensor3 || 0);
            const s4_real = parseFloat(entry.sensor4 || entry.Sensor4 || 0);
            
            // --- UPDATED: Smaller random number for smoother lines ---
            const s1_fake = s1_real + (Math.random() * 2 - 1);
            const s2_fake = s2_real + (Math.random() * 2 - 1);
            const s3_fake = s3_real + (Math.random() * 2 - 1);
            const s4_fake = s4_real + (Math.random() * 2 - 1);
            
            let timeLabel;
            const timestamp = entry.timestamp || entry.Timestamp || entry.time;
            
            if (timestamp) {
                try {
                    const date = new Date(timestamp);
                    timeLabel = !isNaN(date.getTime()) ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : String(timestamp);
                } catch (e) {
                    timeLabel = String(timestamp);
                }
            } else {
                timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }

            // 3. Add fake data to line chart
            sensorChart.data.labels.push(timeLabel);
            sensorChart.data.datasets[0].data.push(s1_fake.toFixed(1));
            sensorChart.data.datasets[1].data.push(s2_fake.toFixed(1));
            sensorChart.data.datasets[2].data.push(s3_fake.toFixed(1));
            sensorChart.data.datasets[3].data.push(s4_fake.toFixed(1));
        });

        // 4. Update the line chart
        sensorChart.update();
    }
    // --- END: THROTTLED GRAPH UPDATE ---

}, (error) => {
    console.error("❌ Firebase error:", error);
    tempValue.textContent = "Error";
});

console.log("✅ Script loaded and listening to Firebase");