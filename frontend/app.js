// API Base URL (Dynamic based on current host)
const API_BASE = window.location.origin;

// State Management
let appState = {
    isOnline: false,
    isFileLoaded: false,
    loadedFiles: [],
    allChunks: []
};

// DOM Elements
const engineStatus = document.getElementById('engine-status');
const fileStatus = document.getElementById('file-status');
const clearDbBtn = document.getElementById('clear-db-btn');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const chunkSizeInput = document.getElementById('chunk-size-input');
const chunkOverlapInput = document.getElementById('chunk-overlap-input');
const uploadProgress = document.getElementById('upload-progress');
const progressFill = uploadProgress.querySelector('.progress-fill');
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const queryInput = document.getElementById('query-input');
const sendBtn = document.getElementById('send-btn');
const chatBadge = document.getElementById('chat-badge');
const chunksGrid = document.getElementById('chunks-grid');
const vectorVisualizer = document.getElementById('vector-visualizer');
const queryVectorDims = document.getElementById('query-vector-dims');
const retrievalResults = document.getElementById('retrieval-results');
const promptSystem = document.getElementById('prompt-system');
const promptUser = document.getElementById('prompt-user');
const toast = document.getElementById('toast');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    checkEngineStatus();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Tab switching
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            const targetTab = btn.getAttribute('data-tab');
            document.getElementById(targetTab).classList.add('active');
        });
    });

    // File Upload Drag and Drop
    dropZone.addEventListener('click', () => fileInput.click());
    
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
        }
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleFileUpload(e.dataTransfer.files[0]);
        }
    });

    // Chat Form Submit
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        handleChatQuery();
    });

    // Clear Store Button
    clearDbBtn.addEventListener('click', handleClearStore);
}

// Check backend status
async function checkEngineStatus() {
    try {
        const response = await fetch(`${API_BASE}/api/status`);
        const data = await response.json();
        
        // Update engine status
        const dot = engineStatus.querySelector('.status-dot');
        const label = engineStatus.querySelector('.status-label');
        
        dot.className = 'status-dot'; // reset
        if (data.llm_mode === 'Gemini (Online)') {
            dot.classList.add('online');
            label.textContent = `LLM Engine: Gemini`;
            appState.isOnline = true;
        } else {
            dot.classList.add('offline');
            label.textContent = `LLM Engine: Offline/Mock`;
            appState.isOnline = false;
        }
        
        // Update loaded files status
        if (data.total_chunks > 0) {
            appState.isFileLoaded = true;
            appState.loadedFiles = data.uploaded_files;
            
            fileStatus.querySelector('.status-label').textContent = data.uploaded_files.join(', ');
            chatBadge.textContent = `${data.total_chunks} chunks loaded`;
            chatBadge.classList.add('success');
            
            queryInput.disabled = false;
            queryInput.placeholder = "Ask a question about the PDF...";
            sendBtn.disabled = false;
            
            // Re-fetch some chunks or status if needed, but since it's just initialized,
            // we can render a placeholder indicating files are loaded
            renderChunksGrid(data.total_chunks);
        } else {
            resetUIState();
        }
    } catch (error) {
        showToast('Cannot connect to backend server.', 'error');
        const dot = engineStatus.querySelector('.status-dot');
        dot.className = 'status-dot error';
        engineStatus.querySelector('.status-label').textContent = 'Backend Offline';
    }
}

// Reset UI state to empty
function resetUIState() {
    appState.isFileLoaded = false;
    appState.loadedFiles = [];
    appState.allChunks = [];
    
    fileStatus.querySelector('.status-label').textContent = 'No Document Loaded';
    chatBadge.textContent = 'Waiting for PDF';
    chatBadge.classList.remove('success');
    
    queryInput.disabled = true;
    queryInput.value = '';
    queryInput.placeholder = "Upload a PDF to start chatting...";
    sendBtn.disabled = true;
    
    chunksGrid.innerHTML = `
        <div class="empty-state">
            <i class="fa-solid fa-cubes"></i>
            <p>No chunks generated yet. Upload a PDF to visualize chunks.</p>
        </div>
    `;
    
    retrievalResults.innerHTML = `
        <div class="empty-state">
            <i class="fa-solid fa-ranking-star"></i>
            <p>Ask a question to see the Cosine Similarity retrieval ranking.</p>
        </div>
    `;
    
    vectorVisualizer.style.display = 'none';
    promptSystem.textContent = 'No system instructions generated yet.';
    promptUser.textContent = 'No prompt constructed yet.';
}

