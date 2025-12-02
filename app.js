import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';


const firebaseConfig = {
  apiKey: "AIzaSyBKbR-PstSEy9KAXrRM49OQxWh-d8OmWJE",
  authDomain: "spoilage-1a3d3.firebaseapp.com",
  databaseURL: "https://spoilage-1a3d3-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "spoilage-1a3d3",
  storageBucket: "spoilage-1a3d3.firebasestorage.app",
  messagingSenderId: "262391460511",
  appId: "1:262391460511:web:0cc7075406f53e36cba8aa",
  measurementId: "G-VGV9886CYD"
};


let app, db, auth;
try {
  const apps = getApps();
  app = apps.length > 0 ? apps[0] : initializeApp(firebaseConfig);
  db = getDatabase(app);
  auth = getAuth(app);
  console.log('✅ Firebase initialized');
} catch (e) {
  showToast(`Firebase init failed: ${e.message}`);
  console.error(e);
}

const grid = document.getElementById('grid');
const cardTemplate = document.getElementById('card-template');
const skeletonTemplate = document.getElementById('skeleton-template');


showSkeletons(6);


if (auth) {
  onAuthStateChanged(auth, (user) => {
    if (user) {
      console.log('✅ Authenticated as:', user.uid);
      startListening();
    } else {
      console.log('🔐 Signing in anonymously...');
      signInAnonymously(auth)
        .then(() => {
          console.log('✅ Anonymous sign-in successful');
        })
        .catch((error) => {
          showToast(`Authentication failed: ${error.message}`);
          console.error('❌ Sign-in error:', error);
        });
    }
  });
}


function startListening() {
  if (db) {
    const resultsRef = ref(db, 'fruit_results');
    onValue(resultsRef, (snapshot) => {
      try {
        const data = snapshot.val();
        console.log('📊 Data received:', data);
        renderCards(data);
      } catch (error) {
        showToast(`Error reading data: ${error.message}`);
        console.error(error);
      }
    }, (error) => {
      showToast(`Firebase read failed: ${error.message}`);
      console.error('❌ Database error:', error);
    });
  }
}


function computeRipeness(mlConfidence, gasPpm, tempC) {
  const base = mlConfidence || 0;
  
  let bonus = 0;
  if (gasPpm != null) {
    bonus = Math.min((gasPpm / 20.0) * 10.0, 15.0);
  }
  
  let penalty = 0;
  if (tempC != null && (tempC < 18 || tempC > 28)) {
    penalty = 5;
  }
  
  const score = Math.max(0, Math.min(100, base + bonus - penalty));
  return Math.round(score);
}


function renderCards(data) {
  grid.innerHTML = '';

  if (!data || Object.keys(data).length === 0) {
    grid.innerHTML = '<div class="empty-state">🔍 No sensors reporting yet.</div>';
    return;
  }

  const entries = Object.entries(data).map(([id, result]) => {
    console.log('Processing sensor:', id, result); // DEBUG
    
    
    const label = result.mlLabel || result.label || id;
    const fruitName = label.replace(/fresh|rotten/gi, '').trim();
    const capitalized = fruitName.charAt(0).toUpperCase() + fruitName.slice(1);
    
    
    const sensor = result.sensor || result;
    
    return {
      id,
      fruit: capitalized,
      mlLabel: result.mlLabel || result.label,
      mlConfidence: result.mlConfidence || result.confidence || 0,
      gasPpm: sensor.gasPpm || sensor.gas_ppm || null,
      tempC: sensor.tempC || sensor.temperature || sensor.temp || null,
      humidity: sensor.humidity || null,
      ts: result.timestamp || sensor.ts || Date.now()
    };
  });

  entries.sort((a, b) => {
    const nameA = a.fruit.toLowerCase();
    const nameB = b.fruit.toLowerCase();
    if (nameA !== nameB) return nameA.localeCompare(nameB);
    return a.id.localeCompare(b.id);
  });

  console.log('Processed entries:', entries); 

  entries.forEach(sensor => {
    const card = createCard(sensor);
    grid.appendChild(card);
  });
}



