// Elements
const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const previewWrap = document.getElementById('previewWrap');
const previewImg = document.getElementById('previewImg');
const fileNameEl = document.getElementById('fileName');
const origDim = document.getElementById('origDim');
const origSize = document.getElementById('origSize');
const formatEl = document.getElementById('format');
const qualityEl = document.getElementById('quality');
const qVal = document.getElementById('qVal');
const widthEl = document.getElementById('width');
const heightEl = document.getElementById('height');
const keepRatioEl = document.getElementById('keepRatio');
const presets = document.querySelectorAll('.preset');
const applyBtn = document.getElementById('applyBtn');
const previewBtn = document.getElementById('previewBtn');
const busy = document.getElementById('busy');
const outInfo = document.getElementById('outInfo');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');

let originalFile = null;
let originalBitmap = null;
let originalURL = null;
let processedBlob = null;
let origW = 0, origH = 0;

function humanFileSize(bytes){
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(bytes)/Math.log(k));
  return parseFloat((bytes/Math.pow(k,i)).toFixed(2)) + ' ' + sizes[i];
}

// --- File handling ---
fileInput.addEventListener('change', e=>{
  if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
});

// Drag/drop
['dragenter','dragover'].forEach(ev=>{
  dropzone.addEventListener(ev, e=>{ e.preventDefault(); dropzone.classList.add('dragover'); });
});
['dragleave','drop'].forEach(ev=>{
  dropzone.addEventListener(ev, e=>{ e.preventDefault(); dropzone.classList.remove('dragover'); });
});
dropzone.addEventListener('drop', e=>{
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) handleFile(f);
});

async function handleFile(file){
  resetProcessed();
  originalFile = file;
  fileNameEl.textContent = file.name;
  origSize.textContent = humanFileSize(file.size);
  previewWrap.style.display = 'flex';

  if (originalURL) URL.revokeObjectURL(originalURL);
  originalURL = URL.createObjectURL(file);
  previewImg.src = originalURL;

  try{
    originalBitmap = await createImageBitmap(file);
    origW = originalBitmap.width;
    origH = originalBitmap.height;
    origDim.textContent = origW + ' × ' + origH + ' px';
    widthEl.value = origW;
    heightEl.value = origH;
  }catch(err){
    console.error('Image decode failed', err);
    origDim.textContent = '—';
  }
}

function resetProcessed(){
  processedBlob = null; outInfo.textContent = '—'; downloadBtn.style.display = 'none';
}

resetBtn.addEventListener('click', ()=>{
  originalFile = null; originalBitmap = null; origW=0; origH=0;
  previewWrap.style.display = 'none';
  if (originalURL) URL.revokeObjectURL(originalURL);
  if (downloadBtn.href) URL.revokeObjectURL(downloadBtn.href);
  fileInput.value = '';
  widthEl.value = '';
  heightEl.value = '';
  outInfo.textContent = '—';
  downloadBtn.style.display = 'none';
});

// Keep aspect ratio
widthEl.addEventListener('input', ()=>{
  if (!origW || !origH) return;
  const w = parseInt(widthEl.value);
  if (keepRatioEl.checked && w>0){
    heightEl.value = Math.round(w * origH / origW);
  }
});
heightEl.addEventListener('input', ()=>{
  if (!origW || !origH) return;
  const h = parseInt(heightEl.value);
  if (keepRatioEl.checked && h>0){
    widthEl.value = Math.round(h * origW / origH);
  }
});

// Presets
presets.forEach(btn=>btn.addEventListener('click', ()=>{
  if (!origW || !origH) return;
  const pct = parseFloat(btn.dataset.percent);
  widthEl.value = Math.round(origW * pct/100);
  heightEl.value = Math.round(origH * pct/100);
}));

// Quality display
function updateQ(){ qVal.textContent = Math.round(qualityEl.value * 100) + '%'; }
qualityEl.addEventListener('input', updateQ); updateQ();

// --- Processing ---
async function processImage(returnBlob=true){
  if (!originalFile) { alert('Please choose an image first'); return null; }
  busy.style.display = 'inline-block';
  applyBtn.disabled = previewBtn.disabled = true;

  try{
    if (!originalBitmap){
      originalBitmap = await createImageBitmap(originalFile);
      origW = originalBitmap.width; origH = originalBitmap.height;
    }

    let targetW = parseInt(widthEl.value) || origW;
    let targetH = parseInt(heightEl.value) || origH;
    targetW = Math.max(1, targetW);
    targetH = Math.max(1, targetH);

    const canvas = document.createElement('canvas');
    canvas.width = targetW; canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    const outType = formatEl.value || 'image/webp';
    if (outType === 'image/jpeg'){
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,targetW,targetH);
    }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(originalBitmap, 0,0, targetW, targetH);

    const quality = parseFloat(qualityEl.value);
    const blob = await new Promise(resolve => {
      canvas.toBlob(resolve, outType, outType === 'image/png' ? undefined : quality);
    });

    let finalBlob = blob;
    if (!finalBlob){
      const fallbackType = outType === 'image/webp' ? 'image/jpeg' : 'image/png';
      finalBlob = await new Promise(resolve => canvas.toBlob(resolve, fallbackType, quality));
    }

    if (returnBlob) {
      processedBlob = finalBlob;
      const url = URL.createObjectURL(finalBlob);
      if (downloadBtn.href) URL.revokeObjectURL(downloadBtn.href);
      downloadBtn.href = url;
      const ext = outType === 'image/png' ? 'png' : outType === 'image/jpeg' ? 'jpg' : 'webp';
      const baseName = (originalFile && originalFile.name) ? originalFile.name.replace(/\.[^.]+$/, '') : 'image';
      downloadBtn.download = baseName + '-processed.' + ext;
      downloadBtn.style.display = 'inline-flex';
      outInfo.textContent = `${targetW} × ${targetH} px • ${humanFileSize(finalBlob.size)}`;
      return finalBlob;
    } else {
      return canvas.toDataURL(outType, quality);
    }

  }catch(err){
    console.error(err); alert('Processing failed: ' + (err && err.message));
    return null;
  }finally{
    busy.style.display = 'none';
    applyBtn.disabled = previewBtn.disabled = false;
  }
}

// Buttons
applyBtn.addEventListener('click', async ()=>{
  await processImage(true);
});

previewBtn.addEventListener('click', async ()=>{
  if (!originalFile) { alert('Please choose an image first'); return; }
  busy.style.display = 'inline-block';
  const dataURL = await processImage(false);
  busy.style.display = 'none';
  if (dataURL){
    const w = window.open('about:blank');
    w.document.write(`<img src="${dataURL}" style="max-width:100%;height:auto">`);
  }
});

// Cleanup on unload
window.addEventListener('beforeunload', ()=>{
  if (originalURL) URL.revokeObjectURL(originalURL);
  if (downloadBtn.href) URL.revokeObjectURL(downloadBtn.href);
});

// Quick keyboard help
window.addEventListener('keydown', e=>{
  if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT'){
    e.preventDefault(); applyBtn.click();
  }
});