// Upload PDF File
async function handleFileUpload(file) {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
        showToast('Please select a valid PDF file.', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('chunk_size', chunkSizeInput.value);
    formData.append('chunk_overlap', chunkOverlapInput.value);

    // Show progress bar
    uploadProgress.style.display = 'block';
    progressFill.style.width = '20%';
    
    try {
        progressFill.style.width = '50%';
        const response = await fetch(`${API_BASE}/api/upload`, {
            method: 'POST',
            body: formData
        });
        
        progressFill.style.width = '80%';
        
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Upload failed');
        }
        
        const data = await response.json();
        progressFill.style.width = '100%';
        
        // Success state
        setTimeout(() => {
            uploadProgress.style.display = 'none';
            showToast('PDF processed and indexed successfully!', 'success');
            checkEngineStatus();
            
            // Draw parsed chunks list
            appState.allChunks = data.chunks || [];
            drawAllChunks(data.chunks);
            
            // Welcome system message
            appendMessage('system', `Successfully parsed and indexed **${data.filename}** into ${data.chunks_count} chunks. Try asking questions like: *"Summarize this document"* or search for specific terms.`);
        }, 500);

    } catch (error) {
        uploadProgress.style.display = 'none';
        showToast(`Error: ${error.message}`, 'error');
    }
}

// Query RAG pipeline
async function handleChatQuery() {
    const query = queryInput.value.trim();
    if (!query) return;

    // Append user query to chat UI
    appendMessage('user', query);
    queryInput.value = '';
    
    // Add temp typing indicator
    const typingId = appendTypingIndicator();
    
    try {
        const response = await fetch(`${API_BASE}/api/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: query, k: 3 })
        });

        removeTypingIndicator(typingId);

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Query failed');
        }

        const data = await response.json();
        
        // Append response
        appendMessage('bot', data.answer);
        
        // Update RAG Debugger
        updateRAGDebugger(data.debug);

    } catch (error) {
        removeTypingIndicator(typingId);
        showToast(error.message, 'error');
        appendMessage('bot', `⚠️ **Error processing query:** ${error.message}`);
    }
}

// Clear Database store
async function handleClearStore() {
    if (!confirm('Are you sure you want to clear the Vector Database and delete all indices?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/api/clear`, {
            method: 'POST'
        });
        
        if (response.ok) {
            showToast('Vector store cleared.', 'success');
            resetUIState();
            appendMessage('system', 'Vector store cleared. Please upload a new PDF document to start again.');
        } else {
            showToast('Failed to clear vector store.', 'error');
        }
    } catch (error) {
        showToast('Error connecting to backend.', 'error');
    }
}

// RAG Inspector drawing logic
function updateRAGDebugger(debugData) {
    // 1. Draw Query Vector Snippet
    vectorVisualizer.style.display = 'block';
    queryVectorDims.innerHTML = '';
    if (debugData.query_embedding_snippet) {
        debugData.query_embedding_snippet.forEach(val => {
            const dimEl = document.createElement('div');
            dimEl.className = 'vector-dim';
            dimEl.textContent = val.toFixed(3);
            dimEl.title = `Dimension float: ${val}`;
            queryVectorDims.appendChild(dimEl);
        });
    }

    // 2. Draw Retrieval Scores Ranking
    retrievalResults.innerHTML = '';
    if (debugData.retrieved_chunks && debugData.retrieved_chunks.length > 0) {
        debugData.retrieved_chunks.forEach((item, index) => {
            const card = document.createElement('div');
            // Highlight the top match
            card.className = `retrieved-card ${index === 0 ? 'highlight' : ''}`;
            
            card.innerHTML = `
                <div class="retrieved-header">
                    <span class="chunk-title">
                        <i class="fa-solid fa-file-invoice"></i> Rank #${index + 1}: Page ${item.metadata.page} (Char ${item.metadata.start_char}-${item.metadata.end_char})
                    </span>
                    <span class="similarity-score" title="Cosine Similarity Score">
                        <i class="fa-solid fa-code-merge"></i> Cosine: ${item.score.toFixed(4)}
                    </span>
                </div>
                <div class="retrieved-text">${escapeHtml(item.text)}</div>
            `;
            
            card.addEventListener('click', () => showChunkModal(item));
            retrievalResults.appendChild(card);
        });
    } else {
        retrievalResults.innerHTML = `<div class="empty-state"><p>No relevant chunks retrieved.</p></div>`;
    }

    // 3. Draw Raw Prompts
    promptSystem.textContent = debugData.system_instruction || 'No system instruction';
    promptUser.textContent = debugData.final_prompt || 'No user prompt';
    
    // Auto-switch to Tab 2 (Retrieval Scores) to show the user the retrieved details
    const retrievalTabBtn = document.querySelector('.tab-btn[data-tab="tab-retrieval"]');
    if (retrievalTabBtn) retrievalTabBtn.click();
}

