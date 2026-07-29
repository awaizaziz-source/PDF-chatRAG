# RAGInsight: Visual PDF Chatbot Playground

A visual, step-by-step **Retrieval-Augmented Generation (RAG)** pipeline designed to help developers completely understand how RAG works under the hood. 

This repository implements every step of the RAG workflow transparently, complete with a **DIY Vector Store** written in pure Python/NumPy, and a beautiful **RAG Debugger Dashboard** that visualizes similarity scores, text chunk boundaries, and prompt construction.

---

## 🚀 Key RAG Concepts Taught

### 1. Document Loading & Parsing (`pdf_parser.py`)
- Reads the uploaded PDF file page-by-page.
- Extracts clean text content, preserving metadata like page numbers and character indices.

### 2. Sliding Window Chunking (`pdf_parser.py`)
- Breaks continuous documents down into manageable, overlapping text pieces.
- Demonstrates how **Chunk Size** (total characters per chunk) and **Chunk Overlap** (shared characters between consecutive chunks to prevent contextual loss at boundaries) affect retrieval quality.

### 3. Vector Embeddings (`llm_service.py`)
- Translates natural language chunks into high-dimensional vectors of floats (768 dimensions using Gemini's `text-embedding-004`).
- Converts the user's chat query into the same vector space.

### 4. Custom Vector Database (`vector_store.py`)
- Eliminates the black-box of external databases.
- Stores text chunks, metadata, and embeddings in memory.
- Calculates **Cosine Similarity** directly using NumPy:
  
  $$\text{Cosine Similarity}(A, B) = \frac{A \cdot B}{\|A\|\|B\|} = \frac{\sum_{i=1}^n A_i B_i}{\sqrt{\sum_{i=1}^n A_i^2} \sqrt{\sum_{i=1}^n B_i^2}}$$
  
- Sorts and ranks all chunks, returning the `top_k` matches with the highest similarity scores.
- Serializes the state to a lightweight local flat file `vector_store.json` so your indexed PDFs persist across restarts.

### 5. Prompt Augmentation (`main.py`)
- Takes the user's query and injects the retrieved text chunks inside the LLM system prompt.
- Builds a structured system prompt, preventing the LLM from fabricating information (hallucinating) outside the context.

### 6. Generation (`llm_service.py` & `main.py`)
- Sends the augmented prompt to Google Gemini (`gemini-2.5-flash`) to generate a highly context-aware answer.
- Supports an offline **Mock Mode** simulator that works instantly without requiring an API key, allowing you to trace the entire pipeline's logic locally.

---

## 🛠️ Tech Stack
- **Backend:** FastAPI (Python 3.10+), NumPy, pdfplumber, Uvicorn.
- **LLM Provider:** Google GenAI SDK (Gemini API).
- **Frontend:** Responsive HTML5, Vanilla CSS (Glassmorphism theme), Vanilla JS.

---

## 🏃 How to Run the Project

### 1. Install Dependencies
Initialize a Python virtual environment and install the required modules:

```bash
# Create a virtual environment
python -m venv venv

# Activate it (Windows PowerShell)
.\venv\Scripts\Activate.ps1

# Install requirements
pip install -r requirements.txt
```

### 2. Configure Your API Key (Optional but Recommended)
Open the `.env` file in the root folder and add your Gemini API Key:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
```
*Note: If no API key is specified, the application will launch in **Mock Mode**, allowing you to upload PDFs and see similarity scores, but utilizing simulated LLM answers.*

### 3. Start the FastAPI Server
Run the FastAPI application with Uvicorn:

```bash
uvicorn backend.main:app --reload
```

### 4. Open the Web App
Open your browser and navigate to:
```
http://localhost:8000
```
- Upload your PDF document.
- Click on tabs in the **RAG Debugger & Inspector** to see chunk splits, similarity calculations, and constructed prompt contexts.
- Type in the Chat Sandbox to ask questions.
