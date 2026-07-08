// Configure PDF.js Worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

// Application State
let participants = [];
let filteredParticipants = [];
let currentFilter = 'all';
let currentSearch = '';

// Client-side PDF caching for instant loads
const DIPLOMAS_URL = 'Diplomas/DIPLOMAS barbosa.pdf';
let globalPdfDoc = null;    // pdf.js Document object for rendering
let globalPdfBytes = null;  // ArrayBuffer for pdf-lib extraction

// DOM Elements
const participantsList = document.getElementById('participants-list');
const searchInput = document.getElementById('search-input');
const filterBtns = document.querySelectorAll('.filter-btn');
const statTotalRunners = document.getElementById('stat-total-runners');
const statMatched = document.getElementById('stat-matched');
const statDamas = document.getElementById('stat-damas');
const statHombres = document.getElementById('stat-hombres');
const showingText = document.getElementById('showing-text');

// Modal Elements
const previewModal = document.getElementById('preview-modal');
const modalRunnerName = document.getElementById('modal-runner-name');
const modalRunnerDorsal = document.getElementById('modal-runner-dorsal');
const modalRunnerPos = document.getElementById('modal-runner-pos');
const modalRunnerTime = document.getElementById('modal-runner-time');
const pdfCanvas = document.getElementById('pdf-canvas');
const pdfLoader = document.getElementById('pdf-loader');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCloseModalFooter = document.getElementById('btn-close-modal-footer');
const btnDownloadModal = document.getElementById('btn-download-modal');

// Toast Notification Elements
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

/* ==========================================================================
   INITIALIZATION & DATA LOADING
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    fetchParticipants();
    setupEventListeners();
});

async function fetchParticipants() {
    try {
        // Fetch static data.json instead of FastAPI API
        const response = await fetch('./data.json');
        if (!response.ok) throw new Error('Error al cargar la base de datos');
        
        participants = await response.json();
        filteredParticipants = [...participants];
        
        updateStats();
        renderTable();
        showToast('Datos locales cargados', 'check-circle');
    } catch (error) {
        console.error(error);
        showToast('Error al cargar base de datos local', 'exclamation-circle');
        participantsList.innerHTML = `
            <tr>
                <td colspan="8" class="loading-state" style="color: var(--clr-pink);">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 1rem; display: block;"></i>
                    <p>Error al cargar el archivo data.json. Asegúrate de haber ejecutado generate_data.py</p>
                </td>
            </tr>
        `;
    }
}

/* ==========================================================================
   EVENT LISTENERS
   ========================================================================== */

function setupEventListeners() {
    // Search input typing
    searchInput.addEventListener('input', (e) => {
        currentSearch = e.target.value.toLowerCase().trim();
        applyFilters();
    });

    // Category filter buttons
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            applyFilters();
        });
    });

    // Modal close events
    btnCloseModal.addEventListener('click', closeModal);
    btnCloseModalFooter.addEventListener('click', closeModal);
    document.querySelector('.modal-backdrop').addEventListener('click', closeModal);

    // Escape key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && previewModal.classList.contains('active')) {
            closeModal();
        }
    });

    // Modal download button action
    btnDownloadModal.addEventListener('click', (e) => {
        e.preventDefault();
        const dorsal = btnDownloadModal.dataset.dorsal;
        if (dorsal) {
            downloadSingle(dorsal);
        }
    });
}

/* ==========================================================================
   STATS & FILTERING LOGIC
   ========================================================================== */

function updateStats() {
    const finishedCount = participants.filter(p => !p.is_dns).length;
    statTotalRunners.textContent = finishedCount;

    const matchedCount = participants.filter(p => p.diploma_page !== null).length;
    statMatched.textContent = matchedCount;

    const damasCount = participants.filter(p => p.gender === 'FEMENINA' && !p.is_dns).length;
    statDamas.textContent = damasCount;

    const hombresCount = participants.filter(p => p.gender === 'MASCULINA' && !p.is_dns).length;
    statHombres.textContent = hombresCount;
}