// Draw Chunks Tab
function drawAllChunks(chunks) {
    chunksGrid.innerHTML = '';
    if (!chunks || chunks.length === 0) return;
    
    chunks.forEach(chunk => {
        const item = document.createElement('div');
        item.className = 'chunk-item';
        item.innerHTML = `
            <div class="chunk-meta">
                <span>Page ${chunk.metadata.page}</span>
                <span>ID: ${chunk.id.split('_').pop()}</span>
            </div>
            <div class="chunk-preview">${escapeHtml(chunk.text)}</div>
        `;
        
        item.addEventListener('click', () => showChunkModal(chunk));
        chunksGrid.appendChild(item);
    });
}

// Fallback visual loader when checking status of existing DB
function renderChunksGrid(totalChunks) {
    chunksGrid.innerHTML = '';
    for(let i = 0; i < Math.min(totalChunks, 20); i++) {
        const item = document.createElement('div');
        item.className = 'chunk-item';
        item.innerHTML = `
            <div class="chunk-meta">
                <span>Page ?</span>
                <span>Chunk #${i}</span>
            </div>
            <div class="chunk-preview">Loading text contents from vector database...</div>
        `;
        chunksGrid.appendChild(item);
    }
    if (totalChunks > 20) {
        const note = document.createElement('div');
        note.className = 'info-banner';
        note.style.gridColumn = '1 / -1';
        note.textContent = `Showing 20 of ${totalChunks} total chunks. Ask questions to view full retrieval mappings.`;
        chunksGrid.appendChild(note);
    }
}

// Modal view for complete chunk details
function showChunkModal(chunk) {
    const overlay = document.createElement('div');
    overlay.className = 'chunk-details-overlay';
    
    overlay.innerHTML = `
        <div class="chunk-details-modal">
            <div class="modal-header">
                <h3>Chunk Details (${chunk.id || 'Chunk'})</h3>
                <button class="btn btn-danger-outline" style="padding: 4px 10px;" id="close-modal-btn">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div style="font-size: 11px; color: var(--text-muted);">
                Source: <strong>${chunk.metadata?.source || 'Unknown'}</strong> | Page: <strong>${chunk.metadata?.page || 'N/A'}</strong> | Range: <strong>${chunk.metadata?.start_char} - ${chunk.metadata?.end_char}</strong>
            </div>
            <div class="modal-body">${escapeHtml(chunk.text)}</div>
        </div>
    `;
    
    const closeModal = () => document.body.removeChild(overlay);
    overlay.querySelector('#close-modal-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
    });
    
    document.body.appendChild(overlay);
}

// UI Helpers
function appendMessage(role, text) {
    const msg = document.createElement('div');
    msg.className = `message ${role === 'user' ? 'user-message' : role === 'system' ? 'system-message' : 'bot-message'}`;
    
    const avatar = role === 'user' ? 'U' : role === 'system' ? '<i class="fa-solid fa-info"></i>' : '<i class="fa-solid fa-robot"></i>';
    
    // Handle simple markdown bolding and block code in chatbot answers
    const formattedText = parseSimpleMarkdown(text);
    
    msg.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">
            ${formattedText}
        </div>
    `;
    
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function appendTypingIndicator() {
    const id = 'typing-' + Date.now();
    const msg = document.createElement('div');
    msg.id = id;
    msg.className = 'message bot-message';
    msg.innerHTML = `
        <div class="message-avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-content">
            <div class="typing-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
    `;
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return id;
}

function removeTypingIndicator(id) {
    const el = document.getElementById(id);
    if (el) chatMessages.removeChild(el);
}

function showToast(message, type = 'success') {
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    
    setTimeout(() => {
        toast.className = 'toast';
    }, 3000);
}

// Simple Parser for Markdown in chat
function parseSimpleMarkdown(text) {
    let html = escapeHtml(text);
    
    // Bold: **text**
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Code blocks: ```code```
    html = html.replace(/```([\s\S]*?)```/g, '<pre class="code-block">$1</pre>');
    
    // New lines to br (avoiding inside code block double spacing)
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
