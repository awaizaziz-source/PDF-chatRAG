import os
import json
import numpy as np

class SimpleVectorStore:
    def __init__(self, persist_path: str = None):
        """
        A simple, in-memory vector store that calculates cosine similarity.
        Can optionally persist its state to a JSON file.
        """
        self.persist_path = persist_path
        self.chunks = []      # List of dicts: {"id": str, "text": str, "metadata": dict}
        self.embeddings = []  # List of numpy arrays corresponding to each chunk
        
        if persist_path and os.path.exists(persist_path):
            self.load()

    def add_chunk(self, chunk_id: str, text: str, embedding: list, metadata: dict = None):
        """Adds a single chunk and its embedding vector to the store."""
        # Convert embedding to numpy array for vector operations
        vector = np.array(embedding, dtype=np.float32)
        
        self.chunks.append({
            "id": chunk_id,
            "text": text,
            "metadata": metadata or {}
        })
        self.embeddings.append(vector)
        
        if self.persist_path:
            self.save()

    def search(self, query_embedding: list, k: int = 3) -> list:
        """
        Performs a cosine similarity search against all stored chunks.
        Returns a list of dicts: {"chunk": chunk_data, "similarity": float}
        sorted in descending order of similarity.
        """
        if not self.embeddings:
            return []

        # Convert query embedding to numpy array
        q_vec = np.array(query_embedding, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        
        if q_norm == 0:
            return []

        results = []
        for idx, doc_vec in enumerate(self.embeddings):
            doc_norm = np.linalg.norm(doc_vec)
            if doc_norm == 0:
                similarity = 0.0
            else:
                # Cosine similarity formula: (A . B) / (||A|| * ||B||)
                dot_product = np.dot(q_vec, doc_vec)
                similarity = float(dot_product / (q_norm * doc_norm))
            
            results.append({
                "chunk": self.chunks[idx],
                "similarity": similarity
            })

        # Sort by similarity score descending
        results.sort(key=lambda x: x["similarity"], reverse=True)
        
        # Return top k results
        return results[:k]

    def clear(self):
        """Clears all stored chunks and vectors."""
        self.chunks = []
        self.embeddings = []
        if self.persist_path and os.path.exists(self.persist_path):
            try:
                os.remove(self.persist_path)
            except OSError:
                pass

    def save(self):
        """Serializes and saves the database to a JSON file."""
        if not self.persist_path:
            return
        
        # Convert numpy embeddings back to lists for JSON serialization
        data = {
            "chunks": self.chunks,
            "embeddings": [vec.tolist() for vec in self.embeddings]
        }
        
        # Ensure parent directory exists
        os.makedirs(os.path.dirname(self.persist_path), exist_ok=True)
        with open(self.persist_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    def load(self):
        """Loads vectors and chunks from the JSON file."""
        try:
            with open(self.persist_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                self.chunks = data.get("chunks", [])
                self.embeddings = [np.array(vec, dtype=np.float32) for vec in data.get("embeddings", [])]
        except Exception as e:
            print(f"Error loading vector store: {e}")
            self.chunks = []
            self.embeddings = []