function applyFilters() {
    filteredParticipants = participants.filter(p => {
        let matchesCategory = true;
        if (currentFilter === 'FEMENINA') {
            matchesCategory = p.gender === 'FEMENINA' && !p.is_dns;
        } else if (currentFilter === 'MASCULINA') {
            matchesCategory = p.gender === 'MASCULINA' && !p.is_dns;
        } else if (currentFilter === 'DNS') {
            matchesCategory = p.is_dns;
        }

        let matchesSearch = true;
        if (currentSearch) {
            const nameMatch = p.name.toLowerCase().includes(currentSearch);
            const dorsalMatch = p.dorsal.toString().includes(currentSearch);
            const cityMatch = p.city ? p.city.toLowerCase().includes(currentSearch) : false;
            matchesSearch = nameMatch || dorsalMatch || cityMatch;
        }

        return matchesCategory && matchesSearch;
    });

    renderTable();
}

/* ==========================================================================
   RENDER TABLE
   ========================================================================== */

function renderTable() {
    if (filteredParticipants.length === 0) {
        participantsList.innerHTML = `
            <tr>
                <td colspan="8" class="loading-state">
                    <i class="fa-solid fa-magnifying-glass" style="font-size: 2rem; margin-bottom: 1rem; color: var(--txt-muted); display: block;"></i>
                    <p>No se encontraron resultados para la búsqueda.</p>
                </td>
            </tr>
        `;
        showingText.textContent = 'Mostrando 0 de 0 corredores';
        return;
    }

    participantsList.innerHTML = '';
    
    filteredParticipants.forEach(p => {
        const tr = document.createElement('tr');
        if (p.is_dns) tr.classList.add('row-dns');
        
        let catBadge = '';
        if (p.is_dns) {
            catBadge = `<span class="cat-badge cat-dns"><i class="fa-solid fa-circle-minus"></i> DNS</span>`;
        } else if (p.gender === 'FEMENINA') {
            catBadge = `<span class="cat-badge cat-damas"><i class="fa-solid fa-venus"></i> Damas</span>`;
        } else {
            catBadge = `<span class="cat-badge cat-hombres"><i class="fa-solid fa-mars"></i> Hombres</span>`;
        }
        
        const rankStr = p.is_dns ? 'DNS' : `${p.rank}°`;
        const posCatStr = p.is_dns || !p.pos_cat ? '--' : p.pos_cat;
        const posGenStr = p.is_dns || !p.pos_gen ? '--' : p.pos_gen;
        
        // Actions (Click triggers client side actions instead of server endpoints)
        const showPreviewBtn = p.diploma_page 
            ? `<button class="action-icon-btn btn-view" title="Previsualizar Diploma" onclick="openPreview('${p.dorsal}')"><i class="fa-solid fa-eye"></i></button>`
            : `<button class="action-icon-btn btn-disabled" title="Diploma no disponible" disabled><i class="fa-solid fa-eye-slash"></i></button>`;
            
        const downloadBtn = p.diploma_page
            ? `<button class="action-icon-btn btn-dl" title="Descargar Diploma PDF" onclick="downloadSingle('${p.dorsal}')"><i class="fa-solid fa-circle-arrow-down"></i></button>`
            : `<button class="action-icon-btn btn-disabled" title="No disponible" disabled><i class="fa-solid fa-ban"></i></button>`;

        tr.innerHTML = `
            <td class="td-dorsal">#${p.dorsal}</td>
            <td>
                <span class="runner-name">${p.name}</span>
                <span class="runner-city">${p.city || 'Sin registro de ciudad'}</span>
            </td>
            <td>${catBadge}</td>
            <td><span class="position-badge">${posCatStr}</span></td>
            <td><span class="position-badge">${posGenStr}</span></td>
            <td class="td-time">${p.time}</td>
            <td class="td-pace">${p.pace}</td>
            <td>
                <div class="row-actions">
                    ${showPreviewBtn}
                    ${downloadBtn}
                </div>
            </td>
        `;
        
        participantsList.appendChild(tr);
    });

    showingText.textContent = `Mostrando ${filteredParticipants.length} de ${participants.length} corredores`;
}

/* ==========================================================================
   PDF RENDERING (CLIENT-SIDE)
   ========================================================================== */

async function getOrLoadPdfDoc() {
    if (!globalPdfDoc) {
        const loadingTask = pdfjsLib.getDocument(DIPLOMAS_URL);
        globalPdfDoc = await loadingTask.promise;
    }
    return globalPdfDoc;
}

