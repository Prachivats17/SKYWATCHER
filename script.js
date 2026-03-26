// --- CONFIGURATION & CONSTANTS ---
const WMO = {
    0:  {icon:'☀️',  desc:'Clear sky'},
    1:  {icon:'🌤️', desc:'Mainly clear'},
    2:  {icon:'⛅',  desc:'Partly cloudy'},
    3:  {icon:'☁️',  desc:'Overcast'},
    45: {icon:'🌫️', desc:'Foggy'},
    61: {icon:'🌧️', desc:'Slight rain'},
    95: {icon:'⛈️', desc:'Thunderstorm'},
    // ... add others from the original map
};

function wmo(code){ return WMO[code] || {icon:'🌡️', desc:'Unknown'}; }

// --- INITIALIZATION ---
function updateClock() {
    const now = new Date();
    document.getElementById('clock').innerHTML =
        now.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}) +
        '<br>' + now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
}

window.addEventListener('load', () => {
    updateClock();
    setInterval(updateClock, 1000);
    fetchWeather('Delhi');
});

// --- SEARCH & SUGGESTIONS ---
const suggestionsEl = document.getElementById('suggestions');
const searchInput   = document.getElementById('searchInput');
let suggestTimer;

searchInput.addEventListener('input', () => {
    clearTimeout(suggestTimer);
    const q = searchInput.value.trim();
    if(q.length < 2){ suggestionsEl.classList.remove('open'); return; }
    suggestTimer = setTimeout(() => loadSuggestions(q), 300);
});

async function loadSuggestions(q) {
    try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
        const d = await r.json();
        if(!d.results) return;
        suggestionsEl.innerHTML = d.results.map(c => `
            <div class="suggestion-item" onclick="fetchWeather('${c.name},${c.country_code}')">
                <span>${countryFlag(c.country_code)}</span>
                <span>${c.name}${c.admin1 ? ', '+c.admin1 : ''}</span>
            </div>`).join('');
        suggestionsEl.classList.add('open');
    } catch(e) { suggestionsEl.classList.remove('open'); }
}

function countryFlag(cc) {
    if(!cc) return '🌍';
    return [...cc.toUpperCase()].map(c => String.fromCodePoint(0x1F1E6-65+c.charCodeAt(0))).join('');
}

function doSearch() {
    const q = searchInput.value.trim();
    if(q) fetchWeather(q);
}

// --- DATA FETCHING ---
async function fetchWeather(query) {
    showLoading(true);
    suggestionsEl.classList.remove('open');
    searchInput.value = query;

    try {
        const geoR = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`);
        const geoD = await geoR.json();
        if(!geoD.results) throw new Error('City not found');
        const loc = geoD.results[0];

        const params = new URLSearchParams({
            latitude: loc.latitude,
            longitude: loc.longitude,
            current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,pressure_msl,cloud_cover,visibility,dew_point_2m',
            hourly: 'temperature_2m,weather_code,uv_index',
            daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max',
            timezone: 'auto'
        });

        const wR = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
        const wD = await wR.json();
        
        // AQI Call
        const aqiR = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.latitude}&longitude=${loc.longitude}&current=european_aqi&timezone=auto`);
        const aqiD = await aqiR.json();

        renderWeather(loc, wD, aqiD.current?.european_aqi);
        showLoading(false);
    } catch(err) {
        showError(err.message);
    }
}

// --- RENDERING ---
function renderWeather(loc, w, aqiVal) {
    const c = w.current;
    document.getElementById('content').classList.add('show');
    document.getElementById('heroCity').textContent = loc.name;
    document.getElementById('heroTemp').textContent = Math.round(c.temperature_2m) + '°';
    document.getElementById('statHumidity').textContent = c.relative_humidity_2m + '%';
    document.getElementById('statWind').textContent = Math.round(c.wind_speed_10m) + ' km/h';
    
    // Render Forecast Grid
    const fg = document.getElementById('forecastGrid');
    fg.innerHTML = w.daily.time.map((time, i) => `
        <div class="day-card ${i===0?'active':''}">
            <div class="day-name">${i===0 ? 'Today' : new Date(time).toLocaleDateString('en-US',{weekday:'short'})}</div>
            <div class="day-icon">${wmo(w.daily.weather_code[i]).icon}</div>
            <div class="day-high">${Math.round(w.daily.temperature_2m_max[i])}°</div>
        </div>
    `).join('');

    // Handle Sun Animation
    const sr = new Date(w.daily.sunrise[0]), ss = new Date(w.daily.sunset[0]);
    const progress = Math.min(1, Math.max(0, (Date.now()-sr)/(ss-sr)));
    const angle = Math.PI * progress;
    document.getElementById('sunDot').setAttribute('cx', (10 + Math.cos(Math.PI - angle) * 160).toFixed(1));
    document.getElementById('sunDot').setAttribute('cy', (70 - Math.sin(angle) * 80).toFixed(1));
}

function showLoading(on) {
    document.getElementById('loading').classList.toggle('show', on);
    if(on) {
        document.getElementById('content').classList.remove('show');
        document.getElementById('errorMsg').classList.remove('show');
    }
}

function showError(msg) {
    showLoading(false);
    document.getElementById('errorText').textContent = msg;
    document.getElementById('errorMsg').classList.add('show');
}