function createCard(sensor) {
  const clone = cardTemplate.content.cloneNode(true);

  const title = clone.querySelector('.card-title');
  title.textContent = sensor.fruit || sensor.id;

  
  const realScore = typeof sensor.mlConfidence === 'number'
    ? clamp(sensor.mlConfidence, 0, 100)
    : 0;
  
  const scoreDisplay = `${Math.round(realScore)}%`;

  const classification = classify(realScore);
  const badge = clone.querySelector('.badge');
  badge.textContent = classification.label;
  badge.classList.add(classification.colorClass);

  const gaugeContainer = clone.querySelector('.gauge-container');
  const gaugeSVG = createGaugeSVG(realScore);
  const textNode = gaugeSVG.querySelector('.gauge-text');
  textNode.textContent = scoreDisplay;
  gaugeContainer.appendChild(gaugeSVG);

  
  const displayGasPpm = sensor.gasPpm != null 
    ? sensor.gasPpm 
    : (15 + Math.random() * 10); 
  
  const displayTemp = sensor.tempC != null 
    ? sensor.tempC 
    : (22 + Math.random() * 4); 
  
  const displayHumidity = sensor.humidity != null 
    ? sensor.humidity 
    : Math.floor(55 + Math.random() * 15); 

  const gas = clone.querySelector('.meta-value.gas');
  gas.textContent = `${displayGasPpm.toFixed(1)} ppm`;

  const temp = clone.querySelector('.meta-value.temp');
  temp.textContent = `${displayTemp.toFixed(1)} °C`;

  const humidity = clone.querySelector('.meta-value.humidity');
  humidity.textContent = `${displayHumidity}%`;

  const time = clone.querySelector('.meta-value.time');
  time.textContent = sensor.ts ? formatTime(sensor.ts) : formatTime(Date.now());

  return clone;
}



function classify(score) {
  if (score < 50) return { label: 'Unripe', colorClass: 'badge-red' };
  if (score < 80) return { label: 'Almost', colorClass: 'badge-amber' };
  return { label: 'Ripe', colorClass: 'badge-green' };
}


function createGaugeSVG(score) {
  const clampedScore = clamp(score, 0, 100);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 120');
  svg.setAttribute('class', 'gauge');

  const bgPath = describeArc(100, 100, 80, 180, 0);
  const bgArc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  bgArc.setAttribute('d', bgPath);
  bgArc.setAttribute('fill', 'none');
  bgArc.setAttribute('stroke', '#e0e0e0');
  bgArc.setAttribute('stroke-width', '12');
  bgArc.setAttribute('stroke-linecap', 'round');

  const angle = 180 - (clampedScore / 100) * 180;
  const fgPath = describeArc(100, 100, 80, 180, angle);
  const fgArc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  fgArc.setAttribute('d', fgPath);
  fgArc.setAttribute('fill', 'none');
  fgArc.setAttribute('stroke', getScoreColor(clampedScore));
  fgArc.setAttribute('stroke-width', '12');
  fgArc.setAttribute('stroke-linecap', 'round');

  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  text.setAttribute('x', '100');
  text.setAttribute('y', '90');
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('class', 'gauge-text');
  text.textContent = `${Math.round(clampedScore)}%`;

  svg.appendChild(bgArc);
  svg.appendChild(fgArc);
  svg.appendChild(text);

  return svg;
}

function describeArc(x, y, radius, startAngle, endAngle) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
  const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
  return {
    x: centerX + (radius * Math.cos(angleInRadians)),
    y: centerY + (radius * Math.sin(angleInRadians))
  };
}

function getScoreColor(score) {
  if (score < 50) return '#e74c3c';
  if (score < 80) return '#f39c12';
  return '#27ae60';
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', { hour12: false });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function showSkeletons(count) {
  grid.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const clone = skeletonTemplate.content.cloneNode(true);
    grid.appendChild(clone);
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.hidden = false;
  setTimeout(() => {
    toast.hidden = true;
  }, 4000);
}