async function openPreview(dorsal) {
    const runner = participants.find(p => p.dorsal === dorsal);
    if (!runner || !runner.diploma_page) return;

    modalRunnerName.textContent = runner.name;
    modalRunnerDorsal.textContent = `Dorsal #${runner.dorsal}`;
    modalRunnerPos.textContent = `Puesto Cat: ${runner.pos_cat || '--'}`;
    modalRunnerTime.textContent = `Tiempo: ${runner.time}`;
    btnDownloadModal.dataset.dorsal = runner.dorsal;

    previewModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    pdfCanvas.style.display = 'none';
    pdfLoader.style.display = 'block';

    const pageNum = runner.diploma_page;

    try {
        // Load the PDF client-side
        const pdf = await getOrLoadPdfDoc();
        const page = await pdf.getPage(pageNum); // Load page X from global PDF doc
        
        const containerWidth = document.querySelector('.pdf-viewer-container').clientWidth;
        const viewport = page.getViewport({ scale: 1.5 });
        
        const scale = (containerWidth / viewport.width) * 1.5;
        const scaledViewport = page.getViewport({ scale: scale });

        const context = pdfCanvas.getContext('2d');
        pdfCanvas.height = scaledViewport.height;
        pdfCanvas.width = scaledViewport.width;

        const renderContext = {
            canvasContext: context,
            viewport: scaledViewport
        };
        
        await page.render(renderContext).promise;

        pdfLoader.style.display = 'none';
        pdfCanvas.style.display = 'block';
    } catch (error) {
        console.error('Error rendering PDF:', error);
        pdfLoader.innerHTML = `
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; color: var(--clr-pink); margin-bottom: 0.5rem; display: block;"></i>
            <p>Error al renderizar el diploma. Por favor descárgalo para visualizarlo.</p>
        `;
    }
}

function closeModal() {
    previewModal.classList.remove('active');
    document.body.style.overflow = '';
    
    const context = pdfCanvas.getContext('2d');
    context.clearRect(0, 0, pdfCanvas.width, pdfCanvas.height);
    pdfCanvas.style.display = 'none';
    
    btnDownloadModal.dataset.dorsal = '';
}

/* ==========================================================================
   PDF SPLITTING & DOWNLOAD (CLIENT-SIDE)
   ========================================================================== */

async function getOrLoadPdfBytes() {
    if (!globalPdfBytes) {
        showToast('Descargando archivo base de diplomas... (Un momento)', 'info-circle');
        const response = await fetch(DIPLOMAS_URL);
        if (!response.ok) throw new Error('No se pudo descargar el PDF de diplomas');
        globalPdfBytes = await response.arrayBuffer();
    }
    return globalPdfBytes;
}

function sanitizeFilename(name) {
    const normalized = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    const cleaned = normalized.replace(/[^\w\s-]/g, "").trim();
    return cleaned.replace(/[-\s]+/g, "_");
}

async function downloadSingle(dorsal) {
    const p = participants.find(x => x.dorsal === dorsal);
    if (!p || !p.diploma_page) return;

    try {
        showToast('Generando diploma individual...', 'spinner');
        
        // 1. Get diplomas pdf bytes
        const pdfBytes = await getOrLoadPdfBytes();
        
        // 2. Load bytes using PDF-lib
        const { PDFDocument } = PDFLib;
        const srcDoc = await PDFDocument.load(pdfBytes);
        
        // 3. Create a new document containing only that page
        const newDoc = await PDFDocument.create();
        const [copiedPage] = await newDoc.copyPages(srcDoc, [p.diploma_page - 1]);
        newDoc.addPage(copiedPage);
        
        // 4. Save and trigger browser download
        const newPdfBytes = await newDoc.save();
        const blob = new Blob([newPdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        
        const rankClean = p.rank;
        const categoryClean = p.gender === 'FEMENINA' ? 'Damas' : 'Hombres';
        const nameClean = sanitizeFilename(p.name);
        const filename = `${rankClean}_${categoryClean}_${p.dorsal}_${nameClean}.pdf`;

        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Clean memory
        setTimeout(() => URL.revokeObjectURL(url), 100);
        showToast('Diploma descargado con éxito', 'check-circle');
    } catch (error) {
        console.error('Error splitting PDF:', error);
        showToast('Error al generar el PDF individual', 'exclamation-circle');
    }
}

/* ==========================================================================
   TOAST & UTILITIES
   ========================================================================== */

function showToast(message, iconName = 'info-circle') {
    toastMessage.textContent = message;
    
    const icon = toast.querySelector('.toast-icon');
    if (iconName === 'spinner') {
        icon.className = 'fa-solid fa-spinner fa-spin toast-icon';
    } else {
        icon.className = `fa-solid fa-${iconName} toast-icon`;
    }

    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
