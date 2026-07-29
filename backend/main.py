import os
import shutil
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Import local modules
from backend.vector_store import SimpleVectorStore
from backend.pdf_parser import parse_pdf
from backend.llm_service import LLMService

# Define paths relative to the project root
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
VECTOR_DB_PATH = os.path.join(BASE_DIR, "vector_store.json")
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")

# Create directories if they do not exist
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(FRONTEND_DIR, exist_ok=True)

# Initialize services
llm_service = LLMService()
vector_store = SimpleVectorStore(persist_path=VECTOR_DB_PATH)

app = FastAPI(title="Visual PDF RAG Chatbot API")

# Enable CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class QueryRequest(BaseModel):
    query: str
    k: int = 3

@app.get("/api/status")
def get_status():
    llm_status = llm_service.check_status()
    return {
        "status": "ready",
        "llm_mode": llm_status["mode"],
        "api_key_configured": llm_status["api_key_configured"],
        "total_chunks": len(vector_store.chunks),
        "uploaded_files": list(set(chunk["metadata"].get("source") for chunk in vector_store.chunks))
    }

@app.post("/api/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    chunk_size: int = Form(500),
    chunk_overlap: int = Form(100)
):
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
        
    temp_path = os.path.join(UPLOAD_DIR, file.filename)
    
    try:
        # Save file to disk
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Parse PDF and extract chunks
        chunks = parse_pdf(temp_path, chunk_size=chunk_size, chunk_overlap=chunk_overlap)
        
        if not chunks:
            raise HTTPException(status_code=400, detail="No readable text found in PDF.")
            
        # Generate embeddings and add to vector store
        for chunk in chunks:
            # Generate embedding vector
            embedding = llm_service.get_embedding(chunk["text"])
            # Add to vector database
            vector_store.add_chunk(
                chunk_id=chunk["id"],
                text=chunk["text"],
                embedding=embedding,
                metadata=chunk["metadata"]
            )
            
        return {
            "message": "PDF uploaded and indexed successfully",
            "filename": file.filename,
            "chunks_count": len(chunks),
            "chunks": chunks[:10]  # Return first 10 chunks for UI display/preview
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process PDF: {str(e)}")
        
    finally:
        # Clean up temporary uploaded file
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError:
                pass

@app.post("/api/query")
def query_rag(request: QueryRequest):
    if not vector_store.chunks:
        raise HTTPException(status_code=400, detail="Please upload a PDF first before asking questions.")
        
    query_text = request.query
    
    # 1. Embed query
    query_embedding = llm_service.get_embedding(query_text)
    
    # 2. Retrieve top-k chunks
    retrieved_results = vector_store.search(query_embedding, k=request.k)
    
    if not retrieved_results:
        raise HTTPException(status_code=404, detail="No relevant context could be retrieved.")
        
    # 3. Augment: Construct the prompt
    context_str = "\n\n".join([
        f"--- CONTEXT CHUNK {idx+1} (Source: {res['chunk']['metadata'].get('source', 'Unknown')}, Page {res['chunk']['metadata'].get('page', 'Unknown')}) ---\n"
        f"{res['chunk']['text']}"
        for idx, res in enumerate(retrieved_results)
    ])
    
    system_instruction = (
        "You are an expert AI Assistant designed to answer questions based on the provided PDF context. "
        "Answer the user's question using only the context below. If the answer cannot be found in the context, "
        "say so politely. Do not make up facts."
    )
    
    user_prompt = (
        f"Context information is below.\n"
        f"---------------------\n"
        f"{context_str}\n"
        f"---------------------\n"
        f"Given the context information and not prior knowledge, answer the query.\n"
        f"Query: {query_text}\n"
        f"Answer:"
    )
    
    # 4. Generate response
    answer = llm_service.generate_answer(prompt=user_prompt, system_instruction=system_instruction)
    
    # Format detailed debug info for the RAG Inspector
    debug_info = {
        "query": query_text,
        "query_embedding_snippet": query_embedding[:10], # First 10 dimensions for visualization
        "retrieved_chunks": [
            {
                "id": res["chunk"]["id"],
                "text": res["chunk"]["text"],
                "score": round(res["similarity"], 4),
                "metadata": res["chunk"]["metadata"]
            }
            for res in retrieved_results
        ],
        "system_instruction": system_instruction,
        "final_prompt": user_prompt
    }
    
    return {
        "answer": answer,
        "debug": debug_info
    }

@app.post("/api/clear")
def clear_store():
    vector_store.clear()
    return {"message": "Vector store cleared successfully."}

# Serve frontend static files
# Make sure frontend/index.html exists before starting the app, or mount it conditionally
if os.path.exists(FRONTEND_DIR):
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
