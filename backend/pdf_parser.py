import os
import pdfplumber

def parse_pdf(file_path: str, chunk_size: int = 500, chunk_overlap: int = 100) -> list:
    """
    Parses a PDF file, extracts text page-by-page, and splits it into chunks.
    
    Returns a list of dicts:
    [
      {
        "id": "chunk_page3_0",
        "text": "Extracted chunk text...",
        "metadata": {
          "page": 3,
          "start_char": 0,
          "end_char": 500,
          "source": "filename.pdf"
        }
      },
      ...
    ]
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")
        
    filename = os.path.basename(file_path)
    all_chunks = []
    
    with pdfplumber.open(file_path) as pdf:
        for page_idx, page in enumerate(pdf.pages):
            page_num = page_idx + 1
            text = page.extract_text()
            
            if not text:
                continue
                
            # Clean text lightly (e.g., standardizing whitespaces)
            text_cleaned = " ".join(text.split())
            
            # Slide a window across the page text
            start = 0
            chunk_idx = 0
            text_len = len(text_cleaned)
            
            if text_len == 0:
                continue
                
            while start < text_len:
                end = start + chunk_size
                chunk_text = text_cleaned[start:end]
                
                # Check if the chunk is too small and not the only chunk
                if len(chunk_text) < 50 and len(all_chunks) > 0 and start != 0:
                    break
                
                chunk_id = f"chunk_p{page_num}_{chunk_idx}"
                all_chunks.append({
                    "id": chunk_id,
                    "text": chunk_text,
                    "metadata": {
                        "page": page_num,
                        "start_char": start,
                        "end_char": min(end, text_len),
                        "source": filename
                    }
                })
                
                # Advance window
                start += (chunk_size - chunk_overlap)
                chunk_idx += 1
                
                # Prevent infinite loops in case overlap >= chunk_size
                if chunk_size <= chunk_overlap:
                    start += chunk_size
                    
    return all_chunks